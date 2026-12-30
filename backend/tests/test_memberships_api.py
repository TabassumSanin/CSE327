"""Membership routes without PostgreSQL: roles, request shape and errors."""

from __future__ import annotations

import uuid
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import DBAPIError

from app.identity import context as ctx
from app.main import app

ID = str(uuid.uuid4())
RECIPIENT_CALLS = [
    ("GET", "/api/v1/organisations/joinable", None),
    ("POST", "/api/v1/memberships", {"organisation_id": ID}),
]
ADMIN_CALLS = [
    ("GET", "/api/v1/admin/memberships/pending", None),
    ("POST", f"/api/v1/admin/memberships/{ID}/approve", None),
    ("POST", f"/api/v1/admin/memberships/{ID}/reject", {"reason": "No"}),
]


class FakeSession:
    def __init__(self, key=None):
        self.key = key
        self.params = []

    def execute(self, _statement, params=None):
        self.params.append(params)
        if self.key:
            orig = Exception("secret database text")
            orig.sqlstate = "P0001"
            orig.diag = SimpleNamespace(message_primary=self.key)
            raise DBAPIError("SELECT 1", {}, orig)


def client_for(session, role):
    user = ctx.CurrentUser(
        id=uuid.uuid4(), full_name="Test", role=role, account_status="active"
    )
    context = ctx.RequestContext(session=session, user=user, org_id=None)
    app.dependency_overrides[ctx.get_request_context] = lambda: context
    return TestClient(app, raise_server_exceptions=False)


@pytest.fixture(autouse=True)
def clear_overrides():
    yield
    app.dependency_overrides.clear()


@pytest.mark.parametrize(
    ("call", "role"),
    [(call, role) for call in RECIPIENT_CALLS for role in ("donor", "admin")]
    + [(call, role) for call in ADMIN_CALLS for role in ("donor", "recipient")],
)
def test_wrong_roles_never_reach_the_database(call, role):
    session = FakeSession()
    method, path, body = call
    response = client_for(session, role).request(method, path, json=body)
    assert response.status_code == 403
    assert session.params == []


def test_request_and_decisions_pass_the_right_values():
    session = FakeSession()
    client = client_for(session, "recipient")
    created = client.post("/api/v1/memberships", json={"organisation_id": ID})
    assert created.status_code == 201
    assert created.json() == {"organisation_id": ID, "status": "pending"}
    client = client_for(session, "admin")
    for action, stored in [("approve", "active"), ("reject", "rejected")]:
        path = f"/api/v1/admin/memberships/{ID}/{action}"
        body = {"reason": " Unknown person "} if action == "reject" else None
        response = client.post(path, json=body)
        assert response.json() == {"id": ID, "status": stored}
    assert session.params == [
        {"organisation_id": ID},
        {"membership_id": ID, "approve": True, "reason": None},
        {"membership_id": ID, "approve": False, "reason": "Unknown person"},
    ]


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"organisation_id": "x"},
        {"organisation_id": ID, "status": "active"},
        {"organisation_id": ID, "user_id": ID},
        {"organisation_id": ID, "member_role": "owner"},
    ],
)
def test_extra_or_missing_fields_are_refused(body):
    session = FakeSession()
    response = client_for(session, "recipient").post("/api/v1/memberships", json=body)
    assert response.status_code == 422
    assert session.params == []


@pytest.mark.parametrize(
    ("key", "status"),
    [
        ("member_not_admin", 403),
        ("member_no_organisation", 409),
        ("member_not_found", 404),
        ("member_not_pending", 409),
        ("something_else", 500),
    ],
)
def test_database_errors_have_fixed_text(key, status):
    client = client_for(FakeSession(key), "admin")
    response = client.post(f"/api/v1/admin/memberships/{ID}/approve")
    assert response.status_code == status
    assert "secret" not in response.text
