# Collection Session 1 — Implementation Plan: Pickup Code and Completed Collection

**Project:** CSE327 Smart Food Waste Exchange Platform
**Environment:** Supabase **test** project `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`) only
**Prepared:** 19 December 2026, 00:55, before the 09:00 presentation and submission
**Plan revision:** 1
**Status:** **PREPARED — NOT AUTHORIZED.** Nothing here may be executed until the Project Lead
explicitly authorizes it (§8).

> **Authorization notice (added 19 December 2026).** The Project Lead authorized this plan:
> "Authorize as written". The status line above is kept as originally written.

> **Completion notice (added 19 December 2026).** Phases A to E are done. GO C and D given;
> GO E: given 19 December 2026.
> - **Code:** `43e337b` (database functions and backend) and `1f3a97d` (screens).
> - **Database:** three functions added; fingerprint, grants and 13 policies unchanged.
> - **Checks:** E1–E6 pass. 0 active claims and 0 mismatches.
> - **Evidence:** `docs/database/baselines/TEST_ENV_03_BASELINE_20261219_COLLECTION_SESSION1.md`.
> - **Record:** TEST-ENV-03 Revision 5.17, §9.12.

## 1. Goal

With real sign-in and saved data:
1. a recipient with a confirmed reservation sees the pickup address and gets a pickup code;
2. the donor sees reservations on their own food and enters the code at handover;
3. a correct code completes the collection and records the collected quantity.

This finishes the main story: donate → approve → reserve → **collect**.

## 2. Protecting the demo

- `b66ce78` on `nasib` is the **demo version** (E1–E8 pass) and stays untouched until GO E.
- Work happens on a local branch `collection-session-1`.
- The migration only **adds** functions. The demo version keeps working with it applied.
- **Hard stop: 02:00.** If Phase E has not passed by then, the presentation uses `b66ce78`.

## 3. Design

**Migration `20261219000002_collection_write_path.sql`** adds three functions in
`app_private`, following CL1-D2 (`SECURITY DEFINER`, owner `postgres`, `search_path = ''`,
EXECUTE for `app_backend` only):

| Function | Does |
|---|---|
| `claim_pickup_details(claim)` | The claim's own recipient, confirmed reservations only. Returns address, instructions and pickup window. |
| `issue_pickup_code(claim, hash)` | The claim's own recipient, status `reserved`. Stores the keyed hash, the issue time and the expiry; resets attempts. A new code replaces the old one. Audit row without the code. |
| `complete_claim(claim, hash)` | The listing's own donor, status `reserved`, within the deadline and safe time. Compares hashes for that claim only. A wrong code adds an attempt that is saved; 5 wrong attempts lock the code. A correct code completes the claim, moves the quantity from reserved to collected once, and writes an audit row. |

**Code:** six random digits from the backend, shown once, stored only as HMAC-SHA-256 with
`PICKUP_CODE_SECRET` and the claim id (U16, TQ6). Codes are never logged. Without the secret,
the code routes answer 503 and everything else keeps working.

**API:** `GET /claims/{id}/pickup`, `POST /claims/{id}/pickup-code` (recipient),
`POST /claims/{id}/complete` (donor).

**Screens** (demo mode stays as it is): "My Reservations" gains the address and "Get pickup
code"; the donor's "Reservations" becomes live, with a code field.

## 4. Decisions for the Project Lead

| ID | Decision | Recommendation |
|---|---|---|
| D1 | Confirmations | Giving the donor the single-use code **counts as the recipient's confirmation**; entering it is the donor's. Both times are recorded at completion. |
| D2 | Quantity | **Full collection only.** Partial collection and the remainder listing (design §10.3) come later. |
| D3 | States | `reserved` goes directly to `completed`. `on_the_way` and `awaiting_confirmation` are not used yet. |
| D4 | Time | The code works from confirmation until the reservation's deadline, and never after the safe time. The pickup start time is shown but not enforced. |
| D5 | Attempts | 5 wrong codes lock it until the recipient gets a new one. |
| D6 | Secret | Created by a command the Project Lead runs in Terminal. It goes into `backend/.env` without being displayed. |
| D7 | Administrator override (U17) | Not included. |

## 5. Phases

| Phase | Who | What | Target |
|---|---|---|---|
| A | Project Lead | Authorize. The baseline is the E8 result of listings session 1. | 01:00 |
| B + C | Claude | Migration, backend, screens, tests on local PostgreSQL 17, browser check, then **GO C** | 01:15 |
| D | Project Lead | Run the migration and check, add the secret, restart the servers, then **GO D** | 01:30 |
| E | Project Lead | Signed-in checks (§6), then **GO E** | 01:50 |

B and C are combined into one gate to save time. Every check of both phases still runs.

## 6. Phase E checks

| # | Check | Expected |
|---|---|---|
| E1 | Recipient reserves 1 and confirms | The pickup address appears; before confirming it does not |
| E2 | Recipient gets a pickup code | Six digits, shown once; gone after a refresh |
| E3 | Donor enters a wrong code | Refused; the reservation stays open |
| E4 | Donor enters the right code | Completed on both screens |
| E5 | Available quantity | Reduced by the collected amount and not restored |
| E6 | SQL Editor reconciliation | 1 completed claim added, counters match, 0 active, fingerprint and 13 policies unchanged, no code in the logs |

## 7. Rollback

- **Code:** stay on, or return to, `b66ce78`.
- **Database:** the three functions can be dropped without touching data. A completed test
  claim stays as history.

## 8. Authorization required

The Project Lead states in chat that collection session 1 is authorized as written
(Revision 1), with D1–D7 as recommended or amended. This is a scoped Phase 3 authorization for
§3–§6, for commits on the local branch, and for merging and pushing to `nasib` after GO E.

**Not covered:** photos, registration, notifications, live dashboards and impact figures,
partial collection, deployment, production, and any change to `main`.
A5, A6, A7, DEC-1 and Stage 4B.1 keep their status.
