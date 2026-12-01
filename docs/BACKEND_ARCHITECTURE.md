# Backend Architecture — Smart Food Waste Exchange Platform

**Phase:** 01 — Proposed architecture (design only, nothing implemented)
**Companion documents:** `BACKEND_AUDIT.md`, `API_IMPLEMENTATION_PLAN.md`, `BACKEND_PHASE_ROADMAP.md`
**Date:** 1 December 2026

> This document proposes how the existing Next.js frontend, a new FastAPI backend, Supabase
> PostgreSQL, Supabase Auth, Supabase Storage, and future AI services will communicate.
> It does **not** create any files, tables, or packages.
>
> Every database statement here is **contingent on the approved ERD**, which was not available
> during this audit. Entity names follow SRS v1.0 §4.5 and are marked accordingly.

---

## 1. Architecture at a glance

```mermaid
flowchart LR
    subgraph Browser["Browser (Next.js 15 / React 19)"]
        UI["Pages + components"]
        SDK["supabase-js<br/>(auth session only)"]
    end

    subgraph Vercel["Vercel"]
        NEXT["Next.js app<br/>(static + client UI)"]
    end

    subgraph Render["Render / Railway"]
        API["FastAPI /api/v1<br/>(stateless)"]
        WORKER["Worker<br/>scheduler + AI jobs"]
    end

    subgraph Supabase["Supabase project"]
        AUTH["Supabase Auth<br/>(auth.users, JWT)"]
        PG["PostgreSQL<br/>(public schema)"]
        STORAGE["Storage<br/>food-photos / verification-docs"]
        CRON["pg_cron / scheduled job"]
    end

    subgraph External["External services"]
        LLM["Vision / LLM API<br/>(Gemini or OpenAI)"]
        MAPS["Routing provider<br/>(Google / OSM)"]
        MAIL["Transactional email"]
    end

    UI --> NEXT
    UI -->|"login / signup / refresh"| SDK
    SDK <-->|"HTTPS"| AUTH
    UI -->|"HTTPS + Bearer JWT"| API
    API -->|"verify JWT (JWKS)"| AUTH
    API -->|"SQLAlchemy + psycopg<br/>(pooled connection)"| PG
    API -->|"signed upload URL / object ops"| STORAGE
    API -->|"timeout 15s, fallback"| LLM
    API -->|"route, ETA"| MAPS
    WORKER --> PG
    WORKER --> LLM
    WORKER --> MAIL
    CRON -->|"every minute"| PG
    CRON -->|"trigger"| WORKER
```

### 1.1 Why a separate FastAPI service (not Next.js API routes)

| Reason | Explanation |
| --- | --- |
| Required stack | SRS §7.2 and the Master Prompt both mandate Python + FastAPI. |
| Deterministic business rules | Claim locking, expiry, matching scores and safe-time rules are easier to test in Python with Pytest. |
| AI ecosystem | LangGraph/LangChain, image analysis, and background jobs are Python-first. |
| Clear boundary | The frontend stays a pure client; the API can be tested and deployed independently. |
| Future scalability | Stateless API can scale horizontally without redeploying the UI. |

**Tradeoff:** two deployments, two failure domains, and CORS/auth wiring. This is accepted
because the SRS requires it.

---

## 2. Request lifecycle

### 2.1 Normal authenticated request

```mermaid
sequenceDiagram
    participant U as Browser
    participant N as Next.js (Vercel)
    participant F as FastAPI
    participant A as Supabase Auth
    participant D as Supabase Postgres

    U->>N: open /recipient/available-food
    N-->>U: HTML + JS
    U->>U: read Supabase session (cookie/localStorage via supabase-js)
    U->>F: GET /api/v1/listings?status=available<br/>Authorization: Bearer <access_token>
    F->>F: verify signature, iss, aud, exp
    F->>A: (optional) JWKS cached; no network per request
    F->>D: SELECT profile (role, status) WHERE id = sub
    D-->>F: role = recipient, status = active
    F->>D: SELECT listings (ZIP, filters, pagination)
    D-->>F: rows
    F-->>U: 200 application/json
    U->>U: render cards
```

### 2.2 Rule: the frontend never talks to PostgREST for business data

Only **Supabase Auth** and **Supabase Storage** are called directly by the browser. All
business reads/writes go through FastAPI so that:

- authorization is enforced in one place;
- safe-time, matching and claim rules cannot be bypassed;
- response shapes can be tailored to the UI;
- the database schema can evolve without breaking the client.

This is a deliberate departure from "use the Supabase client for CRUD". It is necessary
because claim locking and business rules cannot be safely enforced in the browser.

---

## 3. Authentication architecture

### 3.1 Responsibilities

| Component | Responsibility |
| --- | --- |
| Supabase Auth | Stores credentials, hashes passwords (bcrypt/argon2 internally), sends verification and reset emails, issues access + refresh tokens. |
| Next.js `supabase-js` | Runs sign-up, sign-in, sign-out, session refresh, password reset in the browser. Stores the session (recommended: `@supabase/ssr` cookie storage so middleware can read it). |
| FastAPI | **Never** handles passwords. Verifies the access token on every request, loads the application profile, and enforces role/ownership rules. |
| Public `users` profile table | Holds application data: role, status, name, phone, language, organisation link. Managed by the backend (and created from an Auth trigger or registration endpoint). |

### 3.2 Token verification

Supabase access tokens are JWTs. Two signing modes exist:

1. **Asymmetric (recommended, current Supabase default for new projects):** `ES256`/`RS256`,
   public keys at:

   ```
   https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json
   ```

   FastAPI verifies locally with `PyJWT[crypto]` + a cached JWKS (cache 5–10 minutes,
   refresh on unknown `kid`). No network call per request.

2. **Legacy symmetric:** `HS256` with the project JWT secret. Verification is local but the
   shared secret must be stored in the backend environment. Acceptable, but asymmetric keys
   are preferred.

Claims that must be checked:

| Claim | Check |
| --- | --- |
| `iss` | equals `https://<project-ref>.supabase.co/auth/v1` |
| `aud` | equals `authenticated` |
| `exp` / `nbf` / `iat` | valid, small clock leeway (≤ 30 s) |
| `sub` | Supabase user UUID → application user |

**Do not confuse Supabase's `role` claim** (`authenticated`, `anon`, `service_role`) with the
application role (`donor`, `recipient`, `admin`). The application role must be read from the
`users` profile table (authoritative) and may additionally be mirrored into
`app_metadata.app_role` for convenience. The database row wins if they disagree.

### 3.3 FastAPI authentication dependency (design)

```
get_token_payload()      -> verifies JWT, returns claims
get_current_user(payload) -> loads users row by sub; 401 if missing/suspended
require_role(*roles)     -> 403 if users.role not allowed
require_verified_recipient() -> 403 unless role=recipient AND verification_status=verified
```

Every route declares its allowed roles explicitly. Default is **deny**.

### 3.4 Registration flow (recipient documents)

Supabase's browser `signUp` creates the auth user. The application profile and organisation
record are then completed through the API:

1. Browser `signUp({ email, password })` → Supabase sends the confirmation email.
2. Browser calls `POST /api/v1/auth/register` with the access token and profile fields
   (`name`, `phone`, `role`, `organisation`, `documents[]`).
3. FastAPI creates/updates the `users` row:
   - donor → `status = active`;
   - recipient → `status = pending`, `verification_status = pending`;
   - `admin` is **rejected** here (admin accounts are seeded/invited out-of-band).
4. Documents are uploaded via signed Storage URLs (see §6) and confirmed through the API.
5. Admin approves via `POST /admin/verifications/{id}/decision`.

**Race/duplicate protection:** `users.id` is the Auth `sub`, `email` is unique. If the profile
call is retried, it is idempotent (upsert by `sub`).

**Why not create users with the service-role Admin API?** That would let the backend create
users without email confirmation and would bypass Supabase's email verification. Browser
sign-up + server profile completion keeps Auth as the single source of identity.

### 3.5 Sessions, expiry, logout

- Access token lifetime is short (default 1 hour); `supabase-js` refreshes automatically.
- SRS "sessions expire after 7 days of inactivity" maps to Supabase's refresh-token lifetime /
  inactivity settings. Configure in the Supabase dashboard; do not reimplement.
- Logout is `supabase.auth.signOut()` in the browser; the backend is stateless and needs no
  session table.
- Account lockout (5 failures / 15 min) is a Supabase Auth setting plus rate limiting at the
  edge. The backend must not build its own password store.

---

## 4. Database access architecture

### 4.1 Connection topology

| Purpose | Connection | Notes |
| --- | --- | --- |
| Runtime API | Supabase **pooler**, port `6543` (transaction mode) | Many short-lived serverless-ish requests. |
| Migrations / admin scripts | Direct connection, port `5432` (or session pooler `5432`) | DDL, `CREATE INDEX CONCURRENTLY`, extensions. |
| Worker | Pooler or direct | Long-running jobs; use a small pool. |

Driver recommendation: **SQLAlchemy 2.0 (async) + psycopg 3**.

- pgbouncer transaction mode does **not** support named prepared statements or session-level
  state. With psycopg 3 set `prepare_threshold=None`; with asyncpg set
  `statement_cache_size=0`.
- Use `pool_pre_ping=True`, a modest pool size (e.g. 5–10 per instance), and a statement
  timeout.
- Do not use `SET` outside a transaction. Use `SET LOCAL` inside a transaction when needed.

### 4.2 Why SQLAlchemy instead of the Supabase query builder

Claiming requires row locking and multi-statement transactions:

```sql
BEGIN;
SELECT id, available_qty FROM listings WHERE id = $1 FOR UPDATE;
-- validate quantity, recipient verification, active-claim limit
INSERT INTO claims (...);
UPDATE listings SET ... WHERE id = $1;
COMMIT;
```

PostgREST (the Supabase REST layer) cannot express `SELECT … FOR UPDATE` or multi-step
transactions. SQLAlchemy gives full control, typed models, and testability.

### 4.3 Migrations

**Recommendation: Supabase CLI SQL migrations as the single source of truth.**

```
supabase/migrations/20261201000000_init.sql
supabase/migrations/20261201000100_rls.sql
...
```

Rationale: Supabase-specific objects (RLS policies, triggers on `auth.users`, Storage
policies, `pg_cron`, extensions) are SQL-native. SQLAlchemy models mirror the schema for
queries; schema changes are made in SQL and reviewed.

Alternative: Alembic for application tables plus raw SQL for RLS. This works but creates two
migration histories; avoid unless the team already standardises on Alembic.

**Rules:**
- Migrations are append-only and reviewed in PRs.
- Never edit a migration that has been applied to a shared environment.
- Seed data is a separate, idempotent script (not part of schema migrations).
- Auth schema (`auth.*`) is owned by Supabase; never alter it.

### 4.4 Schema ownership and the ERD gate

No schema will be written until the approved ERD is provided. The SRS §4.5 entities are the
starting point, but several columns needed by the UI are missing from that list (allergens,
storage, temperature, pickup instructions, availability). These must be resolved in the ERD,
not invented in code.

---

## 5. Row Level Security (RLS) strategy

Supabase exposes PostgREST publicly at `https://<ref>.supabase.co/rest/v1`. **RLS must be
enabled on every table in the `public` schema even if the app never uses PostgREST**, otherwise
the anon key could read data directly.

### 5.1 Two layers, clearly separated

| Layer | Enforces | Trust level |
| --- | --- | --- |
| **FastAPI service layer** | Role, ownership, verification, state transitions, quantity, safe time, locks | Primary control |
| **PostgreSQL RLS** | Defense in depth; blocks direct anon/authenticated PostgREST access; protects Storage | Secondary control |

### 5.2 Recommended posture for this project

**Default: deny all direct table access.**

- Enable RLS on every `public` table.
- Create **no** permissive policies for `anon` or `authenticated` on business tables.
- All reads/writes go through FastAPI using a dedicated DB role.
- Storage buckets get their own policies (see §6) because uploads/downloads are direct.

This is the simplest safe configuration and avoids duplicating authorization logic in SQL
policies that the backend would then have to keep in sync.

### 5.3 The service-role caveat (must be understood)

If FastAPI connects with the **service role** or the Postgres owner, RLS is bypassed. That is
acceptable **only because** FastAPI performs authorization. Consequences:

- every query must be scoped by `current_user.id` or an explicit admin check;
- repositories must never accept a user-supplied `user_id` as the owner;
- integration tests must include cross-user access attempts.

If the team prefers true database-enforced authorization, the alternative is:

- create a non-bypass role (e.g. `app_backend`, `NOBYPASSRLS`);
- start each request transaction with `SET LOCAL app.user_id = '<uuid>'` and
  `SET LOCAL app.role = 'donor'`;
- write policies using `current_setting('app.user_id')::uuid`.

This is stronger but more complex and slower to deliver. **Recommendation for the course
timeline: service-layer authorization + RLS deny-by-default + a small number of read-only
policies if the frontend ever needs direct reads.** Document the decision in the README.

### 5.4 Policy sketch (illustrative, not to be applied yet)

```sql
alter table public.listings enable row level security;

-- no policy for anon/authenticated => no direct access
-- optional read-only policy if direct listing browsing is ever needed:
-- create policy "verified recipients read available listings"
--   on public.listings for select to authenticated
--   using (status = 'available' and exists (
--     select 1 from public.users u
--     where u.id = auth.uid() and u.role = 'recipient'
--       and u.verification_status = 'verified'));
```

**Never** expose `service_role` in the browser.

---

## 6. File storage architecture

Two private buckets:

| Bucket | Contents | Access |
| --- | --- | --- |
| `food-photos` | 1–3 images per listing (SRS) | Owner write; authenticated read; public/signed read for available listings |
| `verification-documents` | Recipient registration certificates, address proof | Owner upload; **admin-only** read; never public |

### 6.1 Upload flow (recommended: signed direct upload)

```mermaid
sequenceDiagram
    participant B as Browser
    participant F as FastAPI
    participant S as Supabase Storage

    B->>F: POST /listings/{id}/photos/upload-url<br/>{filename, content_type, size}
    F->>F: check ownership + draft/editable state<br/>validate type/size/count
    F->>S: create signed upload URL<br/>path = listings/{listing_id}/{uuid}.jpg
    F-->>B: {path, token, upload_url}
    B->>S: PUT file bytes (direct, not through API)
    S-->>B: 200
    B->>F: POST /listings/{id}/photos {path}
    F->>S: verify object exists + HEAD metadata (size/type)
    F->>F: INSERT ListingPhoto (url, order)
    F-->>B: photo record
```

Why not proxy the bytes through FastAPI?

- 5 MB × users through a small Render instance is wasteful;
- direct upload is faster and resumable;
- the API still controls **who** may upload **where** and **what**.

Validation that must remain server-side:

| Check | Where |
| --- | --- |
| Authenticated owner of the listing | FastAPI before signing |
| Max 3 photos per listing (SRS) | FastAPI before signing |
| Max 5 MB | signing request + object HEAD after upload |
| JPG/PNG only | content-type at signing + magic-byte check after upload |
| Path cannot be chosen by the client | server generates path |
| Orphan cleanup | scheduled job deletes objects with no DB row |

### 6.2 Read flow

- Available listings: return short-lived signed URLs (e.g. 10 minutes) generated by FastAPI,
  or make `food-photos` public-read with unguessable paths. **Recommendation:** private bucket +
  signed URLs, so revoked/moderated images stop being served.
- Verification documents: admin-only signed URLs, 5-minute expiry, issued per request.
- Never store permanent public URLs in the database; store the **object path** and generate
  URLs on read.

### 6.3 Storage RLS

Even with signed URLs, bucket policies should deny everything except:

- `authenticated` insert into a path prefixed with `auth.uid()` (if direct upload is used);
- `service_role` full access (backend signing);
- no `anon` access.

---

## 7. AI integration architecture

The SRS requires two agents and two fallbacks. The Master Prompt is explicit: **use
deterministic algorithms for decisions and an LLM only where reasoning/language/vision is
genuinely useful.** The architecture follows that.

### 7.1 Perishability / quality agent (AI-01, AI-05, M-04)

| Aspect | Design |
| --- | --- |
| Trigger | `POST /listings/{id}/assess` after photos + details are saved (Draft). |
| Input | photo signed URLs, food type, cooked/prepared time, storage, temperature, notes, current time. |
| Processing | photo quality check → vision/text assessment → clamp with rule-based limit → risk score/label/confidence/observations. |
| Output | `AIAssessment` row: score 0–100, label Low/Medium/High, safe_hours, confidence, observations, source (`ai` or `rules`), model/version. |
| Timeout | 15 seconds (SRS). On timeout/error → rule-based result, `source = rules`, UI label "Not AI-checked". |
| Failure policy | Never blocks listing creation; cooked food with no AI result goes to the admin flagged queue. |
| Safety | Final safe time = `min(ai_safe_hours, rule_limit(food_type, storage))`. The AI can only shorten. Risk 67–100 blocks publish. |
| Idempotency | One assessment per request; keep history; publish uses the latest completed assessment. |

**Architectural rule:** the AI call happens in a service (`PerishabilityService`) behind an
interface (`Assessor`), so tests inject a fake. The API route never calls the provider
directly.

### 7.2 Matching and route agent (AI-02/03/04, M-05)

Matching is **not** an LLM task. It is a deterministic scoring job:

| Factor | Weight | Implementation |
| --- | --- | --- |
| Distance | 30% | PostGIS `ST_Distance`/`ST_DWithin` (5 km default, widen to 10 km) |
| Shelf-life fit | 30% | `safe_deadline > now + travel_time + 15 min` |
| Quantity fit | 20% | closeness to demand quantity |
| Dietary fit | 10% | halal/vegetarian/allergen rules |
| Recipient priority | 10% | urgency + recent claim count |

- Score < 50 → not suggested.
- One active suggested match per listing.
- Match expires in 10 min (15 non-urgent); scheduler re-offers.
- Route/ETA comes from the map provider; if unavailable, straight-line distance with
  `route_source = estimated`.
- An LLM may later generate a **human-readable explanation** of the score; it must not decide
  the score.

### 7.3 Where AI runs

| Option | Verdict |
| --- | --- |
| Synchronous in the request | Only for perishability (15 s budget). |
| FastAPI `BackgroundTasks` | Acceptable for matching after publish; lost on restart. |
| Dedicated worker (ARQ/Celery/RQ) | **Recommended** for matching, re-dispatch, notifications and retries. |
| Separate AI microservice | Overkill for this project. Keep AI code inside the backend under `services/ai/`. |

The worker shares the same codebase and database; it is deployed as a second process
(`python -m app.worker`) on Render/Railway. This keeps one repository, one schema, one set of
tests.

### 7.4 AI safety and auditability

- Store prompt version, model name, latency, and whether fallback was used.
- Never auto-publish based on AI alone; a human can always review.
- Never let the LLM extend the rule-based safe time.
- Log every assessment; admins can see "what the AI saw".
- Do not send personal data (phone, exact address) to the model; send food details and photos.

---

## 8. Scheduler and expiry architecture

SRS requires a job every minute (FN-17) and re-dispatch (FN-18).

| Option | Fit |
| --- | --- |
| **Supabase `pg_cron` + SQL function** | Reliable, always on, no extra service. Good for deterministic expiry. |
| Render/Railway cron job calling an internal endpoint | Simple, but cold starts and overlapping runs must be handled. |
| In-process APScheduler | Not safe with multiple instances. Avoid. |

**Recommendation:** `pg_cron` every minute runs a SQL function that:
1. marks listings expired where `safe_deadline <= now()` and status is Available;
2. cancels claims whose pickup window ended > 15 min ago;
3. inserts notification rows;
4. enqueues re-dispatch work (a `jobs` table) for the worker.

The worker claims pending jobs with `FOR UPDATE SKIP LOCKED`, runs matching, and marks them
done. This avoids duplicate dispatch when multiple workers run.

Idempotency: each job carries an idempotency key (e.g. `redispatch:<listing_id>:<attempt>`).

---

## 9. Notification architecture

| Channel | Design |
| --- | --- |
| In-app | `notifications` row per **user**; API list/unread-count/mark-read. Frontend polls every 30–60 s initially. Supabase Realtime can be added later without schema change. |
| Email | Worker sends via a transactional provider (Resend/SendGrid). Store delivery status. |
| Push | Out of scope for v1 unless explicitly approved; SRS marks it Medium and open decision #4. |
| Quiet hours | User preference columns; urgent notifications bypass. |
| Retention | Job deletes read notifications older than 30 days (SRS). |

Events to emit (SRS UC-12): match found, urgent food nearby, claim confirmed, claim
cancelled, pickup reminder, account verified/rejected, listing expiring, listing expired.

The notification service is called **after** the database transaction commits (outbox pattern
or post-commit hook) so a failed email never rolls back the claim.

---

## 10. Maps and location architecture

- Add coordinates to listings and organisations (ERD pending). Prefer `geography(Point,4326)`
  with a GiST index; fall back to numeric lat/lng + Haversine if PostGIS is unavailable.
- Geocode addresses on create/update via the chosen provider; cache results.
- Radius search: `ST_DWithin(location, :point, :radius_m)`.
- Route/ETA: provider call with a 3–5 s timeout; on failure use straight-line distance ×
  factor and mark the route "estimated" (SRS UC-08 A4).
- Exact address is hidden until a claim: the API returns an **approximate area** in listing
  responses and the full address only in `/claims/{id}` for the claiming recipient and donor.
- The frontend currently has no map library. This is an integration task in Phase 05/06, not a
  backend blocker: the API can return coordinates and the UI can adopt Leaflet/Mapbox later.

---

## 11. Configuration and secrets

All configuration via environment variables, loaded with `pydantic-settings`. Never commit
`.env`.

| Variable | Purpose |
| --- | --- |
| `APP_ENV` | `local` / `staging` / `production` |
| `API_V1_PREFIX` | default `/api/v1` |
| `DATABASE_URL` | pooled Postgres URL (runtime) |
| `DATABASE_MIGRATION_URL` | direct Postgres URL (migrations only) |
| `SUPABASE_URL` | project URL |
| `SUPABASE_ANON_KEY` | only if needed server-side for Auth calls (not for DB) |
| `SUPABASE_SERVICE_ROLE_KEY` | storage signing/admin operations — **server only** |
| `SUPABASE_JWT_SECRET` | only for legacy HS256 verification |
| `SUPABASE_JWKS_URL` | derived from project URL; optional override |
| `CORS_ORIGINS` | Vercel domain + localhost |
| `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` | vision/LLM |
| `MAPS_PROVIDER`, `MAPS_API_KEY` | routing |
| `EMAIL_API_KEY`, `EMAIL_FROM` | notifications |
| `INTERNAL_JOB_SECRET` | protects internal scheduler endpoints (if used) |
| `LOG_LEVEL` | logging |

Rules:

- `.env`, `.env.*` ignored (already in `.gitignore`).
- Frontend only receives `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Service-role key never reaches the browser.
- Rotate keys if a secret is ever committed; do not rewrite history silently.

---

## 12. API conventions

| Concern | Decision |
| --- | --- |
| Base path | `/api/v1` |
| Format | JSON only; UTF-8; UTC ISO-8601 timestamps (`2026-12-01T10:00:00Z`) |
| IDs | UUID strings |
| Auth | `Authorization: Bearer <supabase_access_token>` |
| Success | `{ "data": ..., "meta": {...} }` |
| Error | `{ "error": { "code": "...", "message": "...", "details": [...], "request_id": "..." } }` |
| Pagination | `?page=1&page_size=20` (max 100) + `meta.total` |
| Filtering/sorting | explicit query params, whitelisted |
| Idempotency | `Idempotency-Key` header on claim/create/retry-prone POSTs |
| Validation errors | HTTP 422 with field paths |
| Status codes | 200/201/204, 400, 401, 403, 404, 409 (conflict), 422, 429, 500 |
| Versioning | additive changes within v1; breaking changes → v2 |
| OpenAPI | FastAPI generates `/docs`; keep it disabled or auth-protected in production |

Full endpoint list: see `API_IMPLEMENTATION_PLAN.md`.

---

## 13. Error handling and observability

- Every request gets a `request_id` (middleware) returned in errors and logged.
- Structured JSON logs: method, path, status, latency, user id (never tokens/passwords).
- Unhandled exceptions → 500 with a generic message; details only in logs.
- Domain errors are typed (`NotFound`, `Forbidden`, `Conflict`, `ValidationFailed`) and mapped
  to HTTP status codes centrally.
- Health endpoints: `GET /health` (process alive) and `GET /ready` (DB reachable).
- Optional Sentry integration in Phase 07.
- Metrics to watch: p95 latency, 4xx/5xx rate, claim conflicts (`409`), AI fallback rate,
  scheduler lag.

---

## 14. Security architecture summary

| Threat | Control |
| --- | --- |
| Fake login / privilege escalation | Supabase Auth + server-side role from DB; admin only via seed/invite |
| Direct dashboard access | Next.js middleware redirect + API 401/403 (API is the real control) |
| Cross-user data access | Ownership checks in repositories; tests for IDOR |
| Double claim / overbooking | Transaction + `FOR UPDATE` + partial unique index |
| Expired food claimed | Server-side safe-deadline check inside the claim transaction |
| Malicious uploads | Signed URLs, MIME/size checks, private buckets, no client paths |
| Secret leakage | Env vars only, `.gitignore`, no service role in frontend |
| Brute force | Supabase rate limits + API edge rate limit |
| PII exposure | Address/phone only after claim; verification docs admin-only signed URLs |
| Audit gaps | Immutable audit log for admin actions (pending ERD) |
| AI overreach | Rule limits win; AI is advisory; human review queue |

---

## 15. Deployment topology

| Component | Host | Notes |
| --- | --- | --- |
| Frontend | Vercel | Existing Next.js app; env: `NEXT_PUBLIC_SUPABASE_*`, `NEXT_PUBLIC_API_URL`. |
| Backend API | Render/Railway (Docker or Python buildpack) | `uvicorn app.main:app --host 0.0.0.0 --port $PORT`; health check `/health`. |
| Worker | Same image, different start command | `python -m app.worker`; no public port. |
| Database/Auth/Storage | Supabase | Region closest to Dhaka (e.g. Singapore) to reduce latency. |
| Scheduler | Supabase `pg_cron` | Every minute. |
| CI/CD | GitHub Actions | lint → type-check → tests → build → deploy; migrations gated. |

**Local development:** Docker Compose optional; frontend `.env.local` with the Supabase
project and `http://localhost:8000/api/v1`.

---

## 16. Architectural decisions and tradeoffs (ADR summary)

| # | Decision | Alternative | Why |
| --- | --- | --- | --- |
| 1 | FastAPI owns all business data access | Supabase client CRUD | Transactions, locks, rules, testability. |
| 2 | Supabase Auth only for identity | Custom JWT/password store | Meets SRS, avoids storing hashes. |
| 3 | JWKS local verification | Call `get_user` per request | Lower latency, fewer failures. |
| 4 | SQL migrations via Supabase CLI | Alembic only | RLS/triggers/storage are SQL-native. |
| 5 | Service-layer authz + deny-by-default RLS | Complex `SET LOCAL` policies | Deliverable in the timeline; still safe against direct PostgREST. |
| 6 | Signed direct uploads | Proxy through FastAPI | Bandwidth, speed, 5 MB limit. |
| 7 | Deterministic matching | LLM ranking | Master Prompt requirement; explainable and cheap. |
| 8 | Worker + `pg_cron` | In-process scheduler | Correct with multiple instances. |
| 9 | Private storage + signed URLs | Public bucket | Moderation and privacy. |
| 10 | `/api/v1` REST | GraphQL/tRPC | SRS and team familiarity. |

---

## 17. Explicit non-goals for v1

- No online payments.
- No delivery fleet/driver app.
- No in-app chat.
- No native mobile app.
- No demand forecasting.
- No microservices split.
- No custom password storage.
- No direct browser writes to business tables.

These match SRS §1.2 and must not be added without approval.

---

*End of BACKEND_ARCHITECTURE.md*
