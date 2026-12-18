# TEST-ENV-03 — Session 1 Implementation Plan: Decision A Default Privileges

**Project:** CSE327 Smart Food Waste Exchange Platform
**Environment:** Supabase **test** project `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`), PostgreSQL 17
**Prepared:** 18 December 2026
**Plan revision:** 1
**Status:** **PREPARED — NOT AUTHORIZED.** Nothing in this plan may be executed until the
Project Lead explicitly authorizes it (§10).
**Governing record:** `docs/architecture/TEST_ENV_03_SECURITY_CONFIGURATION_DECISION.md`,
Revision 5.8

> **Authorization (18 December 2026).** The Project Lead authorized session 1 as written
> in plan Revision 1, with D1–D4 as recommended ("Authorize session 1"). The authorization
> covers:
> - C1–C8;
> - the §9 documentation;
> - C9 only if separately instructed during the session.
>
> It covers no later session. The status line above is retained as written before
> authorization.

> This plan implements approved policy decisions only in the **test** project. It must
> never be run against the original CSE327 Supabase project or against any production
> database. The Project Lead runs every statement in the Supabase SQL Editor. Claude
> prepares the statements, compares the results and records them, and never connects to
> the database.

---

## 1. Purpose

Session 1 applies the approved Decision A default-privilege changes **before any
application table exists**.

Default privileges affect only objects created **after** the change. If migrations 0001
and 0002 ran first, all 14 application tables would be created granting `anon`,
`authenticated` and `service_role` full table privileges. None of the approved decisions
would fix that, because every decision excludes existing objects. So this session must
come first.

## 2. Scope

**In scope:**
- The R-5 baseline capture, as defined in §6.1.1 of the record.
- The R-4 determination (§6 of this plan).
- Applying A-Q1–A-Q5 and A-Q8–A-Q10.
- Verification against V-A2–V-A6 and the §3.6.3 rule, including the A-Q5 runtime check.
- A prepared rollback, run only if the Project Lead instructs it during the session.
- After the session, recording the results in the repository.

**Out of scope (later sessions, each separately authorized):**
- running migrations 0001 and 0002;
- the migration 0001 `auth.users` fix;
- creating the `app_backend` role;
- enabling RLS or writing policies;
- loading the seed;
- the `demo_items` disposition;
- any Data API or Supabase setting;
- any change to `supabase_admin` or other Supabase-managed defaults;
- any change to existing objects.

## 3. What is implemented

| Clause in step C7 | Decision(s) | Record |
|---|---|---|
| `IN SCHEMA public REVOKE TRUNCATE … ON TABLES` | A-Q1 | §3.4.1 |
| `… MAINTAIN …` | A-Q2 | §3.4.2 |
| `… TRIGGER …` | A-Q3 | §3.4.3 |
| `… REFERENCES …` | A-Q4 | §3.4.4 |
| `… SELECT, INSERT, UPDATE, DELETE …` | A-Q8 | §3.4.5 |
| `IN SCHEMA public REVOKE SELECT, USAGE, UPDATE ON SEQUENCES` | A-Q9 | §3.5.1 |
| `IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS` (from the three API roles) | A-Q10 | §3.6.2 |
| Global `REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` (no `IN SCHEMA`) | A-Q5 | §3.6.1, §3.6.3 |

All clauses apply only to the creator role `postgres`, and every per-schema clause applies
only to `public`. The following are **not touched**:
- the `postgres` / `storage` rows;
- every `supabase_admin` and `supabase_auth_admin` row;
- every existing object.

## 4. Decision points the Project Lead must settle before authorizing

| # | Question | Recommendation | Reason |
|---|---|---|---|
| D1 | §6.1.1 requirement 3 requires a capture on **any separate migration connection**. The Supabase CLI (MIG-01) is installed locally (3.6.0), but the repository has no `supabase/config.toml`, so it is not set up. When is the CLI connection's identity checked? | **At the start of session 2, immediately before the first migration.** Record `session_user`, `current_user` and `current_setting('role')` on the CLI connection. Stop if it is not `postgres` / `postgres` / `none`. | No object is created through the CLI in session 1, so checking it immediately before migrations is fresher. Whether the CLI uses a temporary login role plus `SET ROLE` is still unverified (§6.1.1). |
| D2 | Which execution path is used for the change itself? | **The Supabase SQL Editor**, whose identity is already observed as `session_user = current_user = postgres` (§2.8.1) and is re-checked in C1. The exact SQL is retained in the baseline file for reproducibility. | A migration-file version would encode a `postgres`-specific `FOR ROLE` while the production migration principal is undecided (MIG-03). It can be decided when MIG-03 is. |
| D3 | Do you accept the R-4 determination in §6? | **Accept.** | No role currently needs `EXECUTE` on *future* `postgres`-created functions apart from `postgres` itself. Items to carry forward are listed in §6. |
| D4 | May Claude create the baseline file and update the record after the session? | **Yes**, as part of this authorization (§9). | Required by §6.1.1 requirement 5. |

## 5. Preconditions (manual, before C1)

1. **Project identity.** The browser address bar for the SQL Editor contains
   `mvmwdbmipymmevoidbyf`. **If it does not, stop.** Never run anything on the original
   project.
2. **Data API still disabled.** Data API → Overview shows "Enable Data API" off. If it is
   on, stop (§9.2).
3. **No other activity.** No one else is using the project; the Project Lead is the only
   member (§2.9.2). No dashboard Table Editor edits, migrations or other DDL take place from
   C2 until the end of C8.
4. **One sitting.** C1–C8 run in a single sitting. If the session is interrupted after C2
   and before C7, restart from C1 (§6.1.1 requirement 2).
5. **How to run each block.** Run each block **whole**: select all of it, or run with
   nothing selected. Paste the full result back to Claude. If any block reports an error,
   run `ROLLBACK;` on its own, paste the error, and stop.

## 6. R-4 determination (for D3)

R-4 requires that roles which legitimately need to execute future `postgres`-created
functions are identified before A-Q5 and A-Q10 are applied.

**Future `postgres`-created functions now planned:**
- `public.set_updated_at()` (migration 0002), a trigger function. Its triggers are created
  by `postgres`, which owns the function and keeps `EXECUTE`. No application code calls it
  directly.
- No other function, procedure or RPC is defined in `supabase/migrations`, `backend/app`
  or `src`.

**Roles:**

| Role | Needs `EXECUTE` on future `postgres` functions now? | Basis |
|---|---|---|
| `postgres` | Yes, as owner. Retained automatically. | Owner privileges; the expected global row keeps `postgres=X` |
| `anon`, `authenticated`, `service_role` | No | Data API disabled; no RPC use; the frontend never calls PostgREST for business data (`BACKEND_ARCHITECTURE.md` §2.2) |
| `app_backend` | Not yet. The role does not exist. | Created in a later session (A6). Any helper it calls will need an explicit grant. |

**Carried forward (not discharged here):**
1. **Trigger functions at fire time.** Whether a non-owner role, for example `app_backend`
   updating `users`, needs `EXECUTE` on `set_updated_at()` when the trigger fires must be
   **verified once `app_backend` exists**, before A6 is closed (§3.6.2). My understanding
   is that PostgreSQL checks `EXECUTE` only at `CREATE TRIGGER`, but this is not assumed.
2. **Future helpers.** Any future helper function (DEC-1) needs explicit grants to its
   callers.
3. **Extensions created by migration 0001.** Migration 0001 runs
   `CREATE EXTENSION IF NOT EXISTS postgis` and `… pgcrypto`.
   - PostGIS 3.3.7 is already installed (D4, Stage 4B.1), so that statement is a no-op.
   - **If C2 shows `pgcrypto` is not installed**, its functions would be created by
     `postgres` after the change and would lack `PUBLIC` `EXECUTE`. This must be raised
     before session 2. The application does not use pgcrypto functions:
     `gen_random_uuid()` is core PostgreSQL.

## 7. Session steps

Results are compared by Claude against the record. **GO / NO-GO** points are marked.

### C1 — Connection identity (read-only)

```sql
BEGIN READ ONLY;
SELECT jsonb_pretty(jsonb_build_object(
  'utc_now', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'session_user', session_user,
  'current_user', current_user,
  'role_setting', current_setting('role'),
  'application_name', current_setting('application_name'),
  'transaction_read_only', current_setting('transaction_read_only'),
  'server_version', current_setting('server_version'),
  'database', current_database(),
  'demo_items_present', to_regclass('public.demo_items') IS NOT NULL,
  'app_tables_present', (SELECT count(*) FROM pg_class
      WHERE relnamespace = 'public'::regnamespace
        AND relname IN ('users','organisations','organisation_members','listings','claims',
                        'matches','demands','notifications','activity_logs','ai_assessments'))
)) AS c1;
ROLLBACK;
```

**Expected:**
- `session_user = current_user = postgres`;
- `role_setting = none`, meaning no `SET ROLE`;
- `transaction_read_only = on`;
- `server_version` 17.x;
- `demo_items_present = true`;
- `app_tables_present = 0`.

**NO-GO** on any difference.

### C2 — Default privileges, A-Q5 items and extensions (read-only)

```sql
BEGIN READ ONLY;
SELECT jsonb_pretty(jsonb_build_object(
  'utc_now', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'default_acls', (SELECT jsonb_agg(jsonb_build_object(
        'creator', pg_get_userbyid(d.defaclrole),
        'schema', CASE WHEN d.defaclnamespace = 0 THEN '(global)'
                       ELSE d.defaclnamespace::regnamespace::text END,
        'objtype', d.defaclobjtype::text,
        'acl', d.defaclacl::text)
      ORDER BY pg_get_userbyid(d.defaclrole),
               CASE WHEN d.defaclnamespace = 0 THEN '(global)'
                    ELSE d.defaclnamespace::regnamespace::text END,
               d.defaclobjtype)
      FROM pg_default_acl d),
  'default_acl_row_count', (SELECT count(*) FROM pg_default_acl),
  'global_rows_postgres', (SELECT jsonb_agg(jsonb_build_object(
        'objtype', defaclobjtype::text, 'acl', defaclacl::text))
      FROM pg_default_acl
      WHERE defaclrole = 'postgres'::regrole AND defaclnamespace = 0),
  'acldefault_f_postgres', acldefault('f', 'postgres'::regrole::oid)::text,
  'effective_function_default_postgres', COALESCE(
      (SELECT defaclacl FROM pg_default_acl
        WHERE defaclrole = 'postgres'::regrole AND defaclnamespace = 0
          AND defaclobjtype = 'f'),
      acldefault('f', 'postgres'::regrole::oid))::text,
  'public_execute_effective', EXISTS (
      SELECT 1 FROM aclexplode(COALESCE(
          (SELECT defaclacl FROM pg_default_acl
            WHERE defaclrole = 'postgres'::regrole AND defaclnamespace = 0
              AND defaclobjtype = 'f'),
          acldefault('f', 'postgres'::regrole::oid))) x
      WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE'),
  'extensions', (SELECT jsonb_agg(jsonb_build_object(
        'name', extname, 'version', extversion,
        'schema', extnamespace::regnamespace::text,
        'owner', pg_get_userbyid(extowner)) ORDER BY extname)
      FROM pg_extension)
)) AS c2;
ROLLBACK;
```

**Expected (pre-change):**
- `default_acl_row_count = 24`, and the 24 rows equal §2.8.8 of the record, as a set,
  compared row by row including the ACL text;
- `global_rows_postgres = null`;
- `acldefault_f_postgres = {=X/postgres,postgres=X/postgres}`;
- `public_execute_effective = true`;
- `extensions` lists `postgis` 3.3.7 in `extensions`. Note whether `pgcrypto` is present
  (§6, item 3).

**NO-GO** on any difference from §2.8.8 (§6.1.1 requirement 4(e); §9.2.1).

### C3 — Existing-object fingerprint, for V-A6 (read-only)

```sql
BEGIN READ ONLY;
WITH objs AS (
  SELECT 'schema' AS kind, n.nspname AS name, '' AS sub,
         n.nspacl::text AS acl, pg_get_userbyid(n.nspowner) AS owner
    FROM pg_namespace n
   WHERE n.nspname !~ '^(pg_catalog|information_schema|pg_toast.*|pg_temp_.*)$'
  UNION ALL
  SELECT 'relation', n.nspname || '.' || c.relname, c.relkind::text,
         c.relacl::text, pg_get_userbyid(c.relowner)
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE c.relkind IN ('r','p','v','m','S','f')
     AND n.nspname !~ '^(pg_catalog|information_schema|pg_toast.*|pg_temp_.*)$'
  UNION ALL
  SELECT 'column', n.nspname || '.' || c.relname || '.' || a.attname, '',
         a.attacl::text, pg_get_userbyid(c.relowner)
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE a.attacl IS NOT NULL AND a.attnum > 0 AND NOT a.attisdropped
     AND n.nspname !~ '^(pg_catalog|information_schema|pg_toast.*|pg_temp_.*)$'
  UNION ALL
  SELECT 'function', n.nspname || '.' || p.proname || '('
           || pg_get_function_identity_arguments(p.oid) || ')',
         p.prokind::text, p.proacl::text, pg_get_userbyid(p.proowner)
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname !~ '^(pg_catalog|information_schema|pg_toast.*|pg_temp_.*)$'
)
SELECT count(*) AS objects,
       count(*) FILTER (WHERE kind = 'schema')   AS schemas,
       count(*) FILTER (WHERE kind = 'relation') AS relations,
       count(*) FILTER (WHERE kind = 'column')   AS column_acls,
       count(*) FILTER (WHERE kind = 'function') AS functions,
       md5(string_agg(kind || '|' || name || '|' || sub || '|'
                      || COALESCE(acl, '<default>') || '|' || owner,
                      E'\n' ORDER BY kind, name, sub)) AS fingerprint
  FROM objs;
ROLLBACK;
```

**Expected:** one row with counts and an MD5 fingerprint. It is recorded only, with no
expected value. The same query after C7 must return **identical** counts and fingerprint
(V-A6).

**Caveat.** Supabase services can create or alter their own objects in the background.
For example, the `realtime` service creates `realtime.messages_*` partitions. If the
post-change fingerprint differs:
1. re-run C4;
2. Claude compares the two listings and reports every difference to the Project Lead;
3. the Project Lead decides whether the difference is unrelated platform activity or a
   V-A6 failure.

A difference is never dismissed without that review.

### C4 — Existing-object full listing, for retention (read-only, export)

Run the same `objs` CTE as C3, but end it with the following instead of the aggregate:

```sql
SELECT kind, name, sub, COALESCE(acl, '<default>') AS acl, owner
  FROM objs ORDER BY kind, name, sub;
```

Wrap it in `BEGIN READ ONLY; … ROLLBACK;` as in C3. Use the SQL Editor's **Export → CSV**
and save the file. **Check that the exported row count equals C3's `objects` count.** If
the editor truncated the result, say so; the C3 fingerprint then remains the comparison
basis. The CSV contains catalog names and ACLs only, with no data rows and no credentials.

### C5 — A-Q5 runtime check, pre-change (rolled back; creates nothing permanent)

```sql
BEGIN;
CREATE SCHEMA zz_test_env03_probe;
CREATE FUNCTION zz_test_env03_probe.probe() RETURNS integer
  LANGUAGE sql AS 'SELECT 1';
SELECT jsonb_pretty(jsonb_build_object(
  'phase', 'PRE-CHANGE',
  'session_user', session_user,
  'current_user', current_user,
  'role_setting', current_setting('role'),
  'proacl', (SELECT proacl::text FROM pg_proc
              WHERE oid = 'zz_test_env03_probe.probe()'::regprocedure),
  'anon', has_function_privilege('anon', 'zz_test_env03_probe.probe()', 'EXECUTE'),
  'authenticated', has_function_privilege('authenticated', 'zz_test_env03_probe.probe()', 'EXECUTE'),
  'service_role', has_function_privilege('service_role', 'zz_test_env03_probe.probe()', 'EXECUTE'),
  'postgres', has_function_privilege('postgres', 'zz_test_env03_probe.probe()', 'EXECUTE')
)) AS c5;
ROLLBACK;
```

The schema and function exist only inside this transaction and are discarded by
`ROLLBACK`. The new schema has no schema-specific default-privilege rows, so the result
reflects only the global or built-in default (§3.6.3 item 4).

**Expected (pre-change):**
- `proacl = null`, meaning the built-in default;
- `anon`, `authenticated` and `service_role` all `true`;
- `postgres = true`;
- `session_user = current_user = postgres`, `role_setting = none`.

**NO-GO** on any other result. Report any notice or warning shown, including from event
triggers.

### C6 — Residue check (read-only)

```sql
BEGIN READ ONLY;
SELECT to_regnamespace('zz_test_env03_probe') IS NULL AS probe_schema_gone;
ROLLBACK;
```

**Expected:** `true`. Run it after every C5 / C9 probe.

### GO / NO-GO 1 — Claude's comparison

Claude compares C1, C2 and C5 with the expected values and §2.8.8, and states **GO** or
**NO-GO** in writing. **C7 is not run without a written GO from Claude and the Project
Lead's own go-ahead in chat.**

### C7 — Apply the approved changes (the only committing step)

```sql
BEGIN;

-- A-Q1 (TRUNCATE), A-Q2 (MAINTAIN), A-Q3 (TRIGGER), A-Q4 (REFERENCES),
-- A-Q8 (SELECT, INSERT, UPDATE, DELETE): future postgres-created tables in public
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON TABLES FROM anon, authenticated, service_role;

-- A-Q9: future postgres-created sequences in public
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE SELECT, USAGE, UPDATE
  ON SEQUENCES FROM anon, authenticated, service_role;

-- A-Q10: future postgres-created functions and procedures in public
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE
  ON FUNCTIONS FROM anon, authenticated, service_role;

-- A-Q5: global (all schemas) PUBLIC EXECUTE on future postgres-created functions and procedures
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE
  ON FUNCTIONS FROM PUBLIC;

SELECT jsonb_pretty(jsonb_agg(jsonb_build_object(
    'schema', CASE WHEN defaclnamespace = 0 THEN '(global)'
                   ELSE defaclnamespace::regnamespace::text END,
    'objtype', defaclobjtype::text,
    'acl', defaclacl::text)
  ORDER BY defaclnamespace, defaclobjtype)) AS c7_postgres_rows_before_commit
  FROM pg_default_acl WHERE defaclrole = 'postgres'::regrole;

COMMIT;
```

**If any error appears:** run `ROLLBACK;` on its own, paste the error, and stop. Nothing
is committed in that case.

**Expected rows for `postgres` (7):**
- `(global)` `f` = `{postgres=X/postgres}` (new);
- `public` `r` = `{postgres=arwdDxtm/postgres}`;
- `public` `S` = `{postgres=rwU/postgres}`;
- `public` `f` = `{postgres=X/postgres}`;
- the three `storage` rows **unchanged** from §2.8.8 rows 7–9.

The exact form of the new global row is an expectation, not an assumption; the actual
result is recorded.

### C8 — Verification (read-only), then repeat C2, C3, C5 and C6

```sql
BEGIN READ ONLY;
WITH api AS (
  SELECT oid FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')
),
pub AS (
  SELECT d.defaclobjtype, x.grantee, x.privilege_type
    FROM pg_default_acl d, aclexplode(d.defaclacl) x
   WHERE d.defaclrole = 'postgres'::regrole
     AND d.defaclnamespace = 'public'::regnamespace
),
glob AS (
  SELECT x.grantee, x.privilege_type
    FROM pg_default_acl d, aclexplode(d.defaclacl) x
   WHERE d.defaclrole = 'postgres'::regrole
     AND d.defaclnamespace = 0 AND d.defaclobjtype = 'f'
)
SELECT jsonb_pretty(jsonb_build_object(
  'V-A2_no_api_table_privs_public',
     NOT EXISTS (SELECT 1 FROM pub WHERE defaclobjtype = 'r' AND grantee IN (SELECT oid FROM api)),
  'V-A3_no_api_sequence_privs_public',
     NOT EXISTS (SELECT 1 FROM pub WHERE defaclobjtype = 'S' AND grantee IN (SELECT oid FROM api)),
  'A-Q10_no_api_execute_public',
     NOT EXISTS (SELECT 1 FROM pub WHERE defaclobjtype = 'f' AND grantee IN (SELECT oid FROM api)),
  'V-A4_global_function_row_exists',
     EXISTS (SELECT 1 FROM pg_default_acl WHERE defaclrole = 'postgres'::regrole
                AND defaclnamespace = 0 AND defaclobjtype = 'f'),
  'V-A4_no_public_execute_global',
     NOT EXISTS (SELECT 1 FROM glob WHERE grantee = 0 AND privilege_type = 'EXECUTE'),
  'V-A4_postgres_execute_found',
     EXISTS (SELECT 1 FROM glob WHERE grantee = 'postgres'::regrole AND privilege_type = 'EXECUTE'),
  'other_global_rows_postgres',
     (SELECT count(*) FROM pg_default_acl WHERE defaclrole = 'postgres'::regrole
         AND defaclnamespace = 0 AND defaclobjtype <> 'f'),
  'remaining_public_entries',
     (SELECT jsonb_agg(jsonb_build_object('objtype', defaclobjtype::text,
         'grantee', CASE WHEN grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(grantee) END,
         'priv', privilege_type) ORDER BY defaclobjtype, grantee, privilege_type) FROM pub)
)) AS c8;
ROLLBACK;
```

**Expected:**
- all four boolean checks `true`, plus `V-A4_postgres_execute_found = true`;
- `other_global_rows_postgres = 0`;
- `remaining_public_entries` lists only `postgres` entries.

**Then repeat:**
- **C2.** Expected:
  - 25 rows;
  - every non-`postgres` row identical to the pre-change C2, which gives V-A5 (the
    `supabase_admin` / `supabase_auth_admin` rows unchanged);
  - the `postgres` rows as listed under C7;
  - `public_execute_effective = false`.
- **C3.** Counts and fingerprint **identical** to the pre-change C3 (V-A6).
- **C5, with `'phase'` changed to `'POST-CHANGE'`.** Expected:
  - `proacl = {postgres=X/postgres}`;
  - `anon`, `authenticated` and `service_role` all `false`;
  - `postgres = true`.
- **C6.** Expected: `true`.

### GO / NO-GO 2 — Claude's verification statement

Claude states in writing whether every check passed. **Any failure stops the session**,
and the Project Lead decides whether to run the rollback (C9).

### C9 — Rollback (contingency only; run only on the Project Lead's instruction in chat)

```sql
BEGIN;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, USAGE, UPDATE ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON TABLES TO anon, authenticated, service_role;
COMMIT;
```

This restores exactly what the pre-change C2 recorded, at the same levels:
- global for `PUBLIC`;
- schema-specific for the API roles;
- no grant options.

It is valid only if the pre-change C2 matched §2.8.8, which GO / NO-GO 1 requires (§3.6.3
item 3; §7.2).

**After rollback:**
- Repeat C2. Expected: 24 rows, compared with the pre-change capture **as sets of
  `aclexplode()` entries**, because the order inside an ACL array may differ.
  - `global_rows_postgres = null` is expected. That comes from PostgreSQL source code, not
    its documentation, and is verified here.
  - A residual global row is reported to the Project Lead and not removed without
    authorization.
- Repeat C3: identical.
- Repeat C5: same results as pre-change.
- Repeat C6.

## 8. Stop conditions during the session

Stop, run `ROLLBACK;` if a transaction is open, and report to the Project Lead if any of
the following occur:
- the project reference is not `mvmwdbmipymmevoidbyf`, or the Data API is enabled;
- C1 shows any identity other than `postgres` / `postgres` / `none`, or any application
  table exists;
- C2 differs from §2.8.8 in any row, ACL entry or grantor;
- the C5 pre-change result is not as expected;
- any statement errors, or any unexpected notice appears;
- any C8 check fails, or C3 changes after C7;
- the session is interrupted between C2 and C7 (restart from C1);
- every other §9.2 condition, as re-based by §9.2.1 of the record.

## 9. After the session (Claude, documentation only)

1. **Baseline file.** Create `docs/database/baselines/TEST_ENV_03_BASELINE_<YYYYMMDD>.md`
   with:
   - the verbatim C1, C2, C3 and C5 outputs from before and after the change;
   - the C7 output;
   - the C8 output;
   - any C9 outputs;
   - the C4 CSV, saved alongside it, with its row count;
   - the exact SQL run;
   - UTC timestamps.

   It must contain no passwords, keys, tokens or connection strings.
2. **Record update.** Update the TEST-ENV-03 record (Revision 5.9). It records:
   - implementation status per decision;
   - V-A2–V-A6 and runtime-check results;
   - R-5 discharged for this implementation, if every requirement was met;
   - the R-4 determination as accepted;
   - the carried-forward items in §6.
3. Nothing is committed to Git unless the Project Lead asks.

## 10. Authorization required

Before C1, the Project Lead states in chat that session 1 is authorized as written in this
plan (Revision 1), with D1–D4 as recommended or as amended. The authorization covers C1–C8,
the §9 documentation, and C9 only if separately instructed during the session. It does
**not** cover any later session.

## 11. What remains after session 1 (for orientation only; not authorized)

Session 2:
- check the CLI migration-connection identity (D1);
- fix the `auth.users` stub in migration 0001;
- apply migrations 0001 and 0002;
- enable RLS explicitly on the application tables (B-Q1);
- confirm, after migrations, that the new tables carry no API-role grants;
- load the seed and verify row counts (the seed's direct `auth.users` inserts are
  unverified);
- give the teammate access through a project invitation, not shared credentials.

Phase 3 (data API endpoints, `app_backend`, RLS policies and DEC-1, frontend switch-over)
remains **not authorized**.
