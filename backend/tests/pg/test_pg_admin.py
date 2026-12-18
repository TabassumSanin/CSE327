"""Admin dashboard and reservations against real PostgreSQL."""

from __future__ import annotations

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
RECIPIENT = "faa3c9ae-e01a-52a2-b2d1-4d5c388f5ce5"
FUNCTIONS = ["admin_overview", "admin_claims"]


@pytest.fixture(scope="module")
def key():
    return KeyPair("EC")


@pytest.fixture(scope="module")
def client(key, runtime_url):
    engine = create_engine(runtime_url)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    jwk_client, _ = fake_jwk_client(key)
    verifier = SupabaseJWTVerifier(TEST_SUPABASE_URL, key_source=jwk_client)
    app.dependency_overrides[ctx.get_verifier] = lambda: verifier
    app.dependency_overrides[ctx.get_session_factory] = lambda: factory
    yield TestClient(app)
    app.dependency_overrides.clear()
    engine.dispose()


def get(client, key, path, user=ADMIN):
    token = mint(key, make_claims(user))
    return client.get(
        f"/api/v1/admin/{path}", headers={"Authorization": f"Bearer {token}"}
    )


def scalar(owner_engine, sql, **params):
    with owner_engine.connect() as conn:
        return conn.execute(text(sql), params).scalar()


def test_overview_matches_the_tables(client, key, owner_engine):
    data = get(client, key, "overview").json()
    sent = "FROM listings WHERE (status <> 'draft' OR submitted_at IS NOT NULL)"
    expected = {
        "users": "SELECT count(*) FROM users",
        "donations": f"SELECT count(*) {sent}",
        "pending_reviews": f"SELECT count(*) {sent} AND status = 'draft'"
        " AND review_status = 'pending'",
        "completed_collections": "SELECT count(*) FROM claims"
        " WHERE status = 'completed'",
        "active_reservations": "SELECT count(*) FROM claims WHERE expires_at >= now()"
        " AND status NOT IN ('completed', 'cancelled', 'expired')",
    }
    for name, sql in expected.items():
        assert data[name] == scalar(owner_engine, sql), name
    assert sum(row["count"] for row in data["categories"]) == data["donations"]
    assert 0 < len(data["recent_donations"]) <= 6
    assert 0 < len(data["recent_users"]) <= 6
    for rows in (data["recent_donations"], data["recent_users"]):
        dates = [row["created_at"] for row in rows]
        assert dates == sorted(dates, reverse=True)


def test_pending_reviews_matches_the_review_queue(client, key):
    queue = get(client, key, "listings/pending").json()
    assert get(client, key, "overview").json()["pending_reviews"] == len(queue)


def test_claims_lists_every_reservation_newest_first(client, key, owner_engine):
    rows = get(client, key, "claims").json()
    assert len(rows) == scalar(owner_engine, "SELECT count(*) FROM claims")
    dates = [row["reserved_at"] for row in rows]
    assert dates == sorted(dates, reverse=True)
    assert all(row["donor_name"] and row["recipient_name"] for row in rows)


def test_an_ended_hold_is_shown_as_expired_without_changing_it(
    client, key, owner_engine
):
    with owner_engine.connect() as conn:
        claim = conn.execute(
            text(
                "INSERT INTO claims (listing_id, recipient_user_id, quantity_reserved,"
                " status, reserved_at, expires_at)"
                " SELECT listing_id, recipient_user_id, 1, 'provisional',"
                " now() - interval '2 hours', now() - interval '1 hour'"
                " FROM claims LIMIT 1 RETURNING id"
            )
        ).scalar_one()
        conn.commit()
    try:
        rows = {row["id"]: row for row in get(client, key, "claims").json()}
        assert rows[str(claim)]["status"] == "expired"
        stored = "SELECT status::text FROM claims WHERE id = CAST(:id AS uuid)"
        assert scalar(owner_engine, stored, id=str(claim)) == "provisional"
    finally:
        with owner_engine.begin() as conn:
            conn.execute(
                text("DELETE FROM claims WHERE id = CAST(:id AS uuid)"),
                {"id": str(claim)},
            )


@pytest.mark.parametrize("path", ["overview", "claims"])
@pytest.mark.parametrize("user", [DONOR, RECIPIENT])
def test_other_roles_are_refused(client, key, path, user):
    assert get(client, key, path, user).status_code == 403


@pytest.mark.parametrize("function", FUNCTIONS)
@pytest.mark.parametrize("user", [DONOR, RECIPIENT, ""])
def test_the_database_itself_refuses_other_roles(runtime_url, function, user):
    engine = create_engine(runtime_url)
    try:
        with engine.begin() as conn:
            conn.execute(
                text("SELECT set_config('app.user_id', :u, true)"), {"u": user}
            )
            with pytest.raises(DBAPIError) as caught:
                conn.execute(text(f"SELECT * FROM app_private.{function}()"))
            assert caught.value.orig.diag.message_primary == "admin_only"
            conn.rollback()
    finally:
        engine.dispose()


def test_no_private_values_are_returned(client, key, owner_engine):
    body = get(client, key, "overview").text + get(client, key, "claims").text
    with owner_engine.connect() as conn:
        values = conn.execute(
            text(
                "SELECT email FROM auth.users UNION SELECT phone FROM users"
                " UNION SELECT pickup_address FROM listings"
                " UNION SELECT pickup_code_hash FROM claims"
            )
        ).scalars()
        for value in values:
            assert not value or value not in body
