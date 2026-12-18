"""Custom Google OAuth 2.0 / OpenID Connect client.

NOTHING IN THIS MODULE HAS BEEN RUN AGAINST GOOGLE. It is written to the
published Google OAuth 2.0 and OpenID Connect specification, and every
network path is exercised only by unit tests that stub the HTTP transport.
No Google Cloud project, OAuth client, consent screen, or redirect URI has
been created or configured.

Why a hand-rolled client instead of Supabase Auth
--------------------------------------------------
The project owner chose custom Google OAuth over Supabase Auth. That choice
has a consequence the approved database design has to absorb: U11 stores the
login email *only* in the authentication service and gives `public.users` no
email column, so with Supabase Auth removed, the local `auth.users` table
becomes the identity store the sign-in path writes to. The migration
`20261217000001_initial_schema.sql` already creates that table as a minimal
identity stub (`id`, `email`, `email_confirmed_at`, `last_sign_in_at`,
`created_at`). See `docs/database/DATABASE_DESIGN_DECISIONS.md` §12.

Why ID-token validation goes through Google's tokeninfo endpoint
----------------------------------------------------------------
A production implementation verifies the ID token's RS256 signature locally
against Google's published JWKS. That needs a JWT and a crypto library, and
neither `PyJWT` nor `cryptography` is installed in `.venv`, and no installs
were authorised for this work. The tokeninfo endpoint is Google's own
documented verification service, so it is the correct choice under a
no-install constraint — not a shortcut around a hard problem. It is,
however, a network dependency on every sign-in and it does not give you
local signature checking. See the "Required installs" note in
`backend/README.md` for the library that removes the dependency.

Security properties this module is responsible for
--------------------------------------------------
* The authorization URL always carries a fresh CSPRNG `state` and a PKCE
  `code_challenge` (S256). Google requires PKCE for the authorization-code
  flow; the verifier is held server-side and never leaves the backend.
* `state` is compared with `hmac.compare_digest`, never with `==`.
* The ID token's `aud` must equal the configured client id, `iss` must be
  one of Google's two documented issuers, `exp` must be in the future, and
  `email_verified` must be true. A token failing any of these is rejected.
* The access token is never logged, returned to the frontend, or stored.
* Google error responses are mapped to a generic message so an attacker
  cannot probe the OAuth client through its error text.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlencode

import httpx

AUTHORIZATION_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
TOKENINFO_ENDPOINT = "https://oauth2.googleapis.com/tokeninfo"
USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo"
JWKS_URI = "https://www.googleapis.com/oauth2/v3/certs"

# Google's two documented ID-token issuers (OpenID Connect Core §3.1.3.7).
VALID_ISSUERS = frozenset(
    {
        "https://accounts.google.com",
        "accounts.google.com",
    }
)

# Google's documented clock skew allowance for token validation.
CLOCK_SKEW_SECONDS = 60

# Short-lived single-use credentials for the authorization-code exchange.
STATE_BYTES = 32
CODE_VERIFIER_BYTES = 32

DEFAULT_SCOPE = "openid email profile"
HTTP_TIMEOUT_SECONDS = 10.0


class GoogleOAuthError(Exception):
    """A Google sign-in step failed. The message is safe to log, not to show.

    Callers must not surface ``str(exc)`` to a browser: it can name
    endpoints, client ids, and token shapes. Show a generic message instead.
    """


class GoogleOAuthNotConfigured(GoogleOAuthError):
    """Google OAuth settings are absent, so no flow can be started."""


@dataclass(frozen=True)
class GoogleIdentity:
    """The verified subset of a Google ID token.

    Only fields that were actually checked are exposed. ``sub`` is Google's
    stable per-user identifier and is the correct key for an account, never
    the email address, which a user can change and which can be unverified.
    """

    sub: str
    email: str
    email_verified: bool
    name: str | None
    picture: str | None


def generate_state() -> str:
    """A fresh URL-safe CSPRNG token for the OAuth `state` parameter."""
    return secrets.token_urlsafe(STATE_BYTES)


def generate_code_verifier() -> str:
    """A PKCE code verifier.

    RFC 7636 requires 43-128 characters from the unreserved set. 32 random
    bytes base64url-encode to 43 characters, the minimum, which is safe.
    """
    return secrets.token_urlsafe(CODE_VERIFIER_BYTES)


def code_challenge_for(code_verifier: str) -> str:
    """The S256 PKCE challenge for a verifier (RFC 7636 §4.2)."""
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def states_match(expected: str, received: str | None) -> bool:
    """Constant-time `state` comparison.

    A plain ``==`` on a secret leaks its length and prefix through timing.
    """
    if not received:
        return False
    return hmac.compare_digest(expected, received)


def build_authorization_url(
    *,
    client_id: str,
    redirect_uri: str,
    state: str,
    code_challenge: str,
    scope: str = DEFAULT_SCOPE,
) -> str:
    """The Google consent URL the browser is redirected to."""
    if not client_id or not redirect_uri:
        raise GoogleOAuthNotConfigured("client_id and redirect_uri are required")

    query = urlencode(
        {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": scope,
            "state": state,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
            # Force the account chooser so a shared machine cannot silently
            # reuse the previous person's Google session.
            "prompt": "select_account",
        }
    )
    return f"{AUTHORIZATION_ENDPOINT}?{query}"


def exchange_code_for_tokens(
    *,
    code: str,
    code_verifier: str,
    client_id: str,
    client_secret: str,
    redirect_uri: str,
    http_client: httpx.Client | None = None,
) -> dict[str, Any]:
    """Trade an authorization code for tokens at Google's token endpoint.

    Returns the raw token response. The caller is responsible for validating
    the ID token before trusting anything in it.
    """
    if not code:
        raise GoogleOAuthError("authorization code is empty")

    payload = {
        "code": code,
        "client_id": client_id,
        "client_secret": client_secret,
        "redirect_uri": redirect_uri,
        "grant_type": "authorization_code",
        "code_verifier": code_verifier,
    }

    response = _post(
        TOKEN_ENDPOINT,
        data=payload,
        http_client=http_client,
        step="token exchange",
    )

    token_response = response.json()
    if "error" in token_response:
        # Google names the failing step and often the client id here. Do not
        # let that reach a browser; it is useful in a server log only.
        raise GoogleOAuthError(
            f"token endpoint returned error={token_response.get('error')!r}"
        )
    if not token_response.get("id_token"):
        raise GoogleOAuthError("token response contained no id_token")
    return token_response


def verify_id_token(
    *,
    id_token: str,
    client_id: str,
    http_client: httpx.Client | None = None,
) -> GoogleIdentity:
    """Verify a Google ID token and return the identity it asserts.

    Delegates signature verification to Google's tokeninfo endpoint, which
    validates the signature, issuer, and expiry, then re-checks audience,
    issuer, expiry, and email verification here so the checks are visible in
    this codebase rather than implied by a third party.
    """
    if not id_token:
        raise GoogleOAuthError("id_token is empty")
    if not client_id:
        raise GoogleOAuthNotConfigured("client_id is required to verify an id_token")

    response = _get(
        TOKENINFO_ENDPOINT,
        params={"id_token": id_token},
        http_client=http_client,
        step="id token verification",
    )

    claims = response.json()
    if "error" in claims or "error_description" in claims:
        raise GoogleOAuthError(
            f"tokeninfo rejected the id_token: {claims.get('error')!r}"
        )

    audience = claims.get("aud")
    if audience != client_id:
        # A token minted for a different OAuth client is the classic
        # confused-deputy attack. Reject it.
        raise GoogleOAuthError("id_token audience does not match this client")

    issuer = claims.get("iss")
    if issuer not in VALID_ISSUERS:
        raise GoogleOAuthError(f"id_token issuer is not Google: {issuer!r}")

    expires_at = _as_int(claims.get("exp"))
    if expires_at is None:
        raise GoogleOAuthError("id_token has no usable exp claim")

    if expires_at + CLOCK_SKEW_SECONDS <= int(time.time()):
        raise GoogleOAuthError("id_token has expired")

    subject = claims.get("sub")
    if not isinstance(subject, str) or not subject:
        raise GoogleOAuthError("id_token has no usable sub claim")

    email = claims.get("email")
    if not isinstance(email, str) or not email:
        raise GoogleOAuthError("id_token has no usable email claim")

    # tokeninfo returns email_verified as the string "true"/"false".
    email_verified = str(claims.get("email_verified", "")).lower() == "true"
    if not email_verified:
        # An unverified Google email is not proof the person controls it.
        raise GoogleOAuthError("id_token email is not verified")

    return GoogleIdentity(
        sub=subject,
        email=email,
        email_verified=True,
        name=_as_optional_str(claims.get("name")),
        picture=_as_optional_str(claims.get("picture")),
    )


def decode_unverified_id_token_claims(id_token: str) -> dict[str, Any]:
    """Read an ID token's payload WITHOUT verifying it.

    For logging and debugging only. Never use the result for an access
    decision: an attacker can forge every byte of it.
    """
    try:
        _, payload, _ = id_token.split(".")
        padded = payload + "=" * (-len(payload) % 4)
        return json.loads(base64.urlsafe_b64decode(padded))
    except (ValueError, json.JSONDecodeError) as exc:
        raise GoogleOAuthError("id_token is not a well-formed JWT") from exc


def _post(
    url: str,
    *,
    data: dict[str, str],
    http_client: httpx.Client | None,
    step: str,
) -> httpx.Response:
    try:
        if http_client is not None:
            return http_client.post(url, data=data, timeout=HTTP_TIMEOUT_SECONDS)
        with httpx.Client(timeout=HTTP_TIMEOUT_SECONDS) as client:
            return client.post(url, data=data)
    except httpx.HTTPError as exc:
        raise GoogleOAuthError(f"{step} could not reach Google") from exc


def _get(
    url: str,
    *,
    params: dict[str, str],
    http_client: httpx.Client | None,
    step: str,
) -> httpx.Response:
    try:
        if http_client is not None:
            return http_client.get(url, params=params, timeout=HTTP_TIMEOUT_SECONDS)
        with httpx.Client(timeout=HTTP_TIMEOUT_SECONDS) as client:
            return client.get(url, params=params)
    except httpx.HTTPError as exc:
        raise GoogleOAuthError(f"{step} could not reach Google") from exc


def _as_int(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, str) and value.lstrip("-").isdigit():
        return int(value)
    return None


def _as_optional_str(value: Any) -> str | None:
    return value if isinstance(value, str) and value else None
