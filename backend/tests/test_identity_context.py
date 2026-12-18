"""The request dependency (A7.4, A7.6-A7.8), tested with a spy session.

Checks the exact order of database work, that identity values are bound
parameters, that nothing touches the database before the token is verified,
and that every path ends in commit-or-rollback followed by close.
"""

from __future__ import annotations

import uuid
from contextlib import contextmanager

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.identity import context as ctx
from app.identity.supabase_jwt import KeysUnavailable, TokenError, VerifiedToken

USER = uuid.UUID("e096a60b-e5c1-550e-af49-0d55194ab23d")
ORG = uuid.UUID("4a6bc6ef-9035-5cc1-984b-0f187e39b720")


class SpyResult:
    def __init__(self, rows):
        self._rows = rows

    def mappings(self):
        return self

    def one_or_none(self):
        return self._rows[0] if self._rows else None

    def first(self):
        return self._rows[0] if self._rows else None

    def all(self):
        return list(self._rows)


class SpySession:
    def __init__(self, events, profile, is_member):
        self.events = events
        self.profile = profile
        self.is_member = is_member

    @contextmanager
    def begin(self):
        self.events.append("begin")
        try:
            yield
        except BaseException:
            self.events.append("rollback")
            raise
        else:
            self.events.append("commit")

    def execute(self, statement, params=None):
        sql = str(statement)
        self.events.append(("execute", sql, dict(params or {})))
        if "set_config" in sql:
            return SpyResult([("ok",)])
        if "FROM public.users" in sql:
            return SpyResult([self.profile] if self.profile else [])
        if "FROM public.organisation_members" in sql:
            return SpyResult([(1,)] if self.is_member else [])
        raise AssertionError(f"unexpected SQL: {sql}")

    def close(self):
        self.events.append("close")


class FakeVerifier:
    def verify(self, token):
        if token == "good":
            return VerifiedToken(user_id=USER, claims={"sub": str(USER)})
        if token == "keys-down":
            raise KeysUnavailable
        raise TokenError


ACTIVE_PROFILE = {
    "id": USER,
    "full_name": "Test",
    "role": "donor",
    "account_status": "active",
}


def build(
    profile=ACTIVE_PROFILE, is_member=True, verifier=FakeVerifier(), factory=True
):
    events: list = []
    app = FastAPI()

    @app.get("/probe")
    def probe(
        boom: bool = False,
        context: ctx.RequestContext = Depends(
            ctx.get_request_context, scope="function"
        ),
    ):
        events.append("route")
        if boom:
            raise RuntimeError("route failed")
        return {
            "user": str(context.user.id),
            "org": str(context.org_id) if context.org_id else None,
        }

    def session_factory():
        events.append("session_opened")
        return SpySession(events, profile, is_member)

    app.dependency_overrides[ctx.get_verifier] = lambda: verifier
    app.dependency_overrides[ctx.get_session_factory] = (
        (lambda: session_factory) if factory else (lambda: None)
    )
    return TestClient(app, raise_server_exceptions=False), events


def executed_sql(events):
    return [e[1] for e in events if isinstance(e, tuple)]


def auth(token="good"):
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Basic Zm9vOmJhcg=="},
        auth("bad"),
        {"Authorization": "Bearer"},
    ],
)
def test_no_database_work_without_a_valid_token(headers):
    client, events = build()
    response = client.get("/probe", headers=headers)
    assert response.status_code == 401
    assert response.json() == {"detail": "Not authenticated"}
    assert response.headers["www-authenticate"] == "Bearer"
    assert "session_opened" not in events


def test_happy_path_order_and_bound_parameters():
    client, events = build()
    response = client.get("/probe", headers=auth())
    assert response.status_code == 200
    assert response.json() == {"user": str(USER), "org": None}

    kinds = [e if isinstance(e, str) else "execute" for e in events]
    assert kinds == [
        "session_opened",
        "begin",
        "execute",
        "execute",
        "route",
        "commit",
        "close",
    ]

    set_user, load_profile = [e for e in events if isinstance(e, tuple)]
    assert set_user[1] == "SELECT set_config('app.user_id', :user_id, true)"
    assert set_user[2] == {"user_id": str(USER)}
    assert ":user_id" in load_profile[1] and str(USER) not in load_profile[1]


def test_org_context_is_set_only_after_membership_check():
    client, events = build(is_member=True)
    response = client.get("/probe", headers={**auth(), "X-Organisation-Id": str(ORG)})
    assert response.status_code == 200
    assert response.json()["org"] == str(ORG)
    sql = executed_sql(events)
    assert "app.user_id" in sql[0]
    assert "FROM public.users" in sql[1]
    assert (
        "FROM public.organisation_members" in sql[2] and "status = 'active'" in sql[2]
    )
    assert sql[3] == "SELECT set_config('app.org_id', :org_id, true)"
    assert [e for e in events if isinstance(e, tuple)][3][2] == {"org_id": str(ORG)}


def test_non_member_org_header_is_refused_and_org_never_set():
    client, events = build(is_member=False)
    response = client.get("/probe", headers={**auth(), "X-Organisation-Id": str(ORG)})
    assert response.status_code == 403
    assert not any("app.org_id" in s for s in executed_sql(events))
    assert "route" not in events
    assert events[-2:] == ["rollback", "close"]


@pytest.mark.parametrize("value", ["not-a-uuid", "1", "{" + str(ORG) + "}"])
def test_malformed_org_header_is_400_with_no_database_work(value):
    client, events = build()
    response = client.get("/probe", headers={**auth(), "X-Organisation-Id": value})
    assert response.status_code == 400
    assert "session_opened" not in events


def test_missing_profile_is_403_and_rolled_back():
    client, events = build(profile=None)
    response = client.get("/probe", headers=auth())
    assert response.status_code == 403
    assert response.json() == {"detail": "Profile not provisioned"}
    assert "route" not in events
    assert events[-2:] == ["rollback", "close"]


@pytest.mark.parametrize("status_value", ["suspended", "deactivated"])
def test_inactive_account_is_403(status_value):
    client, events = build(profile={**ACTIVE_PROFILE, "account_status": status_value})
    assert client.get("/probe", headers=auth()).status_code == 403
    assert events[-2:] == ["rollback", "close"]


def test_route_exception_rolls_back_then_closes():
    client, events = build()
    response = client.get("/probe", params={"boom": "true"}, headers=auth())
    assert response.status_code == 500
    assert events[-3:] == ["route", "rollback", "close"]
    assert "commit" not in events


def test_unconfigured_supabase_is_503():
    client, events = build(verifier=None)
    response = client.get("/probe", headers=auth())
    assert response.status_code == 503
    assert "session_opened" not in events


def test_unconfigured_database_is_503():
    client, _ = build(factory=False)
    assert client.get("/probe", headers=auth()).status_code == 503


def test_jwks_outage_is_503():
    client, events = build()
    assert client.get("/probe", headers=auth("keys-down")).status_code == 503
    assert "session_opened" not in events


def test_get_verifier_is_none_without_supabase_url(monkeypatch):
    monkeypatch.setattr(ctx.settings, "supabase_url", None)
    assert ctx.get_verifier() is None


def test_get_verifier_is_cached_per_configuration(monkeypatch):
    monkeypatch.setattr(ctx.settings, "supabase_url", "https://cache-test.supabase.co")
    first = ctx.get_verifier()
    assert first is ctx.get_verifier()
    assert first.issuer == "https://cache-test.supabase.co/auth/v1"
