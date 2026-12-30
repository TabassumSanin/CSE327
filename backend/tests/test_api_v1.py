"""The /api/v1 routes, with the request context replaced by canned data.

Checks the column projections (A7 session 1 D8), default-deny roles, and that
the route SQL itself adds no ownership filter (RLS does that).
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from app.api.v1 import routes
from app.api.v1.schemas import ClaimOut, ListingOut, MeOut
from app.identity import context as ctx
from app.main import app

USER = uuid.UUID("e096a60b-e5c1-550e-af49-0d55194ab23d")
NOW = datetime(2026, 12, 18, 12, 0, tzinfo=UTC)

SENSITIVE_LISTING = {
    "pickup_address",
    "pickup_location",
    "pickup_instructions",
    "transport_notes",
    "donor_user_id",
}
SENSITIVE_CLAIM = {
    "pickup_code_hash",
    "pickup_code_attempts",
    "admin_override_by_user_id",
    "admin_override_at",
    "admin_override_reason",
    "recipient_user_id",
}


def test_response_models_exclude_sensitive_columns():
    assert not SENSITIVE_LISTING & set(ListingOut.model_fields)
    assert not SENSITIVE_CLAIM & set(ClaimOut.model_fields)
    assert set(MeOut.model_fields) == {
        "id",
        "full_name",
        "role",
        "account_status",
        "memberships",
    }


@pytest.mark.parametrize(
    "sql", [routes._LISTINGS, routes._CLAIMS, routes._MY_MEMBERSHIPS]
)
def test_route_sql_has_no_where_clause_rls_decides(sql):
    text_sql = str(sql).upper()
    # The only WHERE allowed is inside the claims side-label subquery.
    outer = text_sql.split("CASE")[0] + text_sql.split("END AS SIDE")[-1]
    assert " WHERE " not in outer


class CannedSession:
    def __init__(self, rows):
        self.rows = rows

    def execute(self, statement, params=None):
        sql = str(statement)
        key = (
            "memberships"
            if "organisation_members" in sql and "FROM public.claims" not in sql
            else "claims"
            if "FROM public.claims" in sql
            else "listings"
        )
        rows = self.rows[key]

        class R:
            def mappings(self_inner):
                return self_inner

            def all(self_inner):
                return rows

        return R()


def client_with(role="donor", rows=None):
    rows = rows or {"memberships": [], "listings": [], "claims": []}
    context = ctx.RequestContext(
        session=CannedSession(rows),
        user=ctx.CurrentUser(
            id=USER, full_name="Test Donor", role=role, account_status="active"
        ),
        org_id=None,
    )
    app.dependency_overrides[ctx.get_request_context] = lambda: context
    return TestClient(app)


@pytest.fixture(autouse=True)
def clear_overrides():
    yield
    app.dependency_overrides.clear()


def test_me_returns_profile_and_memberships():
    org = uuid.uuid4()
    client = client_with(
        rows={
            "memberships": [
                {
                    "organisation_id": org,
                    "member_role": "owner",
                    "status": "active",
                    "organisation_name": "Hope Community Kitchen",
                    "organisation_verified": True,
                    "rejection_reason": None,
                }
            ],
            "listings": [],
            "claims": [],
        }
    )
    body = client.get("/api/v1/me").json()
    assert body["id"] == str(USER) and body["role"] == "donor"
    assert body["memberships"] == [
        {
            "organisation_id": str(org),
            "member_role": "owner",
            "status": "active",
            "organisation_name": "Hope Community Kitchen",
            "organisation_verified": True,
            "rejection_reason": None,
        }
    ]


def test_membership_with_hidden_organisation_is_unnamed_and_unverified():
    """FE claims D2: a hidden organisation row gives NULL / false, never an error."""
    org = uuid.uuid4()
    body = (
        client_with(
            rows={
                "memberships": [
                    {
                        "organisation_id": org,
                        "member_role": "staff",
                        "status": "pending",
                        "organisation_name": None,
                        "organisation_verified": False,
                        "rejection_reason": None,
                    }
                ],
                "listings": [],
                "claims": [],
            }
        )
        .get("/api/v1/me")
        .json()
    )
    assert body["memberships"][0]["organisation_name"] is None
    assert body["memberships"][0]["organisation_verified"] is False


def test_projection_additions_are_in_the_sql():
    """FE claims D2-D4: the new fields are selected, still without a WHERE clause."""
    memberships = str(routes._MY_MEMBERSHIPS)
    assert "LEFT JOIN public.organisations" in memberships
    assert "organisation_verified" in memberships
    assert "description" in str(routes._LISTINGS)
    assert "description" in str(routes._LISTING_ONE)
    for sql in (str(routes._CLAIMS), str(routes._CLAIM_ONE)):
        assert "LEFT JOIN public.listings" in sql
        assert "listing_title" in sql and "recipient_organisation_name" in sql


def test_listings_projection_drops_sensitive_columns_even_if_selected():
    row = {
        "id": uuid.uuid4(),
        "title": "Rice",
        "category": "cooked_meals",
        "quantity_total": Decimal("10.00"),
        "quantity_unit": "kg",
        "available_quantity": Decimal("4.50"),
        "allergens": [],
        "safe_until": NOW,
        "pickup_start": NOW,
        "pickup_end": NOW,
        "status": "published",
        "review_status": "approved",
        "organisation_id": None,
        "is_own": False,
        "pickup_address": "should never appear",
    }
    # The row deliberately carries pickup_address, as if the SELECT were widened
    # by mistake. The response model must still drop it.
    client = client_with(rows={"memberships": [], "listings": [row], "claims": []})
    body = client.get("/api/v1/listings").json()
    assert "should never appear" not in str(body)
    assert body[0]["available_quantity"] == 4.5
    assert not SENSITIVE_LISTING & set(body[0])


def test_claims_projection():
    row = {
        "id": uuid.uuid4(),
        "listing_id": uuid.uuid4(),
        "status": "reserved",
        "quantity_reserved": Decimal("2.00"),
        "reserved_at": NOW,
        "expires_at": NOW,
        "collected_at": None,
        "side": "recipient",
    }
    body = (
        client_with(rows={"memberships": [], "listings": [], "claims": [row]})
        .get("/api/v1/claims")
        .json()
    )
    assert body[0]["side"] == "recipient"
    assert not SENSITIVE_CLAIM & set(body[0])


@pytest.mark.parametrize("path", ["/api/v1/me", "/api/v1/listings", "/api/v1/claims"])
@pytest.mark.parametrize("role", ["donor", "recipient", "admin"])
def test_all_signed_in_roles_allowed(path, role):
    assert client_with(role=role).get(path).status_code == 200


@pytest.mark.parametrize("path", ["/api/v1/me", "/api/v1/listings", "/api/v1/claims"])
def test_unknown_role_is_denied_by_default(path):
    assert client_with(role="service").get(path).status_code == 403


def test_require_role_denies_unlisted_role():
    checker = ctx.require_role("admin")
    context = ctx.RequestContext(
        session=None,
        org_id=None,
        user=ctx.CurrentUser(
            id=USER, full_name="x", role="donor", account_status="active"
        ),
    )
    with pytest.raises(Exception) as exc:
        checker(context)
    assert getattr(exc.value, "status_code", None) == 403
