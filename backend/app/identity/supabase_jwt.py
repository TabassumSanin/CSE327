"""Verify Supabase Auth access tokens locally against the project's JWKS.

Asymmetric only (REC-9, A7 session 1 D3): ES256 or RS256, public keys from
<SUPABASE_URL>/auth/v1/.well-known/jwks.json. No signing secret is stored in
the backend, so the backend cannot mint tokens.

PyJWKClient caches the key set for `jwks_cache_seconds` and refetches only
when a token names a key id it has not seen, so there is no network call per
request.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any, Protocol

import jwt

ALLOWED_ALGORITHMS = ("ES256", "RS256")
AUDIENCE = "authenticated"
REQUIRED_CLAIMS = ("exp", "iat", "iss", "aud", "sub")


class TokenError(Exception):
    """The token is not acceptable. Always mapped to a uniform 401."""


class KeysUnavailable(Exception):
    """The JWKS endpoint could not be reached. Mapped to 503, not 401."""


class SigningKeySource(Protocol):
    def get_signing_key_from_jwt(self, token: str) -> Any: ...


@dataclass(frozen=True)
class VerifiedToken:
    user_id: uuid.UUID
    claims: dict[str, Any]


def parse_canonical_uuid(value: object) -> uuid.UUID:
    """Parse a UUID and insist on the canonical lowercase hyphenated form.

    uuid.UUID() also accepts braces, URNs and missing hyphens. An identity
    value should have exactly one spelling, so anything else is rejected.
    """
    if not isinstance(value, str):
        raise ValueError("not a string")
    parsed = uuid.UUID(value)
    if str(parsed) != value.lower():
        raise ValueError("not canonical")
    return parsed


class SupabaseJWTVerifier:
    def __init__(
        self,
        supabase_url: str,
        *,
        leeway_seconds: int = 30,
        jwks_cache_seconds: int = 300,
        key_source: SigningKeySource | None = None,
    ) -> None:
        base = supabase_url.strip().rstrip("/")
        self.issuer = f"{base}/auth/v1"
        self.jwks_url = f"{self.issuer}/.well-known/jwks.json"
        self.leeway_seconds = leeway_seconds
        self._key_source: SigningKeySource = key_source or jwt.PyJWKClient(
            self.jwks_url,
            cache_jwk_set=True,
            lifespan=jwks_cache_seconds,
            timeout=5,
        )

    def verify(self, token: str) -> VerifiedToken:
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError as exc:
            raise TokenError from exc

        # Checked before any key lookup, so "none" and HS256 never reach
        # signature verification at all.
        if header.get("alg") not in ALLOWED_ALGORITHMS:
            raise TokenError

        try:
            signing_key = self._key_source.get_signing_key_from_jwt(token)
        except jwt.PyJWKClientConnectionError as exc:
            raise KeysUnavailable from exc
        except jwt.PyJWTError as exc:  # includes PyJWKClientError (unknown kid)
            raise TokenError from exc

        try:
            claims = jwt.decode(
                token,
                signing_key.key,
                algorithms=list(ALLOWED_ALGORITHMS),
                audience=AUDIENCE,
                issuer=self.issuer,
                leeway=self.leeway_seconds,
                options={"require": list(REQUIRED_CLAIMS)},
            )
        except jwt.PyJWTError as exc:
            raise TokenError from exc

        # Supabase's own role claim, not the application role. Only a signed-in
        # user's token is accepted; anon and service_role tokens are refused.
        if claims.get("role") != AUDIENCE:
            raise TokenError

        try:
            user_id = parse_canonical_uuid(claims.get("sub"))
        except ValueError as exc:
            raise TokenError from exc

        return VerifiedToken(user_id=user_id, claims=claims)
