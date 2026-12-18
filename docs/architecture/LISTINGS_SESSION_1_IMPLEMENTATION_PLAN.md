# Listings Session 1 — Implementation Plan: Donor Submits Food, Admin Approves It

**Project:** CSE327 Smart Food Waste Exchange Platform
**Environment:** Supabase **test** project `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`) only
**Prepared:** 18 December 2026, for the night before the 19 December 09:00 presentation
**Plan revision:** 1
**Status:** **PREPARED — NOT AUTHORIZED.** Nothing here may be executed until the Project Lead
explicitly authorizes it (§9).

> **Authorization notice (added 19 December 2026).** The Project Lead authorized this plan:
> "Authorize listings session 1 as written, D1–D7 as recommended". The status line above is
> kept as originally written.

> **Completion notice (added 19 December 2026).** Phases A to E are done. GO B, C and D given;
> GO E: given 19 December 2026.
> - **Code:** `6c10e42` (database functions and backend) and `726f24b` (screens).
> - **Database:** four functions added; fingerprint, grants and 13 policies unchanged.
> - **Checks:** E1–E8 pass. 0 active claims and 0 mismatches.
> - **Evidence:** `docs/database/baselines/TEST_ENV_03_BASELINE_20261219_LISTINGS_SESSION1.md`.
> - **Record:** TEST-ENV-03 Revision 5.16, §9.11.

## 1. Goal

With real sign-in and saved data, in the web app:
1. a donor submits a food listing and sees it under "My Donations" as waiting for review;
2. an administrator sees the waiting listing and approves it, or rejects it with a reason;
3. an approved listing appears in the recipient's "Available Food" and can be reserved with
   the flow already built (frontend claims session 1).

## 2. Protecting the demo

- `93887c3` on `nasib` is the **demo version**. It is tested (E1–E10) and stays untouched.
- Work happens on a local branch `listings-session-1`. It is merged into `nasib` only after
  GO E.
- The migration only **adds** functions. The demo version keeps working with it applied.
- **Hard stop: 01:45.** If Phase E has not passed by then, the presentation uses `93887c3` and
  this work continues after it.

## 3. Findings (read-only, 18 December 2026)

| Area | Finding |
|---|---|
| Tables | `listings` already has every needed column and strong checks (submission, publication, review). |
| Write access | `app_backend` has no write grant on `listings`. Claims session 1 set the pattern: `SECURITY DEFINER` functions in `app_private` (CL1-D2). |
| Admin access | Admin policies do not exist (DEC-1 undecided). No admin test account with a known password is recorded. |
| Photos | Design §5.4 requires at least 1 photo before publication, enforced by the service. No Storage setup or photo API exists. |
| Safe-time rule | `rule_safe_until` is required on submission, but **no approved hour limits exist** in the settings table or the design. |
| Form | The donor form uses labels the database does not accept ("Prepared Food", "portions") and allows 4 photos. |

## 4. Design

**Migration `20261219000001_listing_write_path.sql`** adds four functions in `app_private`. All
are owned by `postgres`, `SECURITY DEFINER`, `search_path = ''`, with EXECUTE for
`app_backend` only:

| Function | Does |
|---|---|
| `submit_listing(...)` | Active donors only. Computes `rule_safe_until`, refuses a later `safe_until`, inserts as `draft` + `pending` with `submitted_at`, writes an audit row. |
| `pending_listings()` | Active admins only. Returns the listings waiting for review, without phone or email. |
| `approve_listing(id)` | Active admins only. Locks the row, requires `draft` + `pending`, and refuses if the safe time or pickup window has ended. Sets approved and published together, writes an audit row. |
| `reject_listing(id, reason)` | Active admins only. Same lock and state check, reason of 1–500 characters, audit row. |

**API:** `POST /listings` (donor), `GET /admin/listings/pending`,
`POST /admin/listings/{id}/approve`, `POST /admin/listings/{id}/reject` (admin). Fixed error
messages, as for claims. The donor's own rows already come from `GET /listings` (policy P6).

**Screens** (demo mode stays as it is):

| Screen | Live behaviour |
|---|---|
| Add Donation | A live form with the database's own categories, units and storage values. No photo field; a note says photos are not available yet. |
| My Donations | The donor's own listings with their status. |
| Admin → Food Reviews | The waiting list with Approve, and Reject with a reason. |

## 5. Decisions for the Project Lead

| ID | Decision | Recommendation |
|---|---|---|
| D1 | Scope | Submit, approve and reject only. No edit, cancel or resubmit. |
| D2 | Write path | `SECURITY DEFINER` functions, as CL1-D2. No table write grant. |
| D3 | Admin access | The functions check `users.role = 'admin'` and an active account. No admin RLS policy is added. **Test environment only; DEC-1 stays open.** |
| D4 | Admin test account | The Project Lead creates `a7.admin@example.com` in the Supabase dashboard, then runs a guarded SQL insert for its profile with an audit row. This is the explicit demo bootstrap authorization that D14-06 requires. |
| D5 | Photos | **Temporary exception** to the one-photo rule of design §5.4, for the test environment only, until photo upload is built. |
| D6 | Safe-time limits | Hours after preparation, as **demo values, not approved food-safety rules**. Ambient: cooked 4, bakery 48, raw produce 48, beverages 24, packaged 4320. Hot holding: 8. Refrigerated: 72. Frozen: 720. The shorter of storage and category limits applies; chilled or frozen food uses its storage limit. |
| D7 | Organisation | Listings are submitted as the individual donor (`organisation_id` NULL). |

## 6. Phases

| Phase | Who | What | Target |
|---|---|---|---|
| A | Project Lead | Give the authorization. The baseline is the E10 result of frontend claims session 1 (25 log rows, 16 claims, 0 active). | 00:10 |
| B | Claude | Migration, backend and tests on local PostgreSQL 17, then **GO B** | 00:35 |
| C | Claude | Screens, tests, build, stub check, then **GO C** | 00:55 |
| D | Project Lead | Run the migration and checks in the SQL Editor, create the admin account, restart the servers, then **GO D** | 01:15 |
| E | Project Lead | Signed-in checks (§7), then **GO E** | 01:40 |

The times are targets, not promises. A phase that fails its checks is not rushed.

## 7. Phase E checks

| # | Check | Expected |
|---|---|---|
| E1 | Donor submits packaged food with a future pickup window | Saved; shown as waiting for review; still there after a refresh |
| E2 | Donor enters a safe time beyond the limit | Refused with a clear message |
| E3 | Recipient opens Available Food | The waiting listing is **not** shown |
| E4 | Admin approves it | Leaves the queue |
| E5 | Recipient opens Available Food, reserves 1, then cancels | Works; quantity restored |
| E6 | Admin rejects a second listing: no reason, then with a reason | Refused, then rejected; the donor sees it as rejected |
| E7 | Donor opens an admin page | Redirected to the donor dashboard |
| E8 | SQL Editor reconciliation | Expected rows and audit entries; 0 active claims; 0 mismatches; established fingerprint unchanged |

## 8. Rollback

- **Code:** stay on, or return to, `93887c3`.
- **Database:** the four functions can be dropped without touching data. Test listings can be
  cancelled; nothing is deleted.

## 9. Authorization required

The Project Lead states in chat that listings session 1 is authorized as written (Revision 1),
with D1–D7 as recommended or amended. This is a scoped Phase 3 authorization for §4–§7, for the
commits on the local branch, and for merging and pushing to `nasib` after GO E.

**Not covered, and not planned for tonight:** photo upload and Storage, registration and
document upload, pickup codes and completion, notifications, live impact figures, admin user
management, deployment, and anything in production. A5, A6, A7 and Stage 4B.1 keep their status.

## 10. After the presentation (orientation only)

1. Pickup codes and completion (U16, U9), including the server-side code secret.
2. Photos: private Storage bucket, signed uploads, a maximum of 3.
3. Registration and organisation verification.
4. Notifications and live impact figures.
5. Deployment, with the production role decision (MIG-03).
