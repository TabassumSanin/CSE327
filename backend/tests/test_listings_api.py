"""Listing submission and review routes, without PostgreSQL (listings session 1).

The database rules are tested in tests/pg/test_pg_listings.py. Here: the HTTP
contract, request validation, role checks and error mapping.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import DBAPIError

from app.api.v1.schemas import PendingListingOut
from app.identity import context as ctx
from app.listings import service
from app.main import app

USER = uuid.UUID("e096a60b-e5c1-550e-af49-0d55194ab23d")
LISTING = uuid.uuid4()
NOW = datetime(2026, 12, 19, 12, 0, tzinfo=UTC)

BODY = {
    "title": "Biscuit boxes",
    "description": "Sealed biscuits",
    "category": "packaged",
    "quantity": "10",
    "unit": "boxes",
    "storage": "ambient",
    "allergens": ["Gluten"],
    "prepared_at": "2026-12-18T06:00:00Z",
    "safe_until": "2026-12-30T06:00:00Z",
    "pickup_start": "2026-12-20T06:00:00Z",
    "pickup_end": "2026-12-21T06:00:00Z",
    "pickup_address": "12 Test Road, Dhaka",
    "food_safety_declared": True,
}
LISTING_ROW = {
    "id": LISTING,
    "title": "Biscuit boxes",
    "description": None,
    "category": "packaged",
    "quantity_total": Decimal("10"),
    "quantity_unit": "boxes",
    "available_quantity": Decimal("0"),
    "allergens": ["Gluten"],
    "safe_until": NOW,
    "pickup_start": NOW,
    "pickup_end": NOW,
    "status": "draft",
    "review_status": "pending",
    "organisation_id": None,
    "is_own": True,
    "rejection_reason": None,
}
PENDING_ROW = {
    "id": LISTING,
    "title": "Biscuit boxes",
    "description": None,
    "category": "packaged",
    "quantity_total": Decimal("10"),
    "quantity_unit": "boxes",
    "storage_condition": "ambient",
    "temperature_c": None,
    "allergens": ["Gluten"],
    "prepared_at": NOW,
    "rule_safe_until": NOW,
    "safe_until": NOW,
    "pickup_start": NOW,
    "pickup_end": NOW,
    "pickup_address": "12 Test Road, Dhaka",
    "submitted_at": NOW,
    "donor_name": "Test Donor",
    "organisation_name": None,
}


class FakeSession:
    def __init__(self, row=LISTING_ROW, error=None):
        self.row = row
        self.error = error
        self.statements: list[str] = []
        self.params: list[dict] = []

    def execute(self, statement, params=None):
        self.statements.append(str(statement))
        self.params.append(params or {})
        if self.error is not None:
            raise self.error
        outer = self

        class Result:
            def scalar_one(self):
                return str(LISTING)

            def mappings(self):
                return self

            def one(self):
                return outer.row

            def all(self):
                return [outer.row]

        return Result()


def client_for(session, role):
    context = ctx.RequestContext(
        session=session,
        user=ctx.CurrentUser(
            id=USER, full_name="Test User", role=role, account_status="active"
        ),
        org_id=None,
    )
    app.dependency_overrides[ctx.get_request_context] = lambda: context
    return TestClient(app)


@pytest.fixture(autouse=True)
def clear_overrides():
    yield
    app.dependency_overrides.clear()


def db_error(sqlstate, message=None):
    orig = SimpleNamespace(
        sqlstate=sqlstate,
        diag=SimpleNamespace(message_primary=message, constraint_name=None),
    )
    return DBAPIError("SELECT 1", {}, orig)


@pytest.mark.parametrize(
    ("key", "status"),
    [
        ("listing_not_donor", 403),
        ("listing_not_admin", 403),
        ("listing_invalid", 422),
        ("listing_temperature_required", 422),
        ("listing_prepared_in_future", 422),
        ("listing_safe_time_past", 422),
        ("listing_safe_time_too_long", 422),
        ("listing_bad_pickup", 422),
        ("listing_not_found", 404),
        ("listing_not_pending", 409),
        ("listing_too_late", 409),
        ("listing_incomplete", 409),
        ("listing_bad_reason", 422),
    ],
)
def test_error_keys_map_to_fixed_statuses(key, status):
    mapped = service.map_database_error(db_error("P0001", key))
    assert mapped is not None and mapped.status_code == status
    assert key not in mapped.detail


@pytest.mark.parametrize(
    "error", [db_error("P0001", "other"), db_error("23514", "check"), db_error(None)]
)
def test_unknown_errors_are_not_mapped(error):
    assert service.map_database_error(error) is None


def test_submit_calls_the_function_and_returns_the_listing():
    session = FakeSession()
    response = client_for(session, "donor").post("/api/v1/listings", json=BODY)
    assert response.status_code == 201
    assert response.json()["review_status"] == "pending"
    assert session.statements[0].startswith("SELECT app_private.submit_listing(")
    assert session.params[0]["safety_declared"] is True


@pytest.mark.parametrize("role", ["recipient", "admin", "service"])
def test_only_donors_submit(role):
    session = FakeSession()
    response = client_for(session, role).post("/api/v1/listings", json=BODY)
    assert response.status_code == 403 and session.statements == []


@pytest.mark.parametrize("role", ["donor", "recipient", "service"])
def test_only_admins_review(role):
    session = FakeSession()
    client = client_for(session, role)
    base = f"/api/v1/admin/listings/{LISTING}"
    assert client.get("/api/v1/admin/listings/pending").status_code == 403
    assert client.post(f"{base}/approve").status_code == 403
    assert client.post(f"{base}/reject", json={"reason": "x"}).status_code == 403
    assert session.statements == []


@pytest.mark.parametrize(
    "change",
    [
        {"title": " "},
        {"title": "bad\x00title"},
        {"category": "Prepared Food"},
        {"unit": "portions"},
        {"storage": "warm"},
        {"quantity": "0"},
        {"quantity": "1.234"},
        {"allergens": []},
        {"pickup_address": ""},
        {"prepared_at": "2026-12-18T06:00:00"},  # no time zone
        {"food_safety_declared": False},
        {"donor_user_id": str(USER)},
        {"status": "published"},
    ],
)
def test_bad_input_is_422_before_database_work(change):
    session = FakeSession()
    response = client_for(session, "donor").post(
        "/api/v1/listings", json={**BODY, **change}
    )
    assert response.status_code == 422 and session.statements == []


def test_pending_queue_hides_contact_details():
    row = {**PENDING_ROW, "phone": "hidden", "email": "hidden"}
    response = client_for(FakeSession(row=row), "admin").get(
        "/api/v1/admin/listings/pending"
    )
    assert response.status_code == 200 and "hidden" not in response.text
    assert not {"phone", "email", "donor_user_id"} & set(PendingListingOut.model_fields)


def test_approve_and_reject_results():
    client = client_for(FakeSession(), "admin")
    base = f"/api/v1/admin/listings/{LISTING}"
    assert client.post(f"{base}/approve").json()["review_status"] == "approved"
    rejected = client.post(f"{base}/reject", json={"reason": "No label"})
    assert rejected.json()["review_status"] == "rejected"


@pytest.mark.parametrize("reason", ["", "  ", "x" * 501])
def test_reject_needs_a_reason(reason):
    session = FakeSession()
    response = client_for(session, "admin").post(
        f"/api/v1/admin/listings/{LISTING}/reject", json={"reason": reason}
    )
    assert response.status_code == 422 and session.statements == []


def test_database_error_becomes_a_fixed_message():
    session = FakeSession(error=db_error("P0001", "listing_not_pending"))
    response = client_for(session, "admin").post(
        f"/api/v1/admin/listings/{LISTING}/approve"
    )
    assert response.status_code == 409
    assert response.json()["detail"] == "This listing is not waiting for review"
