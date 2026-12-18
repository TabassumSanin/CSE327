"""POST /api/v1/profile without PostgreSQL, and the allowed website addresses.

The database rules are tested in tests/pg/test_pg_profile.py.
"""

from __future__ import annotations

import uuid
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import DBAPIError

from app.api.v1 import routes
from app.config import Settings
from app.identity import context as ctx
from app.identity import provisioning
from app.identity.provisioning import Profile
from app.main import app

USER = uuid.UUID("e096a60b-e5c1-550e-af49-0d55194ab23d")


@pytest.fixture
def client(monkeypatch):
    calls = []

    def fake(_factory, token, role):
        calls.append((token.user_id, role))
        return Profile(full_name="Test Person", role=role, account_status="active")

    monkeypatch.setattr(routes, "create_own_profile", fake)
    app.dependency_overrides[ctx.get_verified_token] = lambda: SimpleNamespace(
        user_id=USER
    )
    app.dependency_overrides[ctx.get_session_factory] = lambda: object()
    test_client = TestClient(app)
    test_client.calls = calls
    yield test_client
    app.dependency_overrides.clear()


@pytest.mark.parametrize("role", ["donor", "recipient"])
def test_creates_the_callers_own_profile(client, role):
    response = client.post("/api/v1/profile", json={"role": role})
    assert response.status_code == 201
    assert response.json() == {
        "id": str(USER),
        "full_name": "Test Person",
        "role": role,
        "account_status": "active",
    }
    assert client.calls == [(USER, role)]


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"role": "admin"},
        {"role": "Donor"},
        {"role": "donor", "full_name": "Somebody Else"},
        {"role": "donor", "id": str(uuid.uuid4())},
    ],
)
def test_refuses_admin_and_extra_fields(client, body):
    assert client.post("/api/v1/profile", json=body).status_code == 422
    assert client.calls == []


def test_needs_a_token():
    app.dependency_overrides[ctx.get_verifier] = lambda: object()
    try:
        response = TestClient(app).post("/api/v1/profile", json={"role": "donor"})
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 401


def _db_error(key, sqlstate="P0001"):
    orig = Exception("secret database text")
    orig.sqlstate = sqlstate
    orig.diag = SimpleNamespace(message_primary=key)
    return DBAPIError("SELECT 1", {}, orig)


@pytest.mark.parametrize(
    ("key", "status"),
    [
        ("profile_bad_role", 422),
        ("profile_no_account", 401),
        ("profile_not_google", 403),
        ("profile_no_name", 422),
        ("profile_exists", 409),
    ],
)
def test_known_errors_have_fixed_text(key, status):
    error = provisioning.map_database_error(_db_error(key))
    assert error.status_code == status
    assert "secret" not in error.detail


def test_unknown_errors_are_not_mapped():
    assert provisioning.map_database_error(_db_error("other")) is None
    assert provisioning.map_database_error(_db_error("profile_exists", "23505")) is None


def test_frontend_origin_can_list_several_addresses():
    value = " https://a.example/ , http://localhost:3000,, * "
    assert Settings(frontend_origin=value).frontend_origins == [
        "https://a.example",
        "http://localhost:3000",
    ]
