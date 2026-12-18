"""HTTP endpoints for the custom Google OAuth sign-in path.

NOTHING IN THIS MODULE HAS BEEN RUN AGAINST GOOGLE, A DATABASE, OR A BROWSER.
No Google Cloud project, OAuth client, consent screen, or redirect URI has
been created or configured.

Endpoints
---------
`GET  /auth/google/start`     redirect the browser to Google's consent page
`GET  /auth/google/callback`  Google redirects back here with `?code&state`
`GET  /auth/me`               the signed-in user, or 401
`POST /auth/logout`           clear the session cookie

The callback is a **top-level browser navigation**, not an XHR, so it cannot
return a 4xx JSON body and expect the user to see it. It always redirects to
the frontend, carrying a coarse `?error=<slug>` on failure. The slugs are
deliberately few and never carry Google error text, client ids, or tokens.

What a failure may and may not say
----------------------------------
The callback distinguishes only "no account for this Google address"
(`no_account`) from everything else (`sign_in_failed`). The first is safe to
name because only the account owner can trigger it and they need to know it
to act. The second deliberately collapses every other cause — a forged
state, an expired code, a token rejected by audience check, a suspended
account, a database error — into one message, so the endpoint cannot be used
to probe which check failed.

Required installs
-----------------
None. This implementation uses `httpx`, which is already installed, and
stdlib HMAC for signing. `backend/README.md` lists the optional dependency
that would replace Google's tokeninfo round trip with local RS256
verification.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.auth.accounts import (
    AccountNotActive,
    AccountResolutionError,
    NoAccountForIdentity,
    record_sign_in,
    resolve_user_for_identity,
)
from app.auth.dependencies import (
    CurrentUser,
    clear_session_cookie,
    get_current_user,
    require_database_session,
    session_cookie_settings,
)
from app.auth.google import (
    GoogleOAuthError,
    build_authorization_url,
    code_challenge_for,
    exchange_code_for_tokens,
    generate_code_verifier,
    generate_state,
    states_match,
    verify_id_token,
)
from app.auth.session import create_session_token
from app.auth.state import (
    STATE_COOKIE_NAME,
    STATE_TTL_SECONDS,
    StateCookieError,
    create_state_cookie_value,
    verify_state_cookie,
)
from app.config import settings

router = APIRouter(prefix="/auth", tags=["auth"])

def _state_cookie_attrs() -> dict[str, object]:
    """Cookie attributes for the OAuth state cookie.

    SameSite=Lax is required, not merely preferred: Google returns to the
    callback as a cross-site top-level navigation, and Strict would withhold
    the cookie so the flow could never complete. `secure` is enabled outside
    development, where the origin is plain HTTP and a Secure cookie would not
    be stored at all.

    Read from settings on every call rather than frozen at import, so it
    stays consistent with `session_cookie_settings()` and is testable.
    """
    return {
        "httponly": True,
        "secure": settings.app_env == "production",
        "samesite": "lax",
        "path": "/",
        "max_age": STATE_TTL_SECONDS,
    }

_ERROR_NO_ACCOUNT = "no_account"
_ERROR_FAILED = "sign_in_failed"


def _require_google_config() -> tuple[str, str, str]:
    """Return (client_id, client_secret, session_secret) or raise 503."""
    if (
        not settings.google_oauth_configured
        or settings.google_client_secret is None
        or settings.session_secret is None
    ):
        # 503, not 500: the server is fine, the deployment is not configured.
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google sign-in is not configured on this server",
        )

    client_secret = settings.google_client_secret.get_secret_value()
    session_secret = settings.session_secret.get_secret_value()
    if not client_secret or not session_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google sign-in is not configured on this server",
        )

    # google_oauth_configured already proved client_id is not None, but the
    # type is Optional and this module should not rely on a property for it.
    return settings.google_client_id or "", client_secret, session_secret


def _frontend_url(path: str, error: str | None = None) -> str:
    base = settings.frontend_origin.rstrip("/")
    if error is None:
        return f"{base}{path}"
    return f"{base}{path}?error={error}"


def _clear_state_cookie(response: RedirectResponse) -> None:
    """Delete the state cookie with the same attributes it was set with.

    A browser only replaces a cookie when the attributes match, so these must
    mirror `_state_cookie_attrs` exactly.
    """
    attributes = _state_cookie_attrs()
    response.delete_cookie(
        key=STATE_COOKIE_NAME,
        path=str(attributes["path"]),
        httponly=bool(attributes["httponly"]),
        secure=bool(attributes["secure"]),
        samesite=str(attributes["samesite"]),
    )


@router.get("/google/start")
def google_start() -> RedirectResponse:
    """Begin a Google sign-in.

    Generates a fresh `state` and PKCE verifier, signs them into a
    short-lived HttpOnly cookie, and redirects to Google. The state cookie
    is single-use: the callback clears it in the same response that consumes
    it.
    """
    client_id, _, session_secret = _require_google_config()

    state = generate_state()
    code_verifier = generate_code_verifier()

    authorization_url = build_authorization_url(
        client_id=client_id,
        redirect_uri=settings.google_redirect_uri,
        state=state,
        code_challenge=code_challenge_for(code_verifier),
    )

    response = RedirectResponse(
        url=authorization_url,
        status_code=status.HTTP_307_TEMPORARY_REDIRECT,
    )
    response.set_cookie(
        key=STATE_COOKIE_NAME,
        value=create_state_cookie_value(
            state=state,
            code_verifier=code_verifier,
            secret=session_secret,
        ),
        **_state_cookie_attrs(),
    )
    return response


@router.get("/google/callback")
def google_callback(
    request: Request,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    session: Session = Depends(require_database_session),
) -> RedirectResponse:
    """Complete a Google sign-in and redirect to the frontend.

    Every failure path redirects to the frontend with a coarse error slug and
    clears the state cookie, so an abandoned or replayed attempt cannot leave
    a usable credential behind.
    """
    client_id, client_secret, session_secret = _require_google_config()

    # Google can report a refusal itself, for example when the person clicks
    # "Cancel" on the consent screen. Nothing to verify in that case.
    if error is not None:
        return _redirect_with_error(_ERROR_FAILED, clear_state=True)

    if not code or not state:
        return _redirect_with_error(_ERROR_FAILED, clear_state=True)

    try:
        cookie_state = verify_state_cookie(
            request.cookies.get(STATE_COOKIE_NAME),
            secret=session_secret,
        )
    except StateCookieError:
        # Missing, forged, malformed, or expired. All the same to the client.
        return _redirect_with_error(_ERROR_FAILED, clear_state=True)

    if not states_match(cookie_state.state, state):
        return _redirect_with_error(_ERROR_FAILED, clear_state=True)

    try:
        token_response = exchange_code_for_tokens(
            code=code,
            code_verifier=cookie_state.code_verifier,
            client_id=client_id,
            client_secret=client_secret,
            redirect_uri=settings.google_redirect_uri,
        )
        identity = verify_id_token(
            id_token=str(token_response["id_token"]),
            client_id=client_id,
        )
    except GoogleOAuthError:
        return _redirect_with_error(_ERROR_FAILED, clear_state=True)

    try:
        user = resolve_user_for_identity(session, identity)
    except NoAccountForIdentity:
        session.rollback()
        return _redirect_with_error(_ERROR_NO_ACCOUNT, clear_state=True)
    except (AccountNotActive, AccountResolutionError):
        session.rollback()
        return _redirect_with_error(_ERROR_FAILED, clear_state=True)

    try:
        record_sign_in(session, user.id)
        session.commit()
    except AccountResolutionError:
        session.rollback()
        return _redirect_with_error(_ERROR_FAILED, clear_state=True)

    token = create_session_token(
        user_id=str(user.id),
        secret=session_secret,
        ttl_seconds=settings.session_ttl_seconds,
    )

    response = RedirectResponse(
        url=_frontend_url("/"),
        status_code=status.HTTP_303_SEE_OTHER,
    )
    response.set_cookie(value=token, **session_cookie_settings())
    _clear_state_cookie(response)
    return response


@router.get("/me")
def read_current_user(user: CurrentUser = Depends(get_current_user)) -> dict[str, str]:
    """Return the signed-in user.

    Role and account status come from the database, read fresh for this
    request, never from the session token.
    """
    return {
        "id": str(user.id),
        "full_name": user.full_name,
        "role": user.role.value,
        "account_status": user.account_status.value,
    }


@router.post("/logout")
def logout() -> RedirectResponse:
    """Clear the session cookie.

    No database access and no session table, so there is nothing to revoke
    server-side. The cookie is removed, and any copied token stops working
    at its own expiry. A full revocation mechanism is a schema change.
    """
    response = RedirectResponse(
        url=_frontend_url("/login"),
        status_code=status.HTTP_303_SEE_OTHER,
    )
    clear_session_cookie(response)
    return response


def _redirect_with_error(error: str, *, clear_state: bool) -> RedirectResponse:
    response = RedirectResponse(
        url=_frontend_url("/login", error),
        status_code=status.HTTP_303_SEE_OTHER,
    )
    if clear_state:
        _clear_state_cookie(response)
    return response


__all__ = ["router"]
