"""Supabase JWT verification (A7.1-A7.3). No network, no database."""

from __future__ import annotations

import time
import uuid

import jwt
import pytest
from identity_helpers import (
    TEST_SUPABASE_URL,
    KeyPair,
    fake_jwk_client,
    make_claims,
    mint,
)

from app.identity.supabase_jwt import (
    KeysUnavailable,
    SupabaseJWTVerifier,
    TokenError,
    parse_canonical_uuid,
)


@pytest.fixture
def key() -> KeyPair:
    return KeyPair("EC")


@pytest.fixture
def verifier_and_calls(key):
    client, calls = fake_jwk_client(key)
    return SupabaseJWTVerifier(TEST_SUPABASE_URL, key_source=client), calls


def test_issuer_and_jwks_url_derived_from_supabase_url():
    v = SupabaseJWTVerifier("https://abc.supabase.co/", key_source=object())
    assert v.issuer == "https://abc.supabase.co/auth/v1"
    assert v.jwks_url == "https://abc.supabase.co/auth/v1/.well-known/jwks.json"


def test_valid_es256_token_is_accepted(key, verifier_and_calls):
    verifier, _ = verifier_and_calls
    sub = str(uuid.uuid4())
    result = verifier.verify(mint(key, make_claims(sub)))
    assert result.user_id == uuid.UUID(sub)


def test_valid_rs256_token_is_accepted():
    rsa_key = KeyPair("RSA")
    client, _ = fake_jwk_client(rsa_key)
    verifier = SupabaseJWTVerifier(TEST_SUPABASE_URL, key_source=client)
    sub = str(uuid.uuid4())
    assert verifier.verify(mint(rsa_key, make_claims(sub))).user_id == uuid.UUID(sub)


@pytest.mark.parametrize(
    "overrides",
    [
        {"exp": int(time.time()) - 3600},  # expired
        {"nbf": int(time.time()) + 3600},  # not yet valid
        {"iat": int(time.time()) + 3600},  # issued in the future
        {"iss": "https://other.supabase.co/auth/v1"},
        {"aud": "anon"},
        {"role": "anon"},
        {"role": "service_role"},
        {"role": None},
        {"sub": None},
        {"exp": None},
        {"iat": None},
        {"sub": "not-a-uuid"},
        {"sub": "{0f8fad5b-d9cb-469f-a165-70867728950e}"},  # non-canonical
        {"sub": "0F8FAD5B-D9CB-469F-A165-70867728950E".replace("-", "")},
    ],
)
def test_bad_claims_are_rejected(key, verifier_and_calls, overrides):
    verifier, _ = verifier_and_calls
    with pytest.raises(TokenError):
        verifier.verify(mint(key, make_claims(**overrides)))


def test_leeway_accepts_small_clock_skew(key, verifier_and_calls):
    verifier, _ = verifier_and_calls
    token = mint(key, make_claims(exp=int(time.time()) - 10))
    verifier.verify(token)  # within the 30 s leeway


def test_tampered_signature_is_rejected(key, verifier_and_calls):
    verifier, _ = verifier_and_calls
    token = mint(key, make_claims())
    header, payload, signature = token.split(".")
    flipped = ("A" if signature[0] != "A" else "B") + signature[1:]
    with pytest.raises(TokenError):
        verifier.verify(".".join([header, payload, flipped]))


def test_tampered_payload_is_rejected(key, verifier_and_calls):
    verifier, _ = verifier_and_calls
    good = mint(key, make_claims())
    other = mint(key, make_claims(sub=str(uuid.uuid4())))
    forged = ".".join([good.split(".")[0], other.split(".")[1], good.split(".")[2]])
    with pytest.raises(TokenError):
        verifier.verify(forged)


def test_token_signed_by_another_key_with_same_kid_is_rejected(key, verifier_and_calls):
    verifier, _ = verifier_and_calls
    attacker = KeyPair("EC", kid=key.kid)
    with pytest.raises(TokenError):
        verifier.verify(mint(attacker, make_claims()))


def test_hs256_token_is_rejected_before_key_lookup(verifier_and_calls):
    verifier, calls = verifier_and_calls
    token = jwt.encode(
        make_claims(), "a-shared-secret-of-sufficient-length-123", algorithm="HS256"
    )
    with pytest.raises(TokenError):
        verifier.verify(token)
    assert calls[0] == 0


def test_alg_none_token_is_rejected_before_key_lookup(verifier_and_calls):
    verifier, calls = verifier_and_calls
    token = jwt.encode(make_claims(), None, algorithm="none")
    with pytest.raises(TokenError):
        verifier.verify(token)
    assert calls[0] == 0


@pytest.mark.parametrize("garbage", ["", "abc", "a.b.c", "x" * 50])
def test_malformed_tokens_are_rejected(verifier_and_calls, garbage):
    verifier, _ = verifier_and_calls
    with pytest.raises(TokenError):
        verifier.verify(garbage)


def test_keys_are_cached_not_fetched_per_request(key, verifier_and_calls):
    verifier, calls = verifier_and_calls
    for _ in range(10):
        verifier.verify(mint(key, make_claims()))
    assert calls[0] == 1


def test_unknown_kid_triggers_exactly_one_refetch_then_rejects(key, verifier_and_calls):
    verifier, calls = verifier_and_calls
    verifier.verify(mint(key, make_claims()))
    assert calls[0] == 1
    stranger = KeyPair("EC")
    with pytest.raises(TokenError):
        verifier.verify(mint(stranger, make_claims()))
    assert calls[0] == 2


def test_rotated_key_is_picked_up_on_refetch():
    old = KeyPair("EC")
    new = KeyPair("EC")
    keys = [old]
    client = jwt.PyJWKClient("https://x/jwks.json", cache_jwk_set=True, lifespan=300)

    def fetch_data():
        data = {"keys": [k.public_jwk for k in keys]}
        client.jwk_set_cache.put(data)
        return data

    client.fetch_data = fetch_data
    verifier = SupabaseJWTVerifier(TEST_SUPABASE_URL, key_source=client)
    verifier.verify(mint(old, make_claims()))
    keys.append(new)  # Supabase publishes a new signing key
    verifier.verify(mint(new, make_claims()))


def test_jwks_outage_is_reported_as_unavailable_not_unauthorized(key):
    class Down:
        def get_signing_key_from_jwt(self, token):
            raise jwt.PyJWKClientConnectionError("down")

    verifier = SupabaseJWTVerifier(TEST_SUPABASE_URL, key_source=Down())
    with pytest.raises(KeysUnavailable):
        verifier.verify(mint(key, make_claims()))


@pytest.mark.parametrize(
    "value",
    ["0f8fad5b-d9cb-469f-a165-70867728950e", "0F8FAD5B-D9CB-469F-A165-70867728950E"],
)
def test_parse_canonical_uuid_accepts_hyphenated_forms(value):
    assert str(parse_canonical_uuid(value)) == value.lower()


@pytest.mark.parametrize(
    "value",
    [
        None,
        123,
        "",
        "nope",
        "urn:uuid:0f8fad5b-d9cb-469f-a165-70867728950e",
        "0f8fad5bd9cb469fa16570867728950e",
    ],
)
def test_parse_canonical_uuid_rejects_other_forms(value):
    with pytest.raises(ValueError):
        parse_canonical_uuid(value)
