"""Unit tests for the Google OAuth HTTP endpoints.

No network, no database, no browser. Google's two endpoints are replaced by
monkeypatched functions, and the database dependency is overridden with a
stub session, so no request leaves the process and no driver is loaded.
"""

from __future__ import annotations

import uuid
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.auth import dependencies
from app.auth import router as auth_router
from app.auth.accounts import (
    AccountNotActive,
    AccountResolutionError,
    NoAccountForIdentity,
    ResolvedUser,
)
from app.auth.google import GoogleIdentity, GoogleOAuthError
from app.auth.session import verify_session_token
from app.auth.state import STATE_COOKIE_NAME, create_state_cookie_value
from app.config import settings
from app.main import app
from app.models.enums import AccountStatus, UserRole

CLIENT_ID = "test-client-id.apps.googleusercontent.com"
CLIENT_SECRET = "test-client-secret"
SESSION_SECRET = "s" * 32
FRONTEND = "http://localhost:3000"
REDIRECT_URI = "http://localhost:8000/auth/google/callback"

USER_ID = uuid.UUID("0f8b6f1c-6f6f-4a3a-9d2e-2f0c1b7a5e11")
IDENTITY = GoogleIdentity(
    sub="google-sub-123",
    email="person@example.com",
    email_verified=True,
    name="A Person",
    picture=None,
)
RESOLVED = ResolvedUser(
    id=USER_ID,
    full_name="A Person",
    role=UserRole.DONOR,
    account_status=AccountStatus.ACTIVE,
)


class _Result:
    """A canned result for the single query `get_current_user` runs."""

    def __init__(self, row):
        self._row = row

    def one_or_none(self):
        return self._row


class _StubSession:
    """Enough session surface for the callback and for /auth/me.

    `user_row` is the row `get_current_user` reads back from the database, so
    a test can prove that role and account status come from the database
    rather than from the session token. `None` means the user row is gone.
    """

    def __init__(self, user_row=("unused",)):
        self.commits = 0
        self.rollbacks = 0
        self.user_row = user_row
        self.queries = 0

    def execute(self, statement, parameters=None):
        self.queries += 1
        return _Result(self.user_row)

    def commit(self):
        self.commits += 1

    def rollback(self):
        self.rollbacks += 1


@pytest.fixture
def configured(monkeypatch):
    """Point settings at test values and restore them afterwards."""
    monkeypatch.setattr(settings, "google_client_id", CLIENT_ID)
    monkeypatch.setattr(settings, "google_client_secret", SecretStr(CLIENT_SECRET))
    monkeypatch.setattr(settings, "session_secret", SecretStr(SESSION_SECRET))
    monkeypatch.setattr(settings, "google_redirect_uri", REDIRECT_URI)
    monkeypatch.setattr(settings, "frontend_origin", FRONTEND)
    monkeypatch.setattr(settings, "app_env", "development")
    return settings


@pytest.fixture
def stub_session():
    """Override the database dependency with a stub."""
    session = _StubSession()
    app.dependency_overrides[dependencies.require_database_session] = lambda: session
    try:
        yield session
    finally:
        app.dependency_overrides.clear()


def _sign_in(
    client, *, user_id=USER_ID, ttl=3600, issued_at=None, secret=SESSION_SECRET
):
    """Put a valid session cookie on the test client."""
    from app.auth.session import create_session_token

    token = create_session_token(
        user_id=str(user_id),
        secret=secret,
        ttl_seconds=ttl,
        issued_at=issued_at,
    )
    client.cookies.set(dependencies.SESSION_COOKIE_NAME, token)
    return token


def _active_row(role="donor", status="active"):
    return (USER_ID, "A Person", role, status)


@pytest.fixture
def client():
    return TestClient(app, follow_redirects=False)


@pytest.fixture
def happy_google(monkeypatch):
    """Replace both Google calls with deterministic stubs."""

    def fake_exchange(**kwargs):
        return {"id_token": "header.payload.signature"}

    def fake_verify(**kwargs):
        return IDENTITY

    monkeypatch.setattr(auth_router, "exchange_code_for_tokens", fake_exchange)
    monkeypatch.setattr(auth_router, "verify_id_token", fake_verify)


def _start_flow(client) -> tuple[str, str]:
    """Run /auth/google/start and return (state, state_cookie_value)."""
    response = client.get("/auth/google/start")
    assert response.status_code == 307

    params = parse_qs(urlsplit(response.headers["location"]).query)
    state = params["state"][0]

    cookie_value = None
    for header in response.headers.get_list("set-cookie"):
        if header.startswith(f"{STATE_COOKIE_NAME}="):
            cookie_value = header.split("=", 1)[1].split(";", 1)[0]

    assert cookie_value is not None
    return state, cookie_value


def _callback(client, *, code="auth-code", state="state", cookie=None, error=None):
    url = "/auth/google/callback"
    query = []
    if code is not None:
        query.append(f"code={code}")
    if state is not None:
        query.append(f"state={state}")
    if error is not None:
        query.append(f"error={error}")
    if query:
        url += "?" + "&".join(query)

    if cookie is not None:
        client.cookies.set(STATE_COOKIE_NAME, cookie)
    return client.get(url)


# ------------------------------------------------------------ not configured
def test_start_refuses_when_unconfigured(client):
    response = client.get("/auth/google/start")

    assert response.status_code == 503
    assert "not configured" in response.json()["detail"]


def test_callback_refuses_when_unconfigured(client):
    response = _callback(client)

    assert response.status_code == 503


def test_start_refuses_without_a_session_secret(client, monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", CLIENT_ID)
    monkeypatch.setattr(settings, "google_client_secret", SecretStr(CLIENT_SECRET))
    monkeypatch.setattr(settings, "session_secret", None)

    assert client.get("/auth/google/start").status_code == 503


def test_start_refuses_without_a_client_secret(client, monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", CLIENT_ID)
    monkeypatch.setattr(settings, "google_client_secret", None)
    monkeypatch.setattr(settings, "session_secret", SecretStr(SESSION_SECRET))

    assert client.get("/auth/google/start").status_code == 503


def test_start_refuses_without_a_client_id(client, monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", None)
    monkeypatch.setattr(settings, "google_client_secret", SecretStr(CLIENT_SECRET))
    monkeypatch.setattr(settings, "session_secret", SecretStr(SESSION_SECRET))

    assert client.get("/auth/google/start").status_code == 503


# ------------------------------------------------------------------- /start
def test_start_redirects_to_google(configured, client):
    response = client.get("/auth/google/start")

    assert response.status_code == 307
    assert response.headers["location"].startswith(
        "https://accounts.google.com/o/oauth2/v2/auth?"
    )


def test_start_sends_the_configured_redirect_uri(configured, client):
    response = client.get("/auth/google/start")

    params = parse_qs(urlsplit(response.headers["location"]).query)
    assert params["redirect_uri"] == [REDIRECT_URI]


def test_start_uses_pkce_s256(configured, client):
    response = client.get("/auth/google/start")

    params = parse_qs(urlsplit(response.headers["location"]).query)
    assert params["code_challenge_method"] == ["S256"]
    assert len(params["code_challenge"][0]) >= 43


def test_start_sets_an_httponly_samesite_lax_state_cookie(configured, client):
    response = client.get("/auth/google/start")

    header = next(
        h
        for h in response.headers.get_list("set-cookie")
        if h.startswith(f"{STATE_COOKIE_NAME}=")
    )
    lowered = header.lower()
    assert "httponly" in lowered
    assert "samesite=lax" in lowered
    assert "path=/" in lowered


def test_start_state_cookie_is_not_secure_in_development(configured, client):
    """A Secure cookie would not be stored over plain HTTP on localhost."""
    response = client.get("/auth/google/start")

    header = next(
        h
        for h in response.headers.get_list("set-cookie")
        if h.startswith(f"{STATE_COOKIE_NAME}=")
    )
    assert "secure" not in header.lower()


def test_start_state_cookie_is_secure_in_production(configured, monkeypatch, client):
    monkeypatch.setattr(settings, "app_env", "production")

    response = client.get("/auth/google/start")

    header = next(
        h
        for h in response.headers.get_list("set-cookie")
        if h.startswith(f"{STATE_COOKIE_NAME}=")
    )
    assert "secure" in header.lower()


def _start_state(client) -> str:
    """The `state` parameter of a fresh authorization redirect."""
    location = client.get("/auth/google/start").headers["location"]
    return parse_qs(urlsplit(location).query)["state"][0]


def test_start_generates_a_fresh_state_each_time(configured, client):
    assert _start_state(client) != _start_state(client)


def test_start_never_leaks_the_client_secret(configured, client):
    response = client.get("/auth/google/start")

    assert CLIENT_SECRET not in response.headers["location"]
    assert CLIENT_SECRET not in response.text


# ---------------------------------------------------------------- /callback
def test_callback_success_issues_a_session(
    configured, stub_session, happy_google, client, monkeypatch
):
    monkeypatch.setattr(auth_router, "resolve_user_for_identity", lambda s, i: RESOLVED)
    monkeypatch.setattr(auth_router, "record_sign_in", lambda s, u: None)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    assert response.status_code == 303
    assert response.headers["location"] == f"{FRONTEND}/"
    assert stub_session.commits == 1


def test_callback_success_sets_a_verifiable_session_cookie(
    configured, stub_session, happy_google, client, monkeypatch
):
    monkeypatch.setattr(auth_router, "resolve_user_for_identity", lambda s, i: RESOLVED)
    monkeypatch.setattr(auth_router, "record_sign_in", lambda s, u: None)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    header = next(
        h
        for h in response.headers.get_list("set-cookie")
        if h.startswith(f"{dependencies.SESSION_COOKIE_NAME}=")
    )
    token = header.split("=", 1)[1].split(";", 1)[0]
    claims = verify_session_token(token, secret=SESSION_SECRET)

    assert claims.user_id == str(USER_ID)


def test_callback_session_cookie_is_httponly(
    configured, stub_session, happy_google, client, monkeypatch
):
    monkeypatch.setattr(auth_router, "resolve_user_for_identity", lambda s, i: RESOLVED)
    monkeypatch.setattr(auth_router, "record_sign_in", lambda s, u: None)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    header = next(
        h
        for h in response.headers.get_list("set-cookie")
        if h.startswith(f"{dependencies.SESSION_COOKIE_NAME}=")
    )
    assert "httponly" in header.lower()


def test_callback_clears_the_state_cookie_on_success(
    configured, stub_session, happy_google, client, monkeypatch
):
    monkeypatch.setattr(auth_router, "resolve_user_for_identity", lambda s, i: RESOLVED)
    monkeypatch.setattr(auth_router, "record_sign_in", lambda s, u: None)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    cleared = [
        h
        for h in response.headers.get_list("set-cookie")
        if h.startswith(f"{STATE_COOKIE_NAME}=")
    ]
    assert cleared
    assert 'sfe_oauth_state=""' in cleared[0] or "Max-Age=0" in cleared[0]


def test_callback_no_account_is_named_explicitly(
    configured, stub_session, happy_google, client, monkeypatch
):
    def raise_no_account(session, identity):
        raise NoAccountForIdentity("no row")

    monkeypatch.setattr(auth_router, "resolve_user_for_identity", raise_no_account)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    assert response.status_code == 303
    assert response.headers["location"] == f"{FRONTEND}/login?error=no_account"
    assert stub_session.rollbacks == 1
    assert stub_session.commits == 0


def test_callback_inactive_account_is_indistinguishable_from_failure(
    configured, stub_session, happy_google, client, monkeypatch
):
    def raise_inactive(session, identity):
        raise AccountNotActive("suspended")

    monkeypatch.setattr(auth_router, "resolve_user_for_identity", raise_inactive)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    assert response.headers["location"] == f"{FRONTEND}/login?error=sign_in_failed"


def test_callback_integrity_error_is_indistinguishable_from_failure(
    configured, stub_session, happy_google, client, monkeypatch
):
    def raise_integrity(session, identity):
        raise AccountResolutionError("bad data")

    monkeypatch.setattr(auth_router, "resolve_user_for_identity", raise_integrity)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    assert response.headers["location"] == f"{FRONTEND}/login?error=sign_in_failed"


def test_callback_rolls_back_when_the_sign_in_stamp_fails(
    configured, stub_session, happy_google, client, monkeypatch
):
    monkeypatch.setattr(auth_router, "resolve_user_for_identity", lambda s, i: RESOLVED)

    def raise_stamp(session, user_id):
        raise AccountResolutionError("could not record")

    monkeypatch.setattr(auth_router, "record_sign_in", raise_stamp)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    assert response.headers["location"] == f"{FRONTEND}/login?error=sign_in_failed"
    assert stub_session.rollbacks == 1
    assert stub_session.commits == 0


def test_callback_exposes_exactly_two_error_slugs():
    """Every failure must collapse to one of two documented slugs.

    A third slug would be a new way to tell an attacker which check failed.
    """
    assert auth_router._ERROR_NO_ACCOUNT == "no_account"
    assert auth_router._ERROR_FAILED == "sign_in_failed"


# ------------------------------------------------------- callback rejections
def test_callback_rejects_a_google_error(configured, stub_session, client):
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie, error="access_denied")

    assert response.headers["location"] == f"{FRONTEND}/login?error=sign_in_failed"


@pytest.mark.parametrize(
    ("code", "state"),
    [(None, "s"), ("c", None), (None, None), ("", "s"), ("c", "")],
)
def test_callback_rejects_a_missing_code_or_state(
    configured, stub_session, client, code, state
):
    response = _callback(client, code=code, state=state)

    assert response.headers["location"] == f"{FRONTEND}/login?error=sign_in_failed"


def test_callback_rejects_a_missing_state_cookie(configured, stub_session, client):
    response = _callback(client, state="some-state", cookie=None)

    assert response.headers["location"] == f"{FRONTEND}/login?error=sign_in_failed"


def test_callback_rejects_a_forged_state_cookie(configured, stub_session, client):
    forged = create_state_cookie_value(
        state="attacker-state",
        code_verifier="attacker-verifier",
        secret="a" * 32,
    )

    response = _callback(client, state="attacker-state", cookie=forged)

    assert response.headers["location"] == f"{FRONTEND}/login?error=sign_in_failed"


def test_callback_rejects_a_mismatched_state(
    configured, stub_session, happy_google, client, monkeypatch
):
    monkeypatch.setattr(auth_router, "resolve_user_for_identity", lambda s, i: RESOLVED)
    _, cookie = _start_flow(client)

    response = _callback(client, state="a-different-state", cookie=cookie)

    assert response.headers["location"] == f"{FRONTEND}/login?error=sign_in_failed"
    assert stub_session.commits == 0


def test_callback_rejects_a_failed_token_exchange(
    configured, stub_session, client, monkeypatch
):
    def raise_exchange(**kwargs):
        raise GoogleOAuthError("invalid_grant")

    monkeypatch.setattr(auth_router, "exchange_code_for_tokens", raise_exchange)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    assert response.headers["location"] == f"{FRONTEND}/login?error=sign_in_failed"


def test_callback_rejects_a_rejected_id_token(
    configured, stub_session, client, monkeypatch
):
    monkeypatch.setattr(
        auth_router,
        "exchange_code_for_tokens",
        lambda **kwargs: {"id_token": "header.payload.signature"},
    )

    def raise_verify(**kwargs):
        raise GoogleOAuthError("audience does not match")

    monkeypatch.setattr(auth_router, "verify_id_token", raise_verify)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    assert response.headers["location"] == f"{FRONTEND}/login?error=sign_in_failed"


def test_callback_failure_never_leaks_google_error_text(
    configured, stub_session, client, monkeypatch
):
    def raise_exchange(**kwargs):
        raise GoogleOAuthError("invalid_grant for client test-client-id")

    monkeypatch.setattr(auth_router, "exchange_code_for_tokens", raise_exchange)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    assert "invalid_grant" not in response.headers["location"]
    assert "invalid_grant" not in response.text


def test_callback_failure_never_issues_a_session_cookie(
    configured, stub_session, client, monkeypatch
):
    def raise_exchange(**kwargs):
        raise GoogleOAuthError("boom")

    monkeypatch.setattr(auth_router, "exchange_code_for_tokens", raise_exchange)
    state, cookie = _start_flow(client)

    response = _callback(client, state=state, cookie=cookie)

    session_headers = [
        h
        for h in response.headers.get_list("set-cookie")
        if h.startswith(f"{dependencies.SESSION_COOKIE_NAME}=")
    ]
    assert session_headers == []


def test_state_cookie_is_cleared_on_every_callback_path(
    configured, stub_session, happy_google, client, monkeypatch
):
    """No callback path may leave a usable state cookie behind.

    The cookie carries a PKCE verifier, so a leftover one is a credential an
    abandoned or replayed attempt could reuse. Every response that consumes
    or rejects the state must clear it, not only the successful one.
    """
    monkeypatch.setattr(auth_router, "resolve_user_for_identity", lambda s, i: RESOLVED)
    monkeypatch.setattr(auth_router, "record_sign_in", lambda s, u: None)

    def assert_cleared(response):
        cleared = [
            h
            for h in response.headers.get_list("set-cookie")
            if h.startswith(f"{STATE_COOKIE_NAME}=")
        ]
        assert cleared, "callback did not clear the state cookie"
        assert 'sfe_oauth_state=""' in cleared[0] or "Max-Age=0" in cleared[0]

    # Success.
    state, cookie = _start_flow(client)
    assert_cleared(_callback(client, state=state, cookie=cookie))

    # Mismatched state.
    _, cookie = _start_flow(client)
    assert_cleared(_callback(client, state="wrong", cookie=cookie))

    # Missing code.
    _, cookie = _start_flow(client)
    assert_cleared(_callback(client, code=None, state="s", cookie=cookie))

    # Google reported a refusal.
    _, cookie = _start_flow(client)
    assert_cleared(_callback(client, state="s", cookie=cookie, error="access_denied"))

    # Forged cookie.
    forged = create_state_cookie_value(
        state="attacker", code_verifier="attacker", secret="a" * 32
    )
    assert_cleared(_callback(client, state="attacker", cookie=forged))


# ------------------------------------------------------------------ /logout
def test_logout_redirects_to_login(configured, client):
    response = client.post("/auth/logout")

    assert response.status_code == 303
    assert response.headers["location"] == f"{FRONTEND}/login"


def test_logout_clears_the_session_cookie(configured, client):
    response = client.post("/auth/logout")

    header = next(
        (
            h
            for h in response.headers.get_list("set-cookie")
            if h.startswith(f"{dependencies.SESSION_COOKIE_NAME}=")
        ),
        None,
    )
    assert header is not None
    assert 'sfe_session=""' in header or "Max-Age=0" in header


def test_logout_needs_no_database(configured, client):
    """Logout works even when DATABASE_URL is absent."""
    assert client.post("/auth/logout").status_code == 303


# ---------------------------------------------------------------------- /me
def test_me_is_503_without_a_database(client):
    response = client.get("/auth/me")

    assert response.status_code == 503
    assert "no database" in response.json()["detail"]


def test_me_is_401_without_a_cookie(client, stub_session):
    response = client.get("/auth/me")

    assert response.status_code == 401
    assert response.json()["detail"] == "Not authenticated"


def test_me_is_401_with_a_forged_cookie(client, stub_session):
    client.cookies.set(dependencies.SESSION_COOKIE_NAME, "not.a.token")

    assert client.get("/auth/me").status_code == 401


def test_me_is_401_with_a_token_signed_by_another_secret(client, stub_session):
    _sign_in(client, secret="z" * 32)

    assert client.get("/auth/me").status_code == 401


def test_me_returns_the_user_from_the_database(configured, stub_session, client):
    stub_session.user_row = _active_row()
    _sign_in(client)

    response = client.get("/auth/me")

    assert response.status_code == 200
    assert response.json() == {
        "id": str(USER_ID),
        "full_name": "A Person",
        "role": "donor",
        "account_status": "active",
    }


def test_me_reads_the_role_from_the_database_not_the_token(
    configured, stub_session, client
):
    """The token carries no role, so a role change is visible immediately."""
    stub_session.user_row = _active_row(role="admin")
    _sign_in(client)

    assert client.get("/auth/me").json()["role"] == "admin"


def test_me_reads_the_database_on_every_request(configured, stub_session, client):
    stub_session.user_row = _active_row()
    _sign_in(client)

    client.get("/auth/me")
    stub_session.user_row = _active_row(role="recipient")
    second = client.get("/auth/me")

    assert second.json()["role"] == "recipient"
    assert stub_session.queries == 2


@pytest.mark.parametrize("status", ["suspended", "deactivated"])
def test_me_is_401_for_an_inactive_account(
    configured, stub_session, client, status
):
    """A valid signature for a suspended account must not authenticate."""
    stub_session.user_row = _active_row(status=status)
    _sign_in(client)

    assert client.get("/auth/me").status_code == 401


def test_me_is_401_for_an_unknown_status(configured, stub_session, client):
    stub_session.user_row = _active_row(status="pending")
    _sign_in(client)

    assert client.get("/auth/me").status_code == 401


def test_me_is_401_for_an_unknown_role(configured, stub_session, client):
    stub_session.user_row = _active_row(role="superuser")
    _sign_in(client)

    assert client.get("/auth/me").status_code == 401


def test_me_is_401_when_the_user_row_is_gone(configured, stub_session, client):
    stub_session.user_row = None
    _sign_in(client)

    assert client.get("/auth/me").status_code == 401


def test_me_is_401_for_a_non_uuid_subject(configured, stub_session, client):
    _sign_in(client, user_id="not-a-uuid")

    assert client.get("/auth/me").status_code == 401


def test_me_is_401_for_an_expired_token(configured, stub_session, client):
    _sign_in(client, ttl=1, issued_at=1_600_000_000)

    assert client.get("/auth/me").status_code == 401


def test_me_never_returns_an_email(configured, stub_session, client):
    """U11: the login email lives only in auth.users."""
    stub_session.user_row = _active_row()
    _sign_in(client)

    assert "email" not in client.get("/auth/me").json()


def test_me_is_401_without_a_configured_session_secret(
    stub_session, client, monkeypatch
):
    monkeypatch.setattr(settings, "session_secret", None)
    _sign_in(client)

    assert client.get("/auth/me").status_code == 401
