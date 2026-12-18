# Frontend Claims Session 1 — Evidence (18 December 2026)

**Plan:** `docs/architecture/FE_CLAIMS_SESSION_1_IMPLEMENTATION_PLAN.md`, Revision 1, authorized
18 December 2026 ("Authorize as written"), D1–D12 as recommended.
**Record:** `docs/architecture/TEST_ENV_03_SECURITY_CONFIGURATION_DECISION.md`, Revision 5.15, §9.10
**Test project:** `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`)
**Code:** `672baa3` (backend read fields), `f286957` (frontend)

> Contains **no password, key, access token or connection string**. The Project Lead ran
> every SQL statement in the SQL Editor, entered every credential and did every signed-in
> browser check. Claude never connected to Supabase.

## 1. Gates

GO A and GO B ("GO A and GO B"), GO C ("GO C") and GO E ("GO E"), all given by the Project
Lead in chat on 18 December 2026. Phase D (starting the servers) has no separate gate.

## 2. Phase A — baseline

- **A1 (from the handoff):** `tsc` 0; frontend tests 39/39; build 0; backend 488 pass plus one
  known failure, `test_auth_router.py::test_me_is_503_without_a_database`, which fails
  because `backend/.env` exists.
- **A2 (SQL Editor):**
  `914 | 0b062c8dea66a6da9eafdfd8f755a7ec | 5 | 25 | 13 | 18 | 13 | 0 | 0 | Hope Community Kitchen|staff|active`,
  equal to the expected value in every field.

## 3. Phase B — backend read fields (`672baa3`)

- `/me` memberships: `organisation_name`, `organisation_verified`. Listings: `description`.
  Claims: `listing_title`, `quantity_unit`, `recipient_organisation_name`.
- Read through the existing RLS policies. No migration, grant, policy or function changed.
- Local PostgreSQL 17 (from the handoff): 535 pass in two runs, plus the same known failure.

## 4. Phase C — frontend (`f286957`)

| Check | Result |
|---|---|
| `npx tsc --noEmit` / `npm run build` | 0 / 0 |
| `npm test` | 52/52 (39 before) |
| `console.*`, direct browser storage use, new `NEXT_PUBLIC_*` names | none |
| Access token value | read only in `src/lib/supabase.ts` |
| Demo mode, built-in browser | Available Food, detail and reservations show sample data; the demo reserve works; no console errors |

The live screens were also run against a temporary local stub with fake data (not in the
repository). It covered invalid quantities, a double click, the double-booking refusal,
confirm, cancel, hold expiry, zero and two organisations, an unknown listing, a stopped
backend and a phone width. The stub is not evidence for the real backend; Phase E is.

## 5. Phase D — servers

The first backend process predated `672baa3` and lacked the new fields, so it was restarted.
Then: the new fields were present in the API schema; `/api/v1/me` without a token gave 401;
the CORS preflight for `POST /claims` from `http://localhost:3000` gave 200.

## 6. Phase E — signed-in checks

| # | Check | Result | Basis |
|---|---|---|---|
| E1 | Live detail page for Milk Powder Cartons | Pass | Project Lead; dev server log |
| E2 | Quantities 0 and 9999 refused in the form | Pass | Project Lead |
| E3 | Reserve 1: My Reservations, countdown near 15:00, 70 → 69 kg | Pass | Project Lead |
| E4 | Second reservation: "This listing is already reserved." | Pass | Project Lead |
| E5 | Confirm | Pass | Project Lead; `claim_confirmed` in the database |
| E6 | Empty reason refused; with a reason, cancelled, back to 70 kg | Pass | Project Lead; `claim_cancelled` in the database |
| E7 | Hold on Mixed Fruit Crates expires, 55 kg available | Pass | Project Lead; `claim_expired` in the database |
| E8 | Donor opening `/recipient/reservations` lands on the donor dashboard | Pass | Project Lead |
| E9 | Backend stopped, Reserve: "The server could not be reached…" | Pass | Project Lead |
| E10 | Database reconciliation | Pass | SQL Editor result, below |

**E10 result** (the A2 query plus the recipient's claims):

| Item | A2 | E10 |
|---|---|---|
| Objects / fingerprint | 914 / `0b062c8dea66a6da9eafdfd8f755a7ec` | unchanged |
| `app_private` functions / default ACL rows / policies | 5 / 25 / 13 | unchanged |
| `activity_logs` | 18 | 25 |
| Claims total / active / mismatches | 13 / 0 / 0 | 16 / 0 / 0 |

Claims of `a7.recipient@example.com`, newest first:

| Listing | Status | Quantity | Available now | History |
|---|---|---|---|---|
| Milk Powder Cartons | cancelled | 1.00 | 70.00 | created, cancelled |
| Mixed Fruit Crates | expired | 1.00 | 55.00 | created, expired |
| Milk Powder Cartons | cancelled | 1.00 | 70.00 | created, confirmed, cancelled |
| Milk Powder Cartons | cancelled | 1.00 | 70.00 | created, confirmed, cancelled (claims session 1) |

Three new claims and seven new log rows (2 + 2 + 3) explain both increases exactly.

## 7. Deviations

- **Withdrawn first results.** E1–E7 and E9 were first reported as passed while the donor
  account was in use. An unchanged database result and the dev server log contradicted
  that, so the passes were withdrawn and the checks rerun as the recipient.
- **E7** was first reported without "Expired" shown, then corrected by the Project Lead. The
  database shows the expiry. The available quantity before the check was not recorded.
- **One extra reservation** (created, then cancelled) beyond the plan. It left nothing on hold.
- **E9** was run before E8. **E10** used one combined query instead of two.

## 8. Known gaps, not changed in this session

- Available Food says "Pickup address is shared after a claim is confirmed"; the live app
  does not provide that yet.
- The profile menu shows the "Demo role switcher" to signed-in users, where the role guard
  sends them back to their own dashboard.
