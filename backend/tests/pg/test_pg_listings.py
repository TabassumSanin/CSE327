"""Listing submission and review against real PostgreSQL (listings session 1).

Runs through the FastAPI app as app_backend. The owner connection arranges
time, reads reference values and removes the test rows (throwaway database).
"""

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
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import sessionmaker

from app.identity import context as ctx
from app.identity.supabase_jwt import SupabaseJWTVerifier
from app.main import app

pytestmark = pytest.mark.pg

ADMIN = "4adbaa2f-5a69-59b1-858a-f48692c8d246"
DONOR = "e096a60b-e5c1-550e-af49-0d55194ab23d"
RECIPIENT = "faa3c9ae-e01a-52a2-b2d1-4d5c388f5ce5"  # owner of Bright Futures
BRIGHT_FUTURES = "67355673-d561-50a5-b3a3-9a52a94e1178"
KAMAL = "65b32f41-d34a-53e4-89b8-f0a641f393cc"  # another, unrelated user
MARK = "LS1 test "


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
def cleanup(owner_engine):
    yield
    with owner_engine.begin() as conn:
        mine = "(SELECT id FROM listings WHERE title LIKE 'LS1 test %')"
        conn.execute(
            text(
                "DELETE FROM activity_logs WHERE entity_id IN"
                f" (SELECT id FROM claims WHERE listing_id IN {mine})"
                f" OR entity_id IN {mine}"
            )
        )
        conn.execute(text(f"DELETE FROM claims WHERE listing_id IN {mine}"))
        conn.execute(text("DELETE FROM listings WHERE title LIKE 'LS1 test %'"))


def auth(key, uid, org=None):
    headers = {"Authorization": f"Bearer {mint(key, make_claims(uid))}"}
    if org:
        headers["X-Organisation-Id"] = org
    return headers


def body(**changes):
    now = datetime.now(UTC)
    data = {
        "title": f"{MARK}{uuid.uuid4().hex[:8]}",
        "category": "packaged",
        "quantity": "10",
        "unit": "boxes",
        "storage": "ambient",
        "allergens": ["None"],
        "prepared_at": now - timedelta(hours=2),
        "safe_until": now + timedelta(days=5),
        "pickup_start": now + timedelta(hours=1),
        "pickup_end": now + timedelta(days=1),
        "pickup_address": "12 Test Road, Dhaka",
        "food_safety_declared": True,
        **changes,
    }
    return {k: v.isoformat() if isinstance(v, datetime) else v for k, v in data.items()}


def submit(client, key, uid=DONOR, **changes):
    return client.post("/api/v1/listings", json=body(**changes), headers=auth(key, uid))


def review(client, key, listing, action, uid=ADMIN, reason="No label"):
    payload = {"reason": reason} if action == "reject" else None
    return client.post(
        f"/api/v1/admin/listings/{listing}/{action}",
        json=payload,
        headers=auth(key, uid),
    )


def visible(client, key, uid, listing):
    rows = client.get("/api/v1/listings", headers=auth(key, uid)).json()
    return next((r for r in rows if r["id"] == listing), None)


def row(owner_engine, listing):
    with owner_engine.connect() as conn:
        return (
            conn.execute(
                text("SELECT * FROM listings WHERE id = CAST(:l AS uuid)"),
                {"l": listing},
            )
            .mappings()
            .one()
        )


def actions(owner_engine, listing):
    with owner_engine.connect() as conn:
        return sorted(
            conn.execute(
                text(
                    "SELECT action FROM activity_logs"
                    " WHERE entity_id = CAST(:l AS uuid)"
                ),
                {"l": listing},
            ).scalars()
        )


def test_submit_approve_reserve_cancel(client, key, owner_engine):
    created = submit(client, key)
    assert created.status_code == 201, created.text
    listing = created.json()["id"]
    assert created.json()["review_status"] == "pending"
    assert created.json()["available_quantity"] == 0
    assert visible(client, key, DONOR, listing)["is_own"] is True
    assert visible(client, key, RECIPIENT, listing) is None
    assert visible(client, key, KAMAL, listing) is None

    queue = client.get("/api/v1/admin/listings/pending", headers=auth(key, ADMIN))
    assert queue.status_code == 200
    assert listing in [r["id"] for r in queue.json()]

    assert review(client, key, listing, "approve").status_code == 200
    stored = row(owner_engine, listing)
    assert str(stored["reviewed_by_user_id"]) == ADMIN
    assert stored["published_at"] is not None
    queue = client.get("/api/v1/admin/listings/pending", headers=auth(key, ADMIN))
    assert listing not in [r["id"] for r in queue.json()]
    assert visible(client, key, RECIPIENT, listing)["available_quantity"] == 10

    recipient = auth(key, RECIPIENT, BRIGHT_FUTURES)
    claim = client.post(
        "/api/v1/claims",
        json={"listing_id": listing, "quantity": "1"},
        headers=recipient,
    )
    assert claim.status_code == 201, claim.text
    assert row(owner_engine, listing)["available_quantity"] == 9
    cancelled = client.post(
        f"/api/v1/claims/{claim.json()['id']}/cancel",
        json={"reason": "test"},
        headers=recipient,
    )
    assert cancelled.status_code == 200
    assert row(owner_engine, listing)["available_quantity"] == 10
    assert actions(owner_engine, listing) == ["listing_approved", "listing_submitted"]


def test_reject_shows_the_reason_to_the_donor_only(client, key, owner_engine):
    listing = submit(client, key).json()["id"]
    assert review(client, key, listing, "reject").status_code == 200
    mine = visible(client, key, DONOR, listing)
    assert (mine["review_status"], mine["rejection_reason"]) == ("rejected", "No label")
    assert visible(client, key, RECIPIENT, listing) is None
    assert review(client, key, listing, "approve").status_code == 409
    assert review(client, key, listing, "reject").status_code == 409
    assert actions(owner_engine, listing) == ["listing_rejected", "listing_submitted"]


@pytest.mark.parametrize(
    ("category", "storage", "temperature", "hours"),
    [
        ("cooked_meals", "ambient", None, 2),
        ("bakery", "ambient", None, 12),
        ("raw_produce", "ambient", None, 24),
        ("beverages", "ambient", None, 6),
        ("packaged", "ambient", None, 4320),
        ("cooked_meals", "hot_holding", "65", 4),
        ("cooked_meals", "hot_holding", "50", 2),
        ("bakery", "hot_holding", "65", 12),
        ("cooked_meals", "refrigerated", "4", 4),
        ("cooked_meals", "refrigerated", "9", 2),
        ("cooked_meals", "frozen", "-18", 4),
    ],
)
def test_safe_time_limits(
    client, key, owner_engine, category, storage, temperature, hours
):
    prepared = datetime.now(UTC) - timedelta(hours=1)
    limit = prepared + timedelta(hours=hours)
    common = {
        "category": category,
        "storage": storage,
        "temperature": temperature,
        "prepared_at": prepared,
        "pickup_start": prepared + timedelta(hours=1, minutes=5),
        "pickup_end": prepared + timedelta(hours=1, minutes=45),
    }
    ok = submit(client, key, safe_until=limit, **common)
    assert ok.status_code == 201, ok.text
    assert row(owner_engine, ok.json()["id"])["rule_safe_until"] == limit
    late = submit(client, key, safe_until=limit + timedelta(minutes=1), **common)
    assert late.status_code == 422
    assert "longer than allowed" in late.json()["detail"]


def test_bad_submissions_store_nothing(client, key, owner_engine):
    now = datetime.now(UTC)
    for changes in [
        {"storage": "refrigerated", "safe_until": now + timedelta(days=2)},
        {"prepared_at": now + timedelta(hours=1)},
        {"safe_until": now - timedelta(hours=1)},
        {"pickup_end": now + timedelta(days=6)},
        {"pickup_start": now + timedelta(days=2)},
        {"pickup_start": now - timedelta(days=2), "pickup_end": now - timedelta(1)},
    ]:
        response = submit(client, key, **changes)
        assert response.status_code == 422, changes
    with owner_engine.connect() as conn:
        count = conn.execute(
            text("SELECT count(*) FROM listings WHERE title LIKE 'LS1 test %'")
        ).scalar()
    assert count == 0


def test_roles_are_enforced_by_the_api(client, key):
    listing = submit(client, key).json()["id"]
    assert submit(client, key, uid=RECIPIENT).status_code == 403
    assert submit(client, key, uid=ADMIN).status_code == 403
    for uid in (DONOR, RECIPIENT):
        assert review(client, key, listing, "approve", uid=uid).status_code == 403
        assert review(client, key, listing, "reject", uid=uid).status_code == 403


CALLS = [
    ("SELECT * FROM app_private.pending_listings()", "listing_not_admin"),
    ("SELECT app_private.approve_listing(gen_random_uuid())", "listing_not_admin"),
    ("SELECT app_private.reject_listing(gen_random_uuid(),'x')", "listing_not_admin"),
    (
        "SELECT app_private.submit_listing('ab',null,'packaged',1,'kg','ambient',null,"
        "'{None}',now(),now(),now(),now(),'addr',null,true)",
        "listing_not_donor",
    ),
]


@pytest.mark.parametrize(("sql", "expected"), CALLS)
@pytest.mark.parametrize("uid", [None, RECIPIENT])
def test_functions_check_the_role_themselves(runtime_url, sql, expected, uid):
    engine = create_engine(runtime_url)
    try:
        with engine.connect() as conn:
            if uid:
                conn.execute(
                    text("SELECT set_config('app.user_id', :u, true)"), {"u": uid}
                )
            with pytest.raises(DBAPIError) as exc:
                conn.execute(text(sql))
            assert exc.value.orig.diag.message_primary == expected
    finally:
        engine.dispose()


def test_suspended_admin_is_refused_by_the_function(owner_engine):
    with owner_engine.connect() as conn:
        conn.execute(
            text(
                "UPDATE users SET account_status='suspended' WHERE id=CAST(:u AS uuid)"
            ),
            {"u": ADMIN},
        )
        conn.execute(text("SELECT set_config('app.user_id', :u, true)"), {"u": ADMIN})
        with pytest.raises(DBAPIError) as exc:
            conn.execute(text("SELECT * FROM app_private.pending_listings()"))
        assert exc.value.orig.diag.message_primary == "listing_not_admin"
        conn.rollback()


def test_approval_is_refused_after_the_pickup_window(client, key, owner_engine):
    listing = submit(client, key).json()["id"]
    with owner_engine.begin() as conn:
        conn.execute(
            text(
                "UPDATE listings SET pickup_start = now() - interval '2 hours',"
                " pickup_end = now() - interval '1 hour' WHERE id = CAST(:l AS uuid)"
            ),
            {"l": listing},
        )
    assert review(client, key, listing, "approve").status_code == 409
    assert row(owner_engine, listing)["review_status"] == "pending"


def test_two_admin_decisions_at_once_give_one_result(client, key, owner_engine):
    listing = submit(client, key).json()["id"]
    codes = []

    def decide(action):
        codes.append(review(client, key, listing, action).status_code)

    threads = [
        threading.Thread(target=decide, args=(a,)) for a in ("approve", "reject")
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(codes) == [200, 409]
    assert len(actions(owner_engine, listing)) == 2


def test_unknown_listing_is_404(client, key):
    assert review(client, key, uuid.uuid4(), "approve").status_code == 404
    assert review(client, key, uuid.uuid4(), "reject").status_code == 404


def test_runtime_role_still_cannot_write_listings(runtime_url):
    engine = create_engine(runtime_url)
    try:
        with engine.connect() as conn:
            for privilege in ("INSERT", "UPDATE", "DELETE"):
                assert not conn.execute(
                    text("SELECT has_table_privilege('public.listings', :p)"),
                    {"p": privilege},
                ).scalar()
    finally:
        engine.dispose()
