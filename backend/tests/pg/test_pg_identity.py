"""End-to-end identity and pool-isolation tests against real PostgreSQL.

A7.13 / A7.14 (REC-20, REC-21) and the session 3 identities, through the real
FastAPI app, the real dependency and the real RLS policies. Only the JWKS is
faked (tokens are signed with a local test key).
"""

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

# The TEST-ENV-03 session 3 identities (seed UUIDs).
IDENTITIES = {
    "I1 donor + own org": (
        "e096a60b-e5c1-550e-af49-0d55194ab23d",
        "4a6bc6ef-9035-5cc1-984b-0f187e39b720",
    ),
    "I2 recipient + own org": (
        "faa3c9ae-e01a-52a2-b2d1-4d5c388f5ce5",
        "67355673-d561-50a5-b3a3-9a52a94e1178",
    ),
    "I3 individual recipient": ("65b32f41-d34a-53e4-89b8-f0a641f393cc", None),
    "I6 admin (no DEC-1)": ("4adbaa2f-5a69-59b1-858a-f48692c8d246", None),
}
KAMAL = "65b32f41-d34a-53e4-89b8-f0a641f393cc"
BRIGHT_FUTURES = "67355673-d561-50a5-b3a3-9a52a94e1178"
MEHEDI_PENDING = "f153af8e-7fe9-5982-b470-8872da5333d6"
DAILY_BITES = "9e87984e-8dda-5989-8a0c-60e9008c5ef3"

# Owner-side reference: the intended policy conditions, as in session 3 E1b.
REF_LISTINGS = text(
    """
    SELECT l.id::text FROM listings l
     WHERE (l.status = 'published' AND l.review_status = 'approved'
            AND l.available_quantity > 0
            AND (l.safe_until IS NULL OR l.safe_until > now()))
        OR l.donor_user_id = CAST(:uid AS uuid)
        OR (l.organisation_id = CAST(:org AS uuid) AND EXISTS (
              SELECT 1 FROM organisation_members m
               WHERE m.organisation_id = CAST(:org AS uuid)
                 AND m.user_id = CAST(:uid AS uuid) AND m.status = 'active'))
        OR EXISTS (SELECT 1 FROM claims c WHERE c.listing_id = l.id
                     AND c.recipient_user_id = CAST(:uid AS uuid)
                     AND c.status IN ('provisional', 'reserved', 'on_the_way',
                                      'awaiting_confirmation'))
    """
)
REF_CLAIMS = text(
    """
    SELECT c.id::text FROM claims c
     WHERE c.recipient_user_id = CAST(:uid AS uuid)
        OR EXISTS (SELECT 1 FROM listings l WHERE l.id = c.listing_id
                     AND l.donor_user_id = CAST(:uid AS uuid))
        OR ((c.recipient_organisation_id = CAST(:org AS uuid)
             OR c.donor_organisation_id = CAST(:org AS uuid))
            AND EXISTS (SELECT 1 FROM organisation_members m
                         WHERE m.organisation_id = CAST(:org AS uuid)
                           AND m.user_id = CAST(:uid AS uuid) AND m.status = 'active'))
    """
)
REF_MEMBERSHIPS = text(
    "SELECT organisation_id::text FROM organisation_members"
    " WHERE user_id = CAST(:uid AS uuid)"
)


@pytest.fixture(scope="module")
def key():
    return KeyPair("EC")


@pytest.fixture(scope="module")
def client(key, runtime_url):
    engine = create_engine(runtime_url, pool_pre_ping=True)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    jwk_client, _ = fake_jwk_client(key)
    verifier = SupabaseJWTVerifier(TEST_SUPABASE_URL, key_source=jwk_client)
    app.dependency_overrides[ctx.get_verifier] = lambda: verifier
    app.dependency_overrides[ctx.get_session_factory] = lambda: factory
    yield TestClient(app)
    app.dependency_overrides.clear()
    engine.dispose()


def headers(key, uid, org=None):
    h = {"Authorization": f"Bearer {mint(key, make_claims(uid))}"}
    if org:
        h["X-Organisation-Id"] = org
    return h


def reference(owner_engine, query, uid, org):
    with owner_engine.connect() as conn:
        return sorted(r[0] for r in conn.execute(query, {"uid": uid, "org": org}))


def test_runtime_connection_is_app_backend_not_owner(runtime_url):
    engine = create_engine(runtime_url)
    with engine.connect() as conn:
        row = conn.execute(
            text(
                "SELECT current_user,"
                " (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user)"
            )
        ).one()
    engine.dispose()
    assert row[0] == "app_backend" and row[1] is False


@pytest.mark.parametrize("label", list(IDENTITIES))
def test_endpoints_return_exactly_the_rls_reference(client, key, owner_engine, label):
    uid, org = IDENTITIES[label]
    h = headers(key, uid, org)

    me = client.get("/api/v1/me", headers=h)
    assert me.status_code == 200, me.text
    assert me.json()["id"] == uid
    assert sorted(m["organisation_id"] for m in me.json()["memberships"]) == reference(
        owner_engine, REF_MEMBERSHIPS, uid, org
    )

    listings = client.get("/api/v1/listings", headers=h)
    assert listings.status_code == 200
    assert sorted(x["id"] for x in listings.json()) == reference(
        owner_engine, REF_LISTINGS, uid, org
    )
    assert all("pickup_address" not in x for x in listings.json())

    claims = client.get("/api/v1/claims", headers=h)
    assert claims.status_code == 200
    assert sorted(x["id"] for x in claims.json()) == reference(
        owner_engine, REF_CLAIMS, uid, org
    )


def test_spoofed_organisation_header_is_refused(client, key):
    # I5: Kamal is not a member of Bright Futures.
    assert (
        client.get(
            "/api/v1/listings", headers=headers(key, KAMAL, BRIGHT_FUTURES)
        ).status_code
        == 403
    )


def test_pending_membership_does_not_grant_organisation_context(client, key):
    # I4: Mehedi's membership of Daily Bites is pending.
    assert (
        client.get(
            "/api/v1/claims", headers=headers(key, MEHEDI_PENDING, DAILY_BITES)
        ).status_code
        == 403
    )


def test_valid_token_without_profile_is_403(client, key):
    response = client.get("/api/v1/me", headers=headers(key, str(uuid.uuid4())))
    assert response.status_code == 403
    assert response.json() == {"detail": "Profile not provisioned"}


def test_no_token_is_401_before_any_database_work(client):
    assert client.get("/api/v1/me").status_code == 401


# --- Pool isolation (REC-20, REC-21) -------------------------------------------


def _setting_and_pid(factory):
    session = factory()
    try:
        with session.begin():
            row = session.execute(
                text(
                    "SELECT coalesce(current_setting('app.user_id', true), ''),"
                    " pg_backend_pid()"
                )
            ).one()
        return row[0], row[1]
    finally:
        session.close()


@pytest.fixture
def one_connection_pool(runtime_url):
    engine = create_engine(runtime_url, pool_size=1, max_overflow=0)
    yield sessionmaker(bind=engine)
    engine.dispose()


@pytest.mark.parametrize("ending", ["commit", "rollback", "exception"])
def test_identity_does_not_survive_on_a_reused_connection(one_connection_pool, ending):
    factory = one_connection_pool
    uid = IDENTITIES["I1 donor + own org"][0]
    _, pid_before = _setting_and_pid(factory)

    session = factory()
    try:
        if ending == "exception":
            with pytest.raises(RuntimeError):
                with session.begin():
                    ctx.set_transaction_identity(session, uuid.UUID(uid))
                    raise RuntimeError("request failed")
        else:
            transaction = session.begin()
            ctx.set_transaction_identity(session, uuid.UUID(uid))
            assert (
                session.execute(
                    text("SELECT current_setting('app.user_id', true)")
                ).scalar()
                == uid
            )
            getattr(transaction, ending)()
    finally:
        session.close()

    setting, pid_after = _setting_and_pid(factory)
    assert pid_after == pid_before, "the test must reuse the same physical connection"
    assert setting == ""


def test_control_session_level_set_does_leak(one_connection_pool):
    """Proves the test above can fail: a session-level set_config DOES leak."""
    factory = one_connection_pool
    uid = IDENTITIES["I1 donor + own org"][0]
    session = factory()
    try:
        with session.begin():
            session.execute(
                text("SELECT set_config('app.user_id', :u, false)"), {"u": uid}
            )
    finally:
        session.close()
    setting, _ = _setting_and_pid(factory)
    assert setting == uid  # leaked, as expected for the forbidden pattern


def test_concurrent_requests_never_see_each_others_identity(runtime_url):
    engine = create_engine(runtime_url, pool_size=3, max_overflow=0, pool_timeout=60)
    factory = sessionmaker(bind=engine)
    users = [v[0] for v in IDENTITIES.values()]
    errors: list[str] = []
    pids: set[int] = set()
    lock = threading.Lock()

    def worker(n: int) -> None:
        uid = users[n % len(users)]
        for _ in range(15):
            session = factory()
            try:
                with session.begin():
                    ctx.set_transaction_identity(session, uuid.UUID(uid))
                    session.execute(text("SELECT pg_sleep(0.002)"))
                    seen = [
                        str(r[0])
                        for r in session.execute(text("SELECT id FROM public.users"))
                    ]
                    setting = session.execute(
                        text("SELECT current_setting('app.user_id', true)")
                    ).scalar()
                    pid = session.execute(text("SELECT pg_backend_pid()")).scalar()
                if seen != [uid] or setting != uid:
                    with lock:
                        errors.append(
                            f"thread {n}: expected {uid}, saw {seen} / {setting}"
                        )
                with lock:
                    pids.add(pid)
            finally:
                session.close()

    threads = [threading.Thread(target=worker, args=(n,)) for n in range(12)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    engine.dispose()

    assert not errors, errors[:5]
    assert len(pids) <= 3, "pool size must be smaller than the thread count"
