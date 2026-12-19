# Smart Food Waste Exchange Backend

This is the FastAPI backend for the CSE327 Smart Food Waste Exchange Platform. It provides application configuration, CORS support, a health-check endpoint, a PostgreSQL connectivity layer, the **Supabase Auth** identity path used by the current frontend, and an older custom Google OAuth path that is still mounted but is **not** the frontend's sign-in route.

The database foundation uses synchronous SQLAlchemy 2.x and psycopg 3. It does not create tables or run migrations automatically when the application starts; the schema is applied separately (see *Applying the schema and the seed data* below). Row-level security is enabled on all 14 public tables, and the write paths run through `SECURITY DEFINER` functions in the `app_private` schema so that allocations are atomic.

Two routers are mounted in `app/main.py`:

| Router | Prefix | Endpoints | Credential | Used by the current frontend |
|---|---|---|---|---|
| `app.api.v1.routes` | `/api/v1` | 15 | `Authorization: Bearer <Supabase access token>` | **Yes** |
| `app.auth.router` | `/auth` | 4 | `sfe_session` HttpOnly cookie | No |

## Authentication architecture

There are two independent authentication paths in this backend. They are separate routers with separate credentials, separate failure semantics, and separate `/me` endpoints. The current frontend uses only the first one.

### The current path: Supabase Auth with PKCE (AUTH-01)

The frontend signs in through **Supabase Auth**, using OAuth 2.0 with PKCE for Google. The backend's role is to *verify* the resulting Supabase access token; it never initiates the OAuth flow and never sees a Google client secret.

How the sign-in proceeds:

1. `src/app/(auth)/login/page.tsx` calls `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } })`, where `redirectTo` is the absolute URL of `/auth/callback` on the current origin.
2. The browser client (`src/lib/supabase.ts`) is created with `flowType: "pkce"` and `detectSessionInUrl: false`, so the callback page performs the code exchange explicitly.
3. `src/app/auth/callback/page.tsx` calls `supabase.auth.exchangeCodeForSession(code)` and then routes to `/complete-profile`.
4. `src/components/providers/session-provider.tsx` asks the backend who the person is by calling `GET /api/v1/me` with the access token. **The role is never taken from the browser** — it comes from the `public.users` row.
5. A first-time Google user has no `public.users` row. The backend answers HTTP 403 with the detail `"Profile not provisioned"`, the frontend maps that to its `needs-profile` state, and `/complete-profile` lets the person choose donor or recipient once. `POST /api/v1/profile` performs that provisioning.
6. An existing user is answered by `GET /api/v1/me` directly and lands on their own dashboard.

Email-and-password sign-in uses the same Supabase project and the same bearer-token path.

Two settings in the Supabase dashboard must both be configured for Google sign-in to work; neither alone is sufficient:

- the **Google provider** must be enabled on the Supabase project (Authentication → Providers → Google), and
- the **redirect URL allowlist** (Authentication → URL Configuration) must contain the callback URL, for example `https://cse-327-seven.vercel.app/auth/callback` for the deployed site, or `http://localhost:3000/auth/callback` for local development.

**Sign-in with a real Google account has not been exercised end to end.** No end-to-end or browser test suite exists in this repository, so this path is documented from the code and the Supabase configuration, not from a confirmed live run.

### Bearer JWT verification on `/api/v1`

`app/identity/supabase_jwt.py` verifies the access token locally against the project's public JWKS, fetched from `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`.

- **Asymmetric algorithms only.** `ES256` and `RS256` are accepted. `none` and `HS256` are rejected on the unverified header, before any key lookup, so they never reach signature verification.
- **Required claims.** `exp`, `iat`, `iss`, `aud`, `sub` must be present; `aud` must be `authenticated`; `iss` must be `<SUPABASE_URL>/auth/v1`; time claims are checked with 30 seconds of leeway.
- **`sub` must be a canonical UUID.** Braces, URNs and missing hyphens are rejected.
- **The Supabase `role` claim must be `authenticated`.** `anon` and `service_role` tokens are refused. This is the Supabase role, not the application role.
- **No signing secret is stored in the backend**, so the backend cannot mint a token. It can only verify one.
- The key set is cached (`jwks_cache_seconds`, default 300) and refetched only when a token names a key id that has not been seen, so there is no network round trip per request.

Verification is **pure token checking and touches no database** (`get_verified_token` in `app/identity/context.py`). If `SUPABASE_URL` is not configured, the verifier is absent and every `/api/v1` endpoint answers 503 rather than 401 — the server is not configured, as opposed to the caller being unauthorised.

### The identity and RLS chain

`get_request_context` performs the rest, in this fixed order, inside one transaction:

1. The token is verified (above). Nothing touches the database before this succeeds.
2. One explicit transaction is opened as `app_backend`.
3. `set_config('app.user_id', <sub>, true)` sets the caller, using a bound parameter and transaction-local scope. It reverts at transaction end, so a pooled connection never carries one request's identity into the next.
4. The caller's own profile is loaded from `public.users`. A missing profile gets 403 `"Profile not provisioned"`; an account that is not `active` gets 403 `"Account is not active"`.
5. If `X-Organisation-Id` was sent, active membership is checked first, and only then is `app.org_id` set. A header that is not a canonical UUID is a 400.

Row-level security decides which rows come back; the read routes add no ownership filters of their own. Pickup addresses, exact locations and pickup codes are never returned by the list endpoints. The role always comes from the `public.users` row, never from the token, so suspending an account takes effect on the next request.

The access token travels only in the `Authorization` header. The frontend client sends `credentials: "omit"` — there are no cookies in this path.

### The two `/me` endpoints

Both routers are mounted, so both `/me` endpoints exist. They are independent and are not interchangeable.

| | `GET /api/v1/me` | `GET /auth/me` |
|---|---|---|
| Router | `app.api.v1.routes` | `app.auth.router` |
| Credential | `Authorization: Bearer <Supabase access token>` | `sfe_session` HttpOnly cookie |
| Dependency | `app/identity/context.py` → `get_verified_token` → `require_role` | `app/auth/dependencies.py` → `get_current_user` |
| Role source | `public.users`, re-read per request | `users`, re-read per request |
| Error when the caller is not provisioned | 403 `"Profile not provisioned"` | 401 `"Not authenticated"` |
| Used by the current frontend | **Yes** — `session-provider.tsx` calls it | No |

`GET /auth/me` belongs to the legacy path described below. It is still reachable, but the frontend does not call it.

### The `/api/v1` endpoints

There are 15. Every one applies a default-deny role guard: `require_role` returns 403 unless the caller's application role is listed.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| GET | `/api/v1/me` | any signed-in role | The caller's profile and own memberships |
| POST | `/api/v1/profile` | verified token | First Google sign-in: the caller picks donor or recipient once |
| GET | `/api/v1/listings` | any signed-in role | Listings the caller may see |
| GET | `/api/v1/listings/{listing_id}` | any signed-in role | One listing |
| POST | `/api/v1/listings` | donor | Submit food for review |
| GET | `/api/v1/claims` | any signed-in role | Claims the caller may see |
| POST | `/api/v1/claims` | recipient | Reserve food |
| POST | `/api/v1/claims/{claim_id}/confirm` | recipient | Confirm a reservation |
| POST | `/api/v1/claims/{claim_id}/cancel` | recipient | Cancel a reservation |
| GET | `/api/v1/claims/{claim_id}/pickup` | recipient | Pickup details after confirmation |
| POST | `/api/v1/claims/{claim_id}/pickup-code` | recipient | Issue the pickup code |
| POST | `/api/v1/claims/{claim_id}/complete` | donor | Complete the collection with the pickup code |
| GET | `/api/v1/admin/listings/pending` | admin | The food-review queue |
| POST | `/api/v1/admin/listings/{listing_id}/approve` | admin | Approve a listing |
| POST | `/api/v1/admin/listings/{listing_id}/reject` | admin | Reject a listing |

The guard names in the table are the four role guards defined in `app/api/v1/routes.py`: `any_signed_in_role` (donor, recipient or admin), `recipient_only`, `donor_only` and `admin_only`. `POST /api/v1/profile` uses `get_verified_token` directly, because it runs *before* a profile exists and therefore before a role can be read.

Write paths go through the 13 `app_private` functions (`create_claim`, `confirm_claim`, `cancel_claim`, `expire_stale_claims`, `has_active_claim`, `submit_listing`, `pending_listings`, `approve_listing`, `reject_listing`, `claim_pickup_details`, `issue_pickup_code`, `complete_claim`, `create_own_profile`), which are `SECURITY DEFINER` and re-check the rules inside the database. Abandoned holds are released at the start of every listing and claim request.

You can also send `X-Organisation-Id: <uuid>` to act within an organisation; you get 403 unless you are an active member.

### Configuration for this path

`SUPABASE_URL` (the project URL, used to fetch the signing keys) plus `DATABASE_URL` using the `app_backend` role, and `PICKUP_CODE_SECRET` for the pickup-code endpoints. See `.env.example`.

PostgreSQL integration tests (`tests/pg/`) are skipped unless both `TEST_DATABASE_URL` (as `app_backend`) and `TEST_OWNER_DATABASE_URL` (as the owner) point at a **throwaway** database built from the repository migrations and seed.

## The legacy custom Google OAuth path (`/auth`)

**This is the legacy path. It is not the current frontend sign-in route.** The current frontend signs in through Supabase Auth, as described above.

The router is **still mounted** in `app/main.py` and its endpoints are **still reachable** at `/auth`. It has not been removed and it has not been disabled. It is left in place untouched, and it is documented here for completeness.

It is a custom OAuth 2.0 authorization-code client with PKCE, using a cookie session of its own:

| Endpoint | Purpose |
| --- | --- |
| `GET /auth/google/start` | Redirect the browser to Google's consent page |
| `GET /auth/google/callback` | Google returns here with `?code&state` |
| `GET /auth/me` | The signed-in user, or 401 |
| `POST /auth/logout` | Clear the session cookie |

All four return 503 until `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `SESSION_SECRET` are all present, so mounting the router does not enable sign-in. The application still starts and `/health` still works without them.

**Nothing in `app/auth/` has been run against Google, a database, or a browser.** No Google Cloud project, OAuth client, consent screen, or redirect URI has been created. The modules are written to the published Google OAuth 2.0 and OpenID Connect specifications, and every network path is covered only by unit tests that stub the HTTP transport.

The unit tests for it cover the sign-in path without a network, a database, or a browser:

```text
tests/test_auth_session.py    signed session token
tests/test_auth_state.py      signed OAuth state cookie
tests/test_auth_google.py     Google client, via httpx MockTransport
tests/test_auth_accounts.py   identity -> account resolution, via a stub session
tests/test_auth_router.py     the four HTTP endpoints, via TestClient
```

### Configure Google Cloud (legacy path only)

None of these steps has been performed. They are the prerequisites for the first real sign-in through this path.

1. In the Google Cloud Console, open **APIs & Services → OAuth consent screen** and create a consent screen. While the app is in *Testing*, only addresses added under **Test users** can sign in.
2. Open **APIs & Services → Credentials**, create an **OAuth client ID** of type *Web application*, and copy the client id and secret into `backend/.env`.
3. Add `http://localhost:8000/auth/google/callback` under **Authorised redirect URIs**. It must match `GOOGLE_REDIRECT_URI` character for character, including scheme, port, and path, or Google rejects the callback.
4. Generate a session secret locally and put it in `backend/.env`:

   ```bash
   python3 -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

   It must be at least 32 bytes; a shorter value is refused rather than used. Rotating it signs every existing session out at once.

### How a sign-in proceeds on this path

`/auth/google/start` generates a fresh CSPRNG `state` and PKCE verifier, signs both into a short-lived HttpOnly cookie, and redirects to Google. The callback verifies the state cookie, compares `state` in constant time, exchanges the code with the verifier, verifies the ID token, resolves the Google address to a platform account, stamps the sign-in, and redirects to the frontend with a session cookie. Every path clears the state cookie, so an abandoned attempt cannot leave a usable credential behind.

The callback is a top-level browser navigation, so it cannot return a JSON error the user would see. It always redirects to the frontend with one of two coarse slugs:

- `no_account` — no platform account uses that Google address.
- `sign_in_failed` — everything else, deliberately collapsed into one message so the endpoint cannot be used to probe which check failed.

These slugs are read by `authErrorMessage` in `src/lib/auth.ts`, which the login page still imports. The rest of that module — `googleSignInUrl()` and `logoutUrl()`, which build `/auth/google/start` and `/auth/logout` links — is **not** used by any page.

### Deliberate limitations of this path

These are choices, not oversights. Each is documented in the module that owns it.

- **Sign-in never creates an account.** It either finds an existing one or fails. UC-02 requires administrator approval before a recipient can act, the approved `account_status` enum has no `pending` value to represent "awaiting approval", and `users.role` defaults to `recipient` — so auto-provisioning would have to grant an unapproved account. Changing this is a project-lead decision with schema consequences. (The Supabase path above does provision new Google users, but only donor or recipient, through `POST /api/v1/profile`.)
- **The session token carries no role, status, or email.** It holds only a version, the user id, and two timestamps. A role inside a bearer token cannot be revoked, so `get_current_user` re-reads the `users` row on every request and an administrator's suspension takes effect immediately.
- **The session is an absolute expiry, not an inactivity timeout.** BR-SRS-03 specifies inactivity, which needs either a server-side `sessions` table or a write on every authenticated read. This is a 7-day absolute expiry instead.
- **Logout clears the cookie but revokes nothing server-side.** There is no session table, so a copied token keeps working until its own expiry. Real revocation is a schema change.
- **ID-token verification uses Google's `tokeninfo` endpoint** rather than local RS256 verification. This is by design in `app/auth/google.py`: it is Google's own documented verification service, but it is a network round trip on every sign-in and it gives no local signature checking.

### The frontend and this path

There is no `src/app/api` directory and no Next.js rewrite, so the browser reaches the backend directly and the backend's own origin has to be named in the frontend environment:

```text
NEXT_PUBLIC_API_ORIGIN=http://localhost:8000
```

It falls back to `http://localhost:8000` when unset. Because the session cookie is set by the backend's origin, deploying the frontend and the backend on different hosts means the cookie is third-party in the browser's view; a same-origin deployment or a reverse proxy would be needed for a production cookie that `SameSite=Lax` will reliably send.

The current frontend does not sign in through this path, so this cookie concern does not apply to the Supabase flow, which uses the bearer token only.

## Requirements

- Python 3.13 or newer (per `backend/pyproject.toml`)
- npm and Node.js 22.x, for the frontend
- The project virtual environment at the repository root: `.venv/`

The commands below start from the repository root.

## Set up the virtual environment

Create the environment only if it does not already exist:

```bash
python3 -m venv .venv
```

Activate it:

```bash
source .venv/bin/activate
```

Install the backend and its development dependencies:

```bash
python -m pip install --upgrade pip
python -m pip install -e "./backend[dev]"
```

Configuration defaults are safe for local development. `backend/.env.example` lists the supported variables without any secrets. The application always looks for local overrides in `backend/.env`, regardless of the directory used to start it.

### The environment variables

Names only; never commit values.

| Variable | Required for | Purpose |
|---|---|---|
| `APP_ENV` | both | `development` or `production`. Controls whether cookies are marked `secure`. |
| `FRONTEND_ORIGIN` | both | Allowed frontend origins for CORS. Several may be separated by commas; the first is the main one. `"*"` is not accepted. |
| `DATABASE_URL` | both | PostgreSQL connection string. Must use the runtime role `app_backend` (non-owner, `NOBYPASSRLS`) — never `postgres`, never a service-role credential. |
| `SUPABASE_URL` | Supabase path | Supabase project URL, used to fetch the JWT signing keys. Without it every `/api/v1` endpoint answers 503; `/health` still works. |
| `PICKUP_CODE_SECRET` | Supabase path | At least 32 characters. Keys the pickup-code hashes. Without it the pickup-code endpoints answer 503. |
| `JWT_LEEWAY_SECONDS` | optional | Default `30`. |
| `JWKS_CACHE_SECONDS` | optional | Default `300`. |
| `GOOGLE_CLIENT_ID` | legacy path only | OAuth 2.0 client id for the custom Google path. Not used by the current frontend. |
| `GOOGLE_CLIENT_SECRET` | legacy path only | OAuth 2.0 client secret. Not used by the current frontend. |
| `SESSION_SECRET` | legacy path only | At least 32 bytes; signs the session token and the OAuth state cookie with HMAC-SHA256. Not used by the current frontend. |
| `GOOGLE_REDIRECT_URI` | legacy path only | Must match an authorised redirect URI on the OAuth client, character for character. |
| `SESSION_TTL_SECONDS` | legacy path only | Default `604800` (7 days, absolute). |

`pyjwt[crypto]` is a declared dependency in `backend/pyproject.toml`, so `PyJWT` is installed by the standard install above. It is used by the Supabase path (`app/identity/supabase_jwt.py`). The legacy path does not use it — `app/auth/google.py` deliberately delegates signature checking to Google's `tokeninfo` endpoint.

## Database configuration

SQLAlchemy manages the PostgreSQL engine, connections, transactions, and database sessions. Psycopg 3 is the PostgreSQL driver used by SQLAlchemy. The implementation is synchronous to keep the code straightforward for this project.

The required database setting is:

```text
DATABASE_URL
```

Do not put the database URL in source code, documentation, chat, or frontend environment variables. To prepare a local configuration file later, copy the template and restrict its permissions:

```bash
cp backend/.env.example backend/.env
chmod 600 backend/.env
```

Then set `DATABASE_URL` in `backend/.env` using the approved secure local method. `backend/.env` is ignored by Git. The application also works without this setting; only database operations remain unavailable.

Standard `postgresql://` URLs are normalized so SQLAlchemy selects the psycopg 3 driver. Creating the engine does not open a connection. The existing health endpoint does not require database configuration.

### Applying the schema and the seed data

**There is no automated migration or setup script in this repository.** The schema is applied manually, in filename order, through the **Supabase SQL Editor**. Do not look for a `scripts/db_setup.sh`; it is not present.

There are eight migrations, applied in this order:

```text
supabase/migrations/20261217000001_initial_schema.sql
supabase/migrations/20261217000002_triggers_and_views.sql
supabase/migrations/20261218000001_enable_rls.sql
supabase/migrations/20261218000002_app_backend_runtime_access.sql
supabase/migrations/20261218000003_claim_write_path.sql
supabase/migrations/20261219000001_listing_write_path.sql
supabase/migrations/20261219000002_collection_write_path.sql
supabase/migrations/20261219000003_profile_provisioning.sql
```

To apply them, open the project's SQL Editor and run each file's contents in the order above. Apply one file at a time and check that each completes without error before starting the next; the later files depend on the objects the earlier ones create. Read-only checks before and after are the safest way to confirm the state.

The seed is a single file:

```text
supabase/seed/20261217000003_mock_seed.sql
```

It inserts mock users, organisations, listings and claims. Apply it **after** the migrations, and only in a development or test environment — it is sample data, not production content.

#### The A-1 repair

The seed still contains stale active claims and three counter mismatches, where a listing's `reserved_quantity` does not equal the sum of its active claims' `quantity_reserved`. This is recorded as amendment A-1 in the project's handoff. A fresh environment needs the repair applied, or the seed corrected.

The repair recomputes each listing's `reserved_quantity` from its claims and logs the change:

```sql
WITH truth AS (
  SELECT l.id, l.reserved_quantity AS old_value,
         COALESCE((SELECT sum(c.quantity_reserved) FROM public.claims c
                    WHERE c.listing_id = l.id
                      AND c.status IN ('provisional','reserved','on_the_way','awaiting_confirmation')), 0) AS new_value
    FROM public.listings l
), changed AS (
  UPDATE public.listings l SET reserved_quantity = t.new_value
    FROM truth t WHERE l.id = t.id AND t.old_value <> t.new_value
  RETURNING l.id, t.old_value, t.new_value
)
INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
SELECT NULL, NULL, 'listing_counter_reconciled', 'listing', id,
       jsonb_build_object('field','reserved_quantity','old',old_value,'new',new_value,
                          'reason','claims session 1 amendment A-1')
  FROM changed;
```

Run it after the seed and before using the environment for testing, so that reservation tests do not trip over the mismatches.

The migrations also do not create roles, grants, or row-level security policies beyond what each file contains, and they do not change any Supabase project setting. The `app_backend` runtime role and its grants come from `20261218000002_app_backend_runtime_access.sql`.

## Run the development server

With the virtual environment activated:

```bash
python -m uvicorn app.main:app --app-dir backend --reload
```

Open the health endpoint in a browser:

```text
http://localhost:8000/health
```

You can also check it from another terminal:

```bash
curl http://localhost:8000/health
```

The expected response is:

```json
{"status":"ok"}
```

`/health` answers without a database and without any authentication configuration.

## Run tests

```bash
python -m pytest backend/tests
```

The suite covers the identity layer, the `/api/v1` endpoints, the claims, listings and collection write paths, the legacy `/auth` path, and the database connectivity check.

Most tests use safe local values and an in-memory SQLite database for the reusable `SELECT 1` connectivity check. They do not need Supabase, credentials, PostgreSQL, Google, or any external service. SQLite is used only for local tests, not as the production database.

The `tests/pg/` directory holds the PostgreSQL integration tests. Those are **skipped** unless both of these are set, pointing at a throwaway database built from the repository migrations and seed:

```text
TEST_DATABASE_URL        as the app_backend role
TEST_OWNER_DATABASE_URL  as the owner
```

**No backend test result is asserted here.** The suite was not executed while this file was being corrected — pytest was not installed in that environment — so any pass count recorded elsewhere in the project belongs to the team that ran it, not to a verified run.

## Check live database connectivity later

After `backend/.env` has been configured securely, run this command manually from the repository root with the virtual environment activated:

```bash
python -c "from app.database import check_database_connection; print(check_database_connection())"
```

It prints only `True` or `False`. It runs `SELECT 1`, does not modify data or schema, and is not run automatically at startup. A `False` result means that configuration is missing or the connection check failed.

## Run Ruff

```bash
python -m ruff check backend
```

## Deactivate the virtual environment

```bash
deactivate
```
