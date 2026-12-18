"""Pickup codes and completion against real PostgreSQL (collection session 1)."""

from __future__ import annotations

import threading
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from identity_helpers import (
    TEST_SUPABASE_URL,
    KeyPair,
    fake_jwk_client,
    make_claims,
    mint,
)
from pydantic import SecretStr
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.identity import context as ctx
from app.identity.supabase_jwt import SupabaseJWTVerifier
from app.main import app

pytestmark = pytest.mark.pg

ADMIN = "4adbaa2f-5a69-59b1-858a-f48692c8d246"
DONOR = "e096a60b-e5c1-550e-af49-0d55194ab23d"
OTHER_DONOR = "7d783506-11f9-5a26-8741-a095d9513d5a"
RECIPIENT = "faa3c9ae-e01a-52a2-b2d1-4d5c388f5ce5"
BRIGHT_FUTURES = "67355673-d561-50a5-b3a3-9a52a94e1178"
OTHER_RECIPIENT = "558c8328-8f90-5c80-88a6-af63ef6e92fb"
ADDRESS = "77 Pickup Lane, Dhaka"


@pytest.fixture(scope="module")
def key():
    return KeyPair("EC")


@pytest.fixture(scope="module")
def client(key, runtime_url):
    engine = create_engine(runtime_url, pool_size=6)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    jwk_client, _ = fake_jwk_client(key)
    verifier = SupabaseJWTVerifier(TEST_SUPABASE_URL, key_source=jwk_client)
    app.dependency_overrides[ctx.get_verifier] = lambda: verifier
    app.dependency_overrides[ctx.get_session_factory] = lambda: factory
    yield TestClient(app)
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture(autouse=True)
def secret(monkeypatch):
    monkeypatch.setattr(settings, "pickup_code_secret", SecretStr("t" * 40))


@pytest.fixture(autouse=True)
def cleanup(owner_engine):
    yield
    mine = "(SELECT id FROM listings WHERE title LIKE 'CS1 test %')"
    with owner_engine.begin() as conn:
        conn.execute(
            text(
                "DELETE FROM activity_logs WHERE entity_id IN"
                f" (SELECT id FROM claims WHERE listing_id IN {mine})"
                f" OR entity_id IN {mine}"
            )
        )
        conn.execute(text(f"DELETE FROM claims WHERE listing_id IN {mine}"))
        conn.execute(text("DELETE FROM listings WHERE title LIKE 'CS1 test %'"))


def auth(key, uid, org=None):
    headers = {"Authorization": f"Bearer {mint(key, make_claims(uid))}"}
    if org:
        headers["X-Organisation-Id"] = org
    return headers


@pytest.fixture
def reserved(client, key):
    """(listing id, claim id) of a confirmed reservation of 3 of 10 kg."""
    now = datetime.now(UTC)
    listing = client.post(
        "/api/v1/listings",
        headers=auth(key, DONOR),
        json={
            "title": f"CS1 test {uuid.uuid4().hex[:8]}",
            "category": "packaged",
            "quantity": "10",
            "unit": "kg",
            "storage": "ambient",
            "allergens": ["None"],
            "prepared_at": (now - timedelta(hours=1)).isoformat(),
            "safe_until": (now + timedelta(days=3)).isoformat(),
            "pickup_start": (now + timedelta(hours=5)).isoformat(),
            "pickup_end": (now + timedelta(days=1)).isoformat(),
            "pickup_address": ADDRESS,
            "food_safety_declared": True,
        },
    ).json()["id"]
    path = f"/api/v1/admin/listings/{listing}/approve"
    assert client.post(path, headers=auth(key, ADMIN)).status_code == 200
    made = client.post(
        "/api/v1/claims",
        json={"listing_id": listing, "quantity": "3"},
        headers=auth(key, RECIPIENT, BRIGHT_FUTURES),
    )
    assert made.status_code == 201, made.text
    claim = made.json()["id"]
    # Before confirmation there is neither an address nor a code.
    assert details(client, key, claim).status_code == 409
    assert issue(client, key, claim).status_code == 409
    done = client.post(f"/api/v1/claims/{claim}/confirm", headers=auth(key, RECIPIENT))
    assert done.status_code == 200
    return listing, claim


def details(client, key, claim, uid=RECIPIENT):
    return client.get(f"/api/v1/claims/{claim}/pickup", headers=auth(key, uid))


def issue(client, key, claim, uid=RECIPIENT):
    return client.post(f"/api/v1/claims/{claim}/pickup-code", headers=auth(key, uid))


def complete(client, key, claim, code, uid=DONOR):
    return client.post(
        f"/api/v1/claims/{claim}/complete", json={"code": code}, headers=auth(key, uid)
    )


def wrong(code):
    return f"{(int(code) + 1) % 1_000_000:06d}"


def one(owner_engine, sql, **params):
    with owner_engine.connect() as conn:
        return conn.execute(text(sql), params).mappings().one()


def stored(owner_engine, claim):
    return one(
        owner_engine, "SELECT * FROM claims WHERE id = CAST(:c AS uuid)", c=claim
    )


def counts(owner_engine, listing):
    row = one(
        owner_engine,
        "SELECT reserved_quantity r, collected_quantity c, available_quantity a"
        " FROM listings WHERE id = CAST(:l AS uuid)",
        l=listing,
    )
    return float(row["r"]), float(row["c"]), float(row["a"])


def test_full_collection(client, key, owner_engine, reserved):
    listing, claim = reserved
    assert details(client, key, claim).json()["pickup_address"] == ADDRESS
    assert (
        complete(client, key, claim, "123456")
        .json()["detail"]
        .startswith("The recipient has not")
    )
    issued = issue(client, key, claim)
    assert issued.status_code == 200
    assert issued.headers["cache-control"] == "no-store"
    code = issued.json()["code"]
    assert len(code) == 6 and code.isdigit()
    assert counts(owner_engine, listing) == (3, 0, 7)

    assert complete(client, key, claim, wrong(code)).status_code == 422
    assert stored(owner_engine, claim)["pickup_code_attempts"] == 1
    done = complete(client, key, claim, code)
    assert done.status_code == 200, done.text
    assert done.json()["status"] == "completed" and done.json()["side"] == "donor"

    row = stored(owner_engine, claim)
    assert row["quantity_collected"] == 3 and row["collected_weight_kg"] == 3
    assert row["recipient_confirmed_at"] and row["donor_confirmed_at"]
    assert row["collected_at"] and row["pickup_code_used_at"]
    assert counts(owner_engine, listing) == (0, 3, 7)

    # A second try, a cancel and a new code change nothing.
    assert complete(client, key, claim, code).status_code == 409
    cancel = client.post(
        f"/api/v1/claims/{claim}/cancel",
        json={"reason": "late"},
        headers=auth(key, RECIPIENT),
    )
    assert cancel.status_code == 409
    assert issue(client, key, claim).status_code == 409
    assert counts(owner_engine, listing) == (0, 3, 7)

    # The code is in neither the claim row nor the audit log.
    logs = one(
        owner_engine,
        "SELECT string_agg(action, ',' ORDER BY created_at, action) a,"
        " string_agg(details::text, ' ') d"
        " FROM activity_logs WHERE entity_id = CAST(:c AS uuid)",
        c=claim,
    )
    for action in ("pickup_code_issued", "pickup_code_refused", "claim_completed"):
        assert logs["a"].count(action) == 1
    assert row["pickup_code_hash"] not in logs["d"]
    assert '"code"' not in logs["d"] and row["pickup_code_hash"] != code


def test_five_wrong_codes_lock_until_a_new_code(client, key, owner_engine, reserved):
    _, claim = reserved
    code = issue(client, key, claim).json()["code"]
    results = [complete(client, key, claim, wrong(code)).status_code for _ in range(5)]
    assert results == [422, 422, 422, 422, 409]
    assert complete(client, key, claim, code).status_code == 409  # right, but locked
    assert stored(owner_engine, claim)["status"] == "reserved"
    fresh = issue(client, key, claim).json()["code"]
    if fresh != code:
        assert complete(client, key, claim, code).status_code == 422  # old code
    assert complete(client, key, claim, fresh).status_code == 200


def test_only_the_right_people(client, key, reserved):
    _, claim = reserved
    for uid in (OTHER_RECIPIENT, DONOR, ADMIN):
        expected = 404 if uid == OTHER_RECIPIENT else 403
        assert details(client, key, claim, uid).status_code == expected
        assert issue(client, key, claim, uid).status_code == expected
    code = issue(client, key, claim).json()["code"]
    assert complete(client, key, claim, code, OTHER_DONOR).status_code == 404
    assert complete(client, key, claim, code, RECIPIENT).status_code == 403
    assert complete(client, key, claim, code, ADMIN).status_code == 403


def test_code_is_bound_to_its_claim():
    from app.claims.pickup import code_hash

    a, b = uuid.uuid4(), uuid.uuid4()
    assert code_hash(a, "123456") != code_hash(b, "123456")


def test_expired_code_is_refused(client, key, owner_engine, reserved):
    _, claim = reserved
    code = issue(client, key, claim).json()["code"]
    with owner_engine.begin() as conn:
        conn.execute(
            text(
                "UPDATE claims SET pickup_code_issued_at = now() - interval '2 hours',"
                " pickup_code_expires_at = now() - interval '1 hour'"
                " WHERE id = CAST(:c AS uuid)"
            ),
            {"c": claim},
        )
    assert complete(client, key, claim, code).status_code == 409
    assert stored(owner_engine, claim)["status"] == "reserved"


def test_two_completions_at_once_count_once(client, key, owner_engine, reserved):
    listing, claim = reserved
    code = issue(client, key, claim).json()["code"]
    codes = []
    threads = [
        threading.Thread(
            target=lambda: codes.append(complete(client, key, claim, code).status_code)
        )
        for _ in range(3)
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(codes) == [200, 409, 409]
    assert counts(owner_engine, listing) == (0, 3, 7)


def test_without_a_secret_only_codes_are_unavailable(
    client, key, reserved, monkeypatch
):
    _, claim = reserved
    monkeypatch.setattr(settings, "pickup_code_secret", None)
    assert issue(client, key, claim).status_code == 503
    assert complete(client, key, claim, "123456").status_code == 503
    assert details(client, key, claim).status_code == 200


@pytest.mark.parametrize("code", ["12345", "1234567", "abcdef", "", "１２３４５６"])
def test_malformed_codes_are_422_and_not_echoed(client, key, code):
    response = complete(client, key, uuid.uuid4(), code)
    assert response.status_code == 422


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM app_private.claim_pickup_details(gen_random_uuid())",
        "SELECT app_private.issue_pickup_code(gen_random_uuid(), repeat('a', 64))",
        "SELECT app_private.complete_claim(gen_random_uuid(), repeat('a', 64))",
    ],
)
def test_functions_refuse_without_identity(runtime_url, sql):
    engine = create_engine(runtime_url)
    try:
        with engine.connect() as conn, pytest.raises(DBAPIError) as exc:
            conn.execute(text(sql))
        assert exc.value.orig.diag.message_primary == "claim_not_found"
    finally:
        engine.dispose()
