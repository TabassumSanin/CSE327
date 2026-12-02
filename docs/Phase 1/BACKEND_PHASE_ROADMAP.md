# Backend Phase Roadmap — Smart Food Waste Exchange Platform

**Phase:** 01 output — plan for Phases 02–07
**Prepared:** 1 December 2026
**Final submission:** 20 December 2026
**Available working days:** 19 (2–20 December)
**Owner:** Nasib (backend + database integration)
**Status:** Awaiting approval. Phase 02 must not start automatically.

> This roadmap is deliberately conservative. The SRS is ambitious (AI agents, routing, QR
> handover, scheduler, email, PDF). 19 days is enough for a **reliable, demonstrable core** only
> if the team accepts the P0 scope below and freezes the ERD by 4 December.
>
> Every phase ends with a demo-able result, tests, and a commit on a feature branch. No phase
> starts before the previous exit criteria are met.

---

## 1. Starting point (from the audit)

| Asset | State |
| --- | --- |
| Frontend | 30 pages, 30 components, polished UI, builds successfully |
| Business logic | 8 in-memory functions, no persistence |
| Auth | Simulated; no session or guard |
| Database | No schema; **approved ERD unavailable** |
| API | None |
| Storage | None |
| AI | None |
| Tests/CI | None |
| SRS | Available outside the repo (v1.0) |
| ERD | **Missing — blocks Phase 02** |

---

## 2. Scope triage

### 2.1 P0 — must ship (submission-critical)

- Supabase project, schema, RLS, seed
- Supabase Auth integration (signup/login/logout/verification; donor + recipient)
- Profiles, organisation, recipient verification + document upload
- Listing create/edit/cancel, photos, draft → publish
- Rule-based safe-time engine + risk labels
- Browse/search/filter (radius if coordinates are approved)
- Claim with transaction/lock and pickup code
- Pickup states and both-side confirmation
- Admin verification queue, user suspension, flagged listing review
- Per-user notifications (in-app)
- Scheduler: expiry + no-show cancellation
- Impact summary (meals/kg from confirmed pickups)
- Backend tests for the critical rules
- Deployment (Vercel + Render/Railway + Supabase) and README

### 2.2 P1 — should ship if time allows

- AI perishability assessment (vision/text) with 15 s timeout + rule fallback
- Deterministic matching with score breakdown + match expiry
- Route/ETA via map provider
- Email notifications
- PDF impact report
- Admin settings persistence (kg/meal, safety limits, matching weights)
- Audit log
- Demand posting (SC-08) — **High priority in SRS; strongly recommended for P0 if the UI owner can deliver the page**
- Bangla coverage for new screens

### 2.3 P2 — stretch / document as future work

- Urgent re-dispatch broadcast within 3 km
- Photo quality check (AI-05) as a separate step
- Realtime notifications
- AI assessment monitoring screen
- Push notifications / SMS
- Route optimisation beyond provider ETA
- Demand forecasting

**Cut line:** if by 12 December the claim/pickup flow is not stable, drop P1 AI/route work to
P2 and protect P0. A reliable rule-based platform scores better than a broken AI demo.

---

## 3. Phase plan

### Phase 02 — Data foundation and project setup
**Dates:** 2–5 December (4 days)
**Goal:** an approved, migrated, seeded database and a runnable FastAPI skeleton.

| # | Task | Output |
| --- | --- | --- |
| 2.1 | **ERD sign-off workshop** — resolve every item in `BACKEND_AUDIT.md` §10 | Signed entity/relationship list committed to `docs/` |
| 2.2 | Freeze vocabularies: listing status, claim status, match status, food types, units | `docs/` + enums in migration |
| 2.3 | Supabase project: region, plan, Auth settings (email confirm, password policy, refresh lifetime) | Project URL + keys in password manager, **not** in git |
| 2.4 | Repo setup: `backend/` folder, `pyproject.toml`, `.env.example` (no secrets), ruff, mypy, pytest | Runnable skeleton |
| 2.5 | FastAPI app factory, settings, logging, request-id middleware, error envelope, `/health`, `/ready` | `uvicorn` runs |
| 2.6 | SQL migrations: tables, enums, FKs, indexes, `updated_at` triggers, RLS enable + deny-all | `supabase db reset` succeeds |
| 2.7 | Seed script: 1 admin, 2 donors, 3 recipients, 6 listings, 3 demands, claims in several states | Repeatable seed |
| 2.8 | CI workflow: install → ruff → mypy → pytest → migration check | Green on PR |
| 2.9 | Backend README: setup, env vars, commands | Documented |

**Exit criteria**

- ERD approved and committed; no schema invented after this point without a change note.
- `supabase db reset` creates the full schema from scratch.
- `GET /health` and `/ready` return 200 locally and on the deployed host.
- CI is green; no secrets in git.

**Blockers:** ERD, Supabase access, map/AI decisions (can be deferred but dates noted).

---

### Phase 03 — Authentication, profiles, verification, storage
**Dates:** 6–8 December (3 days)
**Goal:** real accounts, roles, verification, and private file upload.

| # | Task | Output |
| --- | --- | --- |
| 3.1 | JWT verification (JWKS cache, iss/aud/exp), `get_current_user`, `require_role` | Auth dependencies + tests |
| 3.2 | `POST /auth/register`, `GET /auth/me`, `GET/PATCH /me`, `GET /me/summary` | Profile API |
| 3.3 | Supabase trigger or service to create `users` row from `auth.users` | No orphan auth users |
| 3.4 | Recipient organisation creation + `pending` status | Registration flow |
| 3.5 | Storage buckets `food-photos` (private), `verification-documents` (private) + policies | Buckets exist |
| 3.6 | Signed upload URLs + confirm + list/delete documents | Document API |
| 3.7 | Admin verification endpoints: queue, detail, decision, request docs | `UC-02` |
| 3.8 | Admin-only audit write on decisions (if audit table approved) | Traceability |
| 3.9 | Security tests: invalid token, suspended user, cross-user profile/document access | Tests |

**Exit criteria**

- A real Supabase user can register as donor and as recipient; the recipient is `pending`.
- An admin can approve/reject with a reason; the recipient's status changes and a notification
  row is created.
- A non-admin cannot read verification documents, including by guessing IDs.
- Token expiry and tampering return `401`.

**Frontend dependency:** login/register pages must be switched to Supabase SDK in the
integration window; the backend is testable without them via seeded tokens/Postman.

---

### Phase 04 — Listings, photos, safe-time rules, publish
**Dates:** 9–11 December (3 days)
**Goal:** donor can create a safe listing with images and publish it.

| # | Task | Output |
| --- | --- | --- |
| 4.1 | Listing create/edit/cancel with validation | `POST/PATCH /listings`, `/cancel` |
| 4.2 | Donor listing list/detail with counters | `/donor/listings*` |
| 4.3 | Photo upload sign/confirm/delete, 3-photo limit, 5 MB, MIME check | Photo API |
| 4.4 | Rule engine: food type → safe hours; storage/temperature adjustments | Pure functions + unit tests |
| 4.5 | Assessment endpoint: rule-based first (P0); AI provider behind an interface (P1) | `POST /assess` |
| 4.6 | Final safe time = `min(ai, rule)`; risk score → label; high risk blocks publish | Publish guard |
| 4.7 | Publish: status, deadline, matching trigger stub | `POST /publish` |
| 4.8 | Health/ownership checks on every listing/photo route | IDOR tests |
| 4.9 | Status mapping documented (draft/pending-review, picked_up/completed) | Docs |

**Exit criteria**

- Create → upload 1–3 photos → assess → publish works end-to-end via API.
- A high-risk or expired-window listing cannot be published.
- Rule engine tests cover cooked, bakery, packaged, produce, beverages and cold storage.
- No exact address or phone number appears in the recipient browse projection.

---

### Phase 05 — Browse, demands, matching, claims, pickup
**Dates:** 12–15 December (4 days)
**Goal:** the core redistribution loop works under concurrency.

| # | Task | Output |
| --- | --- | --- |
| 5.1 | `GET /listings` search/filter/pagination; geo radius if coordinates exist | Browse API |
| 5.2 | Demand CRUD + limits (3 open, 24 h expiry) | Demand API |
| 5.3 | Deterministic matching service + score breakdown + expiry | Match creation |
| 5.4 | `GET /matches`, accept/decline; accept atomically creates a claim | Match API |
| 5.5 | Direct claim endpoint with `SELECT … FOR UPDATE` | Claim API |
| 5.6 | Pickup code generation (unique, single-use) + verify | Handover |
| 5.7 | Claim states: start, cancel, handover, pickup-confirm, both-side rule | State machine |
| 5.8 | Partial collection remainder policy | Per ERD decision |
| 5.9 | Concurrency test: 20 parallel claims for 1 unit | Exactly 1 success |
| 5.10 | Scheduler: expiry, no-show +15 min, re-dispatch queue | `pg_cron`/worker |

**Exit criteria**

- One listing cannot be double-claimed under parallel load (proven by a test).
- An unverified recipient cannot claim or post a demand.
- Pickup requires both confirmations; wrong code changes nothing.
- Expired listings disappear and cannot be claimed.
- The complete flow (donor publishes → recipient claims → both confirm) passes an integration
  test.

**Highest-risk phase.** Do not start admin polishing before this is stable.

---

### Phase 06 — Admin, notifications, impact, settings
**Dates:** 16–17 December (2 days)
**Goal:** the platform is operable and measurable.

| # | Task | Output |
| --- | --- | --- |
| 6.1 | Admin dashboard stats | `/admin/stats` |
| 6.2 | Flagged listing review (keep/re-route/remove) | `/admin/listings/flagged` |
| 6.3 | User management + suspension cascade | `/admin/users*` |
| 6.4 | Claim monitoring + admin override | `/admin/claims*` |
| 6.5 | Settings persistence (kg/meal, safety limits, weights) | `/admin/settings` |
| 6.6 | Notification inbox per user + preferences + read state | `/notifications*` |
| 6.7 | Email worker (P1) for verification/claim events | Worker |
| 6.8 | Impact summary + monthly series | `/impact/summary` |
| 6.9 | PDF report (P1) | `/impact/summary.pdf` |
| 6.10 | Audit log endpoints (if table approved) | `/admin/audit-logs` |

**Exit criteria**

- Admin actions are reflected in the user's next fetch and written to the audit log.
- Suspension cancels active listings/claims and notifies counterparties.
- Impact numbers equal the sum of confirmed claims only.
- Notification inbox is per-user, not per-role.

---

### Phase 07 — Frontend integration, hardening, deployment
**Dates:** 18–19 December (2 days)
**Goal:** the demo runs on real data, deployed, with evidence.

| # | Task | Output |
| --- | --- | --- |
| 7.1 | API client in Next.js (typed fetch wrapper, error toasts, 401 handling) | `src/lib/api` (Phase 02+ only) |
| 7.2 | Replace `AppProvider` mock reads/writes with API calls, screen by screen | Integrated UI |
| 7.3 | Auth pages → Supabase SDK; route middleware; remove demo credentials | Real login |
| 7.4 | Add missing Demand + Match screens (SC-08/09) if not already done | UI parity |
| 7.5 | E2E smoke: register → verify → list → publish → claim → pickup → impact | Playwright or manual script |
| 7.6 | Security pass: RLS direct-read test, IDOR, file type/size, rate limit | Report |
| 7.7 | Seed/demo data script for the presentation | `make demo` |
| 7.8 | Deployment: env vars, CORS, health checks, migrations in CI | Live URL |
| 7.9 | Update README + API docs + test report | Submission docs |

**Exit criteria**

- Fresh browser, fresh account, full flow works on the deployed URL.
- No secrets in the repo; `.env.example` only.
- CI green on `main`; deployment reproducible.
- Documented known limitations.

**20 December:** buffer only. No new features.

---

## 4. Calendar view

| Date | Phase | Milestone |
| --- | --- | --- |
| Dec 2 | 02 | Kick-off; ERD workshop |
| Dec 3 | 02 | Vocabularies frozen; Supabase project ready |
| Dec 4 | 02 | **ERD sign-off deadline** |
| Dec 5 | 02 | Schema migrated, seed, skeleton deployed, CI green |
| Dec 6–7 | 03 | Auth + profiles |
| Dec 8 | 03 | Verification + documents + storage |
| Dec 9–10 | 04 | Listings + photos + rules |
| Dec 11 | 04 | Publish + assessment stable |
| Dec 12–13 | 05 | Demands + matching |
| Dec 14 | 05 | Claims + concurrency test |
| Dec 15 | 05 | Pickup + scheduler |
| Dec 16 | 06 | Admin + notifications |
| Dec 17 | 06 | Impact + settings + PDF |
| Dec 18 | 07 | Frontend integration begins |
| Dec 19 | 07 | E2E + deploy + docs |
| Dec 20 | — | Submission buffer |

---

## 5. Workstreams and responsibilities

| Workstream | Owner | Support |
| --- | --- | --- |
| ERD/schema/RLS | **Nasib** | Team review |
| FastAPI core/auth | **Nasib** | — |
| Listings/rules/AI | **Nasib** | AI provider decision by team |
| Claims/pickup/scheduler | **Nasib** | — |
| Admin/impact | **Nasib** | UI owner for screens |
| Frontend auth integration | Frontend owner (Sanin/Shajuti) | Nasib for API contract |
| Frontend API integration | Frontend owner | Nasib |
| Demand/Match pages | Frontend owner | Nasib for endpoints |
| Deployment/CI | **Nasib** | — |
| Testing evidence | **Nasib** + QA | Team executes UAT |

**Daily rhythm (recommended):** 15-minute stand-up, one merge per completed slice, no direct
commits to `main`, PR with tests, tag each phase (`v0.2-foundation`, …).

---

## 6. Definition of Done (per module)

A module is done only when all are true:

1. Endpoint(s) implemented with typed schemas and validation.
2. Authorization enforced and tested (including negative cases).
3. Business rules enforced server-side, not only in the UI.
4. Database queries scoped and indexed; no N+1 on list endpoints.
5. Unit tests for pure logic; integration tests for the endpoint.
6. OpenAPI docs updated automatically.
7. Error codes match `API_IMPLEMENTATION_PLAN.md`.
8. No secret/PII in logs.
9. Frontend integration contract confirmed with the UI owner.
10. Demo path works from a clean database.

---

## 7. Testing and quality gates

| Gate | Tool | When |
| --- | --- | --- |
| Format/lint | ruff | every push |
| Types | mypy (strict-ish) | every push |
| Unit tests | pytest | every push |
| Integration tests | pytest + test DB (transaction rollback) | every push |
| Concurrency test | pytest + threads/async | Phase 05 and CI |
| API contract | schemathesis or manual Postman collection | Phase 05+ |
| Frontend types/build | `tsc --noEmit`, `next build` | every PR |
| E2E | Playwright (if time) or scripted UAT | Phase 07 |
| Security checklist | manual + tests | Phase 07 |

Coverage target: 70% on services and rules (SRS NFR). Prioritise the claim transaction,
safe-time engine, status machines, and authorization over trivial CRUD.

---

## 8. Risks and mitigations

| # | Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- | --- |
| 1 | ERD never arrives or conflicts with SRS | High | Critical | Freeze by Dec 4; use SRS §4.5 as interim but do not migrate until signed |
| 2 | Scope too large for 19 days | High | High | P0/P1/P2 cut line; protect claim flow; document P2 as future work |
| 3 | Frontend/backend vocabulary mismatch | High | High | Freeze enums in Phase 02; publish mapping table; contract tests |
| 4 | Double claims / overbooking | Medium | Critical | `FOR UPDATE` + partial unique index + concurrency test |
| 5 | Expired food claimable | Medium | Critical | Server check inside transaction + scheduler + test with frozen time |
| 6 | AI latency/failure/cost | High | Medium | 15 s timeout, rule fallback, interface + fake in tests, P1 scope |
| 7 | AI wrongly certifies food | Low | Critical | Rule limit wins; advisory labels; human review queue |
| 8 | RLS bypass via service role | Medium | High | Service-layer authz + deny-all RLS + IDOR tests + direct-read test |
| 9 | Storage leaks (docs/photos) | Medium | High | Private buckets, signed URLs, path ownership, admin-only docs |
| 10 | CORS/auth integration pain | Medium | Medium | Agree origins early; test from deployed frontend, not only localhost |
| 11 | Supabase free-tier limits (emails, storage, pausing) | Medium | Medium | Check quotas; avoid email in demo path; upgrade if needed |
| 12 | Render cold starts during demo | Medium | Medium | Warm up before demo; health check; consider paid instance for defense |
| 13 | Merging with unrelated uncommitted work | Medium | Medium | Feature branches, small PRs, never commit others' files |
| 14 | Missing map provider blocks matching | Medium | Medium | Straight-line + ETA estimate fallback; coordinates still required |
| 15 | PDF/email libraries add weight | Low | Low | Implement last; CSV fallback if needed |
| 16 | Deadline slip | Medium | High | Dec 18 feature freeze; Dec 20 buffer only |

---

## 9. Explicit non-goals for this roadmap

- Payments, delivery fleet, chat, native apps, forecasting (SRS §1.2 out of scope).
- Microservices, Kubernetes, event streaming.
- Custom password/auth implementation.
- Rewriting the existing UI design.
- Modifying SRS or ERD content (the ERD must be *provided*, not invented).

---

## 10. Decisions required from the team before Phase 02

| # | Decision | Needed by | Owner |
| --- | --- | --- | --- |
| 1 | Approved ERD location and authority | Dec 3 | Nasib + team |
| 2 | User vs Organisation as FK target | Dec 3 | Nasib |
| 3 | Availability model (stored vs derived) | Dec 3 | Nasib |
| 4 | Food type vocabulary (SRS 5 vs UI 6) | Dec 3 | Team |
| 5 | Where allergens/storage/temperature live | Dec 3 | Nasib |
| 6 | Photo limit 3 (SRS) vs 4 (UI) | Dec 3 | Team |
| 7 | Demand screen owner and date | Dec 4 | Frontend owner |
| 8 | Map provider | Dec 5 | Team |
| 9 | AI provider/budget | Dec 8 | Team |
| 10 | Email provider | Dec 10 | Nasib |
| 11 | Supabase plan/region | Dec 3 | Nasib |
| 12 | Admin account provisioning | Dec 4 | Nasib |

---

## 11. What "done" looks like on 20 December

A deployed application where:

1. A donor signs up, creates a listing with photos, gets a risk assessment, and publishes.
2. A verified recipient finds it, claims it atomically, and receives a pickup code.
3. Donor and recipient both confirm the handover; the impact numbers increase.
4. An admin can verify a recipient, review a flagged listing, and suspend a user.
5. An unverified or suspended user is blocked by the API, not just the UI.
6. Expired food is automatically removed and cannot be claimed.
7. The repository contains backend docs, migrations, tests, CI, and a README.
8. Known limitations (P2 items) are documented honestly.

---

**STOP.** This is the end of Phase 01. Phase 02 will not begin until Nasib approves this
audit, the architecture, the API plan, the roadmap, and provides the approved ERD.

*End of BACKEND_PHASE_ROADMAP.md*
