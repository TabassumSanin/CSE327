"""Shared helpers: an in-memory key pair, a fake JWKS endpoint and token minting.

Nothing here talks to Supabase. Keys are generated per test run.
"""

from __future__ import annotations

import time
import uuid
from typing import Any

import jwt
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from jwt.algorithms import ECAlgorithm, RSAAlgorithm

TEST_SUPABASE_URL = "https://test-project.supabase.co"
TEST_ISSUER = f"{TEST_SUPABASE_URL}/auth/v1"


class KeyPair:
    def __init__(self, kind: str = "EC", kid: str | None = None) -> None:
        self.kid = kid or str(uuid.uuid4())
        if kind == "EC":
            self.private_key = ec.generate_private_key(ec.SECP256R1())
            self.alg = "ES256"
            jwk = ECAlgorithm.to_jwk(self.private_key.public_key(), as_dict=True)
        else:
            self.private_key = rsa.generate_private_key(
                public_exponent=65537, key_size=2048
            )
            self.alg = "RS256"
            jwk = RSAAlgorithm.to_jwk(self.private_key.public_key(), as_dict=True)
        self.public_jwk = {**jwk, "kid": self.kid, "alg": self.alg, "use": "sig"}


_UNSET: Any = object()


def make_claims(sub: Any = _UNSET, **overrides: Any) -> dict[str, Any]:
    """Valid claims; pass a value of None to drop that claim entirely."""
    now = int(time.time())
    claims: dict[str, Any] = {
        "iss": TEST_ISSUER,
        "aud": "authenticated",
        "sub": str(uuid.uuid4()) if sub is _UNSET else sub,
        "role": "authenticated",
        "iat": now,
        "exp": now + 3600,
    }
    claims.update(overrides)
    return {k: v for k, v in claims.items() if v is not None}


def mint(key: KeyPair, claims: dict[str, Any], *, kid: str | None = None) -> str:
    return jwt.encode(
        claims, key.private_key, algorithm=key.alg, headers={"kid": kid or key.kid}
    )


def fake_jwk_client(
    *keys: KeyPair, lifespan: int = 300
) -> tuple[jwt.PyJWKClient, list[int]]:
    """A real PyJWKClient whose network fetch is replaced and counted."""
    client = jwt.PyJWKClient(
        f"{TEST_ISSUER}/.well-known/jwks.json", cache_jwk_set=True, lifespan=lifespan
    )
    calls = [0]

    def fetch_data() -> dict[str, Any]:
        calls[0] += 1
        data = {"keys": [k.public_jwk for k in keys]}
        if client.jwk_set_cache is not None:
            client.jwk_set_cache.put(data)
        return data

    client.fetch_data = fetch_data  # type: ignore[method-assign]
    return client, calls
