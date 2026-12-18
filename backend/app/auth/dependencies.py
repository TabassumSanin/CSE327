"""Request dependencies that resolve the signed-in user.

NOTHING IN THIS MODULE HAS BEEN RUN AGAINST A DATABASE OR A BROWSER.

This is the only place an authenticated identity is established for a
request, and it re-reads the user's row on every call. That re-read is the
point: the session token is a bearer credential carrying only a user id, so
a role or account status inside it would be unrevocable. Reading from the
database means an administrator suspending an account takes effect on the
next request rather than when the token happens to expire.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth.session import SessionTokenError, verify_session_token
from app.config import settings
from app.database import SessionLocal
from app.models.enums import AccountStatus, UserRole

SESSION_COOKIE_NAME = "sfe_session"


@dataclass(frozen=True)
class CurrentUser:
    """The authenticated user for this request, as read from the database."""

    id: uuid.UUID
    full_name: str
    role: UserRole
    account_status: AccountStatus


_LOAD_USER_SQL = text(
    """
    SELECT id, full_name, role, account_status
    FROM users
    WHERE id = :user_id
    """
)


def _unauthorized() -> HTTPException:
    # One message for every failure mode. Distinguishing "no cookie" from
    # "expired" from "bad signature" tells an attacker which check they
    # cleared, and a client has no use for the difference.
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated",
    )


def _database_unavailable() -> HTTPException:
    # get_db raises RuntimeError when DATABASE_URL is unset. Without this the
    # request would surface as an unhandled 500, which tells a caller the
    # server is broken rather than not configured. 503 says the latter.
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Sign-in is unavailable: this server has no database configured",
    )


def require_database_session() -> Session:
    """FastAPI dependency yielding a session, or a 503 when unconfigured.

    Wraps `app.database.get_db` for auth endpoints only. `get_db` itself is
    left unchanged because `backend/tests/test_database.py` pins its exact
    behaviour, including the RuntimeError it raises without configuration.
    """
    if SessionLocal is None:
        raise _database_unavailable()

    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def _read_session_cookie(request: Request) -> str | None:
    return request.cookies.get(SESSION_COOKIE_NAME)


def _session_secret() -> str | None:
    if settings.session_secret is None:
        return None
    return settings.session_secret.get_secret_value()


def get_current_user(
    request: Request,
    session: Session = Depends(require_database_session),
) -> CurrentUser:
    """Resolve the authenticated user, or raise 401.

    Raises 401 when the cookie is absent, forged, or expired, and also when
    the user row is gone or the account is no longer active — a valid
    signature for a suspended account must not authenticate.
    """
    token = _read_session_cookie(request)
    if not token:
        raise _unauthorized()

    try:
        claims = verify_session_token(token, secret=_session_secret())
    except SessionTokenError:
        raise _unauthorized() from None

    try:
        user_id = uuid.UUID(claims.user_id)
    except ValueError:
        raise _unauthorized() from None

    row = session.execute(_LOAD_USER_SQL, {"user_id": user_id}).one_or_none()
    if row is None:
        raise _unauthorized()

    stored_id, full_name, role, account_status = row

    try:
        resolved_role = UserRole(role)
        resolved_status = AccountStatus(account_status)
    except ValueError:
        raise _unauthorized() from None

    if resolved_status is not AccountStatus.ACTIVE:
        raise _unauthorized()

    return CurrentUser(
        id=stored_id,
        full_name=full_name,
        role=resolved_role,
        account_status=resolved_status,
    )


def get_optional_user(
    request: Request,
    session: Session = Depends(require_database_session),
) -> CurrentUser | None:
    """Resolve the authenticated user, or None when there is no valid session.

    Used by endpoints that behave differently for signed-in visitors but do
    not require a session. It never raises for an invalid cookie, because an
    anonymous visitor is a valid outcome here rather than an error.
    """
    try:
        return get_current_user(request, session)
    except HTTPException as exc:
        if exc.status_code == status.HTTP_401_UNAUTHORIZED:
            return None
        raise


def session_cookie_settings() -> dict[str, object]:
    """Cookie attributes for the session cookie.

    `httponly` keeps the token out of JavaScript, so an XSS bug cannot
    exfiltrate it. `secure` is enabled outside development, where the origin
    is plain HTTP and a Secure cookie would not be stored at all.
    `samesite="lax"` is required for the same reason as the state cookie: the
    browser returns from Google as a cross-site top-level navigation.
    """
    return {
        "key": SESSION_COOKIE_NAME,
        "httponly": True,
        "secure": settings.app_env == "production",
        "samesite": "lax",
        "path": "/",
        "max_age": settings.session_ttl_seconds,
    }


def clear_session_cookie(response: Response) -> None:
    """Delete the session cookie.

    Same attributes as when it was set, because a browser only replaces a
    cookie when the attributes match.
    """
    attributes = session_cookie_settings()
    response.delete_cookie(
        key=str(attributes["key"]),
        path=str(attributes["path"]),
        httponly=bool(attributes["httponly"]),
        secure=bool(attributes["secure"]),
        samesite=str(attributes["samesite"]),
    )
