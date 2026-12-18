# Frontend Deployment Guide

**Inspection date:** 16 December 2026
**Scope owner:** Sanin (frontend deployment documentation)
**Repository state inspected:** branch `sanin`, CI workflow commit `fa299b7`

Status labels used in this guide:

- **VERIFIED** — confirmed by direct inspection of repository files or by an executed command during the QA work.
- **NOT EXECUTED** — documented or configured, but not run during this inspection.
- **PROPOSED** — future-facing design or configuration note; not implemented.
- **PENDING** — required before production integration or deployment can be considered complete.

## 1. Purpose and scope

This guide covers deployment preparation for the current **Next.js frontend** in this repository. It documents only what can be verified from the checked-in code, scripts, workflow, and existing setup instructions.

**VERIFIED:** The application is currently a frontend prototype. Data is seeded from `src/data/mock.ts` and held in React context; refreshing the page resets in-session changes. Authentication is simulated for demo purposes.

**PENDING / Nasib-owned:** Backend API, database, Supabase, migrations, worker/scheduled jobs, and related deployment work are outside the scope of this frontend guide and remain Nasib's responsibility.

This guide must not be read as proof that the application is production-ready.

## 2. Technology and runtime

**VERIFIED technology stack**

- Next.js 15, App Router
- React 19
- TypeScript
- Tailwind CSS 3.4
- lucide-react icons
- npm-based dependency management

**VERIFIED files**

- `package.json` defines the project scripts and dependency ranges.
- `package-lock.json` exists and pins the dependency tree used for reproducible installs.
- `next.config.mjs` contains only a remote image configuration for `images.unsplash.com`.
- `.github/workflows/ci.yml` runs on Node.js 22.

**PROPOSED / recommended runtime**

Use **Node.js 22.x** for local verification and deployment preparation. This aligns with the existing CI configuration and the locked dependency requirements observed in `package-lock.json`, including the current Vitest/Vite toolchain. The README states Node.js 18.18+ with Node 20+ recommended, but Node 22.x is the safer recommendation for this repository state.

Use `npm` with `package-lock.json`; do not regenerate or ignore the lockfile when reproducing CI behavior.

## 3. Prerequisites and commands

Prerequisites:

- Node.js 22.x recommended
- npm
- Access to this repository at the intended commit/branch
- A clean working tree for the files being deployed, or an explicit record of local modifications

The following commands are defined in `package.json`. The execution status column records what was actually verified during the QA/deployment inspection.

| Command | Purpose | Evidence and execution status |
|---------|---------|-------------------------------|
| `npm ci` | Install exact dependencies from `package-lock.json`; this is the CI install command. | **VERIFIED in CI configuration**, not executed in the local QA run. Local QA found dependencies and the Vitest executable already installed, so `npm ci` was not run locally. |
| `npm run dev` | Start the Next.js development server, normally at `http://localhost:3000`. | **Documented** in `package.json` and README; **NOT EXECUTED** during this inspection. |
| `npm test` | Run automated tests with `vitest run`. | **VERIFIED by execution:** Vitest 5.1.2, 2 test files passed, 15 tests passed, 0 failed. |
| `npm run build` | Create a production Next.js build with `next build`. | **Documented** in `package.json` and README; **NOT EXECUTED** during this inspection. |
| `npm start` | Start the production Next.js server with `next start`. | **Documented** in `package.json` and README; **NOT EXECUTED** during this inspection. |
| `npm run lint` | Run ESLint through `next lint`. | **Documented** in `package.json` and README; **NOT EXECUTED** during this inspection. |

Recommended local verification sequence after deciding on a deployment target:

```bash
npm ci
npm test
npm run lint
npm run build
npm start
```

For development only:

```bash
npm run dev
```

Do not treat the presence of a script as evidence that it succeeded. Only `npm test` has recorded execution evidence in the QA work associated with this guide.

## 4. Environment configuration

**VERIFIED:** The inspected frontend source does not reference `process.env` or `NEXT_PUBLIC_` variables. No `.env*` files were found in the repository. `.gitignore` ignores `.env*` except `.env.example`, but no `.env.example` exists.

Therefore, the current frontend prototype requires **no environment variables** to run as inspected.

**PROPOSED / PENDING integration only:** The backend architecture discussion lists the following possible frontend variables for future integration. They are not implemented in the current source and must not be treated as active configuration:

- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Do not invent URLs, keys, project identifiers, or credentials. Do not commit real environment values.

**Security warning:** Service-role keys, database URLs with credentials, API secrets, AI keys, mail keys, and other private secrets must never be exposed to frontend code or `NEXT_PUBLIC_*` variables. Private secrets belong in server-side/backend environments only.

## 5. Frontend deployment

**VERIFIED:** The repository contains no deployment platform configuration files such as `vercel.json`, `netlify.toml`, `Dockerfile`, `docker-compose.yml`, `Procfile`, `render.yaml`, `fly.toml`, or equivalent application manifests.

**PENDING:** Platform-specific configuration is pending a deployment decision. This guide does not claim that Vercel, Netlify, Render, Railway, or any other platform is configured or deployed.

Generic Next.js deployment requirements for this repository:

1. Use Node.js 22.x, consistent with CI.
2. Install exact locked dependencies:

   ```bash
   npm ci
   ```

3. Build the application:

   ```bash
   npm run build
   ```

4. Start the production server where the platform expects a start command:

   ```bash
   npm start
   ```

5. Keep `.env*` and secret values out of source control.
6. Confirm that the platform uses the repository's `package-lock.json` rather than generating a different dependency tree.
7. Record the deployed commit SHA and build logs for traceability.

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

## 7. Post-deployment verification checklist

The following are **recommended checks**, not completed tests. They have not been executed as part of this deployment documentation task.

- [ ] Homepage loads successfully.
- [ ] Public routes load: `/`, `/about`, `/how-it-works`, `/contact`.
- [ ] Login demo flow works for the selected role.
- [ ] Registration demo flow works.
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

The following are **PENDING Nasib-owned work** and are not available in the current frontend prototype:

- **Actual API host and endpoints:** No real API is implemented or configured; the API plan is design-only.
- **Supabase configuration:** No Supabase project configuration is present in the repository.
- **Authentication:** Frontend auth is simulated. Real token handling and server-side authorization are pending backend integration.
- **CORS:** Approved origins must be defined when the backend and frontend are deployed to real hosts.
- **Database migrations:** No database migration deployment is present in this repository state.
- **Worker and scheduled jobs:** Backend worker and scheduled-job deployment are pending.
- **Environment handoff:** Any future frontend `NEXT_PUBLIC_*` values must be supplied only after the backend/API configuration is known and approved.

## 9. Known limitations and risks

- **VERIFIED:** Data is in-memory and resets on refresh; it is seeded from mock data.
- **VERIFIED:** There is no real backend or database integration in code.
- **VERIFIED:** Authentication is simulated; the README states any valid email and a 6+ character password signs the user into the selected role.
- **VERIFIED:** Demo credentials are displayed in the README and must not be treated as secure production authentication.
- **VERIFIED:** No verified production deployment configuration exists in the repository.
- **VERIFIED:** CI validates tests and build only; it does not deploy.
- **NOT EXECUTED:** Build, lint, and production startup were not executed during this deployment documentation task.
- **Risk:** Presenting the prototype as production-ready would be inaccurate.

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
