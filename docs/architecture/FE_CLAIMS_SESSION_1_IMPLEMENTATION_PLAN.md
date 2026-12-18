# Frontend Claims Session 1 — Implementation Plan: Listing Detail, Reserve and My Reservations

**Project:** CSE327 Smart Food Waste Exchange Platform
**Environment:** Next.js frontend and small backend response changes in this repository (branch
`nasib`); runtime checks against the Supabase **test** project `cse327-smart-food-waste-test`
(`mvmwdbmipymmevoidbyf`) only
**Prepared:** 18 December 2026
**Plan revision:** 1
**Status:** **PREPARED — NOT AUTHORIZED.** Nothing here may be executed, installed or changed
until the Project Lead explicitly authorizes it (§10).

> **Authorization notice (added 18 December 2026).** The Project Lead stated in chat:
> "Authorize as written". This plan, Revision 1, is therefore **AUTHORIZED** with D1–D12 as
> recommended, within the scope and exclusions of §10. The status line above is kept as
> originally written.

> **Completion notice (added 18 December 2026).** Phases A to E are complete: GO A, B, C and E.
> - **Code:** `672baa3` (backend read fields) and `f286957` (frontend).
> - **Database:** no migration, grant, policy or function changed; the established
>   fingerprint is unchanged (`914 … 0b062c8d…`).
> - **Signed-in checks:** E1–E10 pass. Three test claims remain as history; 0 active claims
>   and 0 mismatches.
> - **Deviation:** the first E1–E7 and E9 results were withdrawn (donor account in use) and
>   the checks rerun as the recipient.
> - **Evidence:** `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_FE_CLAIMS_SESSION1.md`.
> - **Record:** TEST-ENV-03 Revision 5.15, §9.10.

**Builds on, without replacing:**
- `FE_SESSION_1_IMPLEMENTATION_PLAN.md`:
  - Supabase sign-in, the role taken from `/api/v1/me`, and the role guard;
  - the API client rules (token only in the header, plain relative paths, fixed messages);
  - demo mode when Supabase is not configured;
  - no browser storage writes (D3).
- `CLAIMS_SESSION_1_IMPLEMENTATION_PLAN.md` and record §9.9:
  - `GET /listings/{id}`, `POST /claims`, `POST /claims/{id}/confirm`,
    `POST /claims/{id}/cancel`, and their fixed status codes and messages;
  - expiry when listing and claim data are read (D4);
  - organisation claims only (Stage 4B.1 D7).
- Design decisions §8.4 (TQ4): the selected organisation is **application-level state**,
  and the backend re-verifies it on every request.

**Does not change:**
- the database: no migration, grant, policy or function;
- A5 / A6 / A7 and Stage 4B.1 statuses;
- demo mode;
- donor or admin screens;
- production.

---

## 1. Goal and what "done" means

A signed-in recipient who is an active member of a verified organisation can:
1. open a live listing from "Available food" and see its details;
2. reserve some or all of it for their organisation. The food is then held for 15 minutes;
3. see the reservation in **My Reservations** with a live countdown, and **confirm** it
   before the hold ends;
4. **cancel** a reservation with a reason;
5. see clear, fixed messages when a reservation is refused: no eligible organisation, too
   much, already reserved, hold ended, pickup window ended, and so on.

A recipient without an eligible organisation sees why they cannot reserve, and nothing
breaks. Demo mode (no Supabase configuration) behaves exactly as today.

## 2. Current state (read-only findings, 18 December 2026)

| Area | Finding |
|---|---|
| Detail page | `src/app/recipient/food/[id]/page.tsx` (315 lines) is **mock only**: it reads `useApp().donations` and calls the in-memory `reserveFood`. A live listing ID shows "This food is no longer available". |
| Reservations page | `src/app/recipient/reservations/page.tsx` (319 lines) is **mock only** (`useApp().reservations`, `updateReservation`). It has tabs, stat cards, a detail modal and a `ConfirmDialog`, which can be reused. |
| Available food | The live card's button is disabled: "Reserve · Coming soon". The demo card links to `/recipient/food/{id}`. |
| API client | `src/lib/api/client.ts` has **`get` only**. Every non-OK status other than 401, 403 and 503 becomes `bad_response`, so 404, 409 and 422 cannot be explained to the user. |
| `/me` | Memberships carry `organisation_id`, `member_role` and `status`, but **no organisation name or verification state**, so the UI cannot name or filter the organisation. |
| `ListingOut` | No `description`. |
| `ClaimOut` | No listing title, unit or organisation name. "My Reservations" could only show IDs. |
| Helpers | `useCountdown(expiresAt)` exists (`src/lib/use-countdown.ts`); `formatDateTime` exists. |
| Test users | `a7.recipient@example.com` is an active **staff** member of Hope Community Kitchen (verified). `a7.donor@example.com` is a donor. |

## 3. Design

### 3.1 Backend response additions (D2–D4), no database change

All are read projections through the existing RLS policies. No WHERE clause is added; a
`LEFT JOIN` returns NULL where RLS hides the joined row.

| Response | Added fields | Source |
|---|---|---|
| `/me` → `memberships[]` | `organisation_name: str \| null`, `organisation_verified: bool` | `LEFT JOIN organisations` (P3/P4). `verified` = `verification_status = 'verified' AND deactivated_at IS NULL`. Hidden row → name NULL, verified false. Eligibility always also needs `status = 'active'` (§3.3). |
| `ListingOut` | `description: str \| null` | `listings.description` (not sensitive; A7 D8 exclusions unchanged) |
| `ClaimOut` | `listing_title: str \| null`, `quantity_unit: str \| null`, `recipient_organisation_name: str \| null` | `LEFT JOIN listings` (RLS: a listing that is no longer visible gives NULL); the name snapshot is on the claim (U13) |

`ClaimOut` still has no pickup-code, override or `recipient_user_id` fields. The existing
"no WHERE clause, RLS decides" and "sensitive columns absent" tests stay and are extended.

### 3.2 API client (D5)

- Add `post<T>(path, body?, {organisationId?, signal?})`. It sends JSON with
  `Content-Type: application/json` and uses the same rules as `get`: header-only token,
  plain relative path, `credentials: "omit"`, `cache: "no-store"`.
- New error kinds: `invalid` (400/422), `not_found` (404), `conflict` (409).
- **Messages:** the backend's `detail` is shown **only if it is one of the known fixed
  messages** from `backend/app/claims/service.py` and the identity layer. These are copied
  into an allow-list, each mapped to the UI wording. Any other text falls back to the
  kind's generic message. FastAPI's validation arrays are never shown.

### 3.3 Organisation context (D6)

- **Eligible organisations:** from `/me`, memberships with `status = 'active'` and
  `organisation_verified = true`.
- **Selection:**
  - 0 eligible: reserve is disabled, with the message "Reserving needs an active membership
    of a verified organisation. Individual reservations are not available yet."
  - 1 eligible: chosen automatically and shown by name.
  - 2 or more: a select box on the reserve form.
- **Held in React state only:** no `localStorage` or `sessionStorage` (FE-1 D3), and no
  `users` column (TQ4). The backend re-checks membership, verification and role on every
  request; the frontend choice is never trusted alone.

### 3.4 Screens

| Screen | Live behaviour |
|---|---|
| **Available food** | The live card button becomes the link **"View & reserve"** → `/recipient/food/{id}`. |
| **Listing detail** `/recipient/food/[id]` | The default export picks demo or live, like "Available food". **Live:** `GET /listings/{id}` shows title, category, description, available and total quantity with unit, allergens, safe-until, pickup window and the "Live data" badge. A 404 shows the existing "no longer available" empty state. **Reserve form:** organisation (§3.3) and quantity. Client checks for > 0, ≤ available and at most 2 decimals are for convenience only; the server decides. On submit: `POST /claims` with `X-Organisation-Id`, the button disabled while sending. Success goes to My Reservations with a notice ("Held for 15 minutes — confirm to keep it"); refusals show the §3.2 message on the form. No pickup address or donor identity is shown, because the API does not provide them. |
| **My Reservations** `/recipient/reservations` | Demo or live as above. **Live:** `GET /claims`, filtered to `side = 'recipient'`. Tabs: **Needs confirmation** (`provisional`), **Confirmed** (`reserved`), **In progress** (`on_the_way`, `awaiting_confirmation`; read-only for now), **Closed** (`cancelled`, `expired`, `completed`). Each card shows the listing title (or "Listing no longer shown"), quantity with unit, organisation, reserved time, and the deadline. A **provisional** card has a live countdown, **Confirm**, and **Cancel**. A **reserved** card shows "Keep until <deadline>" and **Cancel**. Cancel opens a dialog that needs a 1–500 character reason. After every action, and on window focus, the list reloads. When a countdown reaches 0 the list reloads once, so the server's expiry shows as **Expired**. |

### 3.5 What stays out

- Pickup address and contact reveal after confirmation (needs a projection decision).
- Collection, pickup codes, completion, remainders and notifications.
- Donor-side claim views.
- Any write from the donor or admin screens.
- Recipient dashboard counters, which stay as today.

## 4. Decisions for the Project Lead

| ID | Decision | Recommendation | Why |
|---|---|---|---|
| D1 | **Scope** | Frontend, plus the three backend **read-projection** additions in §3.1. No database change. | The screens cannot name the organisation or the food without them. The additions only read through existing RLS. |
| D2 | **`/me` organisation fields** | Add `organisation_name` and `organisation_verified` per membership. | Lets the UI name and filter eligible organisations. The backend still enforces eligibility. |
| D3 | **Listing description** | Add `description` to `ListingOut`. | The detail page needs it, and it is not one of the A7 D8 sensitive fields. |
| D4 | **Claim display fields** | Add `listing_title`, `quantity_unit` and `recipient_organisation_name` to `ClaimOut`. | "My Reservations" can then be read by people. A hidden listing gives NULL, not a leak. |
| D5 | **Error messages** | Show only allow-listed fixed backend messages; otherwise a generic message per kind. | Keeps the FE-1 rule that backend text is not shown freely, while 404, 409 and 422 stay understandable. |
| D6 | **Organisation selection** | Eligible = active + verified; auto-select a single one; React state only. | TQ4 and FE-1 D3; the backend re-verifies. |
| D7 | **Reserve form** | Quantity defaults to empty with "max X unit" shown; client checks are only advisory. | Avoids accidental full reservations; the server is authoritative. |
| D8 | **Refresh strategy** | Reload after each action, on window focus, and once when a countdown ends. No timer polling. | Accurate enough without extra load; expiry happens on read (claims D4). |
| D9 | **Demo mode** | Unchanged: the mock detail and reservations pages stay, used only when Supabase is not configured. | Teammates keep working without keys. |
| D10 | **Checks** | Backend: unit and local PostgreSQL tests for the projections. Frontend: Vitest for the client `post`, error mapping and allow-list, eligibility, quantity validation and claim grouping; plus `tsc` and `build`. | Same standard as earlier sessions. |
| D11 | **Signed-in checks** | The Project Lead signs in and clicks through. Claude checks signed-out and demo behaviour in the built-in browser and reads results from the database through the Project Lead's SQL. | Claude does not type real passwords. |
| D12 | **Test data** | Phase E creates claims with `a7.recipient` for Hope and ends with all of them cancelled or expired. Final reconciliation: 0 active, 0 mismatches. | Leaves inventory as found. Claim rows stay as history. |

## 5. Preconditions

1. Claims session 1 complete (done: `960dab9`, `fca1e58`).
2. Backend and frontend can be started from the macOS Terminal with the existing
   `backend/.env` and `.env.local`.
3. No other changes to the test project during Phase E.

## 6. Phase A — baseline (read-only)

**A1, Claude:**
- `npx tsc --noEmit`, `npm run build` and `npm test`;
- backend unit tests;
- confirm `git status` is unchanged by the checks.

**A2, Project Lead, SQL Editor:**
- active claims 0, mismatches 0;
- the established fingerprint (`914 … 0b062c8d…`, with session 2/3 and `app_private` set
  aside);
- 13 policies, `activity_logs` 18;
- `a7.recipient` membership: Hope, staff, active.

**GO / NO-GO A.**

## 7. Phase B — backend projections (Claude)

1. Schemas and SQL for §3.1, keeping text literals plain (the static tests require it).
2. Unit tests:
   - the new fields are present;
   - the sensitive fields are still absent;
   - still no WHERE clause in the list queries.
3. Local PostgreSQL 17 (same harness as claims session 1):
   - `/me` names a verified active organisation;
   - an unverified organisation shows `verified=false`;
   - a pending membership keeps `status='pending'`, so it is not eligible even when its
     organisation is verified (P3 lets any signed-in caller read verified organisations);
   - claim rows carry the title while the listing is visible, and NULL after it is not;
   - the whole earlier suite still passes.
4. Ruff on changed files only.

**GO / NO-GO B:** all pass, and the Project Lead approves the diff.

## 8. Phase C — frontend (Claude)

1. `src/lib/api/client.ts`: `post`, the new kinds and the allow-list.
   `src/lib/api/types.ts`: the new fields.
2. `src/lib/api/claims.ts` (new, no React):
   - `eligibleOrganisations(me)`;
   - `validateQuantity(input, available)`;
   - `groupClaims(claims)` by tab;
   - `deadlineText`.
3. Detail page: split into demo and live; `LiveFoodDetail` with the reserve form.
4. Reservations page: split into demo and live; `LiveReservations` with countdown, confirm
   and cancel.
5. Available food: the "View & reserve" link.
6. Vitest for 1–2; `tsc`, `build`, `npm test`.
7. **Static checks:**
   - no `console.*`;
   - no storage writes;
   - the token is read only in `supabase.ts`;
   - no new `NEXT_PUBLIC_*` variables.
8. **Demo-mode browser check** in the built-in browser, by Claude: both pages render the
   mock versions, with no console errors.

**GO / NO-GO C.**

## 9. Phase D and Phase E — run and verify

**Phase D:** the Project Lead starts the backend and the frontend in two macOS Terminal
windows (same commands as before).

**Phase E:** the Project Lead signs in as `a7.recipient@example.com` and checks each step:

| # | Check | Expected |
|---|---|---|
| E1 | Available food → "View & reserve" on Milk Powder Cartons | Detail page with live data and a description (or "Not given"). Organisation shown as Hope Community Kitchen. |
| E2 | Reserve quantity 0, then above available | Inline message; no request sent |
| E3 | Reserve 1 | Redirect to My Reservations; "Needs confirmation" card with a countdown near 15:00; Available food shows 1 less |
| E4 | Open the same listing and reserve again | "This listing is already reserved" |
| E5 | Confirm | Card moves to "Confirmed" with the deadline at pickup end plus 15 minutes; available unchanged |
| E6 | Cancel with an empty reason, then with a reason | Empty refused in the form; with a reason → "Closed" as Cancelled; available restored |
| E7 | Reserve 1 on another listing; wait past the hold (or ask Claude for a SQL backdate of that one claim, with the Project Lead's approval at the time) | After the countdown ends the list reloads and shows Expired; available restored |
| E8 | Sign in as `a7.donor@example.com` and open `/recipient/reservations` | Redirected to the donor dashboard (role guard) |
| E9 | Stop the backend and press Confirm or Reserve | "The server could not be reached…" |
| E10 | SQL Editor: reconciliation, claims created in Phase E, established fingerprint | 0 active, 0 mismatches; claims as expected; fingerprint unchanged; policies 13 |

**GO / NO-GO E.** Then stop both servers and sign out.

## 10. Authorization required

The Project Lead states in chat that frontend claims session 1 is authorized as written
(Revision 1), with D1–D12 as recommended or as amended. This is a **scoped Phase 3
authorization**. It covers:
- Phases A–E;
- the backend projection changes and the frontend changes, with their tests;
- the claim rows created in Phase E;
- commits and pushes to `nasib`;
- an evidence file, a TEST-ENV-03 record note, and a completion notice.

**Not covered:**
- any database migration, grant, policy or function change;
- pickup address or contact reveal;
- collection, completion, pickup codes and notifications;
- donor and admin screens;
- registration and Google sign-in;
- the seed-file correction;
- production.

## 11. After this session (orientation only, not authorized)

1. The mock seed correction (A-3 follow-up), so a fresh environment needs no repair.
2. Pickup details after confirmation, then collection with pickup codes (U16) and
   completion (U9).
3. Donor screens from live data: my listings and the claims on them.
4. Teammate access: a deployed test backend, or a credential decision.
