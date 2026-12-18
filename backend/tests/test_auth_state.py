"""Unit tests for the signed OAuth state cookie.

No database, no network, no browser.
"""

from __future__ import annotations

import json
import time

import pytest

from app.auth.state import (
    STATE_TTL_SECONDS,
    StateCookieError,
    create_state_cookie_value,
    verify_state_cookie,
)

SECRET = "s" * 32
OTHER_SECRET = "t" * 32
STATE = "state-token-value"
VERIFIER = "pkce-code-verifier-value"
NOW = 1_700_000_000


def _resign(payload: dict, secret: str) -> str:
    from app.auth.state import _b64encode, _sign

    segment = _b64encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    return f"{segment}.{_b64encode(_sign(segment, secret))}"


# --------------------------------------------------------------- happy path
def test_round_trip_returns_the_state_and_verifier():
    value = create_state_cookie_value(
        state=STATE, code_verifier=VERIFIER, secret=SECRET, issued_at=NOW
    )

    result = verify_state_cookie(value, secret=SECRET, now=NOW)

    assert result.state == STATE
    assert result.code_verifier == VERIFIER


def test_value_has_exactly_two_segments():
    value = create_state_cookie_value(
        state=STATE, code_verifier=VERIFIER, secret=SECRET, issued_at=NOW
    )

    assert value.count(".") == 1


def test_default_expiry_is_the_module_ttl():
    from app.auth.state import _b64decode

    value = create_state_cookie_value(
        state=STATE, code_verifier=VERIFIER, secret=SECRET, issued_at=NOW
    )
    payload = json.loads(_b64decode(value.split(".")[0]))

    assert payload["exp"] == NOW + STATE_TTL_SECONDS


# ------------------------------------------------------------------ expiry
def test_expired_cookie_is_rejected():
    value = create_state_cookie_value(
        state=STATE, code_verifier=VERIFIER, secret=SECRET, issued_at=NOW
    )

    with pytest.raises(StateCookieError, match="expired"):
        verify_state_cookie(value, secret=SECRET, now=NOW + STATE_TTL_SECONDS)


def test_cookie_one_second_before_expiry_verifies():
    value = create_state_cookie_value(
        state=STATE, code_verifier=VERIFIER, secret=SECRET, issued_at=NOW
    )

    result = verify_state_cookie(
        value, secret=SECRET, now=NOW + STATE_TTL_SECONDS - 1
    )

    assert result.state == STATE


# --------------------------------------------------------------- signature
def test_cookie_signed_with_a_different_secret_is_rejected():
    value = create_state_cookie_value(
        state=STATE, code_verifier=VERIFIER, secret=SECRET, issued_at=NOW
    )

    with pytest.raises(StateCookieError, match="signature does not verify"):
        verify_state_cookie(value, secret=OTHER_SECRET, now=NOW)


def test_swapped_verifier_is_rejected():
    """An attacker must not be able to substitute their own PKCE verifier."""
    value = create_state_cookie_value(
        state=STATE, code_verifier=VERIFIER, secret=SECRET, issued_at=NOW
    )
    payload_segment, signature_segment = value.split(".")
    import base64

    payload = json.loads(
        base64.urlsafe_b64decode(payload_segment + "=" * (-len(payload_segment) % 4))
    )
    payload["verifier"] = "attacker-verifier"
    forged = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
    ).rstrip(b"=").decode()

    with pytest.raises(StateCookieError, match="signature does not verify"):
        verify_state_cookie(f"{forged}.{signature_segment}", secret=SECRET, now=NOW)


def test_truncated_signature_is_rejected():
    value = create_state_cookie_value(
        state=STATE, code_verifier=VERIFIER, secret=SECRET, issued_at=NOW
    )
    payload_segment, signature_segment = value.split(".")

    with pytest.raises(StateCookieError, match="wrong length"):
        verify_state_cookie(
            f"{payload_segment}.{signature_segment[:-4]}", secret=SECRET, now=NOW
        )


# ---------------------------------------------------------------- structure
@pytest.mark.parametrize(
    "value",
    [None, "", "not-a-cookie", "a.b.c", ".", "..", "onlyone", "a.", ".b"],
)
def test_malformed_cookies_are_rejected(value):
    with pytest.raises(StateCookieError):
        verify_state_cookie(value, secret=SECRET, now=NOW)


def test_non_json_payload_is_rejected():
    from app.auth.state import _b64encode, _sign

    segment = _b64encode(b"\xff\xfe not json")
    value = f"{segment}.{_b64encode(_sign(segment, SECRET))}"

    with pytest.raises(StateCookieError, match="not valid JSON"):
        verify_state_cookie(value, secret=SECRET, now=NOW)


def test_payload_that_is_not_an_object_is_rejected():
    with pytest.raises(StateCookieError, match="not an object"):
        verify_state_cookie(_resign(["a", "b"], SECRET), secret=SECRET, now=NOW)


# --------------------------------------------------------- payload validation
@pytest.mark.parametrize("state", [None, "", 1, [], {}])
def test_unusable_state_is_rejected(state):
    value = _resign({"state": state, "verifier": VERIFIER, "exp": NOW + 60}, SECRET)

    with pytest.raises(StateCookieError, match="no usable state"):
        verify_state_cookie(value, secret=SECRET, now=NOW)


@pytest.mark.parametrize("verifier", [None, "", 1, [], {}])
def test_unusable_verifier_is_rejected(verifier):
    value = _resign({"state": STATE, "verifier": verifier, "exp": NOW + 60}, SECRET)

    with pytest.raises(StateCookieError, match="no usable code verifier"):
        verify_state_cookie(value, secret=SECRET, now=NOW)


@pytest.mark.parametrize("expires_at", [None, "soon", 1.5, [], {}])
def test_non_integer_expiry_is_rejected(expires_at):
    value = _resign(
        {"state": STATE, "verifier": VERIFIER, "exp": expires_at}, SECRET
    )

    with pytest.raises(StateCookieError, match="expiry is not an integer"):
        verify_state_cookie(value, secret=SECRET, now=NOW)


# ------------------------------------------------------------------- secret
@pytest.mark.parametrize("secret", ["", None])
def test_signing_without_a_secret_is_refused(secret):
    with pytest.raises(StateCookieError, match="without a secret"):
        create_state_cookie_value(
            state=STATE, code_verifier=VERIFIER, secret=secret
        )


@pytest.mark.parametrize("secret", ["", None])
def test_verifying_without_a_secret_is_refused(secret):
    value = create_state_cookie_value(
        state=STATE, code_verifier=VERIFIER, secret=SECRET, issued_at=NOW
    )

    with pytest.raises(StateCookieError, match="without a secret"):
        verify_state_cookie(value, secret=secret, now=NOW)


# ------------------------------------------------------------------- inputs
@pytest.mark.parametrize(
    ("state", "verifier"),
    [("", VERIFIER), (STATE, ""), ("", "")],
)
def test_empty_state_or_verifier_is_refused(state, verifier):
    with pytest.raises(StateCookieError, match="both required"):
        create_state_cookie_value(state=state, code_verifier=verifier, secret=SECRET)


def test_cookie_uses_the_current_clock_when_issued_at_is_omitted():
    before = int(time.time())
    value = create_state_cookie_value(
        state=STATE, code_verifier=VERIFIER, secret=SECRET
    )
    after = int(time.time())

    result = verify_state_cookie(value, secret=SECRET, now=before)

    assert result.state == STATE
    assert after >= before
