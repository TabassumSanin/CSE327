"""Admin read routes without PostgreSQL: role check, shape and errors."""

from __future__ import annotations

import uuid
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import DBAPIError

from app.api.v1.schemas import AdminClaimOut, AdminDonationOut, AdminUserOut
from app.identity import context as ctx
from app.main import app

PATHS = ["/api/v1/admin/overview", "/api/v1/admin/claims"]


class FailingSession:
    def __init__(self, key="admin_only"):
        self.key = key
        self.calls = 0

    def execute(self, *_args):
        self.calls += 1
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


@pytest.mark.parametrize("path", PATHS)
@pytest.mark.parametrize("role", ["donor", "recipient"])
def test_other_roles_never_reach_the_database(path, role):
    session = FailingSession()
    assert client_for(session, role).get(path).status_code == 403
    assert session.calls == 0


@pytest.mark.parametrize("path", PATHS)
def test_database_refusal_is_403_without_database_text(path):
    response = client_for(FailingSession(), "admin").get(path)
    assert response.status_code == 403
    assert "secret" not in response.text


@pytest.mark.parametrize("path", PATHS)
def test_unknown_database_errors_stay_server_errors(path):
    response = client_for(FailingSession("other"), "admin").get(path)
    assert response.status_code == 500
    assert "secret" not in response.text


def test_private_fields_are_not_in_the_models():
    names = {
        name
        for model in (AdminClaimOut, AdminDonationOut, AdminUserOut)
        for name in model.model_fields
    }
    for word in ("email", "phone", "address", "code", "location", "instructions"):
        assert not [name for name in names if word in name]
