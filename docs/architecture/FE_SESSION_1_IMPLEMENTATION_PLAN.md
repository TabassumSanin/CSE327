# Frontend Session 1 — Implementation Plan: Supabase Sign-in and the First Live Screen

**Project:** CSE327 Smart Food Waste Exchange Platform
**Environment:** frontend code in this repository (branch `nasib`); runtime checks against the
local backend from A7 session 1 and the Supabase **test** project
`cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`) only
**Prepared:** 18 December 2026
**Plan revision:** 1
**Status:** **PREPARED — NOT AUTHORIZED.** Nothing here may be executed, installed or changed
until the Project Lead explicitly authorizes it (§11).

> **Authorization notice (added 18 December 2026).** The Project Lead stated in chat:
> "Authorize as written". This plan, Revision 1, is therefore **AUTHORIZED** with D1–D10
> as recommended, as a scoped Phase 3 authorization covering exactly §11. The rest of the
> text is unchanged.

> **Completion notice (18 December 2026).** Phases A–E passed (GO A, GO C, GO E).
> Evidence: `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_FE_SESSION1.md`; record
> Revision 5.13, §9.8. Deviations:
> - demo mode when Supabase is not configured;
> - two extra helper files;
> - two filters dropped on the live screen;
> - the Phase B file list was shown after the commit;
> - tests moved from Node's runner to Vitest (D10), because `main` adopted Vitest.
>
> Integration: the GitHub web merge of `main` into `nasib` had dropped an import, and
> `dfe4bbf` restores it.

**Builds on, without replacing:**
- `docs/architecture/A7_SESSION_1_IMPLEMENTATION_PLAN.md` §12 item 1 and D11. This plan
  amends one detail of D11: it recommends `@supabase/supabase-js` alone instead of
  `@supabase/ssr` (D2 below, with reasons).
- `docs/architecture/API_IMPLEMENTATION_PLAN.md` §5, the frontend integration map, rows
  `(auth)/login` and `recipient/available-food`.
- `docs/architecture/BACKEND_PHASE_ROADMAP.md` Phase 07, items 7.1 and 7.2.
- AUTH-01 (Supabase Auth is the sole identity architecture) and D14-01 (the browser signs in
  through Supabase Auth), as recorded in `docs/architecture/AUTH_ONBOARDING_PROVISIONING_PROPOSAL.md` §1.

**Does not change:** any decision, the A5 / A6 / A7 and Stage 4B.1 statuses, the backend,
the database, or the custom Google OAuth code in `backend/app/auth/` and `src/lib/auth.ts`.

---

## 1. Goal and what "done" means

A person with a real account in the test project signs in on the real login page, lands on
the dashboard for the role the **server** gives them, and sees **real listings from the
database** on the recipient "Available food" screen. Signing out works. Every other screen
keeps its demo data for now.

Done means all of these hold:
1. The login page signs in with Supabase email and password. The role chips, the demo
   credentials and the simulated `setTimeout` sign-in are gone.
2. After sign-in, the app calls `GET /api/v1/me` and routes by the returned `role`. The
   browser never chooses the role.
3. `/donor/*`, `/recipient/*` and `/admin/*` redirect to `/login` when signed out, and to the
   user's own dashboard when the role does not match. This is convenience only; the backend
   and RLS still decide what data anyone gets.
4. The dashboard shell shows the signed-in user's real name from `/api/v1/me`.
5. "Available food" lists the rows from `GET /api/v1/listings` that are open for browsing,
   and they match an owner-side reference query in the SQL Editor.
6. Sign-out clears the Supabase session and returns to `/login`.
7. The access token is sent only in the `Authorization` header to the backend origin. It
   never appears in a URL, a log line, the page or the repository.
8. Type check and production build pass, and the new unit tests pass.

## 2. Current state (read-only findings, 18 December 2026)

| Area | Finding |
|---|---|
| Packages | Next.js 15.5, React 19. No `@supabase/*` package. No ESLint or Vitest installed on `nasib`; `assessment.test.ts` runs with Node's built-in test runner (`node --experimental-strip-types --test`). Node 26.13. Latest `@supabase/supabase-js` on npm: 2.120.1. |
| Login | `src/app/(auth)/login/page.tsx` pre-fills demo credentials, lets the user pick a role chip and "signs in" with a `setTimeout` that routes to `/${role}/dashboard`. A Google button links to the unapproved custom OAuth (`src/lib/auth.ts`). |
| Data | `AppProvider` (`src/components/providers/app-provider.tsx`) holds all data as React state seeded from `src/data/mock.ts`; 19 files import the mock module. |
| Layouts | `src/app/{donor,recipient,admin}/layout.tsx` (13 lines each) pass a hard-coded mock user to `DashboardShell`. No guard. |
| Sign-out | "Log out" is a plain link: to `/` in the sidebar and to `/login` in the topbar. |
| Shapes | The mock `Donation` type has about 25 fields (donor info, description, pickup location and more). `ListingOut` from `/api/v1/listings` has 14 and deliberately omits address, location, instructions and donor identity. |
| Backend | `/api/v1/me`, `/listings` and `/claims` verified end to end (A7 session 1). CORS allows `http://localhost:3000` with all headers, so `Authorization` and `X-Organisation-Id` pass. |
| Environment | `.env.local` exists, is Git-ignored and currently defines no variables. `NEXT_PUBLIC_API_ORIGIN` is already read by `src/lib/auth.ts` (default `http://localhost:8000`). |
| Uncommitted work | 21 modified files under `src/` (660 insertions, 163 deletions) and untracked frontend paths: `src/app/donor/donations/[id]/assessment/`, `src/app/recipient/demand/`, `src/app/recipient/matches/`, and `src/lib/{assessment,assessment.test,auth,impact,use-countdown}.ts`. They have never been committed. |
| Teammate branches | `origin/sanin` and `origin/shajuti` also change `recipient/available-food/page.tsx` (+11/−5), `package.json` (+3/−1) and, on `sanin`, `src/types/index.ts` (+1). Small overlaps, so merge conflicts are possible but limited. `BACKEND_PHASE_ROADMAP.md` names the frontend owners as Sanin and Shajuti, with Nasib for the API contract. |

## 3. Design

### 3.1 New code; existing code changed only where listed

**New files:**

| File | Purpose |
|---|---|
| `src/lib/supabase.ts` | One browser Supabase client built from `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Returns `null` when either is unset, so the app shows "sign-in is not configured" instead of crashing. |
| `src/lib/api/client.ts` | `apiGet<T>(path)`: reads the current access token from the Supabase session, calls `${NEXT_PUBLIC_API_ORIGIN}/api/v1${path}` with `Authorization: Bearer …`, and maps 401 to "signed out", 403 to "not allowed", 503 to "backend not configured", and network failure to "backend unreachable". No token in URLs; no logging of headers or bodies. |
| `src/lib/api/types.ts` | `MeResponse`, `ListingSummary`, `ClaimSummary`, matching `backend/app/api/v1/schemas.py`. |
| `src/lib/api/listings.ts` | Pure mapper from the API listing to what the card shows (category label, quantity text, safe-until countdown input). No React. |
| `src/components/providers/session-provider.tsx` | Session context: `status` (`loading` / `signed-out` / `signed-in` / `error`), the `/me` profile, `signIn(email, password)`, `signOut()`. Listens to Supabase `onAuthStateChange` and reloads `/me` on sign-in. |
| `src/components/auth/role-guard.tsx` | Client guard used by the three role layouts: spinner while loading; `/login?next=…` when signed out (only same-site relative paths are accepted for `next`); the user's own dashboard when the role differs. |
| `src/lib/api/*.test.ts` | Node test-runner tests for the API client and the mapper. |

**Edited files (additive or replacing only the simulated parts):**

| File | Change |
|---|---|
| `package.json`, `package-lock.json` | Add `@supabase/supabase-js` (2.x, exact version recorded at install). |
| `src/app/layout.tsx` | Wrap the app in `SessionProvider` (inside or beside `AppProvider`, which is unchanged). |
| `src/app/(auth)/login/page.tsx` | Real `signInWithPassword`; remove role chips, demo credentials and `setTimeout`; generic error text ("Email or password is incorrect"), so the page does not reveal which accounts exist; redirect by server role. The Google button follows D7. |
| `src/app/{donor,recipient,admin}/layout.tsx` | Wrap in `RoleGuard`; pass the real name to `DashboardShell`. The subtitle shows the role, because `/me` returns memberships, not organisation names. |
| `src/components/layout/sidebar.tsx`, `topbar.tsx` | "Log out" calls `signOut()` and then goes to `/login`, instead of a plain link. Markup otherwise unchanged. |
| `src/app/recipient/available-food/page.tsx` | Reads `/api/v1/listings` (browsable rows only, `is_own = false` and `status = published`) instead of `donations` from `AppProvider`. Category filter and pagination stay. Fields the API does not return are not shown. The reserve button and the link to the detail page are disabled with "Coming soon" for live listings (D4). A small "Live data" badge marks the screen (D5). |

**Not touched:** `AppProvider` and `src/data/mock.ts`, every other page, `src/lib/auth.ts`,
`backend/`, the database.

### 3.2 Token handling (D2, D3)

- Supabase JS keeps the session in the browser's storage and refreshes it automatically.
  This is the library's default and is unchanged.
- The token leaves the browser only as `Authorization: Bearer` to the configured backend
  origin. `apiGet` refuses an absolute path, so it cannot be pointed at another host.
- The publishable key is public by design. It is still entered by the Project Lead in
  `.env.local`, which stays Git-ignored.
- No token, key or password is printed in any check, test or report.

### 3.3 Why the guard is only convenience

A signed-out or wrong-role visitor could still load the JavaScript of a page. That is not a
leak: real data comes only from `/api/v1`, which verifies the token and runs as
`app_backend` under RLS. The guard exists so people land on the right screen.

## 4. Decisions for the Project Lead

| ID | Decision | Recommendation | Why |
|---|---|---|---|
| D1 | **Uncommitted frontend work** (21 modified files and the untracked frontend paths in §2) | Before any FE-1 change: Claude reviews and secret-scans them, runs the type check and build on them, and commits them **as they are** in one commit of their own. Root reports, `docs/srs/` and other untracked paths stay out. | Same approach as the backend in A7: a clean "before" point, and FE-1's own changes stay reviewable. |
| D2 | **Client library** | `@supabase/supabase-js` 2.x alone, in the browser. Not `@supabase/ssr` for now. Amends A7 plan D11. | Every data screen is a client component and protected data comes from FastAPI, not from Next.js servers. `@supabase/ssr` adds middleware and cookie handling without a security gain here, because its cookies are readable by JavaScript too. Revisit when a server component needs the session. |
| D3 | **Session storage** | Library default with automatic refresh. | Simplest correct option; nothing extra to secure. |
| D4 | **Writes and the detail page on the live screen** | Disable "Reserve" and the detail link for live listings, labelled "Coming soon". | `POST /claims` and `GET /listings/{id}` do not exist yet. A button that silently changes mock state would mislead. |
| D5 | **Mixed demo and live data** | Mark the live screen with a "Live data" badge; leave other screens as they are. | Clear for reviewers without touching every page. |
| D6 | **Role routing** | Role only from `/api/v1/me`; the login form no longer asks for one. | AUTH-01, A7-D3: `users.role` is authoritative. |
| D7 | **Google button on the login page** | Stop rendering it in this session. Leave `src/lib/auth.ts` and `backend/app/auth/` untouched. | It leads to the unapproved custom OAuth, which answers 503. Google through Supabase Auth is a later session. |
| D8 | **Second test identity** | Create `a7.recipient@example.com` (recipient, active, no organisation) in the test project, as in A7 Phase C. Password generated in the Passwords app. | "Available food" is a recipient screen. This is a test profile only and does not decide individual-recipient eligibility (D7 of the database decisions). |
| D9 | **Teammates** | Nasib tells Sanin and Shajuti before FE-1 is merged, because they own the frontend and their branches touch `available-food/page.tsx` and `package.json`. Merge order is decided at PR time. | Avoids surprise conflicts; respects ownership in the roadmap. |
| D10 | **Checks** | `npx tsc --noEmit`, `npm run build`, Node test-runner unit tests, and the browser checks in §10. No ESLint setup in this session. | ESLint is not installed on `nasib`; adding it is a separate change. |

## 5. Preconditions

1. A7 session 1 is complete (done: commits `dc8ed22`, `1380013`, `735e99d`).
2. The backend can be started from the macOS Terminal with the `backend/.env` from A7 Phase D.
3. Email sign-in is enabled in the test project (shown by A7 Phase E).
4. The teammate makes no Supabase changes during Phases D–F.

## 6. Phase A — read-only checks

- **Claude:** run `npx tsc --noEmit` and `npm run build` on the current working tree and
  record the result, so later failures can be told apart from existing ones. Run the
  existing `assessment.test.ts`.
- **Project Lead:** confirm the **Publishable key** is visible under Project Settings → API
  Keys (or the legacy `anon` key). Do not paste it in chat.

**GO / NO-GO A:** the existing tree builds. If it does not, stop and report; fixing other
people's code is not in scope.

## 7. Phase B — frontend baseline commit (Claude, only if D1 is accepted)

Review and secret-scan the paths in §2, show the Project Lead the file list, then commit
them as one commit ("add the frontend work that was not committed yet") and push `nasib`.

## 8. Phase C — code and local checks (Claude)

1. `npm install @supabase/supabase-js@2` and record the exact version.
2. Add and edit the files in §3.1.
3. Unit tests (Node test runner):
   - the API client builds `${origin}/api/v1${path}`, sends the bearer header, rejects
     absolute or protocol-relative paths, and maps 401 / 403 / 503 / network errors;
   - the client never puts the token in the URL;
   - `next` redirect values that are not same-site relative paths are ignored;
   - the listing mapper handles `null` title, quantity, unit and `safe_until`.
4. `npx tsc --noEmit`, `npm run build`, the existing `assessment.test.ts`.
5. Static checks: no `console.log` of tokens or sessions; no `NEXT_PUBLIC_*` variable other
   than the three named in §9; no `localStorage` writes of our own.
6. Show the diff summary to the Project Lead.

**GO / NO-GO C:** all checks pass and the Project Lead approves the diff.

## 9. Phase D — test identity and configuration (Project Lead)

1. In the test project dashboard: **Authentication → Users → Add user → Create new user**,
   email `a7.recipient@example.com`, password from a new Passwords entry, **Auto Confirm
   User** ticked.
2. In the SQL Editor, Claude provides a guarded insert of the `public.users` profile
   (`A7 Test Recipient`, `recipient`, `active`) and a read-only check (users 16).
3. In the macOS Terminal, add three lines to `.env.local` (not in chat):
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://mvmwdbmipymmevoidbyf.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
   NEXT_PUBLIC_API_ORIGIN=http://localhost:8000
   ```
   Check with `cut -d= -f1 .env.local`, which prints only the names.
4. Start the backend in one Terminal window and `npm run dev` in another.

## 10. Phase E — end-to-end checks

The Project Lead signs in, in their own browser, so no password passes through Claude.
Claude may check the signed-out cases in the app's built-in browser.

| # | Check | Expected |
|---|---|---|
| E1 | Open `/recipient/available-food` signed out | Redirect to `/login` |
| E2 | Sign in with a wrong password | "Email or password is incorrect"; stays on `/login` |
| E3 | Sign in as `a7.recipient@example.com` | Lands on `/recipient/dashboard`; the shell shows "A7 Test Recipient" |
| E4 | Open "Available food" | "Live data" badge; the listing titles and count equal the SQL reference taken at the same time; "Reserve" shows "Coming soon" |
| E5 | Open `/donor/dashboard` while signed in as the recipient | Redirect to `/recipient/dashboard` |
| E6 | Log out | Back on `/login`; reopening `/recipient/available-food` redirects to `/login` |
| E7 | Sign in as `a7.donor@example.com` | Lands on `/donor/dashboard` with "A7 Test Donor" |
| E8 | Stop the backend and reload "Available food" | A clear "backend unreachable" message, no crash |
| E9 | SQL Editor fingerprint | Unchanged objects (`914 … 0b062c8d…`), 12 policies, `users` 16, `activity_logs` 6 |

**GO / NO-GO E:** E1–E9 pass. Then stop both servers.

## 11. Authorization required

The Project Lead states in chat that frontend session 1 is authorized as written
(Revision 1), with D1–D10 as recommended or as amended. This is a **scoped Phase 3
authorization**. It covers:
- Phases A–E;
- the package install;
- the baseline commit (if D1 is accepted) and the new and edited frontend code, subject to
  GO / NO-GO C;
- the one synthetic test user in the test project;
- an evidence file, a short TEST-ENV-03 record note and a completion notice in this plan.

**Not covered:**
- write endpoints and any backend or database change;
- registration and profile provisioning (D14-01 `POST /auth/register`);
- Google sign-in, and removing the custom OAuth code;
- any screen other than login, the role layouts, sign-out and "Available food";
- organisation context in the frontend (`X-Organisation-Id`);
- sharing credentials with the teammate, deployment, production.

## 12. After this session (orientation only, not authorized)

1. `GET /listings/{id}` and the recipient detail page; then claims (`POST /claims`) with
   the A5 write path.
2. Donor screens from `/api/v1/listings` (own listings) and `/api/v1/claims`.
3. Registration and profile provisioning (D14-01), then Google through Supabase Auth.
4. Teammate access: a deployed test backend, or a decision on sharing the runtime
   credential.
