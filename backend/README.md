# Smart Food Waste Exchange Backend

This is the FastAPI backend for the CSE327 Smart Food Waste Exchange Platform. It provides application configuration, CORS support, a health-check endpoint, a PostgreSQL connectivity foundation, and a custom Google OAuth sign-in path.

The database foundation uses synchronous SQLAlchemy 2.x and psycopg 3. It does not create tables, run migrations, or connect automatically when the application starts. Live Supabase connectivity is unverified until a database URL is supplied through an approved secure local method. Row-level security, local JWT verification, and the business endpoints (donations, demands, matches, claims, notifications) are not implemented yet.

## What has and has not been run

Nothing in `app/auth/` has been run against Google, a database, or a browser. No Google Cloud project, OAuth client, consent screen, or redirect URI has been created. The modules are written to the published Google OAuth 2.0 and OpenID Connect specifications, and every network path is covered only by unit tests that stub the HTTP transport.

The test suite covers the sign-in path without a network, a database, or a browser:

```text
tests/test_auth_session.py    signed session token
tests/test_auth_state.py      signed OAuth state cookie
tests/test_auth_google.py     Google client, via httpx MockTransport
tests/test_auth_accounts.py   identity -> account resolution, via a stub session
tests/test_auth_router.py     the four HTTP endpoints, via TestClient
```

## Requirements

- macOS
- Python 3.13 or newer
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

## Database configuration

SQLAlchemy manages the PostgreSQL engine, connections, transactions, and future database sessions. Psycopg 3 is the PostgreSQL driver used by SQLAlchemy. The implementation is synchronous to keep the code straightforward for this project.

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

`scripts/db_setup.sh` applies `supabase/migrations/*.sql` in filename order and then `supabase/seed/*.sql`, recording each file in a `public.schema_migrations` ledger so re-running is safe. It reads `DATABASE_URL` from `backend/.env` and passes the password to `psql` through the environment rather than the command line.

```bash
scripts/db_setup.sh --status              # what is applied and what is pending
scripts/db_setup.sh --dry-run             # print the plan, touch nothing
scripts/db_setup.sh --migrate             # apply pending migrations
scripts/db_setup.sh --seed --yes          # apply the mock-data seed
scripts/db_setup.sh --migrate --seed      # both, in that order
```

It refuses to seed while migrations are pending, refuses to seed when `APP_ENV=production`, aborts on a checksum mismatch against a file it has already applied, and never drops, truncates, or resets anything. It does not create roles, grants, or row-level security policies, and it does not change any Supabase project setting.

## Supabase Auth API (`/api/v1`)

This is the approved identity path (AUTH-01). It sits alongside the older
custom Google sign-in below, which was never approved and is left untouched.

Endpoints, all read-only:

| Endpoint | Returns |
|---|---|
| `GET /api/v1/me` | The caller's profile and own memberships |
| `GET /api/v1/listings` | Listings the caller may see |
| `GET /api/v1/claims` | Claims the caller may see |

Send the Supabase access token as `Authorization: Bearer <token>`. You can also
send `X-Organisation-Id: <uuid>` to act within an organisation; you get 403
unless you are an active member.

How a request works (`app/identity/`):
1. The token is verified locally against the project's public JWKS: ES256 or
   RS256 only, plus `iss`, `aud = authenticated`, time claims with 30 s leeway,
   `sub` as a UUID and `role = authenticated`. Nothing touches the database
   before this succeeds.
2. One explicit transaction is opened as `app_backend`.
3. `set_config('app.user_id', <sub>, true)` sets the caller, using a bound
   parameter and transaction-local scope.
4. The caller's own profile is loaded. A missing profile gets 403, and so does
   an account that isn't active.
5. If `X-Organisation-Id` was sent, active membership is checked first, then
   `app.org_id` is set.

Row-level security decides which rows come back; the routes add no ownership
filters of their own. Pickup addresses, exact locations and pickup codes are
never returned.

Configuration: `SUPABASE_URL`, plus `DATABASE_URL` using `app_backend`. See
`.env.example`.

PostgreSQL integration tests (`tests/pg/`) are skipped unless both
`TEST_DATABASE_URL` (as `app_backend`) and `TEST_OWNER_DATABASE_URL` (as the
owner) point at a **throwaway** database built from the repository
migrations and seed.

## Google sign-in

The sign-in path is a custom OAuth 2.0 authorization-code client with PKCE, not Supabase Auth.

| Endpoint | Purpose |
| --- | --- |
| `GET /auth/google/start` | Redirect the browser to Google's consent page |
| `GET /auth/google/callback` | Google returns here with `?code&state` |
| `GET /auth/me` | The signed-in user, or 401 |
| `POST /auth/logout` | Clear the session cookie |

All four return 503 until `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `SESSION_SECRET` are all present, so mounting the router does not enable sign-in.

### Configure Google Cloud

None of these steps has been performed. They are the prerequisites for the first real sign-in.

1. In the Google Cloud Console, open **APIs & Services → OAuth consent screen** and create a consent screen. While the app is in *Testing*, only addresses added under **Test users** can sign in.
2. Open **APIs & Services → Credentials**, create an **OAuth client ID** of type *Web application*, and copy the client id and secret into `backend/.env`.
3. Add `http://localhost:8000/auth/google/callback` under **Authorised redirect URIs**. It must match `GOOGLE_REDIRECT_URI` character for character, including scheme, port, and path, or Google rejects the callback.
4. Generate a session secret locally and put it in `backend/.env`:

   ```bash
   python3 -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

   It must be at least 32 bytes; a shorter value is refused rather than used. Rotating it signs every existing session out at once.

### How a sign-in proceeds

`/auth/google/start` generates a fresh CSPRNG `state` and PKCE verifier, signs both into a short-lived HttpOnly cookie, and redirects to Google. The callback verifies the state cookie, compares `state` in constant time, exchanges the code with the verifier, verifies the ID token, resolves the Google address to a platform account, stamps the sign-in, and redirects to the frontend with a session cookie. Every path clears the state cookie, so an abandoned attempt cannot leave a usable credential behind.

The callback is a top-level browser navigation, so it cannot return a JSON error the user would see. It always redirects to the frontend with one of two coarse slugs:

- `no_account` — no platform account uses that Google address.
- `sign_in_failed` — everything else, deliberately collapsed into one message so the endpoint cannot be used to probe which check failed.

### Deliberate limitations

These are choices, not oversights. Each is documented in the module that owns it.

- **Sign-in never creates an account.** It either finds an existing one or fails. UC-02 requires administrator approval before a recipient can act, the approved `account_status` enum has no `pending` value to represent "awaiting approval", and `users.role` defaults to `recipient` — so auto-provisioning would have to grant an unapproved account. Changing this is a project-lead decision with schema consequences.
- **The session token carries no role, status, or email.** It holds only a version, the user id, and two timestamps. A role inside a bearer token cannot be revoked, so `get_current_user` re-reads the `users` row on every request and an administrator's suspension takes effect immediately.
- **The session is an absolute expiry, not an inactivity timeout.** BR-SRS-03 specifies inactivity, which needs either a server-side `sessions` table or a write on every authenticated read. This is a 7-day absolute expiry instead.
- **Logout clears the cookie but revokes nothing server-side.** There is no session table, so a copied token keeps working until its own expiry. Real revocation is a schema change.
- **ID-token verification uses Google's `tokeninfo` endpoint** rather than local RS256 verification. See the next section.

### Required installs

Nothing. The current implementation uses `httpx`, which is already installed, and stdlib HMAC for signing.

One optional upgrade would remove a network dependency. `app/auth/google.py` verifies the ID token by asking Google's `tokeninfo` endpoint, because neither `PyJWT` nor `cryptography` is installed and no installs were authorised. That is Google's own documented verification service, so it is correct under a no-install constraint, but it is a network round trip on every sign-in and it gives no local signature checking. To verify RS256 signatures locally against Google's published JWKS instead:

```bash
python -m pip install "PyJWT[crypto]"
```

That is an upgrade, not a fix. Do not install it without deciding to also rewrite `verify_id_token`, which currently delegates signature checking to Google by design.

### The frontend

`src/app/(auth)/login/page.tsx` links to `/auth/google/start` and renders the `?error=` slug the callback redirects with. There is no `src/app/api` directory and no Next.js rewrite, so the browser reaches the backend directly and the backend's own origin has to be named in the frontend environment:

```text
NEXT_PUBLIC_API_ORIGIN=http://localhost:8000
```

It falls back to `http://localhost:8000` when unset. Because the session cookie is set by the backend's origin, deploying the frontend and the backend on different hosts means the cookie is third-party in the browser's view; a same-origin deployment or a reverse proxy would be needed for a production cookie that `SameSite=Lax` will reliably send.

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

## Run tests

```bash
python -m pytest backend/tests
```

The tests use safe local values and an in-memory SQLite database for the reusable `SELECT 1` connectivity check. They do not need Supabase, credentials, PostgreSQL, Google, or any external service. SQLite is used only for local tests, not as the production database.

## Check live database connectivity later

After `backend/.env` has been configured securely, run this command manually from the repository root with the virtual environment activated:

```bash
python -c "from app.database import check_database_connection; print(check_database_connection())"
```

It prints only `True` or `False`. It runs `SELECT 1`, does not modify data or schema, and is not run automatically at startup. A `False` result means that configuration is missing or the connection check failed. Live Supabase connectivity has not been verified by the local automated tests.

## Run Ruff

```bash
python -m ruff check backend
```

## Deactivate the virtual environment

```bash
deactivate
```
