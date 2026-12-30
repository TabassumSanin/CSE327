"""Demands, matches, cancelling, accounts and reports on real PostgreSQL."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import text

# The client and person fixtures and helpers are shared with the requests tests.
from test_pg_memberships import (
    ADMIN,
    DONOR,
    HOPE,
    ask,
    call,
    client,  # noqa: F401
    decide,
    key,  # noqa: F401
    my_request,
    person,  # noqa: F401
    run_together,
)

pytestmark = pytest.mark.pg
DEMAND = {
    "category": "packaged",
    "quantity": "10",
    "unit": "boxes",
    "urgency": "high",
    "dietary_needs": ["Halal"],
    "transport": "van",
}


@pytest.fixture
def member(client, key, person, owner_engine):  # noqa: F811
    """A recipient who is approved for Hope Community Kitchen."""
    ask(client, key, person)
    (row,) = my_request(client, key)
    assert decide(client, key, row["id"], "approve").status_code == 200
    yield person
    with owner_engine.begin() as conn:
        conn.execute(
            text("DELETE FROM demands WHERE recipient_user_id = :id"), {"id": person}
        )


@pytest.fixture
def donor(owner_engine):
    user = str(uuid.uuid4())
    params = {"id": user, "email": f"{user}@example.com"}
    with owner_engine.begin() as conn:
        conn.execute(
            text("INSERT INTO auth.users (id, email) VALUES (:id, :email)"), params
        )
        conn.execute(
            text(
                "INSERT INTO users (id, full_name, role)"
                " VALUES (:id, 'New Donor', 'donor')"
            ),
            params,
        )
    yield user
    mine = "(SELECT id FROM listings WHERE donor_user_id = :id)"
    with owner_engine.begin() as conn:
        for statement in (
            "DELETE FROM activity_logs WHERE actor_user_id = :id OR entity_id = :id"
            f" OR entity_id IN {mine} OR entity_id IN"
            f" (SELECT id FROM claims WHERE listing_id IN {mine})",
            f"DELETE FROM claims WHERE listing_id IN {mine}",
            "DELETE FROM listings WHERE donor_user_id = :id",
            "DELETE FROM users WHERE id = :id",
            "DELETE FROM auth.users WHERE id = :id",
        ):
            conn.execute(text(statement), {"id": user})


def food(client, key, donor, publish=True, **changes):  # noqa: F811
    now = datetime.now(UTC)
    body = {
        "title": "Gap test boxes",
        "category": "packaged",
        "quantity": "10",
        "unit": "boxes",
        "storage": "ambient",
        "allergens": ["Gluten"],
        "prepared_at": (now - timedelta(hours=2)).isoformat(),
        "safe_until": (now + timedelta(days=5)).isoformat(),
        "pickup_start": (now + timedelta(hours=1)).isoformat(),
        "pickup_end": (now + timedelta(days=1)).isoformat(),
        "pickup_address": "12 Test Road, Dhaka",
        "food_safety_declared": True,
        **changes,
    }
    created = call(client, key, donor, "POST", "/listings", body)
    assert created.status_code == 201, created.text
    listing = created.json()["id"]
    if publish:
        path = f"/admin/listings/{listing}/approve"
        assert call(client, key, ADMIN, "POST", path).status_code == 200
    return listing


def reserve(client, key, user, listing, quantity="4"):  # noqa: F811
    body = {"listing_id": listing, "quantity": quantity}
    return call(client, key, user, "POST", "/claims", body, org=HOPE)


def cancel(client, key, user, listing, reason="Food was used"):  # noqa: F811
    path = f"/listings/{listing}/cancel"
    return call(client, key, user, "POST", path, {"reason": reason})


def status_of(owner_engine, table, row_id, column="status"):
    with owner_engine.connect() as conn:
        return conn.execute(
            text(f"SELECT {column}::text FROM {table} WHERE id = CAST(:id AS uuid)"),
            {"id": row_id},
        ).scalar_one()


def mismatches(owner_engine):
    with owner_engine.connect() as conn:
        return conn.execute(
            text(
                "SELECT count(*) FROM listings l WHERE l.reserved_quantity <>"
                " COALESCE((SELECT sum(c.quantity_reserved) FROM claims c"
                " WHERE c.listing_id = l.id AND c.status IN ('provisional',"
                " 'reserved', 'on_the_way', 'awaiting_confirmation')), 0)"
            )
        ).scalar_one()


def set_status(client, key, user, action, by=ADMIN, reason="Test"):  # noqa: F811
    path = f"/admin/users/{user}/{action}"
    return call(client, key, by, "POST", path, {"reason": reason})


def test_demand_limit_close_and_match(client, key, member, donor):  # noqa: F811
    listing = food(client, key, donor)
    post = lambda: call(client, key, member, "POST", "/demands", DEMAND)  # noqa: E731
    assert run_together(post, post, post, post) == [201, 201, 201, 409]
    rows = call(client, key, member, "GET", "/demands").json()
    assert [row["status"] for row in rows] == ["open"] * 3
    matches = call(client, key, member, "GET", "/matches").json()
    (match,) = [row for row in matches if row["listing_id"] == listing]
    # shelf 30 + quantity 20 + dietary 5 + priority 7.5 of 70
    assert (match["score"], match["ask_donor"]) == (89, ["Halal"])

    path = f"/demands/{rows[0]['id']}/close"
    assert call(client, key, donor, "POST", path).status_code == 403
    assert call(client, key, member, "POST", path).status_code == 200
    assert call(client, key, member, "POST", path).status_code == 409
    assert post().status_code == 201

    # Food this person already holds is no longer suggested.
    assert reserve(client, key, member, listing).status_code == 201
    matches = call(client, key, member, "GET", "/matches").json()
    assert listing not in {row["listing_id"] for row in matches}


def test_demand_needs_an_organisation_and_valid_values(client, key, person, member):  # noqa: F811
    bad = [
        {"quantity": "0"},
        {"unit": "tons"},
        {"urgency": "now"},
        {"needed_by": "2026-01-01T00:00:00Z"},
        {"organisation_id": HOPE},
    ]
    for change in bad:
        response = call(client, key, member, "POST", "/demands", {**DEMAND, **change})
        assert response.status_code == 422, change


def test_demand_without_an_organisation(client, key, person):  # noqa: F811
    assert call(client, key, person, "POST", "/demands", DEMAND).status_code == 403


def test_an_old_demand_is_expired_and_frees_a_place(client, key, member, owner_engine):  # noqa: F811
    for _ in range(3):
        call(client, key, member, "POST", "/demands", DEMAND)
    with owner_engine.begin() as conn:
        conn.execute(
            text(
                "UPDATE demands SET created_at = now() - interval '25 hours',"
                " expires_at = now() - interval '1 hour' WHERE recipient_user_id = :id"
            ),
            {"id": member},
        )
    rows = call(client, key, member, "GET", "/demands").json()
    assert {row["status"] for row in rows} == {"expired"}
    assert call(client, key, member, "POST", "/demands", DEMAND).status_code == 201


def test_donor_cancels_a_reserved_listing(client, key, member, donor, owner_engine):  # noqa: F811
    listing = food(client, key, donor)
    claim = reserve(client, key, member, listing).json()["id"]
    assert cancel(client, key, DONOR, listing).status_code == 404
    assert cancel(client, key, donor, listing, " ").status_code == 422
    assert cancel(client, key, donor, listing).status_code == 200
    assert status_of(owner_engine, "listings", listing) == "cancelled"
    assert status_of(owner_engine, "claims", claim) == "cancelled"
    assert mismatches(owner_engine) == 0
    assert cancel(client, key, donor, listing).status_code == 409
    notes = call(client, key, member, "GET", "/notifications").json()
    assert ("listing_cancelled", "Gap test boxes") in {
        (note["action"], note["subject"]) for note in notes
    }


def test_donor_cancels_a_waiting_listing(client, key, donor, owner_engine):  # noqa: F811
    listing = food(client, key, donor, publish=False)
    assert cancel(client, key, donor, listing).status_code == 200
    path = f"/admin/listings/{listing}/approve"
    assert call(client, key, ADMIN, "POST", path).status_code == 409


def test_at_most_three_active_reservations(client, key, member, donor, owner_engine):  # noqa: F811
    listings = [food(client, key, donor) for _ in range(4)]
    jobs = [lambda item=item: reserve(client, key, member, item) for item in listings]
    assert run_together(*jobs) == [201, 201, 201, 409]
    assert mismatches(owner_engine) == 0


def test_suspend_a_recipient_and_reactivate(client, key, member, donor, owner_engine):  # noqa: F811
    listing = food(client, key, donor)
    claim = reserve(client, key, member, listing).json()["id"]
    call(client, key, member, "POST", "/demands", DEMAND)
    assert set_status(client, key, member, "suspend", by=donor).status_code == 403
    assert set_status(client, key, member, "suspend").status_code == 200
    assert call(client, key, member, "GET", "/me").status_code == 403
    assert status_of(owner_engine, "claims", claim) == "cancelled"
    assert status_of(owner_engine, "listings", listing) == "published"
    assert mismatches(owner_engine) == 0
    assert set_status(client, key, member, "suspend").status_code == 409
    assert set_status(client, key, member, "reactivate").status_code == 200
    rows = call(client, key, member, "GET", "/demands").json()
    assert [row["status"] for row in rows] == ["closed"]


def test_suspend_a_donor(client, key, member, donor, owner_engine):  # noqa: F811
    listing = food(client, key, donor)
    waiting = food(client, key, donor, publish=False)
    claim = reserve(client, key, member, listing).json()["id"]
    assert set_status(client, key, donor, "suspend").status_code == 200
    for row_id in (listing, waiting):
        assert status_of(owner_engine, "listings", row_id) == "cancelled"
    assert status_of(owner_engine, "claims", claim) == "cancelled"
    assert mismatches(owner_engine) == 0


def test_administrators_and_unknown_users_cannot_be_suspended(client, key):  # noqa: F811
    assert set_status(client, key, ADMIN, "suspend").status_code == 409
    assert set_status(client, key, str(uuid.uuid4()), "suspend").status_code == 404
    assert set_status(client, key, DONOR, "suspend", reason="").status_code == 422


def test_admin_lists_and_report_match_the_tables(client, key, owner_engine):  # noqa: F811
    users = call(client, key, ADMIN, "GET", "/admin/users").json()
    donations = call(client, key, ADMIN, "GET", "/admin/donations").json()
    report = call(client, key, ADMIN, "GET", "/admin/report").json()
    with owner_engine.connect() as conn:

        def one(sql):
            return conn.execute(text(sql)).scalar_one()

        assert len(users) == one("SELECT count(*) FROM users")
        assert len(donations) == one(
            "SELECT count(*) FROM listings WHERE status <> 'draft'"
            " OR submitted_at IS NOT NULL"
        )
        done = "FROM claims WHERE status = 'completed'"
        assert report["pickups"] == one(f"SELECT count(*) {done}")
        kg = float(one(f"SELECT coalesce(sum(collected_weight_kg), 0) {done}"))
        assert report["kg"] == kg
        assert report["meals"] == int(kg / 0.4 + 1e-9)
    assert len(report["months"]) == 6
    assert not any("email" in row or "phone" in row for row in users)


@pytest.mark.parametrize("path", ["/admin/users", "/admin/donations", "/admin/report"])
def test_admin_pages_are_for_administrators(client, key, path):  # noqa: F811
    assert call(client, key, DONOR, "GET", path).status_code == 403


def test_notifications_are_about_my_own_things(client, key, member, donor):  # noqa: F811
    listing = food(client, key, donor)
    reserve(client, key, member, listing)
    mine = call(client, key, donor, "GET", "/notifications").json()
    assert [note["action"] for note in mine] == ["claim_created", "listing_approved"]
    theirs = call(client, key, member, "GET", "/notifications").json()
    assert [note["action"] for note in theirs] == ["membership_approved"]
    assert call(client, key, ADMIN, "GET", "/notifications").status_code == 403
