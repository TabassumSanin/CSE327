# Frontend Session 1 — Evidence (18 December 2026)

**Plan:** `docs/architecture/FE_SESSION_1_IMPLEMENTATION_PLAN.md`, Revision 1, authorized
18 December 2026 ("Authorize as written"), D1–D10 as recommended
**Record:** `docs/architecture/TEST_ENV_03_SECURITY_CONFIGURATION_DECISION.md`, Revision 5.13, §9.8
**Test project:** `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`)

> Contains **no password, publishable key, access token or connection string with
> credentials**. The Project Lead entered every credential outside Claude. Claude checked
> `.env.local` and `backend/.env` only for variable names and value formats, never values.

## 1. Phase A — baseline

| Check | Result |
|---|---|
| `npx tsc --noEmit` on the tree before any change | exit 0 |
| `npm run build` | exit 0, 34 routes |
| `assessment.test.ts` (Node test runner) | 6/6 pass |
| Build left `git status` unchanged | yes |

**GO A.**

## 2. Phase B — baseline commit (D1)

- **Commit:** `021c467` "add the frontend work that was not committed yet".
  - 29 files under `src/`: 21 modified and 8 new.
  - New files: the assessment, demand and matches pages, and `src/lib/{assessment,assessment.test,auth,impact,use-countdown}.ts`.
  - Size: +1772/−163.
- **Secret scan:** of every added line; nothing found. The only URL is the existing
  `http://localhost:8000` default.
- **Left out:** `.gitignore`, `README.md`, the root reports and other untracked paths.
- **Deviation:** the plan said to show the file list before committing. It was shown in
  the GO / NO-GO C summary, after the commit.

## 3. Phase C — code

**Package:** `@supabase/supabase-js` 2.120.1, pinned exactly.

**New files:**
- `src/lib/supabase.ts`
- `src/lib/api/{client,types,listings,index}.ts`
- `src/lib/safe-redirect.ts`
- `src/components/providers/session-provider.tsx`
- `src/components/auth/role-guard.tsx`
- tests for the client, the listings helpers and the redirect check

**Edited files:**
- the login page;
- the root layout;
- the three role layouts;
- the sidebar and topbar "Log out";
- the recipient "Available food" page.

**Local checks:**
- Type check passes; the build passes.
- 24/24 unit tests pass.
- Static checks:
  - no `console.*` in the new code;
  - only the three planned `NEXT_PUBLIC_*` variables;
  - no browser-storage writes of our own;
  - the access token is read only in `src/lib/supabase.ts`.

**Deviations, accepted at GO C:**
- With no Supabase settings, the app runs as the old demo with a visible "Demo mode" banner instead of blocking.
- Two extra small files: `src/lib/api/index.ts` and `src/lib/safe-redirect.ts`.
- On the live screen, the "Verified only" filter and the "Newest" sort were dropped, because the API has no such fields.

**GO C** (Project Lead). Code commit `f625fe5`.

**Integration with GitHub (after GO C):**
- The push was refused because GitHub `nasib` had a new merge `f14b863` ("Merge branch 'main' into nasib", made in the GitHub web interface under the Project Lead's account).
- That merge had dropped `import { computeImpactStats, formatEstimatedMeals } from "@/lib/impact"` from both dashboards, so GitHub `nasib` did not type-check or build.

Resolution, with no force-push:
- `0864080`: merge of GitHub `nasib`. Conflicts were the import line of the "Available food" page (both sides kept) and `package-lock.json` (regenerated).
- `dfe4bbf`: restores the dropped import.
- `97c9dcc`: the four Node-runner test files moved to Vitest, which `main` now uses for `npm test` and CI. Only the import lines changed.

**After integration:**
- `npm test`: 6 files, 39/39 tests pass.
- Type check and build pass.

## 4. Phase D — test identity and configuration

- Port 3000 was held by an old `next dev` from this project (started 03:35). The Project
  Lead stopped it.
- The Project Lead created `a7.recipient@example.com` in the dashboard, auto-confirmed.
  The guarded profile insert succeeded.

Check: `auth_users 16 | profiles 16 | A7 Test Recipient | recipient | active | confirmed=true`.

**Frontend settings (`.env.local`):** written by the Project Lead. Claude checked it, by name and format only:

| Line | Check |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | correct |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_` format; no secret-key format present |
| `NEXT_PUBLIC_API_ORIGIN` | `http://localhost:8000` |

The file is Git-ignored.

**`backend/.env`:** opened by mistake once, and "Y" pressed at nano's save prompt.
- Its last-saved time was unchanged (18:29).
- Both lines still matched their expected shapes.

**Servers:**
- The backend from A7 Phase D (started 18:29) was still running and was reused.
- The frontend ran on `http://localhost:3000`.

## 5. Phase E — end to end

**Owner-side reference** (SQL Editor, at the time of E4): 5 rows.

Titles:
- Chilled Dairy & Yoghurt
- Milk Powder Cartons
- Mixed Fruit Crates
- Organic Seasonal Produce
- Packaged Rice & Lentils

A7 Phase E saw 6 rows at 12:33. One listing's `safe_until` passed in between; no data was changed.

| # | Check | Who | Result |
|---|---|---|---|
| E1 | `/recipient/available-food` signed out | Claude, built-in browser | Redirected to `/login?next=%2Frecipient%2Favailable-food`; no demo banner (sign-in configured) |
| E2 | Wrong password for `a7.recipient@example.com` | Claude, deliberately wrong value | "Email or password is incorrect."; stayed on `/login` |
| E3 | Sign in as the recipient | Project Lead, own browser | Recipient dashboard, "A7 Test Recipient" — **pass** |
| E4 | "Available food" | Project Lead | "Live data" badge; 5 listings matching the reference; "Reserve · Coming soon" disabled — **pass** |
| E5 | `/donor/dashboard` as the recipient | Project Lead | Redirected to the recipient dashboard — **pass** |
| E6 | Log out, then reopen the live screen | Project Lead | Login page both times — **pass** |
| E7 | Sign in as the donor | Project Lead | Donor dashboard, "A7 Test Donor" — **pass** |
| E8 | Backend stopped, sign in as the donor | Project Lead | "The server could not be reached…" shown — **pass** |
| E9 | Fingerprint (SQL Editor) | Project Lead | `914 \| 9 \| 51 \| 0 \| 854 \| 0b062c8dea66a6da9eafdfd8f755a7ec`; default ACL rows 25; policies 12; `users` 16; `activity_logs` 6 — **pass** |

**GO E.**

## 6. Carried forward

- `GET /api/v1/listings/{id}` and the detail page; claims (`POST /claims`) with the A5 write path.
- Donor screens from live data.
- Registration and profile provisioning (D14-01); Google through Supabase Auth.
- Teammate access: a deployed test backend, or a decision on sharing the runtime credential.
- Existing `npm audit` high advisories in `postcss` and `sharp`, which are Next.js dependencies.
- Notify Sanin and Shajuti (D9). The GitHub web merge of `main` into `nasib` had broken the
  dashboards; it is repaired on `nasib` (`dfe4bbf`).
- Both test users are kept for later sessions; their passwords are in the Project Lead's
  Passwords app.
