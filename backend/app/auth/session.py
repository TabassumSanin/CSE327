"""Signed session tokens for the custom Google OAuth sign-in path.

NOTHING IN THIS MODULE HAS BEEN RUN AGAINST A DATABASE OR A BROWSER. It is
covered by unit tests only.

Design, and why
---------------
The token is a signed bearer credential carrying **only** the user id and
timestamps. It deliberately does **not** carry a role, an account status, or
an email address:

* A role or status in a bearer token cannot be revoked. A user an
  administrator suspends would keep their privileges until the token
  expired. Reading them from the database on each request means
  deactivation takes effect immediately.
* An email in a token can go stale the moment the person changes it.

`app.auth.dependencies.get_current_user` therefore loads the `users` row on
every request and is the only place authorization is decided.

The signature is HMAC-SHA256 over the encoded payload, using a secret from
configuration. There is no weak fallback: if `SESSION_SECRET` is missing or
too short, signing and verifying both raise rather than degrade.

Known deviation from BR-SRS-03
------------------------------
BR-SRS-03 says sessions expire after 7 days of *inactivity*. This token
implements a 7-day **absolute** expiry measured from sign-in. True
inactivity semantics need either a `sessions` table (not in the approved
schema) or a write to `users.last_login_at` on every authenticated request,
which would put a write in an otherwise read-only path. The absolute form is
the conservative choice: it expires sooner than the rule allows, never later.
Implementing inactivity tracking is a schema change and is not made here.

Revocation
----------
There is no per-token revocation. The two available levers are the token's
own expiry and `users.account_status`, which is re-read on every request.
Signing a token with a new `SESSION_SECRET` invalidates every outstanding
token at once, which is the emergency lever.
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

TOKEN_VERSION = 1

# HS256 output length. A signature of any other length is malformed, not
# merely wrong, and is rejected before comparison.
SIGNATURE_BYTES = 32

# Minimum secret length. 32 bytes matches the HMAC-SHA256 block-derived
# security level; anything shorter is refused rather than padded.
MIN_SECRET_BYTES = 32

# Clock skew allowance when checking expiry, matching the Google client's.
CLOCK_SKEW_SECONDS = 60


class SessionTokenError(Exception):
    """A session token is missing, malformed, forged, or expired.

    The message is safe to log. It is not safe to return to a browser: it
    distinguishes "no token" from "expired" from "bad signature", which is
    more than a caller needs to know.
    """


class SessionSecretNotConfigured(SessionTokenError):
    """SESSION_SECRET is absent or too short, so no token can be made."""


@dataclass(frozen=True)
class SessionClaims:
    """The verified contents of a session token."""

    user_id: str
    issued_at: int
    expires_at: int


def _b64encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64decode(value: str) -> bytes:
    padded = value + "=" * (-len(value) % 4)
    try:
        return base64.urlsafe_b64decode(padded)
    except (binascii.Error, ValueError) as exc:
        raise SessionTokenError("session token segment is not valid base64url") from exc


def _sign(payload_segment: str, secret: str) -> bytes:
    return hmac.new(
        secret.encode("utf-8"),
        payload_segment.encode("ascii"),
        hashlib.sha256,
    ).digest()


def _require_secret(secret: str | None) -> str:
    if not secret:
        raise SessionSecretNotConfigured("SESSION_SECRET is not set")
    if len(secret.encode("utf-8")) < MIN_SECRET_BYTES:
        raise SessionSecretNotConfigured(
            f"SESSION_SECRET must be at least {MIN_SECRET_BYTES} bytes"
        )
    return secret


def create_session_token(
    *,
    user_id: str,
    secret: str | None,
    ttl_seconds: int,
    issued_at: int | None = None,
) -> str:
    """Mint a signed session token for a user id."""
    checked_secret = _require_secret(secret)

    if not user_id:
        raise SessionTokenError("cannot mint a session token without a user id")
    if ttl_seconds <= 0:
        raise SessionTokenError("session token ttl must be positive")

    now = int(time.time()) if issued_at is None else issued_at
    payload: dict[str, Any] = {
        "v": TOKEN_VERSION,
        "sub": user_id,
        "iat": now,
        "exp": now + ttl_seconds,
    }
    payload_segment = _b64encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    signature_segment = _b64encode(_sign(payload_segment, checked_secret))
    return f"{payload_segment}.{signature_segment}"


def verify_session_token(
    token: str | None,
    *,
    secret: str | None,
    now: int | None = None,
) -> SessionClaims:
    """Verify a session token's signature, version, and expiry.

    Raises `SessionTokenError` for every failure mode. Callers must not
    distinguish the modes in anything they return to a client.
    """
    checked_secret = _require_secret(secret)

    if not token:
        raise SessionTokenError("no session token supplied")

    parts = token.split(".")
    if len(parts) != 2:
        raise SessionTokenError("session token does not have two segments")
    payload_segment, signature_segment = parts

    if not payload_segment or not signature_segment:
        raise SessionTokenError("session token has an empty segment")

    supplied_signature = _b64decode(signature_segment)
    if len(supplied_signature) != SIGNATURE_BYTES:
        raise SessionTokenError("session token signature has the wrong length")

    expected_signature = _sign(payload_segment, checked_secret)
    # Constant time: a byte-by-byte comparison leaks the correct prefix.
    if not hmac.compare_digest(expected_signature, supplied_signature):
        raise SessionTokenError("session token signature does not verify")

    try:
        payload = json.loads(_b64decode(payload_segment))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise SessionTokenError("session token payload is not valid JSON") from exc

    if not isinstance(payload, dict):
        raise SessionTokenError("session token payload is not an object")

    version = payload.get("v")
    if version != TOKEN_VERSION:
        raise SessionTokenError(f"unsupported session token version: {version!r}")

    subject = payload.get("sub")
    if not isinstance(subject, str) or not subject:
        raise SessionTokenError("session token has no usable sub claim")

    issued_at = payload.get("iat")
    expires_at = payload.get("exp")
    if not isinstance(issued_at, int) or not isinstance(expires_at, int):
        raise SessionTokenError("session token timestamps are not integers")

    current_time = int(time.time()) if now is None else now
    if expires_at + CLOCK_SKEW_SECONDS <= current_time:
        raise SessionTokenError("session token has expired")

    return SessionClaims(user_id=subject, issued_at=issued_at, expires_at=expires_at)
