# Claims Session 1 — Implementation Plan: Listing Detail and Reserving Food (Backend)

**Project:** CSE327 Smart Food Waste Exchange Platform
**Environment:** backend code and one migration in this repository (branch `nasib`); runtime
checks against the Supabase **test** project `cse327-smart-food-waste-test`
(`mvmwdbmipymmevoidbyf`) only
**Prepared:** 18 December 2026
**Plan revision:** 1
**Status:** **PREPARED — NOT AUTHORIZED.** Nothing here may be executed, installed or changed
until the Project Lead explicitly authorizes it (§11).

> **Authorization notice (added 18 December 2026).** The Project Lead stated in chat:
> "Authorize as written". This plan, Revision 1, is therefore **AUTHORIZED** with D1–D10 as
> recommended, within the scope and exclusions of §11. The status line above is kept as
> originally written.

> **Phase A result and amendment, Revision 2 (added 18 December 2026).** Phase A1 matched on
> owners, RLS (enabled, not forced), the absent `app_private` schema, `CREATE` privilege,
> settings 15/15, Hope Community Kitchen (verified, active), 0 test-recipient memberships and
> the single expected non-SELECT grant (`INSERT` on `activity_logs`). It did **not** match on
> two points, both traced to the mock seed file:
> - **6 active claims, not 0.** All are stale (deadlines 3–6 December 2026).
> - **3 reserved-counter mismatches:** Packaged Rice & Lentils 20 against 10, Wedding Banquet
>   Surplus 45 against 20, Milk Powder Cartons 0 against 5. Expiring the Milk Powder claim
>   would make its counter negative, and the check constraint would fail every request that
>   runs expiry (D4).
>
> The Project Lead stated in chat: "Approve A-1 to A-3".
> - **A-1:** in Phase C, after the migration, a one-time repair in one transaction sets the 3
>   counters to their active-claim sums. One `activity_logs` row per listing records the old
>   and new values (design decisions §4.6). Then `expire_stale_claims()` runs once by hand,
>   and the result is verified: 0 active claims, 0 mismatches.
> - **A-2:** the expiry handles each listing's stale claims in its own sub-transaction. A
>   claim that cannot be released stays active and is logged once as `claim_expiry_failed`,
>   instead of failing the request.
> - **A-3:** the mock seed file is not changed in this session (follow-up).
>
> **Expected visible effect:** available quantities rise once the stale holds are released.

> **Completion notice (added 18 December 2026).** Phases A to E are complete. Phase A was a
> NO-GO as written; the session continued under amendment Revision 2. GO B, C, D and E.
> - **Code:** `960dab9`.
> - **Migration:** applied to the test project; 5 functions and P13 verified in the catalog.
> - **Data:** A-1 repaired 3 counters and the manual expiry released 6 stale claims.
> - **End to end:** E1–E9 as expected.
> - **Fingerprint:** the established fingerprint is unchanged (`914 … 0b062c8d…`) with the
>   new `app_private` objects set aside.
> - **Deviations:**
>   - the end-to-end script was rewritten after bash 3.2 garbled its first run (no data
>     reached the database);
>   - the first E10 query lacked the established exclusions and was re-run with them.
> - **Evidence:** `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_CLAIMS_SESSION1.md`.
> - **Record:** TEST-ENV-03 Revision 5.14, §9.9, which also registers D2 as design decision
>   CL1-D2.

**Builds on, without replacing:**
- `docs/database/DATABASE_DESIGN_DECISIONS.md`:
  - §4 (U1/U2): claim state machine, one active reservation per listing, 15-minute
    provisional hold, lock-the-listing-first transactions, exactly-once release, 409 on a
    lost race;
  - §8.3 (U18, with the Stage 4B.1 **D7** deferral): individual claim creation is
    unavailable, so organisation claims only;
  - §8.4 (TQ3/TQ4, A7-D2): `owner`, `manager` and `staff` all take part in claims, and the
    organisation context is verified by the backend;
  - §14 (U13): organisation-name snapshots on the claim.
- `docs/architecture/A7_SESSION_1_IMPLEMENTATION_PLAN.md` and
  `FE_SESSION_1_IMPLEMENTATION_PLAN.md`: the identity dependency, `/api/v1`, and the test
  users.
- `A6_A7_A5_MINIMUM_IMPLEMENTATION_PLAN.md` REC-3, which listed `claims` INSERT/UPDATE as a
  deferred grant. **D2 below proposes a different mechanism** (database functions instead
  of table write grants), with reasons. If approved, that is a new design decision to be
  registered.

**Correction to earlier reports:** the FE-1 report and the evidence file called this "the A5
write path". That was wrong. **A5 is the `impact_stats` view**, and it is untouched here.

**Does not change:** A5 / A6 / A7 and Stage 4B.1 statuses, existing policies P1–P12, existing
grants, the frontend, or production.

---

## 1. Goal and what "done" means

A recipient acting for a verified organisation can open a listing's details, reserve part
or all of it (a **provisional** claim that holds the quantity for 15 minutes), confirm it
(provisional → **reserved**), or cancel it. Abandoned holds are released automatically.
Every rule is enforced in one database transaction, and the counters on the listing always
match the claims.

Done means:
1. `GET /api/v1/listings/{id}` returns one listing the caller may see, or 404.
2. `POST /api/v1/claims` creates a provisional claim for the selected organisation
   (`X-Organisation-Id`) and holds the quantity.
   - A second active claim on the same listing gets **409**, including under concurrent
     requests.
   - Too much quantity gets **422**.
   - An individual without an organisation gets **403** (D7).
3. `POST /api/v1/claims/{id}/confirm` moves provisional → reserved before the hold ends.
   The deadline becomes `pickup_end + pickup_grace_minutes`, and the quantity is unchanged.
4. `POST /api/v1/claims/{id}/cancel` ends an active claim and releases its quantity
   **exactly once**. A repeat gets 409 and changes nothing.
5. Claims past their deadline are expired and released exactly once, whoever made them.
6. After every test, a reconciliation query shows `listings.reserved_quantity` equal to the
   active claim's quantity for every listing.
7. `app_backend` still has **no** INSERT, UPDATE or DELETE on any table. It can only call
   the three claim functions plus the expiry function.

## 2. Current state (read-only findings, 18 December 2026)

| Area | Finding |
|---|---|
| Schema | `claims` has the full lifecycle columns, `ck_claim_*` checks, `uq_active_claim_listing` (partial unique on `listing_id` for active statuses) and `ix_claim_status_expires`. `listings.available_quantity` is generated from `quantity_total − reserved_quantity − collected_quantity` (0 unless published and approved). `platform_settings` has `claim_hold_minutes` 15 and `pickup_grace_minutes` 15. No claim functions or triggers exist besides `set_updated_at`. |
| RLS | Enabled on all 14 tables, **not forced**. `postgres` owns the tables, so functions owned by `postgres` are not filtered by RLS and must check everything themselves. |
| Runtime grants | `app_backend`: SELECT on 6 tables, INSERT on `activity_logs`, USAGE on `public`. No write on `claims` or `listings`. |
| Policy shape | P9 `claims_select_donor` reads `listings`. Any new `listings` policy that reads `claims` would make PostgreSQL report infinite policy recursion. |
| Cross-user expiry | Under RLS a recipient's request cannot see or update another user's stale claim. Without a privileged path, an abandoned provisional claim would block its listing indefinitely. |
| Eligibility | D7: no individual claims. The test recipient `a7.recipient@example.com` has no organisation. Verified recipient organisations in the seed include **Hope Community Kitchen** (`5c4c8696-cd80-5dcd-95ba-ea53150681ae`, community, verified). |
| Backend | `/api/v1` has `/me`, `/listings`, `/claims` (read). The identity dependency sets `app.user_id` and, after verifying active membership, `app.org_id`. |

## 3. Design

### 3.1 Writes go through four database functions (D2)

A new schema `app_private`, owned by `postgres`. It is not in the Data API's exposed
schemas. `PUBLIC` has no USAGE on it; `app_backend` gets USAGE only. Each function:
- is `SECURITY DEFINER`, owned by `postgres`, with `SET search_path = ''` and
  fully-qualified names;
- has EXECUTE revoked from `PUBLIC`, `anon` and `authenticated`, and granted to
  `app_backend` only.

| Function | What it does, in one transaction |
|---|---|
| `app_private.create_claim(p_listing uuid, p_quantity numeric) → uuid` | Reads `app.user_id` and `app.org_id` (both required, else error). Re-checks: the user is `recipient` and `active`; the membership is active; the organisation is verified and not deactivated. Expires stale claims of that listing. Locks the listing `FOR UPDATE`. Checks: published, approved, `safe_until > now()`, no active claim on the listing, and `0 < p_quantity ≤ available_quantity`. Adds to `reserved_quantity`. Inserts the claim (`provisional`, `expires_at = now() + claim_hold_minutes`, organisation IDs and name snapshots, U13). Writes an `activity_logs` row. A second active claim gets a coded error (409); `uq_active_claim_listing` is the database backstop if any check is ever missed. |
| `app_private.confirm_claim(p_claim uuid) → text` | Caller must be the claim's recipient. Locks the listing, then the claim. If the hold has ended, it expires and releases the claim and **returns** `'expired'` instead of raising, so the release is committed. The backend then answers 409. Otherwise `provisional → reserved`, `expires_at = pickup_end + pickup_grace_minutes`, and it returns `'reserved'`. Quantity unchanged. Audit row. |
| `app_private.cancel_claim(p_claim uuid, p_reason text) → void` | Caller must be the claim's recipient; the reason must be non-empty. Guarded update to `cancelled` only while active, then release only if a row changed (exactly once). Audit row. |
| `app_private.expire_stale_claims() → integer` | Expires every active claim whose `expires_at < now()` (uses `ix_claim_status_expires`, `FOR UPDATE SKIP LOCKED`), releases each exactly once, and writes a system audit row. Returns the count. |

Errors are raised with fixed `SQLSTATE` codes, for example `P0001` with distinct `MESSAGE`
keys. The backend maps them to 403, 404, 409 and 422 without passing database text to the
client.

### 3.2 One new read policy, without recursion (D6)

A reserved listing may no longer be browsable, because its available quantity can be 0. The
recipient still needs to see it, so one SELECT policy is added:

`listings_select_claimant` (P13), `TO app_backend`:
`USING (app_private.has_active_claim(id))`.

`has_active_claim` is a small `SECURITY DEFINER STABLE` helper. It answers whether the caller
has an active claim on the listing, reading `claims` without RLS, so P9 → `listings` →
`claims` never loops. It needs EXECUTE for `app_backend`, which is the same grant pattern as
§3.1.

### 3.3 Endpoints

| Endpoint | Needs `X-Organisation-Id` | Result |
|---|---|---|
| `GET /api/v1/listings/{id}` | no | 200 `ListingOut` or 404. Calls `expire_stale_claims()` first. |
| `POST /api/v1/claims` `{listing_id, quantity}` | **yes** (D7) | 201 `ClaimOut`; 400 no header; 403 not eligible; 404 listing not visible; 409 active claim or lost race; 422 bad quantity |
| `POST /api/v1/claims/{id}/confirm` | no | 200 `ClaimOut`; 404 not the caller's; 409 not provisional or hold ended |
| `POST /api/v1/claims/{id}/cancel` `{reason}` | no | 200 `ClaimOut`; 404; 409 not active; 422 empty reason |
| `GET /api/v1/listings`, `GET /api/v1/claims` | unchanged | Also call `expire_stale_claims()` first (D4) |

`ClaimOut` keeps its current safe projection: no pickup-code fields.

### 3.4 Migration

The file is `supabase/migrations/20261218000003_claim_write_path.sql`. It creates:
- the schema;
- the 5 functions;
- the grants and revokes;
- P13.

It does **not** grant table writes to `app_backend`, and it changes no existing object. It
is idempotent (`CREATE OR REPLACE`, `DROP POLICY IF EXISTS`) and is applied in the SQL
Editor as `postgres`, as in session 3 (MIG-02, test environment).

## 4. Decisions for the Project Lead

| ID | Decision | Recommendation | Why |
|---|---|---|---|
| D1 | **Scope** | Backend and database only this session. The frontend (detail page, reserve modal, reservations list) is the next session. | Keeps each session reviewable. The backend is verified end to end with a script, as in A7. |
| D2 | **Write mechanism** | Four `SECURITY DEFINER` functions in `app_private` (§3.1). `app_backend` gets EXECUTE only, no table writes. **Amends REC-3** and needs registering as a new decision. | The rules (lock order, exactly-once release, counter cache) live in one atomic place. Avoids policy recursion. Allows releasing other users' abandoned holds. Table write grants plus policies would let any `app_backend` bug change counters on donors' listings. |
| D3 | **Who may claim** | A user with `role = recipient` and `account_status = active`, acting for an organisation they are an **active** member of (any of `owner`, `manager`, `staff`), which is `verified` and not deactivated. No `org_type` restriction. | U18, D7, TQ3/TQ4. No approved rule limits organisation type, so none is invented. |
| D4 | **Expiry** | Call `expire_stale_claims()` at the start of every `/api/v1` listing and claim request. A scheduled job (`pg_cron`) is deferred to deployment. | Correct without new infrastructure; cheap thanks to the index. |
| D5 | **Status codes** | As in §3.3: 409 for races and stale state, 422 for bad input. | Design decisions §4.5. |
| D6 | **Claimant visibility** | P13 through the `has_active_claim` helper (§3.2). | Lets the recipient see the listing they hold without recursion. |
| D7 | **Audit** | One `activity_logs` row per create, confirm, cancel and expire (`entity_type = 'claim'`). | Cheap; the reconciliation rule (§4.6) relies on an audit trail. |
| D8 | **Test identity** | Make `a7.recipient@example.com` an **active `staff`** member of Hope Community Kitchen (test data, SQL Editor). | D7 forbids individual claims, and staff is the least-privileged role that takes part in claims. |
| D9 | **End-to-end data** | The check claims a small quantity of one seeded listing, confirms it and cancels it. The cancelled claim row stays as history; the counters return to their earlier values. | Proves the whole path and leaves inventory unchanged. |
| D10 | **Fingerprint** | Expect it to change. Verify that the difference is **exactly** the new schema, the 5 functions and P13, using an object-list query, then record the new baseline. | The objects are intentionally new. |

## 5. Preconditions

1. A7 and FE-1 complete (done).
2. The backend can be started from the macOS Terminal with the existing `backend/.env`.
3. No one else changes the test project during Phases C–E.

## 6. Phase A — read-only checks (Project Lead, SQL Editor)

A1 (one query) must show:
- the owner of `claims`, `listings` and `organisation_members` is `postgres`;
- RLS is enabled and not forced;
- no schema named `app_private` exists;
- `claims` has 0 active rows;
- `listings.reserved_quantity` sums to the value implied by the active claims;
- Hope Community Kitchen is `verified` and not deactivated.

**GO / NO-GO A.**

## 7. Phase B — code, migration and local tests (Claude)

1. Write the migration and the backend code (`app/api/v1/routes.py` additions, a small
   `app/claims/` service that calls the functions and maps errors, schemas).
2. Tests without PostgreSQL: error mapping, request validation, no table writes in SQL text,
   the functions called with bound parameters only.
3. Throwaway local PostgreSQL 17.12 (as in A7), with all migrations, the seed and this
   migration. Tests:
   - eligibility: individual 403, pending member 403, unverified organisation 403;
   - over-quantity 422;
   - second claim 409;
   - **two concurrent claims on one listing → exactly one succeeds**;
   - confirm in time; confirm after the hold ends (expired, released once, 409);
   - cancel twice (second 409, no double release);
   - cancel against expire race (one terminal state, one release);
   - another user's request expires an abandoned hold;
   - reconciliation after every test;
   - P13 visible to the claimant only, and no recursion error;
   - `anon`, `authenticated` and `PUBLIC` cannot execute the functions;
   - every function has `search_path` pinned;
   - `app_backend` still has no table writes.
4. Ruff and the full test suite.

**GO / NO-GO B:** all pass, and the Project Lead approves the diff.

## 8. Phase C — apply the migration (Project Lead, SQL Editor)

Run the migration as `postgres`. Claude provides the C1 verification queries:
- the objects exist;
- the grants and revokes are exactly as designed;
- `app_backend` table privileges are unchanged;
- P13 exists;
- the function owners and `search_path` are as designed.

**GO / NO-GO C.**

## 9. Phase D — test identity (Project Lead, SQL Editor)

Claude provides a guarded insert of one `organisation_members` row: `a7.recipient`, Hope
Community Kitchen, `staff`, `active`, with the decision fields filled in as test data. A
read-only check follows.

## 10. Phase E — end to end (Project Lead runs a script; output carries no secrets)

A script like A7's `e2e.sh` reads the key and password without echo. It signs in as
`a7.recipient`, sends `X-Organisation-Id` for Hope, and prints statuses and counters only:

| # | Check | Expected |
|---|---|---|
| E1 | `GET /listings/{id}` for a browsable listing | 200 |
| E2 | `POST /claims` without the organisation header | 400 |
| E3 | `POST /claims` with quantity above available | 422 |
| E4 | `POST /claims` with 1 unit | 201 `provisional`; the listing's available quantity drops by 1 |
| E5 | `POST /claims` again on the same listing | 409 |
| E6 | `POST /claims/{id}/confirm` | 200 `reserved`; available unchanged |
| E7 | `POST /claims/{id}/cancel` | 200 `cancelled`; available back to its value before E4 |
| E8 | Cancel again | 409; available unchanged |
| E9 | `a7.donor` creates a claim with a Hope header | 403 (not a member) |
| E10 | SQL Editor: reconciliation and object-difference queries | 0 mismatches; the difference is exactly the §3.4 objects |

**GO / NO-GO E.** Then stop the backend.

## 11. Authorization required

The Project Lead states in chat that claims session 1 is authorized as written (Revision 1),
with D1–D10 as recommended or as amended. This is a **scoped Phase 3 authorization**. It
covers:
- Phases A–E;
- the migration in the test project;
- the backend code and tests;
- the one membership row and the claim rows created in Phase E;
- an evidence file, a TEST-ENV-03 record note, registering D2 as a design decision, and a
  completion notice.

**Not covered:**
- frontend changes;
- pickup codes (U16), collection and completion (U9), and remainder listings;
- notifications;
- matches and demands;
- admin overrides (U17);
- `pg_cron`;
- individual eligibility (D7 stays deferred);
- production and MIG-03.

## 12. After this session (orientation only, not authorized)

1. **Frontend claims session:**
   - the recipient detail page from `GET /listings/{id}`;
   - a reserve modal with organisation selection from `/me` memberships;
   - a live "Reservations" list with confirm and cancel, and a countdown for the 15-minute
     hold.
2. Collection: pickup codes (U16), both-side confirmation, completion (U9), and remainder
   listings (§10).
3. Donor screens from live data.
4. Teammate access: a deployed test backend, or a credential decision.
