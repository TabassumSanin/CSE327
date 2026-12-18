"""First Google sign-in against real PostgreSQL."""

from __future__ import annotations

import json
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

DONOR = "e096a60b-e5c1-550e-af49-0d55194ab23d"
ADMIN = "4adbaa2f-5a69-59b1-858a-f48692c8d246"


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
def new_user(owner_engine):
    """Adds an auth.users row, as Supabase does, and removes everything after."""
    made = []

    def make(meta=None, providers=("google",), confirmed=True):
        user_id = str(uuid.uuid4())
        made.append(user_id)
        with owner_engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO auth.users (id, email, email_confirmed_at,"
                    " raw_app_meta_data, raw_user_meta_data) VALUES"
                    " (CAST(:id AS uuid), :email, CASE WHEN :ok THEN now() END,"
                    " CAST(:app AS jsonb), CAST(:meta AS jsonb))"
                ),
                {
                    "id": user_id,
                    "email": f"{user_id}@example.com",
                    "ok": confirmed,
                    "app": json.dumps(
                        {"provider": providers[0], "providers": list(providers)}
                    ),
                    "meta": json.dumps(
                        {"full_name": "Google Person"} if meta is None else meta
                    ),
                },
            )
        return user_id

    yield make
    with owner_engine.begin() as conn:
        for user_id in made:
            params = {"id": user_id}
            for statement in (
                "DELETE FROM activity_logs WHERE entity_id = CAST(:id AS uuid)",
                "DELETE FROM users WHERE id = CAST(:id AS uuid)",
                "DELETE FROM auth.users WHERE id = CAST(:id AS uuid)",
            ):
                conn.execute(text(statement), params)


def auth(key, user_id):
    return {"Authorization": f"Bearer {mint(key, make_claims(sub=user_id))}"}


def post(client, key, user_id, role="donor"):
    return client.post(
        "/api/v1/profile", json={"role": role}, headers=auth(key, user_id)
    )


def scalar(owner_engine, sql, user_id):
    with owner_engine.connect() as conn:
        return conn.execute(text(sql), {"id": user_id}).scalar()


LOGS = (
    "SELECT count(*) FROM activity_logs WHERE entity_id = CAST(:id AS uuid)"
    " AND action = 'profile_created' AND actor_user_id = entity_id"
)


@pytest.mark.parametrize("role", ["donor", "recipient"])
def test_new_google_user_gets_a_profile_with_the_google_name(
    client, key, new_user, owner_engine, role
):
    user = new_user()
    before = client.get("/api/v1/me", headers=auth(key, user))
    assert before.status_code == 403
    assert before.json()["detail"] == "Profile not provisioned"

    created = post(client, key, user, role)
    assert created.status_code == 201
    assert created.json() == {
        "id": user,
        "full_name": "Google Person",
        "role": role,
        "account_status": "active",
    }
    me = client.get("/api/v1/me", headers=auth(key, user)).json()
    assert (me["full_name"], me["role"], me["memberships"]) == (
        "Google Person",
        role,
        [],
    )
    assert scalar(owner_engine, LOGS, user) == 1


def test_same_role_again_changes_nothing_and_another_role_is_refused(
    client, key, new_user, owner_engine
):
    user = new_user()
    assert post(client, key, user).status_code == 201
    assert post(client, key, user).status_code == 201
    assert post(client, key, user, "recipient").status_code == 409
    assert client.get("/api/v1/me", headers=auth(key, user)).json()["role"] == "donor"
    assert scalar(owner_engine, LOGS, user) == 1


@pytest.mark.parametrize(
    ("options", "status"),
    [
        ({"providers": ("email",)}, 403),
        ({"confirmed": False}, 403),
        ({"meta": {}}, 422),
        ({"meta": {"full_name": "  \n "}}, 422),
    ],
)
def test_refused_accounts_get_no_profile(
    client, key, new_user, owner_engine, options, status
):
    user = new_user(**options)
    assert post(client, key, user).status_code == status
    count = "SELECT count(*) FROM users WHERE id = CAST(:id AS uuid)"
    assert scalar(owner_engine, count, user) == 0


@pytest.mark.parametrize(
    ("meta", "expected"),
    [
        ({"name": "Only Name"}, "Only Name"),
        ({"full_name": "  Two \n\t Lines "}, "Two Lines"),
        ({"full_name": "নাসিব তালুকদার"}, "নাসিব তালুকদার"),
        ({"full_name": "x" * 300}, "x" * 120),
    ],
)
def test_the_name_is_cleaned(client, key, new_user, meta, expected):
    assert post(client, key, new_user(meta=meta)).json()["full_name"] == expected


def test_unknown_account_is_refused(client, key):
    assert post(client, key, str(uuid.uuid4())).status_code == 401


def test_existing_accounts_keep_their_role(client, key):
    assert post(client, key, DONOR, "recipient").status_code == 409
    assert post(client, key, ADMIN, "donor").status_code == 409


def test_new_recipient_without_an_organisation_cannot_reserve(
    client, key, new_user, owner_engine
):
    user = new_user()
    assert post(client, key, user, "recipient").status_code == 201
    listing = scalar(
        owner_engine,
        "SELECT id FROM listings WHERE status = 'published' AND :id <> '' LIMIT 1",
        user,
    )
    organisation = scalar(
        owner_engine,
        "SELECT id FROM organisations WHERE verification_status = 'verified'"
        " AND :id <> '' LIMIT 1",
        user,
    )
    response = client.post(
        "/api/v1/claims",
        json={"listing_id": str(listing), "quantity": "1"},
        headers={**auth(key, user), "X-Organisation-Id": str(organisation)},
    )
    assert response.status_code == 403


def test_two_requests_at_once_create_one_profile(client, key, new_user, owner_engine):
    user = new_user()
    results = []
    threads = [
        threading.Thread(
            target=lambda: results.append(post(client, key, user).status_code)
        )
        for _ in range(4)
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert results == [201] * 4
    assert scalar(owner_engine, LOGS, user) == 1


def test_only_app_backend_can_execute(owner_engine):
    with owner_engine.connect() as conn:
        rows = conn.execute(
            text(
                "SELECT r.rolname, has_function_privilege(r.rolname,"
                " 'app_private.create_own_profile(text)', 'EXECUTE') FROM pg_roles r"
                " WHERE r.rolname IN"
                " ('app_backend', 'anon', 'authenticated', 'service_role')"
            )
        ).all()
    assert dict(map(tuple, rows)) == {
        "app_backend": True,
        "anon": False,
        "authenticated": False,
        "service_role": False,
    }
