"""Recipient requests and admin decisions against real PostgreSQL."""

from __future__ import annotations

import threading
import uuid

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
from sqlalchemy.orm import sessionmaker

from app.identity import context as ctx
from app.identity.supabase_jwt import SupabaseJWTVerifier
from app.main import app

pytestmark = pytest.mark.pg

ADMIN = "4adbaa2f-5a69-59b1-858a-f48692c8d246"
DONOR = "e096a60b-e5c1-550e-af49-0d55194ab23d"
HOPE = "5c4c8696-cd80-5dcd-95ba-ea53150681ae"
BRIGHT_FUTURES = "67355673-d561-50a5-b3a3-9a52a94e1178"
UNVERIFIED = "9e87984e-8dda-5989-8a0c-60e9008c5ef3"
UNVERIFIED_REQUEST = "bba70c8c-ba11-53fb-a70d-871caf2e3f60"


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


@pytest.fixture
def person(owner_engine):
    """A new recipient without an organisation; removed again afterwards."""
    user = str(uuid.uuid4())
    params = {"id": user, "email": f"{user}@example.com"}
    with owner_engine.begin() as conn:
        conn.execute(
            text("INSERT INTO auth.users (id, email) VALUES (:id, :email)"), params
        )
        conn.execute(
            text(
                "INSERT INTO users (id, full_name, role)"
                " VALUES (:id, 'New Recipient', 'recipient')"
            ),
            params,
        )
    yield user
    mine = "(SELECT id FROM organisation_members WHERE user_id = :id)"
    with owner_engine.begin() as conn:
        for statement in (
            f"DELETE FROM activity_logs WHERE actor_user_id = :id"
            f" OR entity_id IN {mine}"
            " OR entity_id IN (SELECT id FROM claims WHERE recipient_user_id = :id)",
            "UPDATE listings SET reserved_quantity = reserved_quantity - c.q FROM"
            " (SELECT listing_id, sum(quantity_reserved) AS q FROM claims"
            " WHERE recipient_user_id = :id AND status = 'provisional'"
            " GROUP BY listing_id) c WHERE c.listing_id = listings.id",
            "DELETE FROM claims WHERE recipient_user_id = :id",
            "DELETE FROM organisation_members WHERE user_id = :id",
            "DELETE FROM users WHERE id = :id",
            "DELETE FROM auth.users WHERE id = :id",
        ):
            conn.execute(text(statement), {"id": user})


def call(client, key, user, method, path, body=None, org=None):
    headers = {"Authorization": f"Bearer {mint(key, make_claims(user))}"}
    if org:
        headers["X-Organisation-Id"] = org
    return client.request(method, f"/api/v1{path}", json=body, headers=headers)


def ask(client, key, user, org=HOPE):
    return call(client, key, user, "POST", "/memberships", {"organisation_id": org})


def my_request(client, key, name="New Recipient"):
    rows = call(client, key, ADMIN, "GET", "/admin/memberships/pending").json()
    return [row for row in rows if row["full_name"] == name]


def decide(client, key, membership, action, user=ADMIN):
    path = f"/admin/memberships/{membership}/{action}"
    body = {"reason": "Not known to this organisation"} if action == "reject" else None
    return call(client, key, user, "POST", path, body)


def actions(owner_engine, membership):
    with owner_engine.connect() as conn:
        return (
            conn.execute(
                text(
                    "SELECT action FROM activity_logs"
                    " WHERE entity_id = CAST(:id AS uuid) ORDER BY created_at"
                ),
                {"id": membership},
            )
            .scalars()
            .all()
        )


def a_listing(client, key, user):
    rows = call(client, key, user, "GET", "/listings").json()
    return next(row["id"] for row in rows if (row["available_quantity"] or 0) >= 1)


def test_request_approve_and_reserve(client, key, person, owner_engine):
    claim = {"listing_id": a_listing(client, key, person), "quantity": "1"}

    def reserve():
        return call(client, key, person, "POST", "/claims", claim, org=HOPE)

    assert reserve().status_code == 403
    orgs = call(client, key, person, "GET", "/organisations/joinable").json()
    assert HOPE in {row["id"] for row in orgs}
    assert UNVERIFIED not in {row["id"] for row in orgs}

    assert ask(client, key, person).status_code == 201
    assert reserve().status_code == 403  # a request alone gives nothing
    (row,) = my_request(client, key)
    assert set(row) == {"id", "full_name", "organisation_name", "requested_at"}
    assert row["organisation_name"] == "Hope Community Kitchen"

    assert decide(client, key, row["id"], "approve").status_code == 200
    assert my_request(client, key) == []
    (member,) = call(client, key, person, "GET", "/me").json()["memberships"]
    assert (member["status"], member["member_role"]) == ("active", "staff")
    assert member["organisation_verified"] is True
    assert reserve().status_code == 201
    assert actions(owner_engine, row["id"]) == [
        "membership_requested",
        "membership_approved",
    ]


def test_reject_then_ask_again(client, key, person):
    assert ask(client, key, person).status_code == 201
    (row,) = my_request(client, key)
    assert decide(client, key, row["id"], "reject").status_code == 200
    (member,) = call(client, key, person, "GET", "/me").json()["memberships"]
    assert member["status"] == "rejected"
    assert member["rejection_reason"] == "Not known to this organisation"
    assert decide(client, key, row["id"], "approve").status_code == 409
    assert ask(client, key, person).status_code == 201
    assert my_request(client, key)[0]["id"] == row["id"]


def test_one_open_request_and_no_second_organisation(client, key, person):
    assert ask(client, key, person).status_code == 201
    assert ask(client, key, person).status_code == 409
    assert ask(client, key, person, BRIGHT_FUTURES).status_code == 409
    (row,) = my_request(client, key)
    decide(client, key, row["id"], "approve")
    assert ask(client, key, person, BRIGHT_FUTURES).status_code == 409


def test_a_suspended_member_cannot_ask_again(client, key, person, owner_engine):
    ask(client, key, person)
    (row,) = my_request(client, key)
    decide(client, key, row["id"], "approve")
    with owner_engine.begin() as conn:
        conn.execute(
            text("UPDATE organisation_members SET status = 'suspended' WHERE id = :id"),
            {"id": row["id"]},
        )
    assert ask(client, key, person).status_code == 409


def test_unknown_or_unverified_organisations_are_refused(client, key, person):
    assert ask(client, key, person, UNVERIFIED).status_code == 409
    assert ask(client, key, person, str(uuid.uuid4())).status_code == 409


def test_nobody_else_can_decide(client, key, person):
    ask(client, key, person)
    (row,) = my_request(client, key)
    for user in (person, DONOR):
        assert decide(client, key, row["id"], "approve", user).status_code == 403
    assert len(my_request(client, key)) == 1
    assert decide(client, key, str(uuid.uuid4()), "approve").status_code == 404


def test_owners_of_unverified_organisations_stay_out_of_this_queue(client, key):
    rows = call(client, key, ADMIN, "GET", "/admin/memberships/pending").json()
    assert UNVERIFIED_REQUEST not in {row["id"] for row in rows}
    assert decide(client, key, UNVERIFIED_REQUEST, "approve").status_code == 409


def run_together(*jobs):
    results = []
    threads = [
        threading.Thread(target=lambda job=job: results.append(job().status_code))
        for job in jobs
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return sorted(results)


def test_requests_and_decisions_at_the_same_time(client, key, person, owner_engine):
    assert run_together(
        lambda: ask(client, key, person),
        lambda: ask(client, key, person, BRIGHT_FUTURES),
        lambda: ask(client, key, person),
    ) == [201, 409, 409]
    (row,) = my_request(client, key)
    assert run_together(
        lambda: decide(client, key, row["id"], "approve"),
        lambda: decide(client, key, row["id"], "reject"),
    ) == [200, 409]
    assert len(actions(owner_engine, row["id"])) == 2


def test_the_database_itself_checks_the_role(runtime_url, person):
    engine = create_engine(runtime_url)
    calls = [
        (DONOR, "joinable_organisations()", "member_not_recipient"),
        (ADMIN, f"request_membership('{HOPE}')", "member_not_recipient"),
        (person, "pending_memberships()", "member_not_admin"),
        (person, f"decide_membership('{HOPE}', true)", "member_not_admin"),
        ("", "pending_memberships()", "member_not_admin"),
    ]
    try:
        for user, function, message in calls:
            with engine.connect() as conn:
                conn.execute(
                    text("SELECT set_config('app.user_id', :u, true)"), {"u": user}
                )
                with pytest.raises(Exception) as caught:
                    conn.execute(text(f"SELECT * FROM app_private.{function}"))
                assert caught.value.orig.diag.message_primary == message
    finally:
        engine.dispose()
