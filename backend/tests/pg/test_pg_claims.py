"""Claim write path against real PostgreSQL (claims session 1, Phase B).

Runs through the real FastAPI app as app_backend, with the real functions and
policies. The owner connection is used only to arrange time (backdating a
hold), to build failure cases, to read reference values and to clean up.
After every test no claim is left active and every listing counter matches
its claims (reconciliation, design decisions §4.6).
"""

from __future__ import annotations

import re
import threading
import uuid

import pytest
from fastapi.testclient import TestClient
from identity_helpers import TEST_SUPABASE_URL, KeyPair, fake_jwk_client, mint
from identity_helpers import make_claims as token_claims
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import sessionmaker

from app.identity import context as ctx
from app.identity.supabase_jwt import SupabaseJWTVerifier
from app.main import app

pytestmark = pytest.mark.pg

SABRINA = "faa3c9ae-e01a-52a2-b2d1-4d5c388f5ce5"  # recipient, owner of Bright Futures
BRIGHT_FUTURES = "67355673-d561-50a5-b3a3-9a52a94e1178"  # verified
IMRAN = "558c8328-8f90-5c80-88a6-af63ef6e92fb"  # recipient, owner of Hope
HOPE = "5c4c8696-cd80-5dcd-95ba-ea53150681ae"  # verified
KAMAL = "65b32f41-d34a-53e4-89b8-f0a641f393cc"  # individual recipient
NUSRAT = "e096a60b-e5c1-550e-af49-0d55194ab23d"  # donor, owner of Green Harvest
GREEN_HARVEST = "4a6bc6ef-9035-5cc1-984b-0f187e39b720"

MILK = "a239bf35-d5d4-537f-91bc-9c7cbf53dc7d"  # pickup ends 2027-06-10
RICE = "90f43586-fcca-5f49-8b9f-ad9bc097d2ec"  # pickup ends 2027-04-20
DAIRY = "cd46f9f6-13bc-5e56-b6d1-58f8867b53ee"  # small available quantity
CHICKEN_DRAFT = "043fe7cd-a4c2-5394-a759-c859329cbc48"
WEDDING_PAST = "14ca2c3f-26c0-5528-a1c5-bee3721bfefc"  # pickup ended 3 Dec

ACTIVE = "('provisional','reserved','on_the_way','awaiting_confirmation')"
FUNCTIONS = [
    "app_private.expire_stale_claims(uuid)",
    "app_private.create_claim(uuid,numeric)",
    "app_private.confirm_claim(uuid)",
    "app_private.cancel_claim(uuid,text)",
    "app_private.has_active_claim(uuid)",
    # Listings session 1
    "app_private.submit_listing(text,text,text,numeric,text,text,numeric,text[],"
    "timestamptz,timestamptz,timestamptz,timestamptz,text,text,boolean)",
    "app_private.pending_listings()",
    "app_private.approve_listing(uuid)",
    "app_private.reject_listing(uuid,text)",
    # Collection session 1
    "app_private.claim_pickup_details(uuid)",
    "app_private.issue_pickup_code(uuid,text)",
    "app_private.complete_claim(uuid,text)",
    "app_private.create_own_profile(text)",
    "app_private.admin_overview()",
    "app_private.admin_claims()",
    "app_private.joinable_organisations()",
    "app_private.request_membership(uuid)",
    "app_private.pending_memberships()",
    "app_private.decide_membership(uuid,boolean)",
    "app_private.cancel_listing(uuid,text)",
    "app_private.create_demand(text,numeric,text,text,text[],timestamp with time zone"
    ",text)",
    "app_private.my_demands()",
    "app_private.close_demand(uuid)",
    "app_private.decide_membership(uuid,boolean,text)",
    "app_private.admin_users()",
    "app_private.set_account_status(uuid,boolean,text)",
    "app_private.admin_report()",
    "app_private.admin_donations()",
    "app_private.my_notifications()",
]

MISMATCHES = text(
    f"""
    SELECT count(*) FROM listings l
     WHERE l.reserved_quantity <> COALESCE((
           SELECT sum(c.quantity_reserved) FROM claims c
            WHERE c.listing_id = l.id AND c.status IN {ACTIVE}), 0)
    """
)


# ------------------------------------------------------------------ fixtures
@pytest.fixture(scope="module")
def key():
    return KeyPair("EC")


@pytest.fixture(scope="module")
def runtime_engine(runtime_url):
    engine = create_engine(runtime_url, pool_pre_ping=True, pool_size=6)
    yield engine
    engine.dispose()


@pytest.fixture(scope="module")
def client(key, runtime_engine):
    factory = sessionmaker(bind=runtime_engine, autoflush=False, expire_on_commit=False)
    jwk_client, _ = fake_jwk_client(key)
    verifier = SupabaseJWTVerifier(TEST_SUPABASE_URL, key_source=jwk_client)
    app.dependency_overrides[ctx.get_verifier] = lambda: verifier
    app.dependency_overrides[ctx.get_session_factory] = lambda: factory
    yield TestClient(app)
    app.dependency_overrides.clear()


def as_user(key, uid, org=None):
    h = {"Authorization": f"Bearer {mint(key, token_claims(uid))}"}
    if org:
        h["X-Organisation-Id"] = org
    return h


def scalar(owner_engine, sql, **params):
    with owner_engine.connect() as conn:
        return conn.execute(text(sql), params).scalar()


def available(owner_engine, listing):
    return float(
        scalar(
            owner_engine,
            "SELECT available_quantity FROM listings WHERE id = CAST(:l AS uuid)",
            l=listing,
        )
    )


def backdate(owner_engine, claim_id):
    with owner_engine.begin() as conn:
        conn.execute(
            text(
                "UPDATE claims SET reserved_at = now() - interval '1 hour',"
                " expires_at = now() - interval '1 minute'"
                " WHERE id = CAST(:c AS uuid)"
            ),
            {"c": claim_id},
        )


def claim_status(owner_engine, claim_id):
    return scalar(
        owner_engine,
        "SELECT status::text FROM claims WHERE id = CAST(:c AS uuid)",
        c=claim_id,
    )


@pytest.fixture(autouse=True)
def reconciled(owner_engine):
    """Every test starts and ends with no active claim and 0 mismatches."""
    assert (
        scalar(owner_engine, f"SELECT count(*) FROM claims WHERE status IN {ACTIVE}")
        == 0
    )
    yield
    with owner_engine.begin() as conn:
        rows = conn.execute(
            text(f"SELECT id, recipient_user_id FROM claims WHERE status IN {ACTIVE}")
        ).all()
    for claim_id, recipient in rows:
        with owner_engine.begin() as conn:
            conn.execute(
                text("SELECT set_config('app.user_id', :u, true)"),
                {"u": str(recipient)},
            )
            conn.execute(
                text("SELECT app_private.cancel_claim(:c, 'test cleanup')"),
                {"c": claim_id},
            )
    assert scalar(owner_engine, str(MISMATCHES)) == 0


def create(client, key, listing=MILK, qty="1", uid=SABRINA, org=BRIGHT_FUTURES):
    return client.post(
        "/api/v1/claims",
        json={"listing_id": listing, "quantity": qty},
        headers=as_user(key, uid, org),
    )


# --------------------------------------------------------------- privileges
def test_functions_are_definer_owned_by_postgres_with_pinned_search_path(owner_engine):
    with owner_engine.connect() as conn:
        rows = conn.execute(
            text(
                "SELECT p.oid::regprocedure::text, pg_get_userbyid(p.proowner),"
                " p.prosecdef, p.proconfig"
                " FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace"
                " WHERE n.nspname = 'app_private' ORDER BY 1"
            )
        ).all()
    assert len(rows) == len(FUNCTIONS)
    for signature, owner, definer, config in rows:
        assert owner == "postgres", signature
        assert definer is True, signature
        assert config == ['search_path=""'], signature


@pytest.mark.parametrize("function", FUNCTIONS)
def test_execute_only_for_app_backend(owner_engine, function):
    for role, expected in [
        ("app_backend", True),
        ("anon", False),
        ("authenticated", False),
        ("service_role", False),
    ]:
        assert (
            scalar(
                owner_engine,
                "SELECT has_function_privilege(:r, :f, 'EXECUTE')",
                r=role,
                f=function,
            )
            is expected
        ), (role, function)
    acl = scalar(
        owner_engine,
        "SELECT proacl::text FROM pg_proc WHERE oid = CAST(:f AS regprocedure)",
        f=function,
    )
    # A PUBLIC entry has an empty grantee: "=X/postgres".
    assert not re.search(r"(^|[{,])=X/", acl), acl


def test_schema_usage_only_for_app_backend(owner_engine):
    for role, expected in [
        ("app_backend", True),
        ("anon", False),
        ("authenticated", False),
    ]:
        assert (
            scalar(
                owner_engine,
                "SELECT has_schema_privilege(:r, 'app_private', 'USAGE')",
                r=role,
            )
            is expected
        )


def test_app_backend_still_has_no_table_writes(owner_engine):
    writes = scalar(
        owner_engine,
        "SELECT string_agg(table_name || ':' || privilege_type, ',' ORDER BY 1)"
        " FROM information_schema.role_table_grants"
        " WHERE grantee = 'app_backend' AND privilege_type <> 'SELECT'",
    )
    assert writes == "activity_logs:INSERT"


def test_runtime_role_cannot_insert_a_claim_directly(runtime_engine):
    with pytest.raises(DBAPIError) as exc, runtime_engine.begin() as conn:
        conn.execute(text("SELECT set_config('app.user_id', :u, true)"), {"u": SABRINA})
        conn.execute(
            text(
                "INSERT INTO claims (listing_id, recipient_user_id, quantity_reserved,"
                " expires_at) VALUES (CAST(:l AS uuid), CAST(:u AS uuid), 1,"
                " now() + interval '1 hour')"
            ),
            {"l": MILK, "u": SABRINA},
        )
    assert exc.value.orig.sqlstate == "42501"  # insufficient_privilege


def test_function_without_identity_refuses(runtime_engine):
    with pytest.raises(DBAPIError) as exc, runtime_engine.begin() as conn:
        conn.execute(
            text("SELECT app_private.create_claim(CAST(:l AS uuid), 1)"), {"l": MILK}
        )
    assert exc.value.orig.diag.message_primary == "claim_no_identity"


# --------------------------------------------------------------- lifecycle
def test_create_confirm_cancel_round_trip(client, key, owner_engine):
    before = available(owner_engine, MILK)

    created = create(client, key)
    assert created.status_code == 201, created.text
    claim = created.json()
    assert claim["status"] == "provisional" and claim["side"] == "recipient"
    assert available(owner_engine, MILK) == before - 1

    assert create(client, key).status_code == 409  # one active claim per listing

    confirmed = client.post(
        f"/api/v1/claims/{claim['id']}/confirm", headers=as_user(key, SABRINA)
    )
    assert confirmed.status_code == 200 and confirmed.json()["status"] == "reserved"
    assert available(owner_engine, MILK) == before - 1  # never re-reserved
    deadline_ok = scalar(
        owner_engine,
        "SELECT c.expires_at = l.pickup_end + interval '15 minutes'"
        " FROM claims c JOIN listings l ON l.id = c.listing_id"
        " WHERE c.id = CAST(:c AS uuid)",
        c=claim["id"],
    )
    assert deadline_ok is True

    again = client.post(
        f"/api/v1/claims/{claim['id']}/confirm", headers=as_user(key, SABRINA)
    )
    assert again.status_code == 409

    cancelled = client.post(
        f"/api/v1/claims/{claim['id']}/cancel",
        json={"reason": "plans changed"},
        headers=as_user(key, SABRINA),
    )
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "cancelled"
    assert available(owner_engine, MILK) == before

    twice = client.post(
        f"/api/v1/claims/{claim['id']}/cancel",
        json={"reason": "again"},
        headers=as_user(key, SABRINA),
    )
    assert twice.status_code == 409
    assert available(owner_engine, MILK) == before  # released exactly once

    actions = scalar(
        owner_engine,
        "SELECT string_agg(action, ',' ORDER BY created_at, action) FROM activity_logs"
        " WHERE entity_id = CAST(:c AS uuid)",
        c=claim["id"],
    )
    assert actions == "claim_created,claim_confirmed,claim_cancelled"
    snapshot = scalar(
        owner_engine,
        "SELECT recipient_organisation_name || '|'"
        " || coalesce(donor_organisation_name, '') FROM claims"
        " WHERE id = CAST(:c AS uuid)",
        c=claim["id"],
    )
    assert snapshot.startswith("Bright Futures School|")


def test_another_recipients_claim_is_404_to_confirm_or_cancel(client, key):
    claim = create(client, key).json()
    other = as_user(key, IMRAN)
    assert (
        client.post(f"/api/v1/claims/{claim['id']}/confirm", headers=other).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/claims/{claim['id']}/cancel", json={"reason": "x"}, headers=other
        ).status_code
        == 404
    )


# -------------------------------------------------------------- eligibility
def test_eligibility_rules(client, key, owner_engine):
    assert create(client, key, org=None).status_code == 400  # D7
    assert create(client, key, uid=KAMAL, org=None).status_code == 400
    assert create(client, key, uid=KAMAL, org=BRIGHT_FUTURES).status_code == 403
    assert create(client, key, uid=NUSRAT, org=GREEN_HARVEST).status_code == 403

    for change, undo in [
        (
            "UPDATE organisations SET deactivated_at = now(),"
            " deactivated_by_user_id = CAST(:admin AS uuid)"
            " WHERE id = CAST(:o AS uuid)",
            "UPDATE organisations SET deactivated_at = NULL,"
            " deactivated_by_user_id = NULL WHERE id = CAST(:o AS uuid)",
        ),
        (
            "UPDATE organisations SET verification_status = 'pending'"
            " WHERE id = CAST(:o AS uuid) AND CAST(:admin AS uuid) IS NOT NULL",
            "UPDATE organisations SET verification_status = 'verified'"
            " WHERE id = CAST(:o AS uuid) AND CAST(:admin AS uuid) IS NOT NULL",
        ),
    ]:
        params = {"o": BRIGHT_FUTURES, "admin": "4adbaa2f-5a69-59b1-858a-f48692c8d246"}
        with owner_engine.begin() as conn:
            conn.execute(text(change), params)
        try:
            assert create(client, key).status_code == 403
        finally:
            with owner_engine.begin() as conn:
                conn.execute(text(undo), params)
    assert create(client, key).status_code == 201


def test_function_rechecks_role_itself(owner_engine):
    """Even if the API check were bypassed, a donor cannot create a claim."""
    with pytest.raises(DBAPIError) as exc, owner_engine.begin() as conn:
        conn.execute(text("SELECT set_config('app.user_id', :u, true)"), {"u": NUSRAT})
        conn.execute(
            text("SELECT set_config('app.org_id', :o, true)"), {"o": GREEN_HARVEST}
        )
        conn.execute(
            text("SELECT app_private.create_claim(CAST(:l AS uuid), 1)"), {"l": MILK}
        )
    assert exc.value.orig.diag.message_primary == "claim_not_eligible"


# ------------------------------------------------------------ listing rules
def test_listing_and_quantity_rules(client, key, owner_engine):
    too_much = str(int(available(owner_engine, MILK)) + 1)
    assert create(client, key, qty=too_much).status_code == 422
    assert create(client, key, listing=CHICKEN_DRAFT).status_code == 404
    assert create(client, key, listing=str(uuid.uuid4())).status_code == 404
    assert create(client, key, listing=WEDDING_PAST).status_code == 409


def test_listing_detail(client, key):
    ok = client.get(f"/api/v1/listings/{MILK}", headers=as_user(key, IMRAN))
    assert ok.status_code == 200 and ok.json()["id"] == MILK
    assert "pickup_address" not in ok.json()
    hidden = client.get(
        f"/api/v1/listings/{CHICKEN_DRAFT}", headers=as_user(key, IMRAN)
    )
    assert hidden.status_code == 404


def test_p13_claimant_still_sees_a_fully_reserved_listing(client, key, owner_engine):
    everything = f"{available(owner_engine, DAIRY):.2f}"
    created = create(client, key, listing=DAIRY, qty=everything)
    assert created.status_code == 201, created.text
    assert available(owner_engine, DAIRY) == 0

    mine = client.get(f"/api/v1/listings/{DAIRY}", headers=as_user(key, SABRINA))
    assert mine.status_code == 200  # P13, and no recursion error through P9
    theirs = client.get(f"/api/v1/listings/{DAIRY}", headers=as_user(key, IMRAN))
    assert theirs.status_code == 404
    ids = [
        row["id"]
        for row in client.get("/api/v1/listings", headers=as_user(key, SABRINA)).json()
    ]
    assert DAIRY in ids


# ------------------------------------------------------------------- expiry
def test_confirm_after_the_hold_releases_once_and_is_409(client, key, owner_engine):
    before = available(owner_engine, MILK)
    claim = create(client, key).json()
    backdate(owner_engine, claim["id"])

    late = client.post(
        f"/api/v1/claims/{claim['id']}/confirm", headers=as_user(key, SABRINA)
    )
    assert late.status_code == 409
    assert late.json()["detail"].startswith("The hold has ended")
    assert claim_status(owner_engine, claim["id"]) == "expired"  # committed
    assert available(owner_engine, MILK) == before


def test_any_users_request_releases_an_abandoned_hold(client, key, owner_engine):
    before = available(owner_engine, RICE)
    claim = create(client, key, listing=RICE, qty="2").json()
    backdate(owner_engine, claim["id"])

    assert (
        client.get("/api/v1/listings", headers=as_user(key, NUSRAT)).status_code == 200
    )
    assert claim_status(owner_engine, claim["id"]) == "expired"
    assert available(owner_engine, RICE) == before
    assert (
        scalar(
            owner_engine,
            "SELECT count(*) FROM activity_logs WHERE entity_id = CAST(:c AS uuid)"
            " AND action = 'claim_expired'",
            c=claim["id"],
        )
        == 1
    )


def test_a2_unreleasable_claim_does_not_fail_requests(client, key, owner_engine):
    claim = create(client, key).json()
    backdate(owner_engine, claim["id"])
    with owner_engine.begin() as conn:  # corrupt the counter on purpose
        conn.execute(
            text(
                "UPDATE listings SET reserved_quantity = 0 WHERE id = CAST(:l AS uuid)"
            ),
            {"l": MILK},
        )
    try:
        for _ in range(2):
            response = client.get("/api/v1/listings", headers=as_user(key, IMRAN))
            assert response.status_code == 200
        assert claim_status(owner_engine, claim["id"]) == "provisional"
        failures = scalar(
            owner_engine,
            "SELECT count(*) FROM activity_logs WHERE entity_id = CAST(:c AS uuid)"
            " AND action = 'claim_expiry_failed'",
            c=claim["id"],
        )
        assert failures == 1  # logged once, not on every request
    finally:
        with owner_engine.begin() as conn:  # repair, as A-1 would
            conn.execute(
                text(
                    "UPDATE listings SET reserved_quantity = 1"
                    " WHERE id = CAST(:l AS uuid)"
                ),
                {"l": MILK},
            )


# -------------------------------------------------------------- concurrency
def _race(*calls):
    results = [None] * len(calls)
    barrier = threading.Barrier(len(calls))

    def run(i, call):
        barrier.wait()
        results[i] = call()

    threads = [threading.Thread(target=run, args=(i, c)) for i, c in enumerate(calls)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=30)
    return results


@pytest.mark.parametrize("attempt", range(3))
def test_two_concurrent_claims_exactly_one_wins(client, key, owner_engine, attempt):
    before = available(owner_engine, MILK)
    results = _race(
        lambda: create(client, key),
        lambda: create(client, key, uid=IMRAN, org=HOPE),
    )
    codes = sorted(r.status_code for r in results)
    assert codes == [201, 409], [r.text for r in results]
    assert available(owner_engine, MILK) == before - 1


@pytest.mark.parametrize("attempt", range(3))
def test_cancel_and_expiry_race_releases_once(client, key, owner_engine, attempt):
    before = available(owner_engine, MILK)
    claim = create(client, key).json()
    backdate(owner_engine, claim["id"])
    results = _race(
        lambda: client.post(
            f"/api/v1/claims/{claim['id']}/cancel",
            json={"reason": "race"},
            headers=as_user(key, SABRINA),
        ),
        lambda: client.get("/api/v1/listings", headers=as_user(key, NUSRAT)),
    )
    assert all(r.status_code in (200, 409) for r in results)
    assert claim_status(owner_engine, claim["id"]) in ("cancelled", "expired")
    assert available(owner_engine, MILK) == before
    releases = scalar(
        owner_engine,
        "SELECT count(*) FROM activity_logs WHERE entity_id = CAST(:c AS uuid)"
        " AND action IN ('claim_cancelled', 'claim_expired')",
        c=claim["id"],
    )
    assert releases == 1


# ----------------------------------------- FE claims session 1 projections (D2-D4)
ROKEYA = "ab2d9063-4443-581a-83b8-f10987a829a3"  # pending member, org under review
ASSORTED_BREAD = "37bc3299-6589-552d-9b15-c025c85b1d89"  # Imran's completed claim
FROZEN_CHICKEN = "043fe7cd-a4c2-5394-a759-c859329cbc48"  # Imran's cancelled claim


def test_me_names_a_verified_active_organisation(client, key):
    body = client.get("/api/v1/me", headers=as_user(key, IMRAN)).json()
    assert body["memberships"] == [
        {
            "organisation_id": HOPE,
            "member_role": "owner",
            "status": "active",
            "organisation_name": "Hope Community Kitchen",
            "organisation_verified": True,
            "rejection_reason": None,
        }
    ]


def test_me_hidden_organisation_is_unnamed_and_unverified(client, key):
    (membership,) = client.get("/api/v1/me", headers=as_user(key, ROKEYA)).json()[
        "memberships"
    ]
    assert membership["status"] == "pending"
    assert membership["organisation_name"] is None  # neither P3 nor P4 applies
    assert membership["organisation_verified"] is False


def test_me_deactivated_organisation_is_not_verified(client, key, owner_engine):
    params = {"o": HOPE, "admin": "4adbaa2f-5a69-59b1-858a-f48692c8d246"}
    with owner_engine.begin() as conn:
        conn.execute(
            text(
                "UPDATE organisations SET deactivated_at = now(),"
                " deactivated_by_user_id = CAST(:admin AS uuid)"
                " WHERE id = CAST(:o AS uuid)"
            ),
            params,
        )
    try:
        (membership,) = client.get("/api/v1/me", headers=as_user(key, IMRAN)).json()[
            "memberships"
        ]
        assert membership["organisation_verified"] is False
    finally:
        with owner_engine.begin() as conn:
            conn.execute(
                text(
                    "UPDATE organisations SET deactivated_at = NULL,"
                    " deactivated_by_user_id = NULL WHERE id = CAST(:o AS uuid)"
                ),
                params,
            )


def test_listing_detail_carries_description(client, key, owner_engine):
    expected = scalar(
        owner_engine,
        "SELECT description FROM listings WHERE id = CAST(:l AS uuid)",
        l=MILK,
    )
    body = client.get(f"/api/v1/listings/{MILK}", headers=as_user(key, IMRAN)).json()
    assert body["description"] == expected


def test_claim_titles_follow_listing_visibility(client, key):
    created = create(client, key).json()
    assert created["listing_title"] == "Milk Powder Cartons"
    assert created["quantity_unit"] == "kg"
    assert created["recipient_organisation_name"] == "Bright Futures School"

    mine = client.get("/api/v1/claims", headers=as_user(key, IMRAN)).json()
    titles = {c["listing_id"]: c["listing_title"] for c in mine}
    # History on listings Imran can no longer see: no title, no error.
    assert titles[ASSORTED_BREAD] is None
    assert titles[FROZEN_CHICKEN] is None
    assert not {"recipient_user_id", "pickup_code_hash"} & set(mine[0])
