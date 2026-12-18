# A7 Session 1 — Implementation Plan: Supabase JWT Identity and First Read Endpoints

**Project:** CSE327 Smart Food Waste Exchange Platform
**Environment:** backend code in this repository; runtime checks against the Supabase
**test** project `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`) only
**Prepared:** 18 December 2026
**Plan revision:** 1
**Status:** **PREPARED — NOT AUTHORIZED.** Nothing here may be executed, installed or
changed until the Project Lead explicitly authorizes it (§11).

> **Authorization notice (added 18 December 2026).** The Project Lead stated in chat:
> "Authorize A7 session 1". This plan, Revision 1, is therefore **AUTHORIZED** with D1–D12
> as recommended, as a scoped Phase 3 authorization covering exactly §11. The rest of the
> text is unchanged.

> **Completion notice (18 December 2026).** Phases A–E passed (GO A, GO B, GO E).
> Evidence: `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_A7_SESSION1.md`; record
> Revision 5.12, §9.7. Deviations:
> - the endpoints live in one `routes.py` instead of three files;
> - A2 was inferred from the successful sign-in rather than reported;
> - on the Project Lead's instruction, the pre-existing `backend/` was first committed to
>   Git as its own commit.

**Builds on, without replacing:**
- `docs/architecture/A6_A7_A5_MINIMUM_IMPLEMENTATION_PLAN.md` §4: REC-9 to REC-15, REC-19
  to REC-21 and the A7 work-package table;
- `docs/database/DATABASE_DESIGN_DECISIONS.md` §17 (A7-D1, A7-D2, A7-D3, D-2, D-3) and §26
  (AUTH-01);
- `docs/architecture/BACKEND_ARCHITECTURE.md` §3.2–§3.3 and §4.

**Depends on:** TEST-ENV-03 session 3, complete. `app_backend` exists with 7 grants and 12
fail-closed policies keyed on `app.user_id` and `app.org_id` (record Revision 5.11, §9.6).

> **Scope of an authorization.** Authorizing this plan would be a **scoped Phase 3
> authorization**:
> - backend code in this repository;
> - one package install into the local `.venv`;
> - one synthetic test user in the **test** project.
>
> It would not authorize:
> - frontend changes;
> - removing or changing the custom Google OAuth code;
> - any database schema, role, grant or policy change;
> - administrator access (DEC-1);
> - production.
>
> **Who does what.** Claude writes the code and runs the local tests. The Project Lead
> handles every step that involves a credential: the `.env` file, the test user's password
> and access tokens. Claude never reads `backend/.env` and never sees a password or token.

---

## 1. Goal and what "done" means

After this session, the FastAPI backend can:
1. **Verify a Supabase access token** (signature against the project's public keys, `iss`,
   `aud`, `exp`/`nbf`/`iat`, `sub` as a UUID), before any database work;
2. **open one explicit transaction per request** as `app_backend`, and set
   `app.user_id` from the verified `sub` with `set_config(…, true)`;
3. **optionally verify an organisation context.** It checks active membership first, then
   sets `app.org_id`;
4. **serve three read endpoints** whose results come from RLS, not from filtering in Python:
   - `GET /api/v1/me`: the caller's own profile;
   - `GET /api/v1/listings`: listings the caller may see;
   - `GET /api/v1/claims`: claims the caller may see.

**Done means:**
- the local unit tests pass;
- the local PostgreSQL integration tests pass, including the pool-isolation tests REC-20
  and REC-21;
- the existing 9 test files still pass;
- an end-to-end check succeeds on the test project: a real Supabase sign-in yields a token,
  and the backend, connected as `app_backend`, returns that user's own rows and nothing else.

**Still not done after this session:**
- The **frontend** still uses mock data and has no Supabase Auth. Switching it is a separate
  session. It is the step that lets the teammate see real data in the app.
- **Registration and profile provisioning** (D14-01): `POST /auth/register`.
- **Write endpoints.**
- **Administrator access** (DEC-1).
- **`impact_stats`** (A5).

## 2. Current state (read-only findings, 18 December 2026)

| Area | Finding |
|---|---|
| Runtime | Python 3.13.2 in the repository-root `.venv`: FastAPI 0.165.1, SQLAlchemy 2.1.9, psycopg 3.3.9, httpx. **PyJWT and cryptography are not installed.** |
| `app/database.py` | `get_db()` yields a bare session with no explicit transaction (REC-12). `tests/test_database.py` pins its behaviour, including the `RuntimeError` it raises when no URL is configured. `pool_pre_ping=True`; default pool. |
| `app/config.py` | Has `database_url` (SecretStr) and the custom Google OAuth fields. **No Supabase URL or JWT settings.** |
| `app/main.py` | Mounts only `/health` and the custom `/auth` router, which returns 503 without Google configuration. |
| `app/auth/` | The **unapproved** custom Google OAuth and HMAC session (AUTH-01 §26.2), with 5 test files. `dependencies.py` reads `users` without setting `app.user_id`. As `app_backend` it would see 0 rows, so it fails closed. |
| `app/models/` | SQLAlchemy models for the 14 tables |
| Frontend | No `supabase-js`. `src/lib/auth.ts` links to the custom OAuth. 19 files import `@/data/mock`. |
| Test project | `app_backend` exists and the session pooler accepts it (session 3). The JWT signing mode (U-7) is **unknown**. |

## 3. Design

### 3.1 New code, existing code left alone

Following the instruction not to replace existing implementations:
- **`get_db()` is unchanged.** It is pinned by `tests/test_database.py` and used by nothing
  in the new path.
- **`app/auth/` is unchanged and stays mounted.** Its removal needs separate authorization
  (AUTH-01 §26.2).
- **New package `app/identity/`:**
  - `supabase_jwt.py`: the verifier;
  - `context.py`: the request dependency;
  - `errors.py`: a uniform 401, 403 and 503.
- **New package `app/api/v1/`:** `router.py`, `me.py`, `listings.py`, `claims.py`.
- **Additive edits only, to three existing files:**
  - `config.py`: three new optional settings (§3.5);
  - `main.py`: one `include_router` line;
  - `pyproject.toml`: one dependency.

### 3.2 Token verification (REC-9 to REC-11, DEC-3)

**Library:** `PyJWT[crypto]` (DEC-3; recommended in `BACKEND_ARCHITECTURE.md` §3.2).
`jwt.PyJWKClient` fetches the project's public JWKS with the standard library, caches it
(lifespan 300 s), and refetches only when a token carries an unknown `kid`. That means no
network call per request.

**JWKS URL:** `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`.

**Checks (all required):**
- allowed algorithms are exactly `ES256` and `RS256`; `HS256` and `none` are rejected;
- `iss == <SUPABASE_URL>/auth/v1`;
- `aud == "authenticated"`;
- `exp`, `nbf` and `iat` are valid, with 30 s leeway;
- `sub` is present and parses as a `uuid.UUID` (REC-10);
- `role == "authenticated"`. An `anon` or `service_role` token is refused.

**Bearer token only.** The token comes only from an `Authorization: Bearer <token>` header;
there are no cookies, and the token never appears in a URL. Every failure returns the same
`401 Not authenticated` with `WWW-Authenticate: Bearer`, and no detail about which check
failed.

**No database work before verification succeeds** (REC-11). A test asserts this with a spy
session factory.

**If the project uses legacy `HS256`, stop** (Phase A). Asymmetric-only is the
recommendation (REC-9). The choice would be between switching the test project to
asymmetric signing keys, which is a dashboard change, and storing a JWT secret. That
choice is the Project Lead's.

### 3.3 The request dependency (REC-12 to REC-15, REC-19)

`get_request_context()` is one FastAPI dependency that does every step in a fixed order,
so the order is enforced in code rather than by convention (REC-15):

1. Verify the token, then derive `user_id` (a UUID). No database access yet.
2. `session = SessionLocal()`. If no database is configured, return **503**.
3. `with session.begin():`, an explicit transaction (REC-12).
4. `SELECT set_config('app.user_id', :uid, true)`, with the value as a **bound parameter**
   (REC-13). No f-strings, no `SET LOCAL` text.
5. Load the caller's `users` row. Policy P1 returns only their own row.
   - **No row** (signed up but not provisioned): **403** `Profile not provisioned`.
   - `account_status` is not `active`: **403**.
6. **Organisation context, if the optional header `X-Organisation-Id` is sent:**
   - the value is parsed as a UUID; otherwise **400**;
   - the header is used **only as a filter argument** in
     `SELECT … FROM organisation_members WHERE user_id = :uid AND organisation_id = :org AND status = 'active'`;
   - if no row matches, return **403**;
   - only if a row matches: `set_config('app.org_id', :org, true)`.
7. Yield a `RequestContext(session, user, org_id)` to the route.
8. On normal exit the transaction commits. On any exception it rolls back. `finally:
   session.close()` always runs (REC-19).

**Session-level `SET` is never used.** A static test fails the build if `SET ` or an f-string
reaches `text()` anywhere under `app/identity/` or `app/api/` (A7.7).

**Role checks.** A small `require_role(*roles)` dependency, default deny, returns **403** on
mismatch. In this slice all three endpoints accept `donor`, `recipient` and `admin`. The
admin sees only their own rows until DEC-1 is decided.

### 3.4 Endpoints (D1) and safe column projections (D8)

**All three endpoints:**
- are read-only;
- use the RLS-filtered session;
- return explicit Pydantic response models.

The route code never adds an ownership filter that RLS should enforce. That way the
end-to-end check really tests RLS.

| Endpoint | Returns | Columns (projection) |
|---|---|---|
| `GET /api/v1/me` | The caller's profile and active memberships | `users`: `id`, `full_name`, `role`, `account_status`. `memberships`: `organisation_id`, `member_role`, `status`. |
| `GET /api/v1/listings` | Rows visible under P5, P6 and P7 | `id`, `title`, `category`, `quantity_total`, `quantity_unit`, `available_quantity`, `allergens`, `safe_until`, `pickup_start`, `pickup_end`, `status`, `review_status`, `organisation_id`, `is_own`. **Not returned:** `pickup_address`, `pickup_location`, `pickup_instructions`, `transport_notes`, `donor_user_id`. |
| `GET /api/v1/claims` | Rows visible under P8, P9 and P10 | `id`, `listing_id`, `status`, `quantity_reserved`, `reserved_at`, `expires_at`, `collected_at`, `side` (`recipient`, `donor` or `organisation`). **Not returned:** `pickup_code_hash`, `pickup_code_attempts`, `admin_override_*`. |

These projections are the API-layer column control that session 3 recorded as a known
limitation.

### 3.5 Configuration (D6)

**New optional settings in `config.py`** (empty means unset, as for `database_url`):

| Setting | Example | Secret? |
|---|---|---|
| `SUPABASE_URL` | `https://mvmwdbmipymmevoidbyf.supabase.co` | No |
| `JWT_LEEWAY_SECONDS` | `30` | No |
| `JWKS_CACHE_SECONDS` | `300` | No |

If `SUPABASE_URL` is unset, every `/api/v1` endpoint returns **503** and `/health` still
works. This matches how the custom OAuth behaves without configuration.

**`DATABASE_URL` for the test run:**
- session pooler, port 5432, user `app_backend.mvmwdbmipymmevoidbyf`, `sslmode=require`;
- the Project Lead writes it into `backend/.env`;
- `.env` is Git-ignored, and Claude never opens it;
- the session pooler is the one session 3 verified. The transaction pooler on port 6543,
  with `prepare_threshold=None`, stays deferred (U-2).

**`backend/.env.example`** gains placeholder lines and comments only. It holds no values.

### 3.6 Tests

**A. PostgreSQL-free (run by Claude; always run):**

| Test file | Checks |
|---|---|
| `tests/test_identity_jwt.py` | The tests sign tokens with an ES256 key generated in memory and serve a fake JWKS. Accepted: a valid token. Each → 401: tampered signature, wrong key, `alg=none`, `HS256`, expired, `nbf` in the future, wrong `iss`, wrong `aud`, `role=anon`, `role=service_role`, missing `sub`, non-UUID `sub`. Also: unknown `kid` triggers one refetch; there is no fetch per request. |
| `tests/test_identity_context.py` | With a spy session factory: no session is opened when the token is invalid. The order is exactly verify → begin → `set_config(user_id)` → profile → membership → `set_config(org_id)`. Values are bound parameters. Rollback on exception; `close()` always. 503 without a database or `SUPABASE_URL`. |
| `tests/test_api_v1.py` | Routes run with dependency overrides. Response models contain none of the excluded columns. `require_role` denies by default. |
| `tests/test_identity_static.py` | No f-string or `%`-formatted SQL and no `SET ` inside `text()` under `app/identity/` or `app/api/` |

**B. Local PostgreSQL integration** (`tests/pg/`; marker `pg`; skipped unless
`TEST_DATABASE_URL` is set). Claude runs these against a throwaway local PostgreSQL
17.12 cluster in the session scratchpad, as in session 3:
- migrations 0001, with PostGIS types replaced by `text`, then 0002, `enable_rls`, the
  seed and the session 3 migration;
- a dummy `app_backend` password.

| Test | Checks |
|---|---|
| End to end through FastAPI's test client | Signed test tokens for the six session 3 identities. `/me`, `/listings` and `/claims` return exactly the row sets of the session 3 E1b reference. The spoofed `X-Organisation-Id` (I5) gets 403. The pending member (I4) gets 403 with its organisation header. |
| Sequential pool isolation (REC-20) | After commit, rollback and exception, a re-acquired connection shows `current_setting('app.user_id', true)` as empty. A **control case** with a session-level `SET` shows the leak, which proves the test can tell the difference. |
| Concurrent pool isolation (REC-20) | 12 threads on a pool of 3, with distinct identities. No thread sees another identity's rows. |

**C. Existing tests.** All 9 existing test files must still pass unchanged.

## 4. Decisions for the Project Lead

| # | Question | Recommendation | Why |
|---|---|---|---|
| D1 | **Endpoint scope** | `/me`, `/listings` and `/claims` only, all read-only | This is the smallest set that proves the whole identity chain against RLS. Writes and other screens follow. |
| D2 | **JWT library (DEC-3)** and install | `PyJWT[crypto]` (pulls in `cryptography`), installed into the local `.venv` with `pip install -e "./backend[dev]"` after adding it to `pyproject.toml` | This is the library the architecture names. `PyJWKClient` caches keys and needs no other HTTP library. |
| D3 | **Signing mode** | Asymmetric only (`ES256`/`RS256`). If Phase A shows legacy `HS256`, **stop** and decide then. | REC-9. No secret that can mint tokens is stored in the backend. |
| D4 | **`get_db()`** | Leave it unchanged; add the new dependency alongside it | It is pinned by tests and used by existing code. This follows "do not replace existing implementations". |
| D5 | **Custom Google OAuth** | Leave it untouched and mounted; record that it is superseded by AUTH-01 | Removing it needs separate authorization (§26.2). It is inert without Google configuration. |
| D6 | **Connection for the end-to-end check** | Session pooler, port 5432, as `app_backend`; the Project Lead writes `backend/.env` | It is already verified in session 3, and Claude never handles the password. |
| D7 | **Organisation context transport** | Optional `X-Organisation-Id` header; 403 if the caller is not an active member | Enforces A7-D2 by construction. RLS P7 and P10 check again independently. |
| D8 | **Column projection** | As in §3.4: no pickup address, no exact location, no pickup code hash | Closes session 3's column-exposure limitation at the API layer for these endpoints |
| D9 | **End-to-end test identity** | One new auto-confirmed Auth user created in the dashboard, with a reserved-domain email (for example `a7.donor@example.com`). A matching synthetic `public.users` row (`donor`, `active`) is inserted from the SQL Editor. The Project Lead keeps the password in Passwords. The user is **kept** for later sessions. | Seeded Auth users have no password, and their emails can't receive mail. A dashboard user is the only way to get a real token without the service-role key. |
| D10 | **Who obtains tokens** | The Project Lead, in the macOS Terminal app **outside Claude**, with `read -s` for the password and the project's publishable key | Tokens are bearer credentials. This follows the lesson from session 3. |
| D11 | **Frontend** | Out of scope. Plan a separate frontend session next (`@supabase/ssr`, sign-in, calling `/api/v1` and replacing mock imports screen by screen). | Keeps this session reviewable. The frontend session is what lets the teammate see real data. |
| D12 | **Commits** | Claude commits and pushes to `nasib` when the session passes, in short student-style messages | Standing instruction |

## 5. Preconditions

1. Session 3 results stand. If in doubt, the Project Lead re-runs session 3 E1a.
2. The address bar shows `mvmwdbmipymmevoidbyf` for every dashboard step.
3. The teammate makes no Supabase changes during Phases E–F.
4. Every credential step runs in the macOS Terminal app or the dashboard, never through
   this chat.

## 6. Phase A — read-only checks (Project Lead)

**A1 — signing mode (U-7).** Open this public URL in the browser:

```
https://mvmwdbmipymmevoidbyf.supabase.co/auth/v1/.well-known/jwks.json
```

Paste the JSON. It holds **public** keys only. Claude needs the `kty`, `alg`/`crv` and
`kid` values.
- **Expected:** at least one `EC` (`ES256`, `P-256`) or `RSA` key.
- An empty `keys` list means legacy `HS256`, which is a stop (D3).

**A2 — Auth settings (U-9).** In Dashboard → Authentication → Sign In / Providers, note:
- whether email sign-in is enabled;
- whether "Confirm email" is on;
- the access-token expiry, under JWT settings, for example 3600 s.

Recorded only.

**GO / NO-GO A** (Claude).

## 7. Phase B — code and local tests (Claude)

1. Add `"pyjwt[crypto]>=2.10,<3.0"` to `backend/pyproject.toml`, then run
   `.venv/bin/python -m pip install -e "./backend[dev]"`. Record the installed versions.
2. Write `app/identity/`, `app/api/v1/`, the additive edits to `config.py` and `main.py`,
   the placeholders in `.env.example` and a README section.
3. Write the test files in §3.6 A and B.
4. Run:
   - `ruff check backend`;
   - the whole test suite, without `pg`;
   - the `pg` tests against the throwaway local cluster. The cluster is stopped and deleted
     afterwards.
5. Show the Project Lead the diff summary, the test counts and the dependency versions.

**GO / NO-GO B** (Project Lead reviews).

## 8. Phase C — test identity in the test project (Project Lead, dashboard and SQL Editor)

1. Dashboard → Authentication → Users → **Add user → Create new user**:
   - email `a7.donor@example.com`;
   - a password generated in the Passwords app;
   - **Auto Confirm User** on.
2. Copy the new user's **UID**. It is not a secret.
3. SQL Editor: run the insert Claude provides with that UID filled in. It adds one
   `public.users` row (`full_name` 'A7 Test Donor', `role` 'donor', `account_status`
   'active'). It is one statement in a transaction, with a check that the `auth.users` row
   exists.
4. Read-only check: the profile exists, and `public.users` now has 15 rows.

## 9. Phase D — local backend configuration (Project Lead)

1. In `backend/.env`, set these values in your own editor:
   - `DATABASE_URL=postgresql://app_backend.mvmwdbmipymmevoidbyf:<password from Passwords>@<pooler host>:5432/postgres?sslmode=require`
   - `SUPABASE_URL=https://mvmwdbmipymmevoidbyf.supabase.co`
2. Start the backend in the macOS Terminal app:

   ```bash
   cd /Users/nasib/projects/CSE327 && source .venv/bin/activate && uvicorn app.main:app --app-dir backend --port 8000
   ```

## 10. Phase E — end-to-end checks (Project Lead runs; outputs carry no secrets)

In a **second** macOS Terminal window:

1. `read -s` the test user's password, then get an access token from
   `POST /auth/v1/token?grant_type=password` with the publishable key. Keep the token in a
   shell variable. **Never echo it, and never paste it.** Claude provides the exact commands
   at session time.
2. Run the checks below with `curl -s`, without `-v`, so the `Authorization` header is never
   printed, and paste only the response bodies and status codes.

| # | Request | Expected |
|---|---|---|
| E1 | `GET /api/v1/me` with no token | 401 |
| E2 | `GET /api/v1/me` with a malformed token | 401 |
| E3 | `GET /api/v1/me` with the real token | 200; the A7 Test Donor profile; `memberships: []` |
| E4 | `GET /api/v1/listings` | 200; exactly the listings in browse; the count and IDs match a reference query Claude provides for the SQL Editor; no excluded columns |
| E5 | `GET /api/v1/claims` | 200; `[]` |
| E6 | `GET /api/v1/listings` with `X-Organisation-Id` set to Green Harvest Kitchen | 403; the user is not a member |
| E7 | `GET /health` | 200 |

3. **Fingerprint.** As `postgres` in the SQL Editor, run the session 3 E3 query. Expect
   `914 … 0b062c8d…a7ec`, 25 default-ACL rows and 6 `activity_logs` rows. Nothing outside
   this session's test user has changed.
4. Stop the backend (Ctrl+C) and close both Terminal windows. The token expires on its own.

**GO / NO-GO E** (Claude).

**Stop conditions:**
- A1 shows `HS256`;
- any local test fails;
- E1–E6 differ from expectations;
- the backend log shows a database error other than the expected 403 paths;
- a token or password appears anywhere in chat or in a file. If that happens, rotate
  immediately.

**Rollback:**
- Code: `git revert` of this session's commits.
- Package: `pip uninstall pyjwt cryptography`.
- Test identity: delete the `public.users` row as `postgres`, then delete the Auth user in
  the dashboard. Only on the Project Lead's instruction.

## 11. Authorization required

The Project Lead states in chat that A7 session 1 is authorized as written (Revision 1),
with D1–D12 as recommended or as amended. This is a **scoped Phase 3 authorization**. It
covers:
- Phases A–E;
- the package install;
- the new and additive code, subject to GO / NO-GO B;
- the one synthetic test user in the test project;
- documentation, a baseline file and a short TEST-ENV-03 record note.

**Not covered:**
- the frontend;
- removing the custom OAuth code;
- database schema, role, grant or policy changes;
- administrator access;
- sharing the runtime credential with the teammate;
- production.

## 12. After this session (orientation only, not authorized)

1. **Frontend session.** Supabase Auth in Next.js (`@supabase/ssr`), sign-in and sign-out,
   sending the access token to `/api/v1`, and replacing mock imports on the donor and
   recipient screens that these endpoints cover.
2. **Teammate access.** A decision on sharing a runtime credential, or a deployed test
   backend, so the teammate can run against real data.
3. **Registration and provisioning** (D14-01): `POST /auth/register`.
4. **Write endpoints** with their grants and policies: create listing, claim, collection.
5. **DEC-1** administrator access, and **A5** `impact_stats`.
6. **A separate decision on removing the custom Google OAuth code** (AUTH-01 §26.2).
7. **A7 gate evidence.** This session supplies:
   - A7.1–A7.4 and A7.6–A7.8;
   - A7.5 in part: `require_role` only, with no `require_verified_recipient` yet;
   - A7.13 and A7.14 locally;
   - A7.15 on the test project.

   Session 3 already supplied A7.10 and A7.11 for its 12 policies. Still remaining: A7.9
   (DEC-1), A7.12 (the U17 override), the rest of A7.5 and the remaining tables' policies.
   A7 therefore stays OPEN.
