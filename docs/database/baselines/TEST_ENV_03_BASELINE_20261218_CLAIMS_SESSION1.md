# Claims Session 1 — Evidence (18 December 2026)

**Plan:** `docs/architecture/CLAIMS_SESSION_1_IMPLEMENTATION_PLAN.md`, Revision 1, authorized
18 December 2026 ("Authorize as written"), D1–D10 as recommended. Amendment Revision 2
(A-1 to A-3) approved the same day ("Approve A-1 to A-3").
**Record:** `docs/architecture/TEST_ENV_03_SECURITY_CONFIGURATION_DECISION.md`, Revision 5.14, §9.9
**Test project:** `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`)

> Contains **no password, publishable key, access token or connection string with
> credentials**. The Project Lead ran every SQL statement in the SQL Editor and entered
> every credential in the macOS Terminal. Claude never connected to Supabase.

## 1. Phase A — read-only checks

**A1 result:**

| Check | Result | Expected | Match |
|---|---|---|---|
| Run as | `postgres` | `postgres` | yes |
| Owner and RLS of `activity_logs`, `claims`, `listings`, `organisation_members`, `organisations`, `platform_settings`, `users` | all `postgres`, `rls=true`, `force=false` | same | yes |
| `app_private` exists | 0 | 0 | yes |
| `postgres` may create a schema | true | true | yes |
| Claims total | 12 | — | recorded |
| **Active claims** | **6** | 0 | **no** |
| **Reserved-counter mismatches** | **3** | 0 | **no** |
| `claim_hold_minutes` / `pickup_grace_minutes` | 15/15 | 15/15 | yes |
| Hope Community Kitchen | `verified`, active | same | yes |
| `a7.recipient` memberships | 0 | 0 | yes |
| `app_backend` non-SELECT grants | 1 (`activity_logs` INSERT) | 1 | yes |
| End-to-end candidates (pickup open at least 2 more hours) | 5: Milk Powder Cartons, Packaged Rice & Lentils, Organic Seasonal Produce, Chilled Dairy & Yoghurt, Mixed Fruit Crates | at least 1 | yes |

**Cause, traced in the repository's mock seed (`supabase/seed/20261217000003_mock_seed.sql`):**
- All 6 active claims were stale, with deadlines between 3 and 6 December 2026.
- Three listing counters disagreed with their active claims:

| Listing | Counter | Active claims |
|---|---|---|
| Packaged Rice & Lentils | 20 | 10 |
| Wedding Banquet Surplus | 45 | 20 |
| Milk Powder Cartons | 0 | 5 |

- Expiring the Milk Powder claim would have driven its counter negative. The check
  constraint would then fail every request that runs expiry (D4).

**NO-GO A as written.** The Project Lead then approved amendment A-1 to A-3 (plan notice):
- **A-1:** a logged one-time counter repair, followed by one manual expiry run.
- **A-2:** expiry failures are isolated per claim and logged once.
- **A-3:** the seed file is not changed in this session.

## 2. Phase B — code and local tests

**Commit `960dab9`** "add reserve, confirm and cancel for food listings (claims session 1)":
- `supabase/migrations/20261218000003_claim_write_path.sql` (new; 397 lines; sha256
  `61c13eb4b2af…`): the `app_private` schema, 5 `SECURITY DEFINER` functions and policy P13;
- `backend/app/claims/service.py` (new): the function calls and error mapping;
- `backend/app/api/v1/routes.py`: `GET /listings/{id}`, `POST /claims`,
  `POST /claims/{id}/confirm` and `POST /claims/{id}/cancel`; expiry runs before listing
  and claim reads;
- `backend/app/api/v1/schemas.py` and `backend/app/identity/errors.py`: request models and
  error helpers;
- `backend/tests/test_claims_api.py` (new; 39 tests, no database);
- `backend/tests/pg/test_pg_claims.py` (new; 26 PostgreSQL tests);
- `backend/tests/pg/test_pg_identity.py`: the listings reference now includes P13;
- the plan with its authorization and amendment notices.

**Implementation details within the plan:**
- `confirm_claim` and `cancel_claim` **return** a status word for stale state (`expired`,
  `not_provisional`, `pickup_ended`, `not_active`). The route returns 409 as a normal
  response, so the transaction commits the release.
- `expire_stale_claims(p_listing uuid DEFAULT NULL)`: the optional argument lets the other
  functions release stale holds on a listing whose lock they already hold. That keeps the
  object count at exactly the 5 functions the plan named.
- Confirming is refused (`pickup_ended`, 409) when `pickup_end + grace` has already passed.
  Otherwise the new deadline would break `ck_claim_expiry`.

**Throwaway local PostgreSQL 17**, built from every migration, the seed, then the A-1
repair and one expiry run:
- the repair changed exactly 3 counters (guard passed);
- the manual expiry returned 6, leaving 0 active claims;
- migration 0003 applied a second time without errors;
- **528 passed, 1 failed**, in two runs.
  - The failure is `tests/test_auth_router.py::test_me_is_503_without_a_database`. It also
    fails with the Phase B changes stashed: it expects no database, but `backend/.env` now
    supplies one. **Pre-existing; not caused by this session.**
  - One test bug was found and fixed: an ACL check matched `=X/` inside
    `app_backend=X/postgres`.
- **Ruff:** clean on all changed files. Files that were already unformatted were left
  untouched.

**Covered by the PostgreSQL tests:**
- function owner, `SECURITY DEFINER` and `search_path=""`;
- EXECUTE for `app_backend` only, no PUBLIC entry, schema USAGE for `app_backend` only;
- `app_backend` writes still only `activity_logs:INSERT`, and a direct INSERT into `claims`
  is refused (42501);
- a call without identity is refused;
- the full create → confirm → cancel cycle, with the deadline equal to
  `pickup_end + 15 min`, an exactly-once release and the audit trail
  `claim_created,claim_confirmed,claim_cancelled`;
- the organisation-name snapshot;
- another recipient gets 404;
- **eligibility:** no organisation 400, an individual 400 or 403, a donor 403, a
  deactivated organisation 403, an unverified organisation 403, and a donor refused by the
  function itself;
- quantity too large 422, a draft or unknown listing 404, a listing whose pickup ended 409;
- the detail endpoint returns no `pickup_address`;
- **P13:** the claimant sees a fully reserved listing, others get 404, with no recursion;
- confirm after the hold: 409, expired and committed, released once;
- another user's request releases an abandoned hold;
- **A-2:** a corrupted counter leaves requests at 200 and is logged exactly once;
- **concurrent claims** (×3): exactly one 201 and one 409;
- **cancel against expiry race** (×3): one terminal state and one release.

**GO B.**

## 3. Phase C — migration and A-1 repair (SQL Editor, as `postgres`)

| Step | Result |
|---|---|
| C1, first attempt | Not applied: the C2 query was run first and failed with `3F000: schema "app_private" does not exist`. Nothing changed. |
| C1, migration | Success. No rows returned. Clipboard content verified as sha256 `61c13eb4b2af…`. |
| C2 | `schema_owner` postgres; 5 functions, each `postgres:definer=true:search_path=""`; `public_exec` 0; `exec_counts` `anon=0,app_backend=5,authenticated=0,service_role=0`; `schema_usage` true only for `app_backend`; `app_backend_writes` `activity_logs:INSERT`; policies 13; P13 `{app_backend} SELECT app_private.has_active_claim(id)` — **all as expected** |
| C3, A-1 repair | Success (guard passed: exactly the 3 listings) |
| C4, `SELECT app_private.expire_stale_claims()` | **6** |
| C5 | Active claims 0, mismatches 0; repairs Milk Powder Cartons 0.00→5.00, Packaged Rice & Lentils 20.00→10.00, Wedding Banquet Surplus 45.00→20.00; `claim_expired` logs 6; `claim_expiry_failed` 0; `activity_logs` 15 |

**Browsable listings after C5 (available quantity):**

| Listing | Before | After |
|---|---|---|
| Chilled Dairy & Yoghurt | 4 | 12 |
| Milk Powder Cartons | 70 | 70 |
| Mixed Fruit Crates | 55 | 55 |
| Organic Seasonal Produce | 35 | 50 |
| Packaged Rice & Lentils | 60 | 80 |

The rises are the stale holds released. **GO C.**

## 4. Phase D — test membership (D8)

- **D1:** a guarded insert of one `organisation_members` row: `a7.recipient@example.com`
  → Hope Community Kitchen, `staff`, `active`. It is recorded as approved by Hope's
  seeded owner, with the decision note "Test data: claims session 1 D8". Success.
- **D2:** `Hope Community Kitchen | staff | active | joined=true | 11` memberships in total
  (the seed has 10).

**GO D.**

## 5. Phase E — end to end

**Setup:**
- Backend started by the Project Lead in the macOS Terminal (`uvicorn`, port 8000).
- Script `scratchpad/cl1/e2e.sh` signed in `a7.recipient` and `a7.donor` through Supabase
  Auth and printed statuses only.
- **First run:** the macOS system bash 3.2 garbled the quoting of the JSON bodies. Every
  request with a body was rejected by FastAPI with 422 `json_invalid` before reaching the
  database, and available quantity stayed at 70. The script was rewritten to build each
  body separately, and every body was verified under `/bin/bash` 3.2 with a stub `curl`.

**Second run (2026-12-18T14:57:27Z):**

| # | Check | Result | Expected |
|---|---|---|---|
| E1 | `GET /listings/{Milk Powder}` | 200, published, available 70.0 | 200 |
| E2 | `POST /claims` without organisation header | 400 "X-Organisation-Id is required to reserve food" | 400 |
| E3 | `POST /claims`, quantity 71 | 422 "That quantity is not available" | 422 |
| E4 | `POST /claims`, quantity 1, Hope header | 201 `provisional`, `expires_at` 15:12:31Z (creation + 15 min); available 69.0 | 201, −1 |
| E5 | `POST /claims` again | 409 "This listing is already reserved" | 409 |
| E6 | `POST /claims/{id}/confirm` | 200 `reserved`, `expires_at` 2027-06-10T04:15:00Z (`pickup_end` 10:00 Dhaka + 15 min); available 69.0 | 200, unchanged |
| E7 | `POST /claims/{id}/cancel` | 200 `cancelled`; available 70.0 | 200, restored |
| E8 | Cancel again | 409 "This reservation is no longer active"; available 70.0 | 409, unchanged |
| E9 | `a7.donor` with Hope header | 403 "Not an active member of this organisation" | 403 |

- **Test claim:** `7dad49f4-7413-4584-a0c7-8135efccb28e`, kept as history (D9).

**E10, first query (without the established exclusions):**
- 936 | 10 | 66 | 0 | 860, fingerprint `7be2637e41c9ed33d31a97791fdf438d`;
- `new_objects` exactly `schema:app_private` and its 5 functions;
- 25 default-ACL rows, 13 policies, `users` 16, `activity_logs` 18, 0 active claims,
  0 mismatches;
- test claim `cancelled|Hope Community Kitchen|claims session 1 end-to-end test|claim_created,claim_confirmed,claim_cancelled`.

The value without `app_private` (`d0e66ed4…`) did not equal the baseline. **Reviewed:**
- the extra 15 relations and 1 function are exactly the session 2 objects: 14 tables,
  `impact_stats` and `public.set_updated_at()`;
- sessions 2 and 3 and FE-1 compared the fingerprint with those objects set aside and the
  `app_backend` entry removed from the `public` schema ACL;
- the first E10 query lacked those exclusions.

**Deviation:** this was a query error, not an environment change.

**E10b, the established query (FE-1 E9) plus `app_private` set aside:**
`914 | 9 | 51 | 0 | 854 | 0b062c8dea66a6da9eafdfd8f755a7ec | 25 | 13 | 16 | 18` —
**identical to every previous session**. The only object changes are the 6 `app_private`
objects and P13.

**GO E.**

## 6. New baseline

| Measure | Value |
|---|---|
| Established fingerprint (session 2/3 and `app_private` objects set aside) | `914 \| 9 \| 51 \| 0 \| 854 \| 0b062c8dea66a6da9eafdfd8f755a7ec` |
| Full, unfiltered object fingerprint | `936 \| 10 \| 66 \| 0 \| 860 \| 7be2637e41c9ed33d31a97791fdf438d` |
| Default-privilege rows | 25 |
| Policies (`public`) | 13 (P1–P12 and P13 `listings_select_claimant`) |
| `users` | 16 |
| `organisation_members` | 11 |
| `activity_logs` | 18 |
| Active claims / counter mismatches | 0 / 0 |

## 7. Carried forward

- **The mock seed** still contains stale active claims and the three counter mismatches
  (A-3). A fresh environment seeded from it needs the same repair, or a corrected seed.
- `test_me_is_503_without_a_database`: an environment-dependent failure in the old
  custom-auth tests.
- **Frontend:** the listing detail page, the reserve dialog with organisation choice from
  `/me`, and a live reservations list with confirm, cancel and a countdown.
- **Not covered by this session:** collection, pickup codes (U16), completion (U9),
  remainder listings, notifications, a donor-side view of claims, `pg_cron`, and
  individual eligibility (D7 remains deferred).
- `ListingOut` has no `description`. The detail page will probably want one; that needs a
  projection decision.
- **D2** (writes only through `SECURITY DEFINER` functions; `app_backend` without table
  writes) is registered in the record (§9.9). It amends REC-3 of the A6/A7/A5 minimum plan,
  which is untracked and was left unchanged.
