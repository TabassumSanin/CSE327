# Deployment Guide

**Inspection date:** 19 December 2026
**Scope owner:** Sanin (frontend deployment documentation)
**Repository state inspected:** branch `google-signin` at `fcbc708`, `origin/main` at `d3a0e78`

Status labels used in this guide:

- **VERIFIED** — confirmed by direct inspection of the repository files named alongside the claim.
- **NOT EXECUTED** — documented or configured, but not run during this inspection.
- **PROPOSED** — future-facing design or configuration note; not implemented.
- **PENDING** — required before production integration or deployment can be considered complete.
- **REQUIRES DASHBOARD VERIFICATION** — the setting lives in an external console (Supabase, Google Cloud, Vercel, Render). The code contract for it is verified here, but the value in the console was not read during this inspection.

## 1. Purpose and scope

This guide covers deployment preparation for the **Next.js frontend** in this repository, plus the configuration it needs from the FastAPI backend, the PostgreSQL database, and the Supabase project. It documents only what can be verified from the checked-in code, scripts, workflow, and existing setup instructions.

**VERIFIED:** The application has a FastAPI backend (`backend/`) and a PostgreSQL database (Supabase, migrations in `supabase/migrations/`). The frontend calls the backend over REST at `/api/v1`, authenticating with a Supabase session token that the backend verifies; PostgreSQL row-level security then decides what each person may read.

**VERIFIED:** When the frontend environment variables are absent, the app falls back to a clearly-labelled **demo mode** that serves sample data from `src/data/mock.ts`. Demo mode is a fallback, not the primary build.

**VERIFIED:** There is **no Next.js middleware**. The `role-guard.tsx` component used by the three workspace layouts is a navigation convenience only and says so in its own comment. The backend is the real security boundary: every `/api/v1` endpoint applies a default-deny role guard, and the role always comes from the `public.users` row, never from the token.

This guide must not be read as proof that the application is production-ready.

## 2. Technology and runtime

**VERIFIED technology stack**

- Next.js 15, App Router
- React 19
- TypeScript
- Tailwind CSS 3.4
- lucide-react icons
- npm-based dependency management
- Backend: FastAPI, Uvicorn, Pydantic Settings, SQLAlchemy 2, psycopg 3 (Python 3.13+)
- Database: PostgreSQL on Supabase, with row-level security enabled on all 14 public tables

**VERIFIED files**

- `package.json` defines the project scripts and dependency ranges.
- `package-lock.json` exists and pins the dependency tree used for reproducible installs.
- `next.config.mjs` contains only a remote image configuration for `images.unsplash.com`.
- `.github/workflows/ci.yml` runs on Node.js 22.
- `backend/app/config.py` defines the backend settings and their environment variable names.
- `src/lib/supabase.ts` is the single browser Supabase client.
- `src/lib/api/client.ts` is the backend client; `src/lib/api/index.ts` wires it to the configured origin.

**PROPOSED / recommended runtime**

Use **Node.js 22.x** for local verification and deployment preparation. This aligns with the existing CI configuration and the locked dependency requirements observed in `package-lock.json`, including the current Vitest/Vite toolchain.

Use `npm` with `package-lock.json`; do not regenerate or ignore the lockfile when reproducing CI behavior.

## 3. Prerequisites and commands

Prerequisites:

- Node.js 22.x recommended
- npm
- Python 3.13+ for the backend
- A Supabase project with the Auth provider enabled and the migrations applied
- Access to this repository at the intended commit/branch
- A clean working tree for the files being deployed, or an explicit record of local modifications

The following commands are defined in `package.json`. The execution status column records what was actually verified during the QA/deployment inspection.

| Command | Purpose | Evidence and execution status |
|---------|---------|-------------------------------|
| `npm ci` | Install exact dependencies from `package-lock.json`; this is the CI install command. | **VERIFIED in CI configuration**, not executed in the local QA run. Local QA found dependencies and the Vitest executable already installed, so `npm ci` was not run locally. |
| `npm run dev` | Start the Next.js development server, normally at `http://localhost:3000`. | **Documented** in `package.json` and README; **NOT EXECUTED** during this inspection. |
| `npm test` | Run automated tests with `vitest run`. | **VERIFIED by execution** in the 19 December audit at `origin/main`: 82 tests in 13 files, all passing. |
| `npm run build` | Create a production Next.js build with `next build`. | **VERIFIED by execution** in the 19 December audit at `origin/main`: build completed with exit code 0. |
| `npm start` | Start the production Next.js server with `next start`. | **Documented** in `package.json` and README; **NOT EXECUTED** during this inspection. |
| `npm run lint` | Run ESLint through `next lint`. | **Cannot run.** The script is declared, but **no ESLint configuration exists in this repository**, so the command has no configuration to apply. **NOT EXECUTED.** |

Backend, run from the repository root:

```bash
uvicorn app.main:app --app-dir backend --port 8000
```

**NOT EXECUTED** in the frontend inspection. The backend suite of pytest tests was likewise **not executed** during the 19 December audit (pytest was not installed in that environment), so no backend test result is claimed here.

Recommended local verification sequence after deciding on a deployment target:

```bash
npm ci
npm test
npm run build
npm start
```

`npm run lint` is deliberately omitted from that sequence: it cannot run in this repository as it stands.

For development only:

```bash
npm run dev
```

Do not treat the presence of a script as evidence that it succeeded.

## 4. Environment configuration

### 4.1 Frontend variables

**VERIFIED:** The frontend reads three environment variables. `src/lib/supabase.ts` reads the first two; `src/lib/api/index.ts` and `src/lib/auth.ts` read the third. `.gitignore` ignores `.env*` except `.env.example`.

| Variable name | Read by | Purpose |
|---------------|---------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | `src/lib/supabase.ts` | Supabase project URL. Without it, `getSupabase()` returns `null` and sign-in is unavailable. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `src/lib/supabase.ts` | Supabase publishable (or legacy anon) key. It is public by design; every data rule is enforced by the backend and by row-level security, not by keeping this key secret. |
| `NEXT_PUBLIC_API_ORIGIN` | `src/lib/api/index.ts`, `src/lib/auth.ts` | Backend origin, for example `http://localhost:8000`. Falls back to `http://localhost:8000` when unset. |

**Note on the key name:** the code reads `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Earlier revisions of this guide named `NEXT_PUBLIC_SUPABASE_ANON_KEY`, which does not match the code and does not exist in `src/lib/supabase.ts`. Only the publishable-key name above is correct.

**VERIFIED:** the frontend therefore **does** require environment variables. Without `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, the app shows "sign-in is not configured" and falls back to demo mode. Without `NEXT_PUBLIC_API_ORIGIN`, the browser points at the local backend port, which fails visibly rather than silently.

**VERIFIED:** the frontend reads `process.env.NEXT_PUBLIC_*` only. There is no `src/app/api` directory and no Next.js rewrite, so nothing proxies the backend — the browser talks to the backend origin directly.

### 4.2 Backend variables

**VERIFIED:** from `backend/app/config.py` and `backend/.env.example`. Set these in the backend's own environment (`backend/.env` locally, or the platform's secret store when hosted). **Names only — never commit values.**

| Variable name | Secret? | Purpose |
|---------------|---------|---------|
| `APP_ENV` | No | `development` or `production`. |
| `FRONTEND_ORIGIN` | No | Allowed frontend origins. Several may be separated by commas; the first is the main one. `"*"` is not accepted. |
| `DATABASE_URL` | **Yes** | PostgreSQL connection string. Must use the runtime role `app_backend` (non-owner, `NOBYPASSRLS`) — never `postgres`, never a service-role credential. |
| `SUPABASE_URL` | No | Supabase project URL, used to fetch the JWT signing keys. Without it every `/api/v1` endpoint answers 503; `/health` still works. |
| `PICKUP_CODE_SECRET` | **Yes** | At least 32 characters. Keys the pickup-code hashes. Without it the pickup-code endpoints answer 503. |
| `JWT_LEEWAY_SECONDS` | No | Optional. Default `30`. |
| `JWKS_CACHE_SECONDS` | No | Optional. Default `300`. |

**VERIFIED:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET` and `GOOGLE_REDIRECT_URI` belong to the older custom backend OAuth path in `backend/app/auth/`. The current frontend does not use that path — it uses Supabase Auth — and it was never run against Google. Those names may remain in `backend/.env.example`, but they are **not** required for the frontend or for Supabase sign-in.

**Security warning:** Service-role keys, database URLs with credentials, API secrets, AI keys, mail keys, and other private secrets must never be exposed to frontend code or `NEXT_PUBLIC_*` variables. Private secrets belong in server-side/backend environments only. The frontend sends the access token only in an `Authorization` header, never in a URL.

### 4.3 Supabase Google OAuth and the redirect allowlist

**VERIFIED code contract:**

- `/login` starts the flow with `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } })`, where `redirectTo` is built as the absolute URL of `/auth/callback` on the current origin (`src/app/(auth)/login/page.tsx`).
- The client uses `flowType: "pkce"` and `detectSessionInUrl: false` (`src/lib/supabase.ts`); `/auth/callback` exchanges the code with `exchangeCodeForSession` and then routes to `/complete-profile`.
- A first-time Google user has no `public.users` row; the backend answers HTTP 403 `"Profile not provisioned"`, which the frontend maps to the `needs-profile` state and the `/complete-profile` role choice.
- The Google OAuth client on the Google Cloud side is **not** used by this path. The Google client ID and secret that matter are configured on the **Supabase project**, not on the Google Cloud console for this application.

**Two separate settings must both be correct.** Google sign-in fails if either one is missing:

1. **The Supabase project's Google provider must be enabled.** In the Supabase dashboard: Authentication → Providers → Google → enable it, and supply the Google OAuth client ID and client secret that Supabase uses to talk to Google. Without the provider enabled, `signInWithOAuth` cannot start.

2. **The Supabase project's redirect allowlist must contain the callback URL.** In the Supabase dashboard: Authentication → URL Configuration → the redirect-URL allowlist. The deployed callback URL to add is:

   ```
   https://cse-327-seven.vercel.app/auth/callback
   ```

   For local development, add the local equivalent as well:

   ```
   http://localhost:3000/auth/callback
   ```

   The allowlist is matched against the `redirectTo` the frontend sends, so the path must be exactly `/auth/callback` on the deployed origin.

**REQUIRES DASHBOARD VERIFICATION:** the handoff records that the Google provider and both redirect addresses were set in Supabase on 19 December 2026, and that the backend and frontend are hosted at `https://cse327.onrender.com` and `https://cse-327-seven.vercel.app` respectively. The console values were **not read during this inspection**, so the current state of the provider toggle and the allowlist contents must be confirmed in the dashboard before a sign-in attempt.

**VERIFIED:** sign-in with a real Google account **has not been performed**. The handoff states this explicitly, and no end-to-end or browser test suite exists in the repository. A successful demo flow on the hosted site does not exercise Google sign-in.

### 4.4 CORS

**VERIFIED:** the backend derives its allowed origins from `FRONTEND_ORIGIN` (`backend/app/config.py`), and the deployed backend's CORS configuration allows the Vercel origin with credentials.

**REQUIRES DASHBOARD VERIFICATION:** the value currently set on the hosted backend is not read from the repository. Confirm that `FRONTEND_ORIGIN` on the hosted backend includes `https://cse-327-seven.vercel.app`.

## 5. Frontend deployment

**VERIFIED:** The repository contains no deployment platform configuration files such as `vercel.json`, `netlify.toml`, `Dockerfile`, `docker-compose.yml`, `Procfile`, `render.yaml`, `fly.toml`, or equivalent application manifests.

**VERIFIED:** the handoff records that the frontend is hosted on Vercel and the backend on Render since 19 December 2026, and that this hosting was set up out of band rather than from a checked-in manifest. This guide does not claim that any platform configuration file is present, only that a deployment exists.

**PENDING:** any further platform-specific configuration is pending a deployment decision. This guide does not claim that Vercel, Netlify, Render, Railway, or any other platform is configured from files in this repository.

Generic Next.js deployment requirements for this repository:

1. Use Node.js 22.x, consistent with CI.
2. Install exact locked dependencies:

   ```bash
   npm ci
   ```

3. Set the three frontend variables from §4.1 in the platform's environment settings — **not** in a checked-in file.
4. Build the application:

   ```bash
   npm run build
   ```

5. Start the production server where the platform expects a start command:

   ```bash
   npm start
   ```

6. Keep `.env*` and secret values out of source control.
7. Confirm that the platform uses the repository's `package-lock.json` rather than generating a different dependency tree.
8. Record the deployed commit SHA and build logs for traceability.

These are generic requirements, not evidence of a completed deployment.

## 6. CI/CD

**VERIFIED:** The repository has one GitHub Actions workflow, `.github/workflows/ci.yml`.

Current workflow behavior:

- Workflow name: `CI`
- Job: `test-and-build`
- Runner: `ubuntu-latest`
- Push triggers: `shajuti`, `main`, and `sanin`
- Pull request triggers: branches targeting `main`
- Runtime: Node.js 22 via `actions/setup-node@v4`
- Steps:
  - `actions/checkout@v4`
  - `actions/setup-node@v4` with `node-version: 22`
  - `npm ci`
  - `npm test`
  - `npm run build`

The workflow validates that dependencies install from the lockfile, automated tests run, and a production build can be attempted in CI.

**VERIFIED:** CI does **not** automatically deploy the application. There is no deploy step in the workflow and no deployment platform configuration in the repository.

**VERIFIED gaps in CI:** there is no typecheck step, no lint step (it could not run anyway — no ESLint configuration), and no backend test step.

## 7. Post-deployment verification checklist

The following are **recommended checks**, not completed tests. They have not been executed as part of this deployment documentation task.

- [ ] Homepage loads successfully.
- [ ] Public routes load: `/`, `/about`, `/how-it-works`, `/contact`.
- [ ] The three frontend environment variables are set in the platform's environment settings and the build succeeds.
- [ ] Email-and-password sign-in works against a real Supabase Auth account.
- [ ] "Continue with Google" starts the Google consent screen (the Supabase provider is enabled).
- [ ] A Google sign-in returns to `/auth/callback` and completes (the Supabase redirect allowlist contains the callback URL).
- [ ] A first-time Google user reaches `/complete-profile` and can choose donor or recipient.
- [ ] An existing Google user lands on their own dashboard without the role prompt.
- [ ] Donor screens load and major navigation works.
- [ ] Recipient screens load and major navigation works.
- [ ] Admin screens load and major navigation works.
- [ ] Bengali language toggle changes displayed text.
- [ ] Images load, including any remote images allowed by `next.config.mjs`.
- [ ] Major navigation links resolve correctly.
- [ ] Browser console has no unexpected errors.
- [ ] Deployment/build logs contain no build errors or warnings that block release.
- [ ] Deployed commit SHA matches the intended revision.

## 8. Backend integration dependencies

**VERIFIED:** the backend and database exist and are wired to the frontend. What follows is what still needs attention for a deployment.

- **Deployed backend origin:** `NEXT_PUBLIC_API_ORIGIN` must point at the deployed backend, not the `http://localhost:8000` fallback.
- **Supabase configuration:** the frontend needs the project URL and publishable key; the backend needs `SUPABASE_URL` so it can fetch the JWT signing keys.
- **Google sign-in:** both the Supabase Google provider and the Supabase redirect allowlist must be configured (§4.3). One without the other does not work.
- **CORS:** `FRONTEND_ORIGIN` on the backend must include the deployed frontend origin.
- **Database migrations:** the numbered SQL migrations in `supabase/migrations/` must be applied in order to the target database.
- **Seed data:** `supabase/seed/20261217000003_mock_seed.sql` still contains stale active claims and three counter mismatches. The handoff records this as the A-1 repair; a fresh environment needs it applied, or the seed corrected.
- **Worker and scheduled jobs:** there is no worker or scheduler deployed. Claim expiry is applied on request rather than by a background job.

## 9. Known limitations and risks

- **VERIFIED:** sign-in with a real Google account has not been tested end to end. No e2e or browser test suite exists.
- **VERIFIED:** nine screens still serve sample data from `src/data/mock.ts` even for a signed-in user — admin Manage Users, Reports, Platform Settings and Manage Donations; recipient Demand and Matches; donor Donation detail and Safety assessment; and the public Contact page.
- **VERIFIED:** there is no file or photo upload anywhere — no Supabase Storage integration — and no CSV or PDF export on the live screens.
- **VERIFIED:** notifications have no API endpoint; a signed-in user sees an explicit "not available yet" state.
- **VERIFIED:** `src/lib/ai/matching.ts` and `src/lib/ai/risk.ts` are rule-based, unit-tested, and imported by no live page; the backend has no matching endpoint.
- **VERIFIED:** `npm run lint` cannot run — there is no ESLint configuration in the repository.
- **VERIFIED:** CI validates tests and build only; it does not typecheck, lint, run the backend tests, or deploy.
- **VERIFIED:** no deployment manifests are checked in; hosting was set up out of band.
- **Risk:** presenting the platform as production-ready would be inaccurate while the Google sign-in path and the demo-only screens remain unverified.

## 10. Rollback and operational notes

Rollback procedure is **PENDING a platform decision**. Do not invent platform-specific rollback commands.

General rollback approach:

1. Identify the last known-good deployment and its commit SHA/build identifier using the deployment platform's own history or logs.
2. Confirm that the last known-good revision passed CI or has an acceptable recorded verification result.
3. Redeploy or promote that previous artifact/revision using the platform's supported workflow.
4. Re-run the recommended post-deployment verification checklist.
5. Record the rollback reason, operator, timestamp, original revision, and restored revision in the project's operational log.
6. If the rollback was caused by configuration, correct configuration through the platform's secret/environment management process; never commit secrets to source control.

Until a deployment platform is chosen and configured, this section remains a general operational outline rather than an executable runbook.
