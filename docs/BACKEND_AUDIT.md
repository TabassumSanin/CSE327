# Backend Audit — Smart Food Waste Exchange Platform

**Phase:** 01 — Repository Audit and Backend Architecture Analysis
**Auditor role:** Senior software architect / backend engineering consultant
**Prepared for:** Nasib (backend and database integration)
**Date:** 1 December 2026
**Repository:** `/Users/nasib/projects/CSE327`
**Branch audited:** `feature/ui-fixes` (commit `44eea5a`)
**Status:** Audit and planning only. No frontend, database, or backend code was modified.

---

## 0. Reading guide and status legend

The platform currently has **no backend of any kind**. Everything that "works" works only
inside a single browser tab, in React memory, seeded from `src/data/mock.ts`. Reloading the
page resets all data.

Because of that, the status letters below describe the **current frontend state**, not
production readiness:

| Code | Meaning in this audit |
| --- | --- |
| **A** | Works end-to-end in the current client-only app (demo/in-memory). No persistence. |
| **B** | UI exists but is not connected to any logic or data source. |
| **C** | Partially implemented — some behaviour exists, important parts are simulated or missing. |
| **D** | Not implemented (no page, no route, no type, no logic). |
| **E** | Requires verification — code exists but behaviour could not be confirmed from static inspection. |

> "A" must never be read as "production ready". A backend phase is required for every
> item, including those marked A.

---

## 1. Sources inspected

### 1.1 Repository files (read directly)

| Area | Files inspected |
| --- | --- |
| Project config | `package.json`, `next.config.mjs`, `tsconfig.json`, `tailwind.config.ts`, `postcss.config.mjs`, `.gitignore`, `README.md` |
| App shell | `src/app/layout.tsx`, `src/app/globals.css`, `src/app/(public)/layout.tsx`, `src/app/(auth)/layout.tsx` |
| Route groups | `src/app/(auth)/*`, `src/app/(public)/*` |
| Donor area | all 8 pages under `src/app/donor/**` |
| Recipient area | all 8 pages under `src/app/recipient/**` |
| Admin area | all 8 pages under `src/app/admin/**` |
| State | `src/components/providers/app-provider.tsx` |
| Data | `src/data/mock.ts` (877 lines) |
| Types | `src/types/index.ts` |
| Library | `src/lib/i18n.ts`, `src/lib/nav.ts`, `src/lib/utils.ts` |
| Components | all 28 `.tsx` files under `src/components/**` |
| Notifications | `src/components/notifications/notification-center.tsx` |
| Static assets | `public/images/*` |
| Code dumps | `ALL_PROJECT_CODE.md` (13,856 lines), `PROJECT_CODE.md` (14,431 lines) |
| Existing docs | `docs/ui-guide.md` |

### 1.2 Source documents

| Document | Availability | Notes |
| --- | --- | --- |
| **SRS v1.0 (31 October 2026)** | **Found and read** — `/Users/nasib/Downloads/SRS_Smart_Food_Waste_Exchange_Platform-2.pdf` (46 pages) | Used as the primary source of truth. Contains §4.5 "Key data entities", 15 use cases, 8 modules, 20 functions, status lifecycle, AI rules, NFRs, traceability. |
| SRS — other copies | Found, not used as primary | `Smart-Food-Waste-Exchange-SRS.pdf` (21 pp), `SRS_Smart_Food_Waste_Exchange_Platform.pdf` (7 pp), `Desktop/Smart_Food_Waste_Exchange_SRS.pdf` (16 pp). These are earlier/shorter drafts. They were not treated as authoritative and are **not** quoted. |
| **Master AI Agent Prompt** | **Found and read** — `/Users/nasib/Downloads/Smart_Food_Waste_Exchange_Master_AI_Prompt.pdf` (10 pp) | Confirms stack, phase order, deterministic-vs-LLM boundary, security and food-safety rules. |
| **ERD ("already completed")** | **NOT FOUND** | No ERD file exists in the repository, the `docs/` folder, Desktop, Downloads, or Documents. Git history contains only `docs/ui-guide.md`. A draft `Copy of Untitled Diagram.drawio` in Downloads contains a **different, older data model** (see §6.4). It conflicts with the SRS and cannot be treated as the approved ERD. |
| SRS/ERD inside repo | Not present | Neither document is versioned in the repository. |
| `PROJECT_CODE.md` / `ALL_PROJECT_CODE.md` | Present | Generated code dumps only; no additional requirements. |

**Consequence:** the database analysis in §6 is derived from **SRS §4.5 and the use-case
business rules only**. It has **not** been validated against the approved ERD. No table is
invented and no ERD is recreated. Every item that needs ERD confirmation is marked
`PENDING-ERD`.

---

## 2. Repository inventory

### 2.1 Technology actually present

| Item | Version / setting | Evidence |
| --- | --- | --- |
| Next.js | `^15.5.29`, App Router | `package.json` |
| React | `^19.0.0` | `package.json` |
| TypeScript | `^5.7.2`, `strict: true` | `tsconfig.json` |
| Tailwind CSS | `^3.4.17` | `package.json`, `tailwind.config.ts` |
| Icons | `lucide-react ^0.468.0` | `package.json` |
| Path alias | `@/* -> ./src/*` | `tsconfig.json` |
| Linting | **none configured** (no ESLint config) | file search |
| Testing | **none** (no test files, no Vitest/Playwright config) | file search |
| Backend / API | **none** — no `route.ts`, no `middleware.ts`, no Server Actions, no `fetch()` | full `src` grep |
| Database client | **none** — no Supabase SDK, no ORM, no `process.env` usage | full `src` grep |
| Persistence | **none** — no `localStorage`, `sessionStorage`, or cookies | full `src` grep |

### 2.2 Route inventory — 30 pages

**Public / auth (6 pages + layouts)**

| Route | File | Status |
| --- | --- | --- |
| `/` | `src/app/(public)/page.tsx` | A (static marketing page) |
| `/about` | `src/app/(public)/about/page.tsx` | A (static) |
| `/how-it-works` | `src/app/(public)/how-it-works/page.tsx` | A (static) |
| `/contact` | `src/app/(public)/contact/page.tsx` | C (validates, toast only) |
| `/login` | `src/app/(auth)/login/page.tsx` | B (fake authentication) |
| `/register` | `src/app/(auth)/register/page.tsx` | B (validation + success screen, no account created) |

**Donor (8 pages)**

| Route | File | Status |
| --- | --- | --- |
| `/donor/dashboard` | `dashboard/page.tsx` | C (derived mock stats) |
| `/donor/add-donation` | `add-donation/page.tsx` | A (in-memory; no upload/AI) |
| `/donor/donations` | `donations/page.tsx` | A (client filtering) |
| `/donor/donations/[id]` | `donations/[id]/page.tsx` | C (edit/cancel work in memory; safety panel partly static) |
| `/donor/reservations` | `reservations/page.tsx` | A (in-memory transitions) |
| `/donor/history` | `history/page.tsx` | A (derived from mock) |
| `/donor/notifications` | `notifications/page.tsx` | A (in-memory read state) |
| `/donor/profile` | `profile/page.tsx` | C (local form state, simulated upload) |

**Recipient (8 pages)**

| Route | File | Status |
| --- | --- | --- |
| `/recipient/dashboard` | `dashboard/page.tsx` | C (derived mock stats) |
| `/recipient/available-food` | `available-food/page.tsx` | A (client search/filter) |
| `/recipient/food/[id]` | `food/[id]/page.tsx` | C (reserve works in memory; match %, map, protection are static) |
| `/recipient/reservations` | `reservations/page.tsx` | A (in-memory confirm/decline) |
| `/recipient/collections` | `collections/page.tsx` | C (start/complete works; no QR/code, feedback not stored) |
| `/recipient/history` | `history/page.tsx` | A (derived; CSV export works) |
| `/recipient/notifications` | `notifications/page.tsx` | A (in-memory read state) |
| `/recipient/profile` | `profile/page.tsx` | C (local form state, simulated documents) |

**Admin (8 pages)**

| Route | File | Status |
| --- | --- | --- |
| `/admin/dashboard` | `dashboard/page.tsx` | C (derived mock statistics) |
| `/admin/approvals` | `approvals/page.tsx` | C (status changes in memory, no real documents) |
| `/admin/users` | `users/page.tsx` | C (status/edit in memory) |
| `/admin/food-reviews` | `food-reviews/page.tsx` | A/C (approve/reject works in memory) |
| `/admin/donations` | `donations/page.tsx` | C (admin edits in memory) |
| `/admin/reservations` | `reservations/page.tsx` | C (override in memory) |
| `/admin/reports` | `reports/page.tsx` | C (charts from mock, no PDF export) |
| `/admin/settings` | `settings/page.tsx` | C (form state + toast; nothing persisted) |

> **No route implements a recipient "Demand" screen even though `M-03 / F-05 / UC-06 / SC-08`
> require it.** There is no `/recipient/demand`, no demand type, and no nav entry.

### 2.3 Component inventory (30 `.tsx` components, 21 in `ui/`)

`badge`, `breadcrumbs`, `button`, `card`, `charts`, `empty-state`, `food-card`, `form`,
`modal`, `notification-card`, `page-header`, `pagination`, `photo-placeholder`, `risk-badge`,
`search-field`, `section`, `stat-card`, `table`, `tabs`, `timeline`, `toaster`,
`dashboard-shell`, `mobile-nav`, `public-footer`, `public-header`, `sidebar`, `topbar`,
`notification-center`, `app-provider` (provider).

These are presentation components. None call an API; none own server data.

### 2.4 State and data

- `src/components/providers/app-provider.tsx` is a single client-side React context.
- Initial state is imported from `src/data/mock.ts`:
  - 13 donations (`DON-…`)
  - 10 reservations (`RES-…`)
  - 12 users (6 donor, 5 recipient, 1 admin)
  - notifications, activities, and chart datasets
- Mutations are `useState` updates plus toasts. Nothing is written to disk or network.
- IDs are display strings generated with `Math.random()` (e.g. `DON-1173`), not stable UUIDs.
- Timestamps mix ISO strings and pre-formatted display strings (`"Mar 25, 2025"`, `"Just now"`).

### 2.5 What does **not** exist

- No authentication, session, token, cookie, or password handling.
- No authorization guard: any URL (`/admin/dashboard`, `/recipient/collections`) opens directly.
- No API client, no `fetch`, no environment variables.
- No database schema, migrations, seeds, or ORM.
- No file upload endpoint or storage bucket.
- No background jobs, scheduler, expiry timer, or cron.
- No email/SMS/push integration.
- No QR code, pickup code, or handover verification.
- No map, geocoding, distance, route, or coordinates.
- No AI/LLM/vision integration; no matching algorithm.
- No audit log.
- No tests, lint rules, or CI workflow.

---

## 3. Existing functionality — detailed classification

Legend: **A** functional in-memory · **B** UI only · **C** partial · **D** missing · **E** unverified.

### 3.1 Authentication and accounts

| Feature | Required by | Status | Evidence / gap |
| --- | --- | --- | --- |
| Login form with email/password | UC-01, SC-01, F-01 | **B** | Client-side regex + length ≥ 6 only; then `router.push('/'+role+'/dashboard')` after a 600 ms timeout. No credential check. |
| Role selection on login | UC-01 | **B** | Three role chips prefill demo emails; role is trusted from the UI. |
| Registration (donor) | UC-01, FN-01 | **B** | Form validation and success screen; `notify()` only. No account, no email verification. |
| Registration (recipient + documents) | UC-01, UC-02 | **B** | Requires at least one file; files stay as `File` names in local state. |
| Email verification (6-digit code) | UC-01 step 5–6 | **D** | Not present. |
| Password reset | UC-01 A4 | **B** | Toast: "Password reset link sent … (demo)". |
| Password rules (8 chars, letter + number) | UC-01 business rules | **C** | Login requires 6; register requires 8 but no letter+number check. Inconsistent. |
| Account lock after 5 failures | UC-01 A3 | **D** | No attempt tracking. |
| Session / JWT / refresh | UC-01 postcondition | **D** | No session of any kind. |
| Admin invitation only | UC-01 precondition | **D** | Admin is a selectable login chip; no invitation flow. |
| Route protection / RBAC | SRS §3.5 | **D** | Paths are public. |
| Logout | M-01 | **D** | No logout control. |

### 3.2 Donor features

| Feature | Required by | Status | Evidence / gap |
| --- | --- | --- | --- |
| Donor dashboard with active/reserved/completed tiles | SC-03 | **C** | Numbers are computed from in-memory donations and reservations; no true status/Draft model. |
| Add listing form (name, category, qty, unit, description, prepared/safe times, storage, temperature, allergens, pickup, transport) | UC-03, SC-04, F-03 | **A** (demo) | `addDonation()` creates an object in React state; validation exists. |
| Up to 3 photos | UC-03 | **C** | UI allows **4**, SRS says **3**. Files are never uploaded; only `photos.length` is stored on the donation. |
| Draft state | FN-04 / lifecycle | **D** | No `draft` status; submit immediately creates `available` or `pending-review`. |
| Automated freshness / AI assessment screen | UC-04, SC-05, AI-01/05 | **D** | No AI call, no risk score, no safe-hours, no confidence, no observations. |
| Rule-based "automated verification" | partial stand-in | **C** | Flags if allergens empty or cold category without temperature. Not the SRS rule engine, not based on food type/time limits. |
| Publish listing / countdown | FN-07, F-10 | **D** | No publish step, no countdown timer, no automatic expiry. |
| Edit listing | UC-05, FN-08 | **C** | Edit modal calls `updateDonation()` in memory. No validation against safe time; no recipient notification. |
| Cancel listing | UC-05, FN-08 | **A** (demo) | Blocked if quantity reserved; sets `cancelled`. |
| Listing status tracking | F-04 | **C** | Type exposes 7 statuses but there is no transition engine or scheduler. |
| Donor reservations view / confirm | UC-10 | **A** (demo) | Confirm/decline mutate memory only. |
| Donor history | SC-11-ish | **C** | Derived list; no confirmed-pickup aggregation. |
| Donor profile | — | **C** | Local state only. |

### 3.3 Recipient features

| Feature | Required by | Status | Evidence / gap |
| --- | --- | --- | --- |
| Recipient dashboard | SC-06-ish | **C** | Derived from mock; "recommended" food is a plain slice, not matching. |
| Browse available food | UC-07, F-06 | **A** (demo) | Client-side search/filter over the 13 mock donations. No distance/radius (no coordinates). |
| Food details | SC-07 | **C** | Shows details; "92% match score", "Automatically verified", map and area are hardcoded/placeholder. Exact address is shown **before** a claim (violates SRS privacy rule). |
| Claim / reserve quantity | UC-09, F-07, FN-13 | **C** | `reserveFood()` checks `quantity <= availableQty` and updates state. No transaction, no lock, no verified-recipient check, no pickup code. |
| First-come lock | F-07, NFR data integrity | **D** | Two tabs could both reserve; nothing prevents overbooking. |
| Pickup code / QR | F-08, UC-11 | **D** | No code anywhere in the codebase. |
| Reservation list, confirm/decline | UC-09, UC-10 | **A** (demo) | In-memory status transitions, including release on decline. |
| Collections (start, complete, actual quantity) | UC-10/11 | **C** | Status and quantity update in memory; feedback/issue reporting only produce toasts; no donor counter-confirmation. |
| Feedback and rating | F-14 | **B** | Modal exists; submit is a toast, nothing stored. |
| Recipient demand posting | F-05, UC-06, SC-08 | **D** | No page, nav item, type, or provider method. |
| Recipient verification / approval gate | UC-02, §3.5 | **D** | `currentRecipient.approvalStatus` is a constant; no check before claiming. |
| Recipient profile / documents | UC-01/02 | **C** | Documents modal + simulated upload; status is local. |

### 3.4 Admin features

| Feature | Required by | Status | Evidence / gap |
| --- | --- | --- | --- |
| Admin dashboard KPIs and activity | SC-13 | **C** | Computed from mock arrays; no live refresh. |
| Account approvals (approve/reject) | UC-02, SC-12, FN-03 | **C** | `updateUserStatus()` in memory. Documents open a demo toast, not a real preview. Reject has no reason field (reviewer notes are an uncontrolled textarea that is never read). No audit log. |
| User management (suspend/reactivate/edit) | F-13, UC-14 | **C** | In-memory edits; suspension does not cancel listings/claims as SRS requires. |
| Food reviews (approve/reject/request info) | F-13, UC-14 | **A/C** (demo) | Approve/reject/edit flags in memory; no AI flags, no audit trail. |
| Donation administration | SC-13 | **C** | Edit modal in memory. |
| Reservation/claim monitoring and override | UC-14 A2 | **C** | Status change in memory; no dispute model. |
| Reports and impact statistics | F-12, UC-13 | **C** | Charts computed from mock; no period filter backed by data, no PDF export. |
| Platform settings (meal conversion, safety, matching, notifications) | F-12/M-08 | **C** | All inputs are uncontrolled local state; "Save" only shows a toast. Only language actually applies. |
| Audit log | UC-02/UC-14 business rules | **D** | No audit entity or screen. |

### 3.5 Cross-cutting features

| Feature | Required by | Status | Evidence / gap |
| --- | --- | --- | --- |
| In-app notifications | F-09, UC-12 | **C** | In-memory list; `audience` is a role, not a user id → all users of a role see the same items. No polling/realtime. |
| Email / push notifications | F-09, M-06 | **D** | None. |
| Quiet hours / channel preferences | UC-12 A2 | **B** | Toggles exist in profile/settings; no effect. |
| Automatic expiry and re-dispatch | F-10, UC-15, FN-17/18 | **D** | No scheduler. Mock rows are already `expired`. |
| AI perishability assessment | AI-01, AI-05, M-04 | **D** | Not implemented. |
| AI matching and scoring | AI-02, M-05 | **D** | No scoring code; hardcoded "92%" labels. |
| Route / ETA planning | AI-03, M-07 | **D** | No map or routing provider. |
| Urgent re-dispatch / broadcast | AI-04 | **D** | None. |
| Maps / geocoding / coordinates | M-07 | **D** | Addresses are free-text strings; map panels are decorative divs. |
| Image storage | F-03 | **D** | `URL.createObjectURL` preview only; photos count stored as a number. |
| Search and filtering | F-06 | **A** (demo) | Client-side array filters; no server pagination. |
| Pagination | — | **C** | Reusable component exists; used on some tables, not linked to a server. |
| English/Bangla | F-15 | **C** | ~130 keys in `src/lib/i18n.ts`; only header, login labels and profile sections use `t()`. Most pages are hardcoded English. |
| Impact report / PDF export | F-12, UC-13 | **C/D** | Client-side calculations; CSV export in recipient history only; no PDF. |
| Accessibility | NFR §6.6 | **E** | Some aria labels/touch sizes are good, but no audit has been performed; several icon-only buttons and decorative map divs need verification. |
| Automated tests | NFR maintainability | **D** | No test files or runner. |
| CI/CD | Master prompt Phase 10 | **D** | No `.github/workflows`. |

### 3.6 Functional methods that exist in the frontend (all simulated)

| Method | File | What it really does |
| --- | --- | --- |
| `addDonation(input)` | `app-provider.tsx` | Creates a `Donation` object in state; applies a 2-rule flag; pushes a notification and activity. |
| `updateDonationStatus(id, status, notes)` | `app-provider.tsx` | Maps over state; adjusts verification/availability. |
| `updateDonation(id, patch)` | `app-provider.tsx` | Shallow merge in state; toast. |
| `reserveFood(donationId, quantity)` | `app-provider.tsx` | Validates against current `availableQty`; creates a `Reservation`; decrements availability; not atomic. |
| `updateReservation(id, status, collectedQty)` | `app-provider.tsx` | Updates reservation and donation counters; release logic on cancel/decline/expire. |
| `markNotificationRead` / `markAllNotificationsRead` | `app-provider.tsx` | In-memory read flags. |
| `updateUserStatus` / `updateUser` | `app-provider.tsx` | In-memory user edits; toast/activity. |

These are the **only** business operations in the project. None are reusable by a backend;
they will need to be re-specified as server operations.

---

## 4. Authentication and authorization — current reality

1. **`/login` performs no authentication.** It validates email format and password length,
   waits 600 ms, shows a toast, and navigates to `/<role>/dashboard`.
2. **The role is chosen by the user** in the UI and is never checked against an account.
   Anyone can choose "Administrator".
3. **There is no session object.** No token is issued, stored, or sent.
4. **There is no middleware and no redirect guard.** `/admin/*`, `/donor/*`, `/recipient/*`
   are ordinary static routes.
5. **No API exists to protect.** Consequently the backend auth design is greenfield and can
   follow the SRS without breaking existing login logic — but the frontend login/register
   pages **will** need modification in Phase 02+, which is outside this phase's "do not modify
   frontend" rule.
6. **Demo credentials are printed on the login screen** (`demo1234`). They are not secrets,
   but they must be removed before any real deployment.

**Conclusion:** authentication is **not implemented** (D). The SRS requirement "claims made
only by verified recipients — 100%" is currently unenforced.

---

## 5. Data structures currently in the frontend

From `src/types/index.ts`:

| Type | Fields (verbatim summary) |
| --- | --- |
| `Role` | `"admin" \| "donor" \| "recipient"` |
| `DonationStatus` | `available`, `reserved`, `completed`, `pending-review`, `rejected`, `expired`, `cancelled` |
| `VerificationStatus` | `verified`, `needs-review`, `rejected` |
| `ReservationStatus` | `provisional`, `awaiting`, `confirmed`, `declined`, `expired`, `in-progress`, `completed`, `cancelled` |
| `FoodCategory` | `Prepared Food`, `Packaged Food`, `Produce`, `Bakery`, `Refrigerated`, `Frozen` |
| `DonorInfo` | id, name, organization?, email, phone |
| `Donation` | id, name, category, description, donor, quantity, unit, availableQty, reservedQty, collectedQty, preparedAt, expiresAt, storage, temperature?, allergens[], **photos: number**, pickupLocation, pickupInstructions, transportation, status, verification, flags[], reviewNotes?, createdAt |
| `Reservation` | id, donationId, foodName, donorName, recipientName, quantity, unit, status, transport, createdAt, confirmationDate?, collectionDate?, collectionWindow, collectedQty?, address, instructions, timeline[] |
| `AppUser` | id, name, email, phone, role, accountType, organization?, location, status, joinedAt, documents[], applicantType?, avatarColor |
| `Notification` | id, **audience: Role**, type, title, message, time, read |
| `ActivityItem` | id, title, message, time, kind |

Additional implicit structures in mock/pages: `monthlyData`, `weeklyData`,
`categoryDistribution`, `donationStatusData`, `recipientActivity`, `matchStats`, admin report
recipient rows (`name`, `meals`, …), settings form state.

### 5.1 Structural weaknesses relevant to the backend

1. **`Donation` is a view model, not a database entity.** It mixes listing data, AI
   assessment (`verification`, `flags`, `reviewNotes`), storage/photo count, and inventory
   counters (`availableQty`, `reservedQty`, `collectedQty`).
2. **`Reservation` merges two SRS entities.** It carries both match-like data (`donorName`,
   `transport`) and claim-like data (`status`, `collectionDate`, `collectedQty`).
3. **`Notification.audience` is a role, not a user id.** Multi-user support is impossible
   without change.
4. **No coordinates.** Only `pickupLocation: string` and `location: string`. Radius matching,
   distance, ETA and maps cannot be built from this.
5. **`Donation.photos` is a `number`.** There is no photo URL, storage path, MIME type, size,
   ordering, or ownership.
6. **No organisation entity.** `AppUser` folds organisation name/type/address into the user.
7. **No demand, match, AI assessment, impact stat, audit log, or settings entity.**
8. **Status vocabularies differ from the SRS** (see §6.3).
9. **IDs are not UUIDs**, and timestamps are inconsistent strings.
10. **No soft-delete / audit fields** (`created_by`, `updated_at`, `deleted_at`).

---

## 6. SRS/ERD analysis and database mapping

### 6.1 ERD status — must read before anything else

The approved ERD was **not available**. Therefore:

- No ERD is recreated here.
- The entity list below is **quoted from SRS v1.0 §4.5 "Key data entities"**.
- Attributes are exactly the ones the SRS lists. Where the SRS is silent, the gap is marked
  **GAP**, not filled with an invented column.
- Primary keys are inferred as `id` (the SRS lists `id` first for every entity) and marked
  *derived*. Foreign keys are inferred from field names (`user id`, `listing id`, …) and
  marked *derived*. **All of this must be confirmed against the approved ERD before any
  migration is written.**
- Cardinalities are *proposed readings* of the use cases, not approved ERD facts.

### 6.2 Entities required by the SRS (§4.5)

| # | Entity | Attributes listed by SRS | Derived PK | Derived FKs | Notes / gaps |
| --- | --- | --- | --- | --- | --- |
| 1 | **User** | id, name, email, phone, password hash, role, status, language, created at | `id` | — | Password hash belongs to Supabase `auth.users`, not a public table, under the chosen stack. `role` and `status` must be app-level. |
| 2 | **Organisation** | id, user id, name, type (NGO, shelter, community), address, coordinates, verification status, documents | `id` | `user_id → User.id` | "documents" is a multi-valued field → needs a document entity or JSON; **GAP**. Coordinates imply PostGIS/point or lat/lng — **GAP** (type unspecified). |
| 3 | **Listing** | id, donor id, food name, type, quantity and unit, cooked at, pickup start and end, address, coordinates, notes, status, expires at | `id` | `donor_id → User.id` (or Organisation.id — **ambiguous**) | No allergen/storage/temperature fields in §4.5 although UC-03/SC-04 require them → **GAP**. `quantity` + `unit` is not enough for partial claims; availability must be derived or stored → **GAP**. |
| 4 | **ListingPhoto** | id, listing id, file url, order | `id` | `listing_id → Listing.id` | No owner, MIME, size, storage path, created_at → minor **GAP**. |
| 5 | **AIAssessment** | id, listing id, risk score, label, safe hours, confidence, observations, source (AI or rules), created at | `id` | `listing_id → Listing.id` | No model/version or raw response — recommended for auditability but **GAP**. |
| 6 | **Demand** | id, recipient id, category, quantity, urgency, dietary needs, preferred time, transport, status, expires at | `id` | `recipient_id → User.id` (or Organisation.id) | Preferred pickup address not listed; SRS UC-06 says it comes from organisation profile. Dietary needs/transport are multi/simple values — **GAP**. |
| 7 | **Match** | id, listing id, demand id, score, route, distance, ETA, status (suggested, accepted, declined, expired) | `id` | `listing_id → Listing.id`, `demand_id → Demand.id` | No recipient id directly (reachable via demand). No created/expires timestamps although matches expire in 10–15 min → **GAP**. |
| 8 | **Claim** | id, listing id, recipient id, pickup code, status, claimed at, picked up at, actual quantity | `id` | `listing_id → Listing.id`, `recipient_id → User.id` | No match_id link, no cancellation reason, no donor/recipient confirmation flags, no code expiry → **GAP**. Status values not enumerated in §4.5 (use cases imply Reserved / On the way / Picked up / Cancelled). |
| 9 | **Notification** | id, user id, type, title, body, read flag, created at | `id` | `user_id → User.id` | No channel, delivery status, related entity, retention marker → **GAP** (30-day retention is a business rule). |
| 10 | **ImpactStat** | id, owner id, period, meals saved, kg rescued, pickups | `id` | `owner_id → User.id` (polymorphic user/organisation — **ambiguous**) | "period" type unspecified. Whether stats are stored or derived is unclear → **GAP**. |

### 6.3 Required by SRS business rules but absent from §4.5

These are **not proposed tables**; they are gaps the approved ERD must resolve:

| Need | Why it is required | Status |
| --- | --- | --- |
| **Audit log** | UC-02 ("every decision stored in an audit log"), UC-14 ("every admin action logged with name, time, reason") | PENDING-ERD |
| **Platform settings** | UC-13 meal-to-kg conversion is admin-configurable; admin settings screens exist | PENDING-ERD |
| **Verification document** | UC-02 requires preview/approve/reject of multiple documents; `Organisation.documents` is not relational | PENDING-ERD |
| **Food category reference** | Master prompt lists Food Categories; settings allow category management; frontend hardcodes 6 | PENDING-ERD (may be enum, not table) |
| **Notification preferences / quiet hours** | UC-12 A2 | PENDING-ERD (could be columns on User) |
| **Auth/session tables** | Supabase Auth owns `auth.users`, `auth.sessions`, `auth.refresh_tokens` | Managed by Supabase — do not duplicate |

### 6.4 The draft ERD found on disk (not approved)

`/Users/nasib/Downloads/Copy of Untitled Diagram.drawio` contains entities:
`User`, `Admin`, `Item`, `Location`, `Claim`, `Notification`, `Feedback`, `Comment`, `Report`,
`image`, with fields such as `User_id`, `Email_id`, `Password`, `item_catgory`,
`claimant_id`, `admin_pass`, `report_type`.

This model:

- has **no** `Organisation`, `Listing`, `ListingPhoto`, `Demand`, `Match`, `AIAssessment`,
  `ImpactStat`;
- stores `Password` and `admin_pass` directly (conflicts with the Supabase Auth decision and
  NFR security requirement);
- uses "Item"/"Report"/"Comment"/"Feedback" concepts the SRS does not define;
- is dated/untitled and is **not** referenced by the SRS or the repository.

**It must not be used as the schema.** It is reported only so the team can confirm which
artifact is the approved ERD.

### 6.5 Proposed relationships (derived — confirm with ERD)

```
User 1 ──── 0..1 Organisation            (organisation profile for a donor/recipient)
User 1 ──── 0..* Listing                 (donor owns listings)
Listing 1 ── 1..* ListingPhoto
Listing 1 ── 0..* AIAssessment           (re-assessments allowed after edits)
Listing 1 ── 0..* Demand  ── 0..* Match  (many-to-many via Match)
Listing 1 ── 0..* Claim                  (history; only one active at a time)
User 1 ──── 0..* Claim                   (recipient)
User 1 ──── 0..* Notification
User/Organisation 1 ── 0..* ImpactStat
```

Ambiguities requiring ERD confirmation:

1. Is `Listing.donor_id` a **User** or an **Organisation**?
2. Is `Claim.recipient_id` a **User** or an **Organisation**?
3. Is `ImpactStat.owner_id` polymorphic (user + organisation)?
4. Does a `Claim` always originate from a `Match`, or can it be direct?
5. Is availability (`available_qty`) stored on `Listing` or derived from claims?
6. Where do allergens, storage, temperature, and pickup instructions live?
7. Where is the pickup window (`pickup_start`, `pickup_end`) vs `expires_at`?

### 6.6 Frontend ↔ SRS mismatch table

| # | Frontend | SRS | Impact |
| --- | --- | --- | --- |
| 1 | `DonationStatus`: available, reserved, **completed**, **pending-review**, **rejected**, expired, cancelled | Lifecycle: **Draft**, Available, Reserved, **Picked up**, Expired, Cancelled | Missing Draft and Picked up; extra review/rejected states. "completed" ≠ "Picked up". |
| 2 | `ReservationStatus` (8 values, includes provisional/awaiting/in-progress) | **Match** (suggested/accepted/declined/expired) + **Claim** (status) are separate | Frontend conflates two entities and invents states. |
| 3 | `verification: verified / needs-review / rejected` on Donation | `AIAssessment` is a separate, versioned record; admin decision is a review action | Safety evidence cannot be audited; one latest flag overwrites history. |
| 4 | 6 food categories incl. **Refrigerated**, **Frozen** | 5 food types: **Cooked meals, Bakery, Packaged, Raw produce, Beverages** | Storage condition is modelled as a food type; Beverages missing. AI rule limits cannot be applied correctly. |
| 5 | `photos: number` | `ListingPhoto` rows with URL + order, 1–3 photos | No way to display, moderate, or store images server-side. |
| 6 | `pickupLocation: string`; no coordinates | `address` **and** `coordinates`; 5 km radius, routes | Matching, maps, ETA, privacy-by-area are impossible. |
| 7 | `AppUser` contains organisation data | Separate `Organisation` entity | Cannot have multiple staff per organisation or verify the org independently. |
| 8 | `Notification.audience: Role` | `Notification.user_id` | Cross-user notification leakage; no per-user inbox. |
| 9 | No demand | `Demand` entity + SC-08 | A core High-priority recipient feature is absent. |
| 10 | No match | `Match` entity + scoring + expiry | Matching/AI requirements unmeetable. |
| 11 | No AIAssessment | `AIAssessment` | Cannot store risk score, safe hours, confidence, source, observations. |
| 12 | No ImpactStat | `ImpactStat` | Impact report cannot be server-derived or audited. |
| 13 | ID formats `DON-1173`, `RES-5260`, `D-204` | `id` (UUID expected in Postgres) | Mapping/translation layer needed; primary keys must not be display IDs. |
| 14 | Quantities are plain numbers with a free-text unit | quantity + unit; availability/reservation counters | Overbooking and unit inconsistency (kg vs portions) risks. |
| 15 | Statuses never change automatically | Scheduler expires every minute | Expired food can remain visible indefinitely in a real database. |
| 16 | Photos max 4 | Max 3 | UI validation must change in the integration phase. |
| 17 | Login min 6 chars | Min 8, letter + number | Validation mismatch. |
| 18 | Exact pickup address shown pre-claim | Address/phone revealed only after claim | Privacy violation in the current UI. |
| 19 | No audit log | Required by UC-02/UC-14 | Admin decisions untraceable. |
| 20 | i18n partial | English + Bangla | Most screens are English-only. |

### 6.7 Constraints implied by the SRS (candidate, for schema sign-off)

| Rule | Source | Enforcement idea |
| --- | --- | --- |
| Email unique | UC-01 | unique index on auth email / profile |
| Password ≥ 8 with letter + number | UC-01 | Supabase Auth policy + app validation |
| Only verified recipients claim/post demands | §3.5, UC-06/09 | service check on organisation verification status |
| Max 3 active claims per recipient | UC-09 | count query inside claim transaction |
| Max 3 open demands per recipient | UC-06 | count query |
| Demand expires after 24 h | UC-06 | scheduler |
| One listing claimed once (first valid claim wins) | UC-09, FN-13, NFR | `SELECT … FOR UPDATE` + partial unique index on active claims |
| Risk 67–100 cannot be published | §4.4 | publish service check |
| Safe time = min(AI estimate, rule limit) | §4.4 | server-side rule engine, never extended by AI |
| Pickup window ends before safe deadline | UC-03 | validation on create/edit |
| Match score ≥ 50; radius 5 km (widen to 10) | §4.4, UC-08 | scoring service |
| Travel time + 15 min < safe time | UC-08 | scoring/route check |
| Match expires in 10/15 min | UC-08 | scheduler |
| Pickup code single-use | UC-11 | unique code + consumed-at |
| Both sides confirm handover | UC-11 | two confirmation records |
| Only confirmed pickups count | UC-13 | impact query filter |
| Meals = kg / 0.4 (configurable) | §3.1, UC-13 | settings-driven calculation |
| Notifications retained 30 days | UC-12 | retention job |
| Verification decision within 48 h | UC-02 | target metric, not a constraint |
| Admin actions audited | UC-02/14 | immutable audit table (**PENDING-ERD**) |
| Exact address hidden pre-claim | UC-03/09 | API projection, not DB secrecy |

---

## 7. Security and privacy observations in the current app

| Observation | Severity | Detail |
| --- | --- | --- |
| Authentication is cosmetic | Critical | Any credentials open any role, including admin. |
| No authorization | Critical | Direct URLs expose all dashboards. |
| Mock PII in source | Medium | Names, emails, phone numbers in `src/data/mock.ts`. Fake, but should not ship to production. |
| Demo password on screen | Low | `demo1234` displayed; remove before deployment. |
| No secrets committed | Good | No `.env`, keys, or tokens found. `.gitignore` already excludes `.env*`. |
| No input sanitation beyond HTML escaping | Low | React escapes by default; server validation still mandatory. |
| Address exposed before claim | Medium | Violates SRS privacy requirement (UI issue). |
| No rate limiting / lockout | High (once auth exists) | Required by NFR security. |
| No audit trail | High | Admin decisions are untraceable. |
| File upload accepts any selected file | Medium (future) | Only accept types are set client-side; server must validate MIME/size. |

---

## 8. Existing uncommitted Git changes (not part of this phase)

At audit start the working tree already contained, **before any work by this phase**:

- `M package-lock.json` (peer flags removed);
- `M src/components/layout/public-footer.tsx` (contact block replaced; the working copy had
  previously contained unresolved conflict markers, which are no longer present in the file);
- `?? ALL_PROJECT_CODE.md`, `?? PROJECT_CODE.md` (untracked code dumps).

These were **left untouched**. Only `docs/BACKEND_AUDIT.md`,
`docs/BACKEND_ARCHITECTURE.md`, `docs/API_IMPLEMENTATION_PLAN.md`, and
`docs/BACKEND_PHASE_ROADMAP.md` are added by this phase.

---

## 9. Summary scorecard

| Area | Status | Comment |
| --- | --- | --- |
| UI pages and design system | Strong | 30 pages, 30 components, consistent tokens, responsive shell, loading/empty states in many places. |
| Business logic | Weak | All in-memory; 8 simulated methods; no rules engine. |
| Authentication | Absent | No session, no token, no protection. |
| Authorization | Absent | Role is a UI choice. |
| Database | Absent | No schema, migrations, or ERD in repo. |
| API layer | Absent | No routes, no client. |
| File storage | Absent | Object URLs only. |
| AI features | Absent | Two hardcoded labels ("92% match", "Automatically verified"). |
| Scheduler | Absent | No expiry, no re-dispatch. |
| Notifications | Demo only | In-memory, role-broadcast. |
| Impact/reporting | Partial | Client-computed; CSV only; no PDF. |
| Testing / CI | Absent | No tests, lint config, or workflows. |
| Documentation | Partial | SRS exists outside repo; ERD not available; no backend docs (this phase starts them). |

**Bottom line:** the frontend is a high-quality **prototype**. The backend, database,
authentication, storage, AI, and scheduling layers are **entirely greenfield**. The approved
ERD must be produced and committed before any schema work, because the only available draft
ERD contradicts the SRS.

---

## 10. Items that must be resolved before Phase 02 (blocking)

1. **Provide/commit the approved ERD.** Without it, schema work cannot start. Confirm which
   artifact is authoritative (the SRS §4.5 list vs the draft drawio).
2. **Confirm SRS vs UI vocabularies** (listing lifecycle, food types, reservation vs
   match/claim).
3. **Decide `donor_id` / `recipient_id` target** (User vs Organisation).
4. **Decide availability model** (stored counters vs derived from claims).
5. **Decide where allergens, storage, temperature, pickup instructions live.**
6. **Confirm photo limit** (3 per SRS; UI currently 4).
7. **Confirm whether this submission must include AI, QR, maps, and scheduler**, or whether a
   documented rule-based MVP is acceptable. The roadmap proposes a P0/P1 split.
8. **Confirm Supabase project ownership, region, and whether the team has a paid plan**
   (needed for `pg_cron`, storage limits, email quotas).
9. **Confirm admin invitation mechanism** (Supabase invite vs manual seed).
10. **Confirm map/routing provider** (SRS Appendix B still open) — affects coordinates, ETA,
    and cost.

---

*End of BACKEND_AUDIT.md*
