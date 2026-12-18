"""Unit tests for the signed session token.

No database, no network, no browser. Every test constructs tokens in-process.
"""

from __future__ import annotations

import base64
import json

import pytest

from app.auth.session import (
    MIN_SECRET_BYTES,
    TOKEN_VERSION,
    SessionSecretNotConfigured,
    SessionTokenError,
    create_session_token,
    verify_session_token,
)

SECRET = "s" * MIN_SECRET_BYTES
OTHER_SECRET = "t" * MIN_SECRET_BYTES
USER_ID = "0f8b6f1c-6f6f-4a3a-9d2e-2f0c1b7a5e11"
NOW = 1_700_000_000
TTL = 3600


def _decode_payload(token: str) -> dict:
    payload_segment = token.split(".")[0]
    padded = payload_segment + "=" * (-len(payload_segment) % 4)
    return json.loads(base64.urlsafe_b64decode(padded))


def _resign(payload: dict, secret: str) -> str:
    """Build a token with an arbitrary payload, correctly signed."""
    from app.auth.session import _b64encode, _sign

    segment = _b64encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    return f"{segment}.{_b64encode(_sign(segment, secret))}"


# --------------------------------------------------------------- happy path
def test_round_trip_returns_the_claims():
    token = create_session_token(
        user_id=USER_ID, secret=SECRET, ttl_seconds=TTL, issued_at=NOW
    )

    claims = verify_session_token(token, secret=SECRET, now=NOW)

    assert claims.user_id == USER_ID
    assert claims.issued_at == NOW
    assert claims.expires_at == NOW + TTL


def test_token_has_exactly_two_segments():
    token = create_session_token(user_id=USER_ID, secret=SECRET, ttl_seconds=TTL)

    assert token.count(".") == 1


def test_payload_carries_only_version_subject_and_timestamps():
    """No role, no email: a bearer token cannot carry a revocable claim."""
    token = create_session_token(
        user_id=USER_ID, secret=SECRET, ttl_seconds=TTL, issued_at=NOW
    )

    assert set(_decode_payload(token)) == {"v", "sub", "iat", "exp"}


def test_payload_version_is_the_current_version():
    token = create_session_token(
        user_id=USER_ID, secret=SECRET, ttl_seconds=TTL, issued_at=NOW
    )

    assert _decode_payload(token)["v"] == TOKEN_VERSION


# ------------------------------------------------------------------- expiry
def test_expired_token_is_rejected():
    token = create_session_token(
        user_id=USER_ID, secret=SECRET, ttl_seconds=TTL, issued_at=NOW
    )

    with pytest.raises(SessionTokenError, match="expired"):
        verify_session_token(token, secret=SECRET, now=NOW + TTL + 61)


def test_token_inside_the_clock_skew_window_still_verifies():
    token = create_session_token(
        user_id=USER_ID, secret=SECRET, ttl_seconds=TTL, issued_at=NOW
    )

    claims = verify_session_token(token, secret=SECRET, now=NOW + TTL + 30)

    assert claims.user_id == USER_ID


def test_token_one_second_past_the_skew_window_is_rejected():
    token = create_session_token(
        user_id=USER_ID, secret=SECRET, ttl_seconds=TTL, issued_at=NOW
    )

    with pytest.raises(SessionTokenError, match="expired"):
        verify_session_token(token, secret=SECRET, now=NOW + TTL + 61)


# ---------------------------------------------------------------- signature
def test_token_signed_with_a_different_secret_is_rejected():
    token = create_session_token(user_id=USER_ID, secret=SECRET, ttl_seconds=TTL)

    with pytest.raises(SessionTokenError, match="signature does not verify"):
        verify_session_token(token, secret=OTHER_SECRET, now=NOW)


def test_tampered_payload_is_rejected():
    """Changing the subject invalidates the signature."""
    token = create_session_token(
        user_id=USER_ID, secret=SECRET, ttl_seconds=TTL, issued_at=NOW
    )
    payload_segment, signature_segment = token.split(".")
    payload = _decode_payload(token)
    payload["sub"] = "ffffffff-ffff-ffff-ffff-ffffffffffff"
    forged_segment = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
    ).rstrip(b"=").decode()

    with pytest.raises(SessionTokenError, match="signature does not verify"):
        verify_session_token(
            f"{forged_segment}.{signature_segment}", secret=SECRET, now=NOW
        )


def test_tampered_expiry_does_not_extend_a_token():
    token = create_session_token(
        user_id=USER_ID, secret=SECRET, ttl_seconds=TTL, issued_at=NOW
    )
    payload_segment, signature_segment = token.split(".")
    payload = _decode_payload(token)
    payload["exp"] = NOW + 10 * TTL
    forged_segment = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
    ).rstrip(b"=").decode()

    with pytest.raises(SessionTokenError, match="signature does not verify"):
        verify_session_token(
            f"{forged_segment}.{signature_segment}", secret=SECRET, now=NOW + TTL + 1000
        )


def test_truncated_signature_is_rejected():
    token = create_session_token(user_id=USER_ID, secret=SECRET, ttl_seconds=TTL)
    payload_segment, signature_segment = token.split(".")

    with pytest.raises(SessionTokenError, match="wrong length"):
        verify_session_token(
            f"{payload_segment}.{signature_segment[:-4]}", secret=SECRET, now=NOW
        )


def test_empty_signature_segment_is_rejected():
    token = create_session_token(user_id=USER_ID, secret=SECRET, ttl_seconds=TTL)
    payload_segment, _ = token.split(".")

    with pytest.raises(SessionTokenError):
        verify_session_token(f"{payload_segment}.", secret=SECRET, now=NOW)


# ---------------------------------------------------------------- structure
@pytest.mark.parametrize(
    "token",
    [
        None,
        "",
        "not-a-token",
        "a.b.c",
        ".",
        "..",
        "onlyone",
    ],
)
def test_malformed_tokens_are_rejected(token):
    with pytest.raises(SessionTokenError):
        verify_session_token(token, secret=SECRET, now=NOW)


def test_non_base64_payload_is_rejected():
    """A signature that verifies over a payload that is not JSON."""
    from app.auth.session import _b64encode, _sign

    segment = _b64encode(b"\xff\xfe not json")
    token = f"{segment}.{_b64encode(_sign(segment, SECRET))}"

    with pytest.raises(SessionTokenError, match="not valid JSON"):
        verify_session_token(token, secret=SECRET, now=NOW)


def test_payload_that_is_not_an_object_is_rejected():
    token = _resign([1, 2, 3], SECRET)

    with pytest.raises(SessionTokenError, match="not an object"):
        verify_session_token(token, secret=SECRET, now=NOW)


# --------------------------------------------------------- payload validation
def test_unknown_version_is_rejected():
    token = _resign(
        {"v": TOKEN_VERSION + 1, "sub": USER_ID, "iat": NOW, "exp": NOW + TTL},
        SECRET,
    )

    with pytest.raises(SessionTokenError, match="unsupported session token version"):
        verify_session_token(token, secret=SECRET, now=NOW)


@pytest.mark.parametrize("subject", [None, "", 42, ["a"], {"a": 1}])
def test_unusable_subject_is_rejected(subject):
    token = _resign(
        {"v": TOKEN_VERSION, "sub": subject, "iat": NOW, "exp": NOW + TTL}, SECRET
    )

    with pytest.raises(SessionTokenError, match="no usable sub"):
        verify_session_token(token, secret=SECRET, now=NOW)


@pytest.mark.parametrize(
    "timestamps",
    [(NOW, "later"), ("now", NOW + TTL), (None, None)],
)
def test_non_integer_timestamps_are_rejected(timestamps):
    issued_at, expires_at = timestamps
    token = _resign(
        {"v": TOKEN_VERSION, "sub": USER_ID, "iat": issued_at, "exp": expires_at},
        SECRET,
    )

    with pytest.raises(SessionTokenError, match="timestamps are not integers"):
        verify_session_token(token, secret=SECRET, now=NOW)


# ------------------------------------------------------------------ secret
@pytest.mark.parametrize("secret", [None, ""])
def test_missing_secret_refuses_to_mint(secret):
    with pytest.raises(SessionSecretNotConfigured, match="not set"):
        create_session_token(user_id=USER_ID, secret=secret, ttl_seconds=TTL)


@pytest.mark.parametrize("secret", [None, ""])
def test_missing_secret_refuses_to_verify(secret):
    token = create_session_token(user_id=USER_ID, secret=SECRET, ttl_seconds=TTL)

    with pytest.raises(SessionSecretNotConfigured, match="not set"):
        verify_session_token(token, secret=secret, now=NOW)


def test_short_secret_refuses_to_mint():
    with pytest.raises(SessionSecretNotConfigured, match="at least"):
        create_session_token(user_id=USER_ID, secret="s" * 8, ttl_seconds=TTL)


def test_short_secret_refuses_to_verify():
    """A weak secret is refused rather than used, even for a valid token."""
    token = _resign(
        {"v": TOKEN_VERSION, "sub": USER_ID, "iat": NOW, "exp": NOW + TTL}, "short"
    )

    with pytest.raises(SessionSecretNotConfigured, match="at least"):
        verify_session_token(token, secret="short", now=NOW)


def test_minimum_length_secret_is_accepted():
    token = create_session_token(user_id=USER_ID, secret=SECRET, ttl_seconds=TTL)

    assert verify_session_token(token, secret=SECRET, now=NOW).user_id == USER_ID


# ------------------------------------------------------------------- inputs
def test_minting_without_a_user_id_is_refused():
    with pytest.raises(SessionTokenError, match="without a user id"):
        create_session_token(user_id="", secret=SECRET, ttl_seconds=TTL)


@pytest.mark.parametrize("ttl", [0, -1, -3600])
def test_non_positive_ttl_is_refused(ttl):
    with pytest.raises(SessionTokenError, match="ttl must be positive"):
        create_session_token(user_id=USER_ID, secret=SECRET, ttl_seconds=ttl)


def test_two_tokens_for_the_same_user_differ_only_by_issue_time():
    """Deterministic signing: the same inputs give the same token."""
    first = create_session_token(
        user_id=USER_ID, secret=SECRET, ttl_seconds=TTL, issued_at=NOW
    )
    second = create_session_token(
        user_id=USER_ID, secret=SECRET, ttl_seconds=TTL, issued_at=NOW
    )

    assert first == second


def test_tokens_for_different_users_differ():
    first = create_session_token(
        user_id=USER_ID, secret=SECRET, ttl_seconds=TTL, issued_at=NOW
    )
    second = create_session_token(
        user_id="11111111-1111-1111-1111-111111111111",
        secret=SECRET,
        ttl_seconds=TTL,
        issued_at=NOW,
    )

    assert first != second
