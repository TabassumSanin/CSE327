"""Unit tests for the custom Google OAuth client.

No network. Every test that touches Google's endpoints uses an httpx
transport stub, so no request leaves the process and no Google Cloud project,
OAuth client, or credential is involved.
"""

from __future__ import annotations

import time
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest

from app.auth.google import (
    AUTHORIZATION_ENDPOINT,
    CLOCK_SKEW_SECONDS,
    TOKEN_ENDPOINT,
    TOKENINFO_ENDPOINT,
    VALID_ISSUERS,
    GoogleOAuthError,
    GoogleOAuthNotConfigured,
    build_authorization_url,
    code_challenge_for,
    exchange_code_for_tokens,
    generate_code_verifier,
    generate_state,
    states_match,
    verify_id_token,
)

CLIENT_ID = "test-client-id.apps.googleusercontent.com"
CLIENT_SECRET = "test-client-secret"
REDIRECT_URI = "http://localhost:8000/auth/google/callback"


def _stub_transport(handler) -> httpx.MockTransport:
    return httpx.MockTransport(handler)


def _client(handler) -> httpx.Client:
    return httpx.Client(transport=_stub_transport(handler))


def _tokeninfo_response(claims: dict, status_code: int = 200) -> httpx.Response:
    return httpx.Response(status_code, json=claims)


def _valid_claims(**overrides) -> dict:
    claims = {
        "aud": CLIENT_ID,
        "iss": "https://accounts.google.com",
        "exp": str(int(time.time()) + 3600),
        "sub": "1234567890",
        "email": "person@example.com",
        "email_verified": "true",
        "name": "A Person",
        "picture": "https://example.com/a.png",
    }
    claims.update(overrides)
    return claims


# ------------------------------------------------------------- randomness
def test_generated_states_are_unique():
    values = {generate_state() for _ in range(200)}

    assert len(values) == 200


def test_generated_verifiers_are_unique():
    values = {generate_code_verifier() for _ in range(200)}

    assert len(values) == 200


def test_generated_state_is_url_safe_and_long():
    state = generate_state()

    assert len(state) >= 43
    assert all(char.isalnum() or char in "-_" for char in state)


def test_code_verifier_meets_the_rfc7636_minimum_length():
    assert len(generate_code_verifier()) >= 43


# -------------------------------------------------------------------- PKCE
def test_challenge_is_the_base64url_sha256_of_the_verifier():
    import base64
    import hashlib

    verifier = generate_code_verifier()
    expected = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
        .rstrip(b"=")
        .decode()
    )

    assert code_challenge_for(verifier) == expected


def test_challenge_has_no_padding():
    assert "=" not in code_challenge_for(generate_code_verifier())


def test_challenge_is_deterministic():
    verifier = generate_code_verifier()

    assert code_challenge_for(verifier) == code_challenge_for(verifier)


def test_different_verifiers_give_different_challenges():
    assert code_challenge_for("verifier-a") != code_challenge_for("verifier-b")


# -------------------------------------------------------------------- state
def test_matching_states_compare_equal():
    assert states_match("abc", "abc") is True


@pytest.mark.parametrize("received", [None, "", "abd", "ab", "abcd", "ABC"])
def test_mismatched_states_do_not_match(received):
    assert states_match("abc", received) is False


def test_state_comparison_is_not_prefix_based():
    assert states_match("abcdef", "abc") is False


# ------------------------------------------------------- authorization URL
def test_authorization_url_targets_google():
    url = build_authorization_url(
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
        state="state-value",
        code_challenge="challenge-value",
    )

    assert url.startswith(AUTHORIZATION_ENDPOINT + "?")


def test_authorization_url_carries_every_required_parameter():
    url = build_authorization_url(
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
        state="state-value",
        code_challenge="challenge-value",
    )
    params = parse_qs(urlsplit(url).query)

    assert params["client_id"] == [CLIENT_ID]
    assert params["redirect_uri"] == [REDIRECT_URI]
    assert params["response_type"] == ["code"]
    assert params["state"] == ["state-value"]
    assert params["code_challenge"] == ["challenge-value"]
    assert params["code_challenge_method"] == ["S256"]
    assert params["scope"] == ["openid email profile"]
    assert params["prompt"] == ["select_account"]


def test_authorization_url_never_carries_the_client_secret():
    url = build_authorization_url(
        client_id=CLIENT_ID,
        redirect_uri=REDIRECT_URI,
        state="state-value",
        code_challenge="challenge-value",
    )

    assert "secret" not in url.lower()


@pytest.mark.parametrize(
    ("client_id", "redirect_uri"),
    [("", REDIRECT_URI), (CLIENT_ID, ""), ("", "")],
)
def test_authorization_url_requires_client_id_and_redirect_uri(
    client_id, redirect_uri
):
    with pytest.raises(GoogleOAuthNotConfigured):
        build_authorization_url(
            client_id=client_id,
            redirect_uri=redirect_uri,
            state="state-value",
            code_challenge="challenge-value",
        )


# ---------------------------------------------------------- token exchange
def test_token_exchange_posts_the_code_and_verifier():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["body"] = request.content.decode()
        return httpx.Response(200, json={"id_token": "header.payload.signature"})

    with _client(handler) as client:
        result = exchange_code_for_tokens(
            code="auth-code",
            code_verifier="pkce-verifier",
            client_id=CLIENT_ID,
            client_secret=CLIENT_SECRET,
            redirect_uri=REDIRECT_URI,
            http_client=client,
        )

    assert result == {"id_token": "header.payload.signature"}
    assert seen["url"] == TOKEN_ENDPOINT
    body = parse_qs(seen["body"])
    assert body["code"] == ["auth-code"]
    assert body["code_verifier"] == ["pkce-verifier"]
    assert body["grant_type"] == ["authorization_code"]
    assert body["redirect_uri"] == [REDIRECT_URI]
    assert body["client_id"] == [CLIENT_ID]
    assert body["client_secret"] == [CLIENT_SECRET]


def test_token_exchange_rejects_an_empty_code():
    with pytest.raises(GoogleOAuthError, match="authorization code is empty"):
        exchange_code_for_tokens(
            code="",
            code_verifier="pkce-verifier",
            client_id=CLIENT_ID,
            client_secret=CLIENT_SECRET,
            redirect_uri=REDIRECT_URI,
        )


def test_token_exchange_surfaces_a_google_error():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(400, json={"error": "invalid_grant"})

    with _client(handler) as client, pytest.raises(
        GoogleOAuthError, match="invalid_grant"
    ):
        exchange_code_for_tokens(
            code="auth-code",
            code_verifier="pkce-verifier",
            client_id=CLIENT_ID,
            client_secret=CLIENT_SECRET,
            redirect_uri=REDIRECT_URI,
            http_client=client,
        )


def test_token_exchange_requires_an_id_token():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"access_token": "a"})

    with _client(handler) as client, pytest.raises(
        GoogleOAuthError, match="no id_token"
    ):
        exchange_code_for_tokens(
            code="auth-code",
            code_verifier="pkce-verifier",
            client_id=CLIENT_ID,
            client_secret=CLIENT_SECRET,
            redirect_uri=REDIRECT_URI,
            http_client=client,
        )


def test_token_exchange_reports_an_unreachable_google():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("no route to host", request=request)

    with _client(handler) as client, pytest.raises(
        GoogleOAuthError, match="could not reach Google"
    ):
        exchange_code_for_tokens(
            code="auth-code",
            code_verifier="pkce-verifier",
            client_id=CLIENT_ID,
            client_secret=CLIENT_SECRET,
            redirect_uri=REDIRECT_URI,
            http_client=client,
        )


# ------------------------------------------------------------ ID token verify
def _verify(claims: dict, *, status_code: int = 200, client_id: str = CLIENT_ID):
    def handler(request: httpx.Request) -> httpx.Response:
        return _tokeninfo_response(claims, status_code)

    with _client(handler) as client:
        return verify_id_token(
            id_token="header.payload.signature",
            client_id=client_id,
            http_client=client,
        )


def test_valid_token_returns_the_identity():
    identity = _verify(_valid_claims())

    assert identity.sub == "1234567890"
    assert identity.email == "person@example.com"
    assert identity.email_verified is True
    assert identity.name == "A Person"
    assert identity.picture == "https://example.com/a.png"


def test_verification_calls_googles_tokeninfo_endpoint():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        return _tokeninfo_response(_valid_claims())

    with _client(handler) as client:
        verify_id_token(
            id_token="header.payload.signature",
            client_id=CLIENT_ID,
            http_client=client,
        )

    assert seen["url"].startswith(TOKENINFO_ENDPOINT)


def test_token_for_a_different_client_is_rejected():
    """The confused-deputy case: a token minted for another OAuth client."""
    with pytest.raises(GoogleOAuthError, match="audience does not match"):
        _verify(_valid_claims(aud="someone-else.apps.googleusercontent.com"))


def test_missing_audience_is_rejected():
    claims = _valid_claims()
    del claims["aud"]

    with pytest.raises(GoogleOAuthError, match="audience does not match"):
        _verify(claims)


@pytest.mark.parametrize("issuer", sorted(VALID_ISSUERS))
def test_both_documented_google_issuers_are_accepted(issuer):
    assert _verify(_valid_claims(iss=issuer)).sub == "1234567890"


@pytest.mark.parametrize(
    "issuer",
    [
        "https://accounts.google.com.evil.example",
        "https://evil.example/accounts.google.com",
        "accounts.google.com.evil.example",
        "https://login.microsoftonline.com",
        "",
        None,
    ],
)
def test_a_non_google_issuer_is_rejected(issuer):
    with pytest.raises(GoogleOAuthError, match="issuer is not Google"):
        _verify(_valid_claims(iss=issuer))


def test_expired_token_is_rejected():
    expired = int(time.time()) - CLOCK_SKEW_SECONDS - 10

    with pytest.raises(GoogleOAuthError, match="has expired"):
        _verify(_valid_claims(exp=str(expired)))


def test_token_inside_the_skew_window_is_accepted():
    almost = int(time.time()) - CLOCK_SKEW_SECONDS + 5

    assert _verify(_valid_claims(exp=str(almost))).sub == "1234567890"


@pytest.mark.parametrize("exp", [None, "not-a-number", "", [], {}])
def test_unusable_expiry_is_rejected(exp):
    with pytest.raises(GoogleOAuthError, match="no usable exp"):
        _verify(_valid_claims(exp=exp))


def test_integer_expiry_is_accepted():
    """tokeninfo can return exp as a number rather than a string."""
    assert _verify(_valid_claims(exp=int(time.time()) + 3600)).sub == "1234567890"


@pytest.mark.parametrize("sub", [None, "", 123, [], {}])
def test_unusable_subject_is_rejected(sub):
    with pytest.raises(GoogleOAuthError, match="no usable sub"):
        _verify(_valid_claims(sub=sub))


@pytest.mark.parametrize("email", [None, "", 42, [], {}])
def test_unusable_email_is_rejected(email):
    with pytest.raises(GoogleOAuthError, match="no usable email"):
        _verify(_valid_claims(email=email))


@pytest.mark.parametrize("value", ["false", "False", "", "0", "no", None])
def test_unverified_email_is_rejected(value):
    with pytest.raises(GoogleOAuthError, match="email is not verified"):
        _verify(_valid_claims(email_verified=value))


def test_tokeninfo_rejection_is_surfaced():
    with pytest.raises(GoogleOAuthError, match="rejected the id_token"):
        _verify({"error": "invalid_token"}, status_code=400)


def test_verification_reports_an_unreachable_google():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("no route to host", request=request)

    with _client(handler) as client, pytest.raises(
        GoogleOAuthError, match="could not reach Google"
    ):
        verify_id_token(
            id_token="header.payload.signature",
            client_id=CLIENT_ID,
            http_client=client,
        )


def test_empty_id_token_is_rejected():
    with pytest.raises(GoogleOAuthError, match="id_token is empty"):
        verify_id_token(id_token="", client_id=CLIENT_ID)


def test_verification_requires_a_client_id():
    with pytest.raises(GoogleOAuthNotConfigured, match="client_id is required"):
        verify_id_token(id_token="header.payload.signature", client_id="")


def test_optional_claims_may_be_absent():
    claims = _valid_claims()
    del claims["name"]
    del claims["picture"]

    identity = _verify(claims)

    assert identity.name is None
    assert identity.picture is None
    assert identity.email == "person@example.com"


def test_error_messages_never_contain_the_id_token():
    claims = _valid_claims(aud="other-client")

    with pytest.raises(GoogleOAuthError) as excinfo:
        _verify(claims)

    assert "header.payload.signature" not in str(excinfo.value)
