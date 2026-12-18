"""Claim write routes and error mapping, without PostgreSQL (claims session 1).

The database rules themselves are tested in tests/pg/test_pg_claims.py. Here:
the HTTP contract, request validation, error mapping, and that the backend
never writes tables itself.
"""

from __future__ import annotations

import ast
import re
import uuid
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import DBAPIError

from app.claims import service
from app.identity import context as ctx
from app.main import app

USER = uuid.UUID("faa3c9ae-e01a-52a2-b2d1-4d5c388f5ce5")
ORG = uuid.UUID("67355673-d561-50a5-b3a3-9a52a94e1178")
LISTING = uuid.uuid4()
CLAIM = uuid.uuid4()
NOW = datetime(2026, 12, 18, 12, 0, tzinfo=UTC)
APP_DIR = Path(__file__).resolve().parent.parent / "app"

CLAIM_ROW = {
    "id": CLAIM,
    "listing_id": LISTING,
    "status": "provisional",
    "quantity_reserved": Decimal("1.00"),
    "reserved_at": NOW,
    "expires_at": NOW,
    "collected_at": None,
    "side": "recipient",
}


class FakeSession:
    """Records statements; answers function calls with a scripted value."""

    def __init__(self, scalar=None, row=CLAIM_ROW, error=None):
        self.scalar = scalar
        self.row = row
        self.error = error
        self.statements: list[str] = []

    def execute(self, statement, params=None):
        sql = str(statement)
        self.statements.append(sql)
        if self.error is not None and "app_private.expire" not in sql:
            raise self.error
        outer = self

        class Result:
            def scalar_one(self):
                return outer.scalar

            def mappings(self):
                return self

            def one(self):
                return outer.row

            def one_or_none(self):
                return outer.row

            def all(self):
                return [outer.row] if outer.row else []

        return Result()


def client_for(session, role="recipient", org=ORG):
    context = ctx.RequestContext(
        session=session,
        user=ctx.CurrentUser(
            id=USER, full_name="Test Recipient", role=role, account_status="active"
        ),
        org_id=org,
    )
    app.dependency_overrides[ctx.get_request_context] = lambda: context
    return TestClient(app)


@pytest.fixture(autouse=True)
def clear_overrides():
    yield
    app.dependency_overrides.clear()


def db_error(sqlstate, message=None, constraint=None):
    orig = SimpleNamespace(
        sqlstate=sqlstate,
        diag=SimpleNamespace(message_primary=message, constraint_name=constraint),
    )
    return DBAPIError("SELECT 1", {}, orig)


# --------------------------------------------------------------- error mapping
@pytest.mark.parametrize(
    ("key", "status"),
    [
        ("claim_no_identity", 403),
        ("claim_org_required", 400),
        ("claim_not_eligible", 403),
        ("claim_listing_not_found", 404),
        ("claim_listing_unavailable", 409),
        ("claim_listing_reserved", 409),
        ("claim_bad_quantity", 422),
        ("claim_not_found", 404),
        ("claim_bad_reason", 422),
    ],
)
def test_function_error_keys_map_to_fixed_statuses(key, status):
    mapped = service.map_database_error(db_error("P0001", key))
    assert mapped is not None and mapped.status_code == status
    assert key not in mapped.detail  # never echo database text


def test_active_claim_index_violation_is_409():
    mapped = service.map_database_error(
        db_error("23505", "dup", service.ACTIVE_CLAIM_INDEX)
    )
    assert mapped is not None and mapped.status_code == 409


@pytest.mark.parametrize(
    "error",
    [
        db_error("P0001", "something_else"),
        db_error("23505", "dup", "another_constraint"),
        db_error("23514", "check"),
        db_error(None),
    ],
)
def test_unknown_database_errors_are_not_mapped(error):
    assert service.map_database_error(error) is None


# ------------------------------------------------------------------ routes
def test_create_claim_calls_only_the_function_and_returns_201():
    session = FakeSession(scalar=str(CLAIM))
    response = client_for(session).post(
        "/api/v1/claims", json={"listing_id": str(LISTING), "quantity": "1"}
    )
    assert response.status_code == 201
    assert response.json()["status"] == "provisional"
    assert "app_private.expire_stale_claims" in session.statements[0]
    assert "app_private.create_claim" in session.statements[1]


def test_create_claim_without_organisation_is_400_before_database_work():
    session = FakeSession(scalar=str(CLAIM))
    response = client_for(session, org=None).post(
        "/api/v1/claims", json={"listing_id": str(LISTING), "quantity": "1"}
    )
    assert response.status_code == 400
    assert session.statements == []


@pytest.mark.parametrize("role", ["donor", "admin", "service"])
def test_only_recipients_may_write_claims(role):
    client = client_for(FakeSession(scalar="reserved"), role=role)
    assert (
        client.post(
            "/api/v1/claims", json={"listing_id": str(LISTING), "quantity": "1"}
        ).status_code
        == 403
    )
    assert client.post(f"/api/v1/claims/{CLAIM}/confirm").status_code == 403
    assert (
        client.post(f"/api/v1/claims/{CLAIM}/cancel", json={"reason": "x"}).status_code
        == 403
    )


@pytest.mark.parametrize(
    "body",
    [
        {"listing_id": str(LISTING), "quantity": "0"},
        {"listing_id": str(LISTING), "quantity": "-1"},
        {"listing_id": str(LISTING), "quantity": "1.234"},
        {"listing_id": str(LISTING), "quantity": "123456789.00"},
        {"listing_id": "not-a-uuid", "quantity": "1"},
        {"listing_id": str(LISTING)},
        {"listing_id": str(LISTING), "quantity": "1", "organisation_id": str(ORG)},
    ],
)
def test_create_claim_rejects_bad_input_with_422(body):
    session = FakeSession(scalar=str(CLAIM))
    assert client_for(session).post("/api/v1/claims", json=body).status_code == 422
    assert session.statements == []


@pytest.mark.parametrize("reason", ["", "   ", "x" * 501])
def test_cancel_requires_a_reason(reason):
    session = FakeSession(scalar="cancelled")
    response = client_for(session).post(
        f"/api/v1/claims/{CLAIM}/cancel", json={"reason": reason}
    )
    assert response.status_code == 422
    assert session.statements == []


def test_confirm_success_returns_the_claim():
    session = FakeSession(scalar="reserved", row={**CLAIM_ROW, "status": "reserved"})
    response = client_for(session).post(f"/api/v1/claims/{CLAIM}/confirm")
    assert response.status_code == 200 and response.json()["status"] == "reserved"


@pytest.mark.parametrize("result", sorted(service.STALE_RESULTS))
def test_stale_results_are_409_returned_not_raised(result):
    session = FakeSession(scalar=result)
    path = (
        f"/api/v1/claims/{CLAIM}/cancel"
        if result == "not_active"
        else f"/api/v1/claims/{CLAIM}/confirm"
    )
    response = client_for(session).post(path, json={"reason": "changed plans"})
    assert response.status_code == 409
    assert response.json()["detail"] == service.STALE_RESULTS[result]


def test_function_error_becomes_http_error():
    session = FakeSession(error=db_error("P0001", "claim_listing_reserved"))
    response = client_for(session).post(
        "/api/v1/claims", json={"listing_id": str(LISTING), "quantity": "1"}
    )
    assert response.status_code == 409
    assert "claim_listing_reserved" not in response.text


def test_listing_detail_404_when_rls_hides_it():
    response = client_for(FakeSession(row=None), role="donor").get(
        f"/api/v1/listings/{LISTING}"
    )
    assert response.status_code == 404


def test_listing_detail_rejects_non_uuid():
    assert client_for(FakeSession()).get("/api/v1/listings/abc").status_code == 422


# ------------------------------------------------------------ static checks
def _sql_literals():
    for path in APP_DIR.rglob("*.py"):
        tree = ast.parse(path.read_text(), filename=str(path))
        for node in ast.walk(tree):
            if (
                isinstance(node, ast.Call)
                and getattr(node.func, "id", None) == "text"
                and node.args
                and isinstance(node.args[0], ast.Constant)
            ):
                yield path, node.args[0].value


def test_backend_never_writes_claims_or_listings_directly():
    pattern = re.compile(
        r"\b(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+(public\.)?(claims|listings)\b",
        re.IGNORECASE,
    )
    for path, sql in _sql_literals():
        assert not pattern.search(sql), f"{path.name} writes a table directly"


def test_claim_service_sql_only_calls_app_private_functions():
    statements = [
        service._EXPIRE,
        service._CREATE,
        service._CONFIRM,
        service._CANCEL,
    ]
    for statement in statements:
        sql = str(statement)
        assert sql.startswith("SELECT app_private.")
        assert ":" in sql or "expire" in sql  # bound parameters, no formatting
