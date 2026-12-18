# TEST-ENV-03 — Session 2 Implementation Plan: Schema, RLS and Synthetic Data

**Project:** CSE327 Smart Food Waste Exchange Platform
**Environment:** Supabase **test** project `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`), PostgreSQL 17
**Prepared:** 18 December 2026
**Plan revision:** 1
**Status:** **PREPARED — NOT AUTHORIZED.** Nothing in this plan may be executed, and no file
it describes may be changed, until the Project Lead explicitly authorizes it (§10).
**Governing record:** `docs/architecture/TEST_ENV_03_SECURITY_CONFIGURATION_DECISION.md`,
Revision 5.9
**Previous session:** `docs/architecture/TEST_ENV_03_SESSION_1_IMPLEMENTATION_PLAN.md`
(completed and verified, record §9.4)

> **Authorization (18 December 2026).** The Project Lead authorized session 2 as written
> in plan Revision 1, with D1–D6 as recommended ("Authorize session 2").
>
> **Covered:**
> - Phases A–G;
> - the Phase B repository changes, subject to GO / NO-GO B;
> - the §9 documentation.
>
> **Needs a separate instruction:** R1 and R2.
>
> **Not covered:** any later session or Phase 3.
>
> The status line above is retained as written before authorization.

> **Amendment during the session (18 December 2026): D1 changed to Option 2.**
>
> **What C4 showed.** C4 (`supabase db query --remote --read-only`) returned
> `supabase_read_only_user` / `supabase_read_only_user` / `none`, with
> `application_name = mgmt-api`. That query ran through the Management API, not
> through the direct connection `db push` uses. The CLI migration-connection identity
> therefore remains **unverified**, and C4 is a stop under the approved D1.
>
> **What the Project Lead decided ("Use SQL Editor"):**
> - The three migrations are applied through the SQL Editor (D1 Option 2). Its identity
>   was verified in A1 today: `postgres` / `postgres` / `none`.
> - `supabase migration repair` is **not run** in this session, because it uses the same
>   unverified CLI connection.
> - The CLI migration history therefore stays empty. It must be repaired, after its own
>   identity check, before any `supabase db push` is ever run against this project.
> - E1 is run without its two `cli_history` lines. Every other step is unchanged.

> This plan applies only to the **test** project. It must never be run against the original
> CSE327 Supabase project or against any production database. The Project Lead runs every
> SQL block and every terminal command. Claude prepares them, changes repository files only
> where §7 Phase B says so, compares results and records them. Claude never connects to the
> database and never sees the database password.

---

## 1. Purpose

Put the application schema and the synthetic (mock-derived) data into the test database:
- the application tables, types, triggers and view (migrations 0001 and 0002);
- explicit row-level security (RLS) on every application table (B-Q1);
- the deterministic synthetic seed (`supabase/seed/20261217000003_mock_seed.sql`);
- dashboard access for the teammate, without sharing any credential.

Session 1 made sure every table and function created here by `postgres` carries no
privileges for `anon`, `authenticated` or `service_role`. Session 2 verifies that this held.

**What session 2 does not deliver.** It does not give the application a database
connection. The FastAPI runtime must connect as `app_backend` (A6, D-2), which does not
exist yet, and it needs RLS policies (DEC-1). After session 2, the teammate can **see and
query the synthetic data in the dashboard**. Wiring the backend and frontend to it is
Phase 3, which is **not authorized** (§11).

## 2. Scope

**In scope:**
1. Read-only pre-checks of identity, prerequisites and drift since session 1.
2. Three repository changes by Claude, shown to the Project Lead as diffs before anything
   runs:
   - a guarded `auth.users` stub in migration 0001;
   - a new migration that enables RLS explicitly;
   - optionally, an Auth-compatible seed (D4).
3. Setting up the Supabase CLI (MIG-01) for the test project, and checking its connection
   identity (session 1 D1, MIG-04).
4. Applying the three migrations with `supabase db push`.
5. Verification of ownership, privileges, RLS and unchanged existing objects.
6. Loading the seed and verifying row counts.
7. Inviting the teammate through the dashboard.
8. Documentation: a baseline file and record Revision 5.10.

**Out of scope:**
- roles, including `app_backend`;
- `GRANT`, `REVOKE` and `ALTER DEFAULT PRIVILEGES`;
- RLS policies and `FORCE ROW LEVEL SECURITY`;
- Data API settings;
- `demo_items` (Q-R5-5);
- the A5 `security_invoker` change to `impact_stats`;
- any backend or frontend code;
- any production action;
- committing to Git, unless asked.

## 3. What session 2 creates

| Object | Count | Source |
|---|---|---|
| Enum types in `public` | 16 | 0001 |
| Tables in `public` | 14 | 0001: `users`, `organisations`, `organisation_members`, `organisation_documents`, `listings`, `listing_photos`, `ai_assessments`, `demands`, `matches`, `claims`, `notifications`, `email_deliveries`, `activity_logs`, `platform_settings` |
| Function `public.set_updated_at()` and 8 triggers | 1 + 8 | 0002 |
| View `public.impact_stats` | 1 | 0002 |
| `platform_settings` row | 1 | 0002 |
| RLS enabled (no policies, not forced) | 14 tables | new migration (Phase B2) |
| Schema `supabase_migrations` with the CLI's history table | 1 | Supabase CLI, on first push |
| Seed rows | 85 in `public`, 14 in `auth.users` | seed (§7 Phase F) |

No sequences are created; every key is a `uuid`.

`auth.users` already exists. It is Supabase-managed, and its owner is
`supabase_auth_admin`. It is **not** created or altered; the seed only inserts rows into it.

## 4. Decisions the Project Lead must settle before authorizing

| # | Question | Recommendation | Reason |
|---|---|---|---|
| D1 | **How are migrations applied?** | **Option 1, the Supabase CLI (`supabase db push`).** Option 2 is pasting each file into the SQL Editor. | MIG-01 selects the CLI, and session 1 D1 planned the identity check for the CLI connection. The CLI also records what was applied (`supabase_migrations.schema_migrations`). Option 2 is the fallback if the CLI identity check fails (§8). It would later need `supabase migration repair` to record the history. |
| D2 | **How is the `auth.users` stub in migration 0001 fixed?** | **Guard it:** only create the `auth` schema and table when `auth.users` does not exist (Phase B1). | As written, `CREATE TABLE IF NOT EXISTS auth.users` needs `CREATE` on schema `auth` *before* the "already exists" test (PostgreSQL checks the schema privilege first; from the source, not run here). `postgres` has only `USAGE` there (session 1 C4: `postgres=U/supabase_admin`), so the migration would fail. The guard keeps the local-database behaviour and makes the Supabase run a true no-op. 0001 has never been applied anywhere, so editing it does not breach "never edit an applied migration". Pre-check A2 confirms the cause before the edit. |
| D3 | **Where is RLS enabled?** | **In a new migration, `supabase/migrations/20261218000001_enable_rls.sql`** (Phase B2). | B-Q1 requires explicit, verified RLS on the application tables and rules out relying on the `ensure_rls` event trigger. A migration file keeps it reviewed and repeatable (MIG-01) and leaves 0001's "no RLS here" statement true. |
| D4 | **How are the 14 synthetic `auth.users` rows written?** | **Option B, Auth-compatible.** Option A is the seed as generated. | See §4.1. |
| D5 | **What access does the teammate get?** | **A dashboard invitation with the lowest role your plan offers**, sent only after Phase F passes. | See §4.2. No password, key or connection string is shared. |
| D6 | **May Claude create the session 2 baseline file and record Revision 5.10?** | **Yes**, as part of this authorization (§9). | Same as session 1 D4. |

### 4.1 D4 — synthetic `auth.users` rows

The seed inserts 14 rows directly into Supabase's `auth.users`, because `public.users.id`
references it. As generated, each row sets only `id`, `email`, `email_confirmed_at` and
`last_sign_in_at`. There are two concerns:

1. **Auth dashboard errors.** Rows inserted this way leave Auth's token columns
   (`confirmation_token`, `recovery_token`, `email_change_token_new`, `email_change`) NULL.
   - It is widely reported that Supabase Auth then fails to list or load such users, with
     an error converting NULL to a string.
   - This is **reported behaviour, unverified in this project**.
   - It would affect the Authentication → Users page, not the application tables.
2. **Real-looking email domains.** Several seed emails use real-looking domains, for
   example `@sunrisebakery.com` and `@radissonbanquet.com`.
   - A direct insert sends no email.
   - If anyone later triggers an invite or a password reset for these rows, Supabase Auth
     could email a real inbox.

| Option | What changes | Result |
|---|---|---|
| **A — as generated** | Nothing | Fastest. Accepts both concerns. The rows can be removed later (§8, R1). |
| **B — Auth-compatible (recommended)** | Claude changes `scripts/generate-seed-from-mock.mjs` and regenerates the seed (Phase B3) | Each seed `auth.users` row also sets `instance_id` (all zeros), `aud` and `role` (`authenticated`), `raw_app_meta_data` and `raw_user_meta_data`, empty-string token columns and an empty `encrypted_password`, so nobody can sign in as a seed user. Every non-reserved email is rewritten to the reserved `.example` domain, for example `nusrat@greenharvest-org.example`, in both `auth.users` and `organisations.contact_email`. The extra columns are also added, nullable, to the local stub in 0001 so the local path keeps working. |

Option B's exact column list is fixed only after pre-check A2 returns the real `auth.users`
columns. Claude does not guess them.

### 4.2 D5 — teammate access

**Who can do what:**
- Any member with a **Developer** or higher role can open the SQL Editor, which runs as
  `postgres`. That is full control of the database, including privileges.
- A **Read-only** role, if your plan offers it, runs SQL as a read-only user.

**Recommendation:**
- Invite the teammate with **Read-only** if available.
- Otherwise use **Developer**, and agree that they make no schema or privilege changes.

**Effect on later sessions.** Inviting a member ends the "Project Lead is the only member"
condition that sessions relied on (record §2.9.2). Later sessions need the teammate to make no
changes while a session runs.

## 5. Preconditions (manual, before Phase A)

1. **Project identity.** The SQL Editor's address bar contains `mvmwdbmipymmevoidbyf`. If
   it does not, stop.
2. **Data API still disabled.** "Enable Data API" is off. If it is on, stop.
3. **No other activity.** No one else uses the project from Phase A until Phase F ends. The
   teammate is invited only in Phase G.
4. **One sitting** for Phases C to E. If interrupted between C4 and D2, restart from C4.
5. **How to run each SQL block.** Run each block **whole** and paste the full result back.
   If any block errors, run `ROLLBACK;` on its own, paste the error, and stop.
6. **Terminal commands** run from the repository root, `/Users/nasib/projects/CSE327`.
   - Paste the output back to Claude.
   - **Never paste the database password, access token or any connection string into
     chat.** If output shows one, redact it before pasting.
7. **Supabase CLI** stays at the installed 3.6.0. It is not upgraded in this session; the
   upgrade notice can be ignored.

## 6. What Claude checks in each result

Claude compares every result with the **Expected** line.
- **GO / NO-GO** points are marked.
- A NO-GO stops the session until the Project Lead decides (§8).

## 7. Session steps

### Phase A — Read-only pre-checks (SQL Editor)

#### A1 — Identity, state and default privileges since session 1

```sql
BEGIN READ ONLY;
SELECT jsonb_pretty(jsonb_build_object(
  'utc_now', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'session_user', session_user,
  'current_user', current_user,
  'role_setting', current_setting('role'),
  'server_version', current_setting('server_version'),
  'public_relations', (SELECT jsonb_agg(relname ORDER BY relname) FROM pg_class
      WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r','p','v','m','S','f')),
  'supabase_migrations_schema', to_regnamespace('supabase_migrations') IS NOT NULL,
  'default_acl_rows', (SELECT count(*) FROM pg_default_acl),
  'global_postgres_rows', (SELECT jsonb_object_agg(defaclobjtype, defaclacl::text)
      FROM pg_default_acl WHERE defaclnamespace = 0 AND defaclrole = 'postgres'::regrole),
  'public_postgres_rows', (SELECT jsonb_object_agg(defaclobjtype, defaclacl::text)
      FROM pg_default_acl WHERE defaclnamespace = 'public'::regnamespace
        AND defaclrole = 'postgres'::regrole)
)) AS a1;
ROLLBACK;
```

**Expected:**
- `session_user = current_user = postgres`, and `role_setting = none`;
- `server_version` 17.x;
- `public_relations = ["demo_items", "demo_items_id_seq"]`;
- `supabase_migrations_schema = false`;
- `default_acl_rows = 25`;
- `global_postgres_rows = {"f": "{postgres=X/postgres}"}`;
- `public_postgres_rows`: `S` `{postgres=rwU/postgres}`, `f` `{postgres=X/postgres}`,
  `r` `{postgres=arwdDxtm/postgres}`. These are the session 1 results (baseline file §C8,
  post-change C2).

#### A2 — Prerequisites and the structure of `auth.users`

This reads table structure and privileges only. It reads **no** `auth.users` rows.

```sql
BEGIN READ ONLY;
SELECT jsonb_pretty(jsonb_build_object(
  'db_create', has_database_privilege(current_database(), 'CREATE'),
  'public_create', has_schema_privilege('public', 'CREATE'),
  'extensions_usage', has_schema_privilege('extensions', 'USAGE'),
  'auth_schema_create', has_schema_privilege('auth', 'CREATE'),
  'auth_users_insert', has_table_privilege('auth.users', 'INSERT'),
  'auth_users_references', has_table_privilege('auth.users', 'REFERENCES'),
  'auth_users_owner', (SELECT pg_get_userbyid(relowner) FROM pg_class
      WHERE oid = 'auth.users'::regclass),
  'auth_users_user_triggers', (SELECT coalesce(jsonb_agg(tgname ORDER BY tgname), '[]')
      FROM pg_trigger WHERE tgrelid = 'auth.users'::regclass AND NOT tgisinternal),
  'auth_users_required_no_default', (SELECT coalesce(jsonb_agg(column_name ORDER BY ordinal_position), '[]')
      FROM information_schema.columns
      WHERE table_schema = 'auth' AND table_name = 'users'
        AND is_nullable = 'NO' AND column_default IS NULL),
  'auth_users_columns', (SELECT jsonb_agg(column_name || ' ' || data_type || ' '
                                 || is_nullable || ' ' || coalesce(column_default, '-')
                                 ORDER BY ordinal_position)
      FROM information_schema.columns WHERE table_schema = 'auth' AND table_name = 'users'),
  'auth_users_unique_indexes', (SELECT jsonb_agg(pg_get_indexdef(indexrelid))
      FROM pg_index WHERE indrelid = 'auth.users'::regclass AND indisunique),
  'extensions', (SELECT jsonb_object_agg(extname, extversion || ' @ ' || extnamespace::regnamespace)
      FROM pg_extension WHERE extname IN ('postgis', 'pgcrypto')),
  'ensure_rls_enabled', (SELECT evtenabled FROM pg_event_trigger WHERE evtname = 'ensure_rls')
)) AS a2;
ROLLBACK;
```

**Expected:**
- `db_create`, `public_create`, `extensions_usage`, `auth_users_insert` and
  `auth_users_references` are all `true`;
- `auth_schema_create = false`, which confirms the cause behind D2;
- `auth_users_owner = supabase_auth_admin`;
- `auth_users_user_triggers = []`;
- `extensions` shows `postgis` 3.3.7 and `pgcrypto` 1.3, both in `extensions`;
- `ensure_rls_enabled = O`.

`auth_users_required_no_default`, the column list and the unique indexes are recorded
without an expected value. Claude uses them to confirm that the seed inserts can succeed,
and to fix D4 Option B's column list. A required column the seed does not supply is a
**NO-GO**.

#### A3 — Existing-object fingerprint

Run **session 1 C3 unchanged** (session 1 plan §7 C3).

**Expected:** `914 | 9 | 51 | 0 | 854 | 0b062c8dea66a6da9eafdfd8f755a7ec`.

A difference is platform drift or an outside change. Re-run session 1 C4 and Claude reports
every difference, as in the C3 caveat. The Project Lead decides before going on.

**GO / NO-GO A** (Claude). All of A1–A3 must match.

### Phase B — Repository changes (Claude), then the Project Lead reviews

Claude makes these changes only after authorization and only after GO A. Claude then shows
the full diff, and **nothing runs until the Project Lead approves it in chat**.

**B1 — migration 0001.** The two statements
`CREATE SCHEMA IF NOT EXISTS auth;` and `CREATE TABLE IF NOT EXISTS auth.users (…);` are
replaced by:

```sql
DO $$
BEGIN
  IF to_regclass('auth.users') IS NULL THEN
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE auth.users (
      id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email               text UNIQUE,
      email_confirmed_at  timestamptz,
      last_sign_in_at     timestamptz,
      created_at          timestamptz NOT NULL DEFAULT now()
      -- D4 Option B only: the nullable Auth columns the seed writes
    );
  END IF;
END
$$;
```

- **Header.** The file's header gains deviation note 4, explaining the guard and why it is
  needed.
- **Unchanged.** Nothing else in 0001 changes.

**B2 — new `supabase/migrations/20261218000001_enable_rls.sql`.** It contains one
transaction: `ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;` for each of the 14
tables in §3.
- **Header.** States that it creates no policies and no `FORCE`, and that the owner
  (`postgres`) is not subject to RLS.
- **Effect.** Every other role is denied every row until DEC-1 policies exist.
- **No privileges.** The file contains no `GRANT`, `REVOKE` or role changes.

**B3 — D4 Option B only.**
1. Claude changes the `auth.users` section of `scripts/generate-seed-from-mock.mjs` and
   adds the reserved-domain email rule.
2. Claude regenerates the seed with `node scripts/generate-seed-from-mock.mjs`, which
   writes the default path.
3. Claude checks that:
   - the row counts per table are unchanged;
   - every UUID is unchanged;
   - no non-reserved email domain remains.

**Not touched.** Migration 0002 and `scripts/db_setup.sh` are not changed. `db_setup.sh` is
**not used** in this session: it keeps its own ledger table, and MIG-01 selects the CLI.

**GO / NO-GO B.** The Project Lead approves the diffs in chat.

### Phase C — Supabase CLI setup and identity check (terminal)

Run each command on its own and paste the output.

**C1 — initialise the CLI configuration.** It creates `supabase/config.toml` or
`supabase/config.jsonc`, and `supabase/.gitignore`. It does not touch `migrations/` or
`seed/`. Answer **No** to any editor-settings prompts.

```bash
supabase init
```

Claude then lists the new files and checks them:
- they contain no secrets;
- they do not change `migrations/` or `seed/`;
- the seed setting does not point at our seed file. The seed is loaded separately in
  Phase F.

**C2 — log the CLI in to your Supabase account.** This opens the browser. The access
token stays in the CLI's credential store; do not paste it.

```bash
supabase login
```

**C3 — link the repository to the test project.**
- If asked for the database password, type it at the prompt. Typing it there is what
  makes the CLI connect directly as `postgres` (see C4).
- Never paste the password into chat.

```bash
supabase link --project-ref mvmwdbmipymmevoidbyf
```

Claude then reads only `supabase/.temp/project-ref`, which must equal
`mvmwdbmipymmevoidbyf`. **If it does not, stop.** Claude does not read the other `.temp`
files, which can contain connection details.

**C4 — identity of the CLI connection (session 1 D1, MIG-04, R-5 requirement 3).**

```bash
supabase db query --remote --read-only "SELECT session_user, current_user, current_setting('role') AS role_setting, current_setting('application_name') AS app, current_database() AS db, to_regclass('public.users') IS NOT NULL AS users_table_exists"
```

**Expected:**
- `postgres | postgres | none`;
- `db = postgres`;
- `users_table_exists = false`.

**GO / NO-GO C.** Any other identity, including a temporary login role such as
`cli_login_postgres` with `role_setting = postgres`, is a **stop** under the approved D1.
See §8 for the prepared options.

**Residual assumption.** `db query` and `db push` share the linked connection settings.
This is not proven, so E1 independently checks that every new object is owned by
`postgres`. Ownership is what Decision A's default privileges are keyed to.

### Phase D — Apply the migrations (terminal)

**D1 — dry run.** It changes nothing.

```bash
supabase db push --remote --dry-run --skip-vault
```

**Expected:** exactly three migrations, in this order:
1. `20261217000001_initial_schema.sql`
2. `20261217000002_triggers_and_views.sql`
3. `20261218000001_enable_rls.sql`

Anything more, fewer or different is a **NO-GO**.

**D2 — apply.** Answer `y` to the confirmation prompt.

```bash
supabase db push --remote --skip-vault
```

Each file has its own `BEGIN … COMMIT`, so a failing file leaves nothing behind. The CLI
stops at the first failure and does not record that file. On any error, paste it and stop.

### Phase E — Verification (SQL Editor)

#### E1 — New objects: owner, privileges, RLS, history

```sql
BEGIN READ ONLY;
WITH app(relname) AS (VALUES ('users'),('organisations'),('organisation_members'),
  ('organisation_documents'),('listings'),('listing_photos'),('ai_assessments'),('demands'),
  ('matches'),('claims'),('notifications'),('email_deliveries'),('activity_logs'),
  ('platform_settings')),
rels AS (
  SELECT c.oid, c.relname, c.relkind, pg_get_userbyid(c.relowner) AS owner, c.relacl,
         c.relrowsecurity, c.relforcerowsecurity
    FROM pg_class c
   WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r','p','v','m','S','f')
     AND c.relname NOT IN ('demo_items', 'demo_items_id_seq')
),
api(role) AS (VALUES ('anon'), ('authenticated'), ('service_role')),
tpriv(priv) AS (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),
  ('REFERENCES'),('TRIGGER'),('MAINTAIN'))
SELECT jsonb_pretty(jsonb_build_object(
  'app_tables_found', (SELECT count(*) FROM rels JOIN app USING (relname) WHERE relkind = 'r'),
  'other_relations', (SELECT coalesce(jsonb_agg(relname || ':' || relkind::text ORDER BY relname), '[]')
      FROM rels WHERE relname NOT IN (SELECT relname FROM app)),
  'owners', (SELECT jsonb_agg(DISTINCT owner) FROM rels),
  'relation_acls', (SELECT jsonb_agg(DISTINCT coalesce(relacl::text, '<null>')) FROM rels),
  'api_relation_privileges', (SELECT count(*) FROM rels, api, tpriv
      WHERE has_table_privilege(api.role, rels.oid, tpriv.priv)),
  'column_acls', (SELECT count(*) FROM pg_attribute a JOIN rels r ON r.oid = a.attrelid
      WHERE a.attacl IS NOT NULL),
  'rls_enabled', (SELECT count(*) FROM rels JOIN app USING (relname) WHERE relrowsecurity),
  'rls_forced', (SELECT count(*) FROM rels WHERE relforcerowsecurity),
  'public_policies', (SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
      WHERE c.relnamespace = 'public'::regnamespace),
  'new_functions', (SELECT jsonb_agg(p.proname || ' | ' || pg_get_userbyid(p.proowner) || ' | '
                                     || coalesce(p.proacl::text, '<null>') ORDER BY p.proname)
      FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname <> 'rls_auto_enable'),
  'api_function_execute', (SELECT count(*) FROM pg_proc p, api
      WHERE p.pronamespace = 'public'::regnamespace AND p.proname <> 'rls_auto_enable'
        AND has_function_privilege(api.role, p.oid, 'EXECUTE')),
  'enum_types', (SELECT count(*) FROM pg_type WHERE typnamespace = 'public'::regnamespace
      AND typtype = 'e'),
  'user_triggers', (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
      WHERE c.relnamespace = 'public'::regnamespace AND NOT t.tgisinternal),
  'fk_to_auth_users', (SELECT count(*) FROM pg_constraint WHERE contype = 'f'
      AND confrelid = 'auth.users'::regclass),
  'auth_users_owner', (SELECT pg_get_userbyid(relowner) FROM pg_class
      WHERE oid = 'auth.users'::regclass),
  'platform_settings_rows', (SELECT count(*) FROM public.platform_settings),
  'cli_history', (SELECT jsonb_agg(version ORDER BY version)
      FROM supabase_migrations.schema_migrations),
  'cli_history_api_privileges', (SELECT count(*) FROM pg_class c, api, tpriv
      WHERE c.relnamespace = 'supabase_migrations'::regnamespace AND c.relkind = 'r'
        AND has_table_privilege(api.role, c.oid, tpriv.priv))
)) AS e1;
ROLLBACK;
```

**Expected:**
- `app_tables_found = 14`;
- `other_relations = ["impact_stats:v"]`;
- `owners = ["postgres"]`;
- `relation_acls = ["{postgres=arwdDxtm/postgres}"]`;
- `api_relation_privileges = 0`;
- `column_acls = 0`;
- `rls_enabled = 14`, `rls_forced = 0` and `public_policies = 0`;
- `new_functions = ["set_updated_at | postgres | {postgres=X/postgres}"]`;
- `api_function_execute = 0`;
- `enum_types = 16` and `user_triggers = 8`;
- `fk_to_auth_users = 1`;
- `auth_users_owner = supabase_auth_admin`, unchanged;
- `platform_settings_rows = 1`;
- `cli_history = ["20261217000001", "20261217000002", "20261218000001"]`;
- `cli_history_api_privileges = 0`.

If D1 Option 2 (the SQL Editor) was used, remove the two `cli_history` lines.

#### E2 — Pre-existing objects unchanged

Run session 1 C3 with this one change: **replace its final `FROM objs;` with** the
following, which leaves out only the objects session 2 created.

```sql
  FROM objs
 WHERE NOT (kind = 'schema' AND name = 'supabase_migrations')
   AND name NOT LIKE 'supabase\_migrations.%'
   AND NOT (kind = 'function' AND name = 'public.set_updated_at()')
   AND NOT (kind IN ('relation', 'column') AND split_part(name, '.', 1) = 'public'
            AND split_part(name, '.', 2) IN ('users','organisations','organisation_members',
              'organisation_documents','listings','listing_photos','ai_assessments','demands',
              'matches','claims','notifications','email_deliveries','activity_logs',
              'platform_settings','impact_stats'));
```

**Expected:** `914 | 9 | 51 | 0 | 854 | 0b062c8dea66a6da9eafdfd8f755a7ec`, identical to
A3. A difference is handled as in A3.

#### E3 — Default privileges unchanged

Re-run **A1**.

**Expected:** identical to A1, except for these two keys:
- `public_relations` now also lists the 14 tables and `impact_stats`;
- `supabase_migrations_schema = true`.

**GO / NO-GO E** (Claude). E1–E3 all match.

### Phase F — Load and verify the synthetic data

**F1 — load the seed.**
- Open `supabase/seed/20261217000003_mock_seed.sql`, as regenerated if D4 is Option B.
- Copy the **whole file**, paste it into the SQL Editor, and run it.
- It is one transaction: an error leaves nothing behind. On an error, paste it and stop.
- It is also idempotent, with deterministic UUIDs and `ON CONFLICT DO NOTHING`.

**F2 — verify.** This counts seed rows; it reads `auth.users` only for the 14 seeded ids.

```sql
BEGIN READ ONLY;
SELECT jsonb_pretty(jsonb_build_object(
  'users', (SELECT count(*) FROM public.users),
  'auth_users_seeded', (SELECT count(*) FROM auth.users WHERE id IN (SELECT id FROM public.users)),
  'organisations', (SELECT count(*) FROM public.organisations),
  'organisation_members', (SELECT count(*) FROM public.organisation_members),
  'organisation_documents', (SELECT count(*) FROM public.organisation_documents),
  'listings', (SELECT count(*) FROM public.listings),
  'listing_photos', (SELECT count(*) FROM public.listing_photos),
  'ai_assessments', (SELECT count(*) FROM public.ai_assessments),
  'demands', (SELECT count(*) FROM public.demands),
  'matches', (SELECT count(*) FROM public.matches),
  'claims', (SELECT count(*) FROM public.claims),
  'notifications', (SELECT count(*) FROM public.notifications),
  'email_deliveries', (SELECT count(*) FROM public.email_deliveries),
  'activity_logs', (SELECT count(*) FROM public.activity_logs),
  'platform_settings', (SELECT count(*) FROM public.platform_settings),
  'impact_stats_rows', (SELECT count(*) FROM public.impact_stats),
  'users_by_role', (SELECT jsonb_object_agg(role, n) FROM
      (SELECT role::text AS role, count(*) AS n FROM public.users GROUP BY role) s),
  'seed_emails_not_reserved', (SELECT count(*) FROM auth.users
      WHERE id IN (SELECT id FROM public.users)
        AND email !~ '(\.example|\.test|@example\.(com|org|net))$')
)) AS f2;
ROLLBACK;
```

**Expected:**

| Key | Expected |
|---|---|
| `users`, `auth_users_seeded` | 14, 14 |
| `organisations`, `organisation_members` | 11, 10 |
| `organisation_documents`, `listing_photos`, `email_deliveries` | 0, 0, 0 |
| `listings`, `ai_assessments` | 13, 2 |
| `demands`, `matches` | 2, 3 |
| `claims`, `notifications`, `activity_logs` | 12, 12, 6 |
| `platform_settings` | 1 |
| `seed_emails_not_reserved` | 0 under D4 Option B; recorded only under Option A |

- `impact_stats_rows` and `users_by_role` are recorded and checked against the seed.
- E1's `api_relation_privileges` is unaffected by data, so it is not repeated.

**F3 — Auth dashboard check.**
- Open Authentication → Users and confirm that the page loads.
- Paste only "loads" or the error text. Do not paste the user list.
- Under Option A, an error here is the reported issue in §4.1, recorded for decision.

**GO / NO-GO F** (Claude).

### Phase G — Teammate access (dashboard, Project Lead)

Only after GO F:
1. Invite the teammate under Organization → Team → Invite, with the role decided in D5.
2. Tell them what they can do: browse and query the synthetic data in the Table Editor
   and SQL Editor.
3. Tell them what they cannot do yet: connect the app to the database. That needs
   `app_backend`, RLS policies and data endpoints (Phase 3).
4. Ask them to make no schema, privilege or settings changes.

Claude takes no part in sending the invitation.

## 8. Stop conditions and contingencies

**Stop**, run `ROLLBACK;` if a transaction is open, and report, if:
- the project reference is not `mvmwdbmipymmevoidbyf`, or the Data API is enabled;
- A1–A3 differ from expectations, including a `pg_default_acl` change since session 1;
- A2 shows a required `auth.users` column the seed does not supply, or a user trigger on
  `auth.users`;
- C3's `project-ref` is wrong, or C4 shows any identity other than
  `postgres / postgres / none`;
- D1 lists anything other than the three expected migrations;
- any statement or command errors, or an unexpected notice or prompt appears;
- any E or F check fails;
- the session is interrupted between C4 and D2 (restart from C4);
- any other §9.2 condition of the record, as re-based by §9.2.1.

**Prepared options if C4 shows a temporary login role**, decided by the Project Lead at
the time:
- **(i)** Apply the three files through the SQL Editor instead (D1 Option 2). Then run
  `supabase migration repair --status applied 20261217000001 20261217000002 20261218000001`
  so the CLI history matches.
- **(ii)** Amend session 1 D1 to accept `session_user = cli_login_postgres` with
  `current_user = postgres`. Ownership and default privileges follow `current_user`, and E1
  checks ownership. This is a record change and needs its own approval.

**R1 — remove the seed only.** Run only on the Project Lead's instruction in chat. It
permanently deletes the 85 seeded application rows and the 14 seeded `auth.users` rows.

```sql
BEGIN;
CREATE TEMP TABLE seed_user_ids ON COMMIT DROP AS SELECT id FROM public.users;
DELETE FROM public.activity_logs;  DELETE FROM public.notifications;
DELETE FROM public.claims;         DELETE FROM public.matches;
DELETE FROM public.demands;        DELETE FROM public.ai_assessments;
DELETE FROM public.listings;       DELETE FROM public.organisation_members;
DELETE FROM public.organisations;  DELETE FROM public.users;
DELETE FROM auth.users WHERE id IN (SELECT id FROM seed_user_ids);
COMMIT;
```

- R1 leaves `platform_settings`.
- Claude re-checks the FK delete order against 0001 before R1 is ever run.

**R2 — remove everything session 2 created.** Run only on the Project Lead's instruction in
chat. Claude prepares the exact `DROP` script at that time from the E1 output:
- the view, 14 tables, the function and the 16 types;
- the seeded `auth.users` rows;
- the `supabase_migrations` schema.

R2 is not pre-written here, so that it reflects what actually exists.

## 9. After the session (Claude, documentation only)

1. **Baseline file.** `docs/database/baselines/TEST_ENV_03_BASELINE_<YYYYMMDD>_SESSION2.md`.
   - **Contents:**
     - every A, C4, D, E and F output verbatim, with UTC timestamps;
     - the diffs of Phase B;
     - the list of files `supabase init` created;
     - the C4 identity, which is the MIG-04 record.
   - **Excluded:** passwords, tokens and connection strings.
2. **Record update.** TEST-ENV-03 Revision 5.10, adding text only:
   - a new §9.5 implementation record for session 2;
   - a new §2.17 change log;
   - notices recording:
     - the D1 migration-connection identity, which completes R-5 requirement 3 for
       session 1;
     - B-Q1 explicit RLS verified on 14 tables;
     - carried-forward items;
     - gates unchanged.
3. **This plan.** An authorization notice is added on authorization, and the status line
   is retained as written.
4. **Git.** Nothing is committed unless the Project Lead asks.

## 10. Authorization required

Before Phase A, the Project Lead states in chat that session 2 is authorized as written in
this plan (Revision 1), with D1–D6 as recommended or as amended.

**Covered by that authorization:**
- Phases A–G;
- the Phase B repository changes, subject to GO / NO-GO B;
- the §9 documentation.

**Needs a separate instruction:** R1 and R2.

**Not covered:** Phase 3, any role or grant, any RLS policy, and any production action.

## 11. What remains after session 2 (for orientation only; not authorized)

**Phase 3, which is what gives the teammate an application connection:**
- A6: create `app_backend` with only the grants the application needs, and a runtime
  credential kept separate from the migration credential (D-2);
- DEC-1: RLS policies for `app_backend` and any API-role access, verified per A7;
- A5: `security_invoker` on `impact_stats` after base-table RLS tests;
- the trigger-function `EXECUTE` check carried forward from session 1;
- FastAPI data endpoints, and switching the 19 frontend files off `@/data/mock`.

**Also open:**
- Q-R5-5 (`demo_items`);
- MIG-03 (production migration principal);
- Stage 4B.1 closure;
- the auth-path question of how the application creates real `auth.users` rows. The
  architecture document describes Supabase Auth, while `backend/app/auth/google.py`
  describes custom Google OAuth.
