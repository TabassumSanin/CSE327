# TODO / Backlog

**Smart Food Exchange (CSE327) — prioritized task tracker**

This file tracks what is done, what is still demo-only, and what remains to turn the
prototype into a working product. Update checkboxes as work lands.

Related documents:

- `README.md` — overview and setup
- `tech_arcitechture.md` — implementation architecture
- `visualmap.md` — routes, navigation, and user flows
- `docs/architecture/HANDOFF_20261218.md` — current project status and session record

> **Verification basis for the current checkboxes (19 December 2026).** Every box in this file
> was checked against the code at `origin/main` (`d3a0e78`) — the frontend components, the
> `/api/v1` routes and their guards, the SQL migrations, the auth implementation and the test
> files. Two things are deliberately **not** claimed anywhere in this file:
> that sign-in with a real Google account has been tested (it has not), and that the backend
> pytest suite passes (it was not executed for this update). The frontend test count below was
> established by static inspection of the test files; `npm test`, `npm run build`, and
> TypeScript checks were not run during this verification.

---

## Status Legend

```
[x]  Done (implemented in the current codebase)
[ ]  Not started
[~]  Partially done / demo-only (needs real implementation)
```

Priority:

```
P0  Blocker for a functional product
P1  Core feature completeness
P2  Quality, polish, and operations
P3  Nice-to-have / future
```

> "Demo-only" means the screen exists but still renders sample data from
> `src/data/mock.ts` instead of calling the backend. It is marked `[~]`, and the
> specific gap is written out beside the item.

---

## 0. Current Snapshot

- [x] Next.js 15 + React 19 + TypeScript + Tailwind project scaffolded
- [x] Public marketing site (home, about, how it works, contact)
- [x] Login/register UI with role selection and validation
- [x] Donor workspace UI — **live**: dashboard, add donation, donations, reservations, history, profile
- [x] Recipient workspace UI — **live**: dashboard, available food, food detail, reservations, collections, history, profile
- [x] Admin workspace UI — **live**: dashboard, food reviews, reservations, membership approvals
- [x] Shared design system and component kit
- [x] English/Bengali language toggle foundation
- [x] FastAPI backend with 15 `/api/v1` endpoints, role-guarded
- [x] PostgreSQL database, 8 migrations, row-level security on all 14 tables
- [x] Real authentication (Supabase Auth) with Google OAuth (PKCE) — **implemented, not yet tested with a real Google account**
- [x] Automated tests: frontend Vitest suite, backend pytest suite, and a GitHub Actions CI workflow
- [ ] File/photo storage and upload
- [ ] Notifications (no API endpoint yet)
- [ ] Server-side matching (AI modules exist and are unit-tested, but no live screen consumes them)
- [ ] Real CSV/PDF export on the live screens
- [~] Nine screens still serve demo data: admin users/reports/settings/donations, recipient demand/matches, donor donation detail and assessment

**Technical debt headline:** nine screens are still demo-only; no file upload and no
notifications endpoint; no server-side pagination or filtering; partial i18n; no ESLint
configuration, so `npm run lint` cannot run; CI does not run the backend tests.

---

## 1. Foundations and Project Setup

- [x] Initialize Next.js App Router project with TypeScript
- [x] Configure Tailwind CSS with brand tokens
- [x] Configure path alias `@/*` → `src/*`
- [x] Add Inter and Noto Sans Bengali fonts
- [x] Establish route groups `(public)`, `(auth)`, plus role workspaces
- [x] Create shared UI kit (`components/ui/*`)
- [x] Create layout shell (`DashboardShell`, `Sidebar`, `Topbar`, `MobileBottomNav`)
- [x] Create global provider for state and i18n
- [x] Seed demo data in `src/data/mock.ts`
- [x] Define domain types in `src/types/index.ts`
- [x] Write project documentation (`README.md`, architecture, visual map, this file)
- [x] Add `backend/.env.example` and document the frontend environment variable names in `README.md`
- [ ] P1 Add a proper ESLint/Prettier configuration and format check
- [ ] P2 Add a `typecheck` script (`tsc --noEmit`) and run it in CI
- [ ] P2 Add a license file and contribution guidelines

---

## 2. P0 — Backend and Data Layer

- [x] Choose ORM (Prisma or Drizzle) and database (PostgreSQL recommended) — **SQLAlchemy 2 + PostgreSQL 17 on Supabase**
- [x] Design schema for users, donor/recipient profiles, donations, reservations,
      notifications, activities, documents, settings, audit logs
- [x] Add migrations and seed scripts — **8 migrations in `supabase/migrations/`, plus a mock seed**
- [x] Replace `src/data/mock.ts` reads with API/database queries — **for the live screens; nine screens still use mock data**
- [x] Implement API layer (Route Handlers, tRPC, or REST) with validation (Zod) — **REST on FastAPI with Pydantic**
- [x] Persist donation create/update/status changes
- [x] Persist reservations with atomic quantity allocation (transactions/row locks) — **`app_private.create_claim` and the claim functions**
- [ ] Persist notifications and read state per user — **no endpoint exists; tables only**
- [x] Persist user approvals, status changes, and profile edits
- [ ] Persist admin settings (general, safety, matching, notification prefs) — **model only, no endpoint**
- [ ] Implement pagination, filtering, and sorting server-side for large tables
- [x] Add optimistic UI or revalidation after mutations — **revalidation after each mutation**
- [x] Add audit logging for admin actions — **rows are written by the database functions; no admin audit read endpoint yet**
- [x] P1 Add database indexes for status, category, expiry, and donor/recipient lookups

**Acceptance:** data survives reloads, two browser sessions see consistent state,
and concurrent reservations cannot oversell a donation.

---

## 3. P0 — Authentication and Authorization

- [x] Replace the simulated login with real authentication (Auth.js, Clerk,
      Supabase Auth, or custom credentials/session) — **Supabase Auth**
- [x] Google sign-in via OAuth 2.0 with PKCE — **implemented; not yet tested with a real Google account**
- [x] Hash and verify passwords; remove plaintext demo credentials — **handled by Supabase Auth; the demo credentials are gone**
- [x] Implement registration that creates real accounts and applications — **`POST /api/v1/profile`; the register page directs users to Google sign-in**
- [ ] Persist and review uploaded verification documents — **no upload, no review**
- [x] Enforce recipient approval before granting access — **organisation membership approval gates reserving**
- [x] Add middleware / server-side guards for `/admin`, `/donor`, `/recipient` — **via the workspace layouts and `role-guard.tsx`; there is no Next.js middleware, and the backend enforces access independently**
- [x] Add role-based access control on every API endpoint — **all 15 `/api/v1` endpoints use a default-deny role guard: 3 admin-only, 5 recipient-only, 4 any-signed-in role, 2 donor-only, and 1 verified-token**
- [x] Remove the demo role switcher (or gate it behind `NODE_ENV !== production`)
- [x] Implement logout that destroys the session
- [ ] Add password reset flow and email verification — **the "Forgot password?" control is still a demo toast**
- [~] Add session expiry, secure cookies, and CSRF protection — **Supabase manages the browser session and the access token is sent only in the `Authorization` header; no application-level CSRF token or expiry policy**
- [ ] Add rate limiting on auth and sensitive endpoints
- [ ] P2 Add optional two-factor authentication for admins
- [ ] P2 Add active session management (list/revoke sessions)

**Acceptance:** unauthenticated users are redirected, donors cannot access admin
routes/APIs, and recipients cannot act before approval.

---

## 4. P1 — Donor Features

- [x] Donor dashboard with KPIs, trend chart, category mix, recent activity — **live counts from the API**
- [x] Multi-section add-donation form with validation and readiness checklist — **submits to `POST /api/v1/listings`**
- [x] My Donations list with search, category/status filters, pagination — **live**
- [~] Donation detail with safety review, pickup info, reservations, timeline — **still demo data**
- [~] Edit donation and cancel donation modals (in-memory) — **still in-memory**
- [x] Reservations page with confirm/decline/complete actions (in-memory) — **live: the donor enters the pickup code to complete a collection**
- [x] Donation history with filters and export toast — **live; the export itself is still a toast**
- [x] Profile with organization details, documents, preferences, security — **live and read-only ("Editing is not available yet"); documents are not uploaded**
- [~] Persist new donations and uploaded photos to backend/storage — **donations persist; photos are not uploaded**
- [ ] Implement real photo upload (validation, size limits, thumbnails)
- [x] Enforce server-side donation validation and verification rules — **the database functions and the listing service reject invalid submissions**
- [ ] Add real edit/cancel with confirmation emails/notifications
- [ ] Let donors specify multiple pickup windows and transport options
- [ ] Add donation duplication and drafts
- [ ] Add real export (CSV/PDF) of donation history and impact
- [x] Add donor analytics backed by real data — **the live dashboard reads real counts**
- [ ] P2 Add recurring donations / templates
- [ ] P2 Add donor ratings/feedback visibility

---

## 5. P1 — Recipient Features

- [x] Recipient dashboard with recommendations, upcoming collections, impact — **live counts; the recommendations are not**
- [x] Available food grid with search, category, expiry, sort, pagination — **live from `GET /api/v1/listings`**
- [x] Food detail with safety info, pickup details, reserve form — **live**
- [x] Reservations page with confirm/decline/cancel (in-memory) — **live**
- [~] Collections page with start/complete, report issue, leave feedback — **live for pickup and completion; reporting an issue and leaving feedback are not implemented**
- [x] Collection history with outcomes and export toast — **live; the export itself is still a toast**
- [x] Profile with organization details, eligibility, documents, preferences — **live and read-only; documents are not uploaded**
- [x] Enforce recipient approval and eligibility on browse/reserve APIs — **`app_private.create_claim` requires the recipient role and an active organisation**
- [~] Implement real reservation holds with deadlines and automatic expiry jobs — **holds and deadlines are real; expiry is applied on request, not by a background job**
- [ ] Implement server-side matching (urgency, distance, eligibility, expiry) — **no matching endpoint**
- [ ] Make match scores dynamic and explainable per recipient — **the rule-based module is unit-tested but unused**
- [ ] Add map/distance and pickup routing assistance
- [ ] Persist collection confirmations, issues, and feedback
- [ ] Add real export of collection history
- [ ] Add saved favourites / watchlist for food
- [ ] P2 Add recipient demand forecasting and recurring needs
- [ ] P2 Add SMS/email reminders for confirmations and pickups

---

## 6. P1 — Admin Features

- [x] Admin dashboard with KPIs, charts, recent donations/users, activity — **live from `GET /api/v1/admin/overview`**
- [~] Manage Users with filters, profile view, edit, activate/deactivate — **still demo data**
- [x] Account Approvals with application details and approve/reject — **live; organisation membership requests**
- [x] Food Reviews with queue tabs, filters, inspect, request info, approve/reject — **live**
- [~] Manage Donations with detail and edit modals — **still demo data**
- [x] Monitor Reservations with detail and tracking timeline — **live**
- [~] Reports with range/format controls, charts, matching metrics, export modal — **still demo data**
- [~] Platform Settings sections with local toggles and save toasts — **still demo data; nothing is persisted**
- [~] Persist all approvals, reviews, edits, and settings server-side — **approvals and reviews persist; settings do not**
- [ ] Implement real document review (view/download uploaded files)
- [ ] Add admin action history/audit trail with actor, time, and reason — **audit rows are written by the database functions, but there is no endpoint that reads them**
- [ ] Add bulk actions (approve, reject, export selected)
- [ ] Add role management and fine-grained permissions
- [~] Make verification rules configurable and actually enforced by the backend — **the rules are enforced by the database functions, but they are not configurable**
- [ ] Make matching configuration drive the matching engine
- [ ] Add real report generation (CSV/PDF) for donations, users, redistribution
- [ ] Add scheduled digests and alert configuration
- [ ] P2 Add content moderation for photos/descriptions
- [ ] P2 Add admin notification center (currently only donor/recipient shared)

---

## 7. P1 — Shared Workflows and Business Logic

- [x] Move verification rules from `AppProvider` into the backend — **the database functions and the backend services enforce them**
- [~] Implement reservation expiry scheduler and auto-release — **auto-release is implemented in `app_private.expire_stale_claims`, but it runs on request rather than on a schedule**
- [~] Implement partial fulfilment rules when collected quantity differs — **the schema allows a collected quantity below the reserved one, but `complete_claim` records the full reserved amount**
- [x] Validate quantity invariants (`available + reserved + collected <= total`) — **database check constraint**
- [x] Add concurrency-safe reservation allocation
- [ ] Implement real notification delivery (in-app + email, optional SMS)
- [ ] Add notification preferences enforcement (not just UI toggles)
- [x] Replace activity/toast simulations with real events — **the database functions write `activity_logs` rows**
- [ ] Add a donation audit timeline generated from real events — **the rows exist, but no screen reads them**
- [ ] Add dispute/issue resolution workflow for collection problems
- [ ] Add platform-wide search across donations, users, reservations
- [ ] Add saved filters and URL-synced query parameters

---

## 8. P2 — UX, Accessibility, and Polish

- [x] Responsive layouts, mobile bottom nav, off-canvas sidebar
- [x] Focus-visible styling and semantic landmarks
- [x] Status badge color/label system
- [x] Empty states for filtered/empty tables
- [x] Loading state on primary buttons (login)
- [ ] Add focus trapping and focus return for all modals
- [ ] Add skip-to-content link and improve landmark labelling
- [ ] Audit color contrast, especially warning/neutral badges
- [ ] Add keyboard navigation tests for menus, tabs, and dialogs
- [~] Add skeleton loaders and error boundaries for async data — **the live screens show loading text and an API error notice, but there is no `error.tsx` boundary or skeleton loader**
- [ ] Add pagination to all long tables (some are client-sliced only)
- [~] Make all analytics derive from live data rather than static datasets — **the donor, recipient and admin dashboards are live; admin reports remain static**
- [ ] Add consistent date/time formatting across time zones
- [ ] Add print-friendly report views
- [ ] Add dark mode (optional)
- [ ] P3 Add onboarding tours for each role

---

## 9. P2 — Internationalization (i18n)

- [x] Language type, dictionary, and `translate()` helper
- [x] Language toggle in public header, topbar, and profiles
- [x] Bengali font switching via `font-bangla`
- [x] Translated navigation labels and food categories
- [~] Dictionary covers many common labels, but page bodies are still mostly English
- [ ] Move every hardcoded string to the dictionary (or adopt `next-intl`)
- [ ] Add locale-aware number, date, and currency formatting
- [ ] Persist language preference per user/session
- [ ] Add `lang` and metadata per locale; consider localized routes
- [ ] Translate validation messages, toasts, and empty states
- [ ] Add Bengali review for terminology and tone
- [ ] Add tests for translation key coverage

---

## 10. P2 — Testing and Quality

- [x] Set up a test runner (Vitest/Jest) — **Vitest 5.1 for the frontend; pytest for the backend**
- [ ] Add unit tests for `AppProvider` quantity accounting
- [x] Add unit tests for verification rules and status transitions — **covered by the API, safety-assessment, pickup-time and AI rule tests**
- [ ] Add unit tests for `lib/utils.ts` date/format helpers
- [ ] Add component tests for forms, tables, modals, and notification center
- [ ] Add end-to-end tests (Playwright) for all three role journeys — **no browser test suite exists**
- [x] Add API contract tests once the backend exists — **a pytest suite covers the API and the database functions**
- [ ] Add accessibility tests (axe) in CI
- [ ] Add visual regression tests for key screens
- [ ] Add lint and typecheck gates in CI — **CI runs `npm ci`, `npm test` and `npm run build` only**
- [ ] Define coverage targets and quality checklist

**Verification counts for this documentation update (static inspection, 19 December 2026, at `origin/main` `d3a0e78`):**

- Frontend (Vitest): **71 tests in 12 frontend test files** (counted by static inspection of `*.test.ts` files under `src/`; **`npm test` was not executed** for this update).
- Backend (pytest): **325 test functions in 21 test files** (counted by static inspection of `backend/tests/`; the **pytest suite was not executed** and no passing result is claimed).
- `npm run build` and TypeScript checks (`tsc --noEmit`) were **not run** during this verification.

Suggested end-to-end scenarios:

1. Donor submits incomplete donation → admin sees pending review → approves →
   recipient reserves → donor confirms → recipient collects.
2. Donor submits complete donation → available immediately → reserve → decline
   → quantity released and donation available again.
3. Recipient application requires documents → admin approves → recipient can
   reserve food.
4. Admin rejects donation → quantity stays zero and donor is notified.

---

## 11. P2 — DevOps and Operations

- [~] Add CI pipeline (lint, typecheck, tests, build) — **a GitHub Actions workflow exists and runs `npm ci`, `npm test` and `npm run build`; it does not run lint, typecheck or the backend tests**
- [ ] Configure preview deployments per pull request
- [ ] Add environment management (development, staging, production)
- [ ] Add structured logging and error monitoring (e.g. Sentry)
- [ ] Add uptime and performance monitoring
- [ ] Add database backups and retention policy
- [x] Add seeds/fixtures for staging demos — **a mock seed script exists** — but it still holds stale active claims and three counter mismatches, so a fresh environment needs the A-1 repair
- [ ] Add security headers and dependency scanning
- [ ] Add analytics for product usage (privacy-aware)
- [ ] Document deployment runbook and rollback steps

---

## 12. P3 — Future Enhancements

- [ ] Mobile app or PWA with offline support
- [ ] Advanced matching with ML ranking and feedback loops
- [ ] Route optimization for multi-stop pickups
- [ ] Cold-chain IoT temperature sensor integration
- [ ] Public impact dashboard and open data exports
- [ ] Partner/NGO integrations and API for third parties
- [ ] Gamification and donor recognition badges
- [ ] Carbon/water savings calculations
- [ ] Multi-city / multi-tenant support
- [ ] Payments or reimbursements for transport (if required)
- [ ] Calendar integrations for pickup scheduling

---

## 13. Known Limitations (Must Be Addressed)

**Current limitations (verified 19 December 2026, at `origin/main` `d3a0e78`):**

Persistence, authentication and route protection are in place: the live screens read and write
through the FastAPI backend and the PostgreSQL database, sign-in is real, the demo role switcher
is gone, and the backend enforces access on every endpoint. The following are the limitations
that remain.

- **Nine screens still serve demo data** to a signed-in user: admin Manage Users, Reports,
  Platform Settings and Manage Donations; recipient Demand and Matches; donor Donation detail
  and Safety assessment.
- **Uploaded files and photos are not stored.** There is no storage integration, so listing
  photos and organisation verification documents are never uploaded, and an administrator has
  nothing to review.
- **Notifications are not implemented.** The tables exist in the schema, but there is no API
  endpoint, so a signed-in user sees an explicit "not available yet" state.
- **Matching, exports and saves are simulated or absent.** The rule-based matching module is
  unit-tested but no live screen consumes it and the backend has no matching endpoint. There is
  no real CSV or PDF export on the live screens.
- **Charts and some reports use static datasets**, and the fixed demo clock (`2026-11-06`)
  still drives expiry calculations in demo mode.
- **Partial Bengali coverage** — the dictionary covers many common labels, but page bodies are
  still mostly English.
- **Profile and settings forms do not write back.** The live profile is read-only.
- **Google sign-in has not been exercised with a real Google account**, and the Supabase
  redirect allowlist for the deployed callback is not documented in the repository.
- **`npm run lint` cannot run**, because the repository has no ESLint configuration, and the CI
  workflow runs neither lint, typecheck nor the backend tests.

**Actionable items:**

- [ ] Replace the remaining demo-only screens with live data
- [ ] Add file/photo storage and upload, and real document review for administrators
- [ ] Add a notifications API endpoint and delivery
- [ ] Implement server-side matching and wire the AI module to live screens
- [ ] Implement real CSV/PDF export
- [ ] Add server-side pagination, filtering and sorting
- [ ] Run reservation expiry on a schedule rather than on request
- [ ] Add a reader endpoint for the `activity_logs` audit trail
- [ ] Fix the stale claims and counter mismatches in the mock seed
- [ ] Add an ESLint configuration and make `npm run lint` work
- [ ] Add typecheck and backend tests to the CI workflow
- [ ] Document the Supabase redirect allowlist in the repository
- [ ] Test and record a real Google sign-in

---

## 14. Milestones

### M1 — Demo polish

- [x] Complete all role screens and navigation
- [x] Consistent design system and responsive shell
- [ ] Finish remaining demo interactions and fix any dead links
- [ ] Final visual QA across breakpoints
- [ ] Record a walkthrough of all three role journeys

### M1b — Live data on the remaining screens (current focus)

- [ ] Replace the nine demo-only screens with live data
- [ ] Add notifications, upload, export and matching
- [ ] Verify a real Google sign-in end to end

### M2 — Persistence

- [x] Database schema, API layer, and seed migration
- [~] Persist donations, reservations, users, notifications, settings — **donations, reservations and accounts persist; notifications and admin settings do not**
- [~] Replace mock reads with server data — **done for the live screens; nine screens still read mock data**

### M3 — Security and accounts

- [x] Real auth, RBAC, route guards
- [~] Real registration, documents, and approvals — **registration and approvals are real; documents are not uploaded or reviewed**
- [x] Remove demo-only shortcuts from production builds — **the demo role switcher is gone**

### M4 — Real workflows

- [~] Server-side verification rules and matching — **verification rules are enforced server-side; matching is not implemented**
- [~] Reservation expiry jobs and atomic allocation — **atomic allocation is done; expiry runs on request, not on a schedule**
- [ ] Real notifications and exports

### M5 — Quality and launch

- [~] Automated test suite and CI/CD — **frontend and backend suites and a CI workflow exist; no browser tests, and CI omits lint, typecheck and the backend tests**
- [ ] Accessibility and performance audits
- [~] Production deployment and monitoring — **the app is hosted and reachable, but there is no deployment manifest in the repository and no monitoring**

---

## 15. Definition of Done

A task is done when:

1. The feature works end-to-end against real data (or is explicitly labeled demo).
2. Validation and error states are handled on the client and server.
3. Permissions are enforced server-side.
4. Strings are localized (or an issue is filed for missing translations).
5. Responsive behavior and keyboard access are verified.
6. Typecheck and tests pass. (`npm run lint` cannot be run yet — there is no ESLint
   configuration in this repository.)
7. Documentation is updated (`README.md`, architecture, this file).

---

## 16. Useful Commands

```bash
npm install        # install dependencies
npm run dev        # start dev server at http://localhost:3000
npm test           # run the frontend test suite (Vitest)
npm run build      # production build
npm start          # run the production build
```

`npm run lint` is declared but **cannot run**: the repository has no ESLint configuration.

Backend:

```bash
uvicorn app.main:app --app-dir backend --port 8000
```

There are no demo credentials. Sign in on `/login` with a Supabase account, or with
"Continue with Google". See `README.md`.

---

## 17. Contribution Notes

- Work on feature branches (`sanin`, `nasib`, `shajuti`, or `feature/*`).
- Keep changes scoped; update the relevant docs when behavior or routes change.
- Run `npm run lint` before opening a pull request.
- Never commit secrets or environment files.
- When a demo-only interaction becomes real, tick the item here and remove the
  "simulated" wording from the UI.
