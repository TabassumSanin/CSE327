"""Short-lived signed cookie that carries OAuth `state` and the PKCE verifier.

NOTHING IN THIS MODULE HAS BEEN RUN AGAINST A BROWSER OR GOOGLE.

Why a cookie rather than server-side storage
--------------------------------------------
The authorization request leaves the backend, goes to Google, and comes back
as a top-level navigation. An in-memory map would lose the entry on restart
and would not be shared between workers. A signed cookie needs no shared
state and survives a reload of the backend.

The PKCE verifier is not a secret from the browser — its purpose is to bind
the token exchange to the client that started the flow — so carrying it in a
cookie is correct. What must be unforgeable is the *binding*: an attacker
must not be able to swap in their own `state` or their own verifier. The
HMAC signature is what provides that, and a value that does not verify is
rejected outright.

`SameSite=Lax` is required, not merely preferred. Google returns to the
callback as a cross-site top-level GET navigation; `Strict` would withhold
the cookie and the flow could never complete.

The cookie is single-use: `verify_state_cookie` returns the payload and the
caller is expected to clear the cookie in the same response.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from typing import Any

STATE_COOKIE_NAME = "sfe_oauth_state"
SIGNATURE_BYTES = 32

# Long enough for a person to pick an account and consent, short enough that
# an abandoned tab does not leave a usable credential lying around.
STATE_TTL_SECONDS = 600


class StateCookieError(Exception):
    """The OAuth state cookie is missing, forged, malformed, or expired.

    Safe to log. Never show the message to a browser.
    """


@dataclass(frozen=True)
class OAuthState:
    """The `state` value and PKCE verifier that began this sign-in."""

    state: str
    code_verifier: str


def _b64encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64decode(value: str) -> bytes:
    padded = value + "=" * (-len(value) % 4)
    try:
        return base64.urlsafe_b64decode(padded)
    except (binascii.Error, ValueError) as exc:
        raise StateCookieError("state cookie segment is not valid base64url") from exc


def _sign(payload_segment: str, secret: str) -> bytes:
    return hmac.new(
        secret.encode("utf-8"),
        payload_segment.encode("ascii"),
        hashlib.sha256,
    ).digest()


def create_state_cookie_value(
    *,
    state: str,
    code_verifier: str,
    secret: str,
    issued_at: int | None = None,
) -> str:
    """Sign a state/verifier pair for the redirect to Google."""
    if not secret:
        raise StateCookieError("cannot sign a state cookie without a secret")
    if not state or not code_verifier:
        raise StateCookieError("state and code_verifier are both required")

    now = int(time.time()) if issued_at is None else issued_at
    payload: dict[str, Any] = {
        "state": state,
        "verifier": code_verifier,
        "exp": now + STATE_TTL_SECONDS,
    }
    payload_segment = _b64encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    return f"{payload_segment}.{_b64encode(_sign(payload_segment, secret))}"


def verify_state_cookie(
    value: str | None,
    *,
    secret: str,
    now: int | None = None,
) -> OAuthState:
    """Verify a state cookie and return the state/verifier pair it carries."""
    if not secret:
        raise StateCookieError("cannot verify a state cookie without a secret")
    if not value:
        raise StateCookieError("no state cookie supplied")

    parts = value.split(".")
    if len(parts) != 2 or not parts[0] or not parts[1]:
        raise StateCookieError("state cookie is not two non-empty segments")

    payload_segment, signature_segment = parts
    supplied_signature = _b64decode(signature_segment)
    if len(supplied_signature) != SIGNATURE_BYTES:
        raise StateCookieError("state cookie signature has the wrong length")

    if not hmac.compare_digest(
        _sign(payload_segment, secret), supplied_signature
    ):
        raise StateCookieError("state cookie signature does not verify")

    try:
        payload = json.loads(_b64decode(payload_segment))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise StateCookieError("state cookie payload is not valid JSON") from exc

    if not isinstance(payload, dict):
        raise StateCookieError("state cookie payload is not an object")

    state = payload.get("state")
    code_verifier = payload.get("verifier")
    expires_at = payload.get("exp")

    if not isinstance(state, str) or not state:
        raise StateCookieError("state cookie has no usable state value")
    if not isinstance(code_verifier, str) or not code_verifier:
        raise StateCookieError("state cookie has no usable code verifier")
    if not isinstance(expires_at, int):
        raise StateCookieError("state cookie expiry is not an integer")

    current_time = int(time.time()) if now is None else now
    if expires_at <= current_time:
        raise StateCookieError("state cookie has expired")

    return OAuthState(state=state, code_verifier=code_verifier)
