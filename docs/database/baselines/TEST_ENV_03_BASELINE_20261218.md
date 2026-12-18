# TEST-ENV-03 Baseline and Implementation Record — Session 1

**Project:** CSE327 Smart Food Waste Exchange Platform
**Environment:** Supabase **test** project `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`)
**PostgreSQL:** 17.12
**Session date:** 18 December 2026 (local). All database timestamps below are UTC
(17 December 2026, 23:25–23:3x Z).
**Performed by:** Project Lead, in the Supabase SQL Editor
(`application_name = supabase/dashboard-query-editor`). Claude prepared and compared the
statements and did not connect to the database.
**Plan:** `docs/architecture/TEST_ENV_03_SESSION_1_IMPLEMENTATION_PLAN.md`, Revision 1,
authorized by the Project Lead on 18 December 2026 with D1–D4 as recommended.
**Governing record:** `docs/architecture/TEST_ENV_03_SECURITY_CONFIGURATION_DECISION.md`.
This file is the R-5 retention location defined in §6.1.1 of that record.

> This file contains catalog output only: role names, schema and object names, and ACLs.
> It contains no data rows, passwords, API keys, tokens or connection strings. Object
> names such as `auth.refresh_tokens` or `vault.create_secret(...)` are catalog
> identifiers, not secret values.

---

## 1. Outcome

**All checks passed.** A-Q1–A-Q5 and A-Q8–A-Q10 are implemented in the test project and
verified. **No rollback was run.**

| Check | Result |
|---|---|
| Preconditions | Project `mvmwdbmipymmevoidbyf` confirmed in the address bar; Data API "Enable Data API" off. Both confirmed by the Project Lead. |
| C1 identity | `session_user = current_user = postgres`, `role = none`, read-only on, 17.12, `demo_items` present, 0 application tables |
| C2 vs reference (§2.8.8) | 24 of 24 rows identical: creator, schema, type, ACL and grantor |
| GO / NO-GO 1 | **GO** |
| C7 commit | Applied in one transaction. The result matched expectation exactly. |
| C8: V-A2, V-A3, A-Q10, V-A4 (×3) | All `true`; no other global `postgres` rows; only `postgres` entries remain in the `public` rows |
| Post-change C2: V-A5 | 18 `supabase_admin` / `supabase_auth_admin` rows unchanged; 3 `postgres` / `storage` rows unchanged; only the intended 3 rows changed and 1 row was added |
| Post-change C3: V-A6 | Fingerprint identical before and after: 914 objects, `0b062c8dea66a6da9eafdfd8f755a7ec` |
| C5 runtime check (§3.6.3 item 4) | Before: API roles `true`. After: API roles `false`. `postgres` `true` throughout. |
| C6 residue | Probe schema absent after both probes |
| Notices or warnings | None reported |
| GO / NO-GO 2 | **PASS** |

## 2. Pre-change capture (R-5, §6.1.1)

### 2.1 C1 — connection identity (23:25:18 Z)

```json
{
    "utc_now": "2026-12-17T23:25:18Z",
    "database": "postgres",
    "current_user": "postgres",
    "role_setting": "none",
    "session_user": "postgres",
    "server_version": "17.12",
    "application_name": "supabase/dashboard-query-editor",
    "app_tables_present": 0,
    "demo_items_present": true,
    "transaction_read_only": "on"
}
```

### 2.2 C2 — default privileges, A-Q5 items, extensions (23:25:57 Z)

**`pg_default_acl`: 24 rows, identical to record §2.8.8.**

| # | Creator | Schema | Type | ACL |
|---|---|---|---|---|
| 1 | `postgres` | `public` | `S` | `{postgres=rwU/postgres,anon=rwU/postgres,authenticated=rwU/postgres,service_role=rwU/postgres}` |
| 2 | `postgres` | `public` | `f` | `{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}` |
| 3 | `postgres` | `public` | `r` | `{postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}` |
| 4 | `postgres` | `storage` | `S` | `{postgres=rwU/postgres,anon=rwU/postgres,authenticated=rwU/postgres,service_role=rwU/postgres}` |
| 5 | `postgres` | `storage` | `f` | `{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}` |
| 6 | `postgres` | `storage` | `r` | `{postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}` |
| 7 | `supabase_admin` | `extensions` | `S` | `{postgres=r*w*U*/supabase_admin}` |
| 8 | `supabase_admin` | `extensions` | `f` | `{postgres=X*/supabase_admin}` |
| 9 | `supabase_admin` | `extensions` | `r` | `{postgres=a*r*w*d*D*x*t*m*/supabase_admin}` |
| 10 | `supabase_admin` | `graphql` | `S` | `{postgres=rwU/supabase_admin,anon=rwU/supabase_admin,authenticated=rwU/supabase_admin,service_role=rwU/supabase_admin}` |
| 11 | `supabase_admin` | `graphql` | `f` | `{postgres=X/supabase_admin,anon=X/supabase_admin,authenticated=X/supabase_admin,service_role=X/supabase_admin}` |
| 12 | `supabase_admin` | `graphql` | `r` | `{postgres=arwdDxtm/supabase_admin,anon=arwdDxtm/supabase_admin,authenticated=arwdDxtm/supabase_admin,service_role=arwdDxtm/supabase_admin}` |
| 13 | `supabase_admin` | `graphql_public` | `S` | `{postgres=rwU/supabase_admin,anon=rwU/supabase_admin,authenticated=rwU/supabase_admin,service_role=rwU/supabase_admin}` |
| 14 | `supabase_admin` | `graphql_public` | `f` | `{postgres=X/supabase_admin,anon=X/supabase_admin,authenticated=X/supabase_admin,service_role=X/supabase_admin}` |
| 15 | `supabase_admin` | `graphql_public` | `r` | `{postgres=arwdDxtm/supabase_admin,anon=arwdDxtm/supabase_admin,authenticated=arwdDxtm/supabase_admin,service_role=arwdDxtm/supabase_admin}` |
| 16 | `supabase_admin` | `public` | `S` | `{postgres=rwU/supabase_admin,anon=rwU/supabase_admin,authenticated=rwU/supabase_admin,service_role=rwU/supabase_admin}` |
| 17 | `supabase_admin` | `public` | `f` | `{postgres=X/supabase_admin,anon=X/supabase_admin,authenticated=X/supabase_admin,service_role=X/supabase_admin}` |
| 18 | `supabase_admin` | `public` | `r` | `{postgres=arwdDxtm/supabase_admin,anon=arwdDxtm/supabase_admin,authenticated=arwdDxtm/supabase_admin,service_role=arwdDxtm/supabase_admin}` |
| 19 | `supabase_admin` | `realtime` | `S` | `{postgres=rwU/supabase_admin,dashboard_user=rwU/supabase_admin}` |
| 20 | `supabase_admin` | `realtime` | `f` | `{postgres=X/supabase_admin,dashboard_user=X/supabase_admin}` |
| 21 | `supabase_admin` | `realtime` | `r` | `{postgres=a*r*wdDxtm/supabase_admin,dashboard_user=arwdDxtm/supabase_admin}` |
| 22 | `supabase_auth_admin` | `auth` | `S` | `{postgres=rwU/supabase_auth_admin,dashboard_user=rwU/supabase_auth_admin}` |
| 23 | `supabase_auth_admin` | `auth` | `f` | `{postgres=X/supabase_auth_admin,dashboard_user=X/supabase_auth_admin}` |
| 24 | `supabase_auth_admin` | `auth` | `r` | `{postgres=arwdDxtm/supabase_auth_admin,dashboard_user=arwdDxtm/supabase_auth_admin}` |

**A-Q5 items (§3.6.3 item 1):**

| Item | Value |
|---|---|
| `global_rows_postgres` | `null`: no global row |
| `acldefault('f', postgres)` | `{=X/postgres,postgres=X/postgres}` |
| Effective function default | `{=X/postgres,postgres=X/postgres}`, the built-in default |
| `PUBLIC` `EXECUTE` effective | `true`, granted by the built-in default |

**Extensions:**

| Name | Version | Schema | Owner |
|---|---|---|---|
| `pg_stat_statements` | 1.11 | `extensions` | `postgres` |
| `pgcrypto` | 1.3 | `extensions` | `postgres` |
| `plpgsql` | 1.0 | `pg_catalog` | `supabase_admin` |
| `postgis` | 3.3.7 | `extensions` | `supabase_admin` |
| `supabase_vault` | 0.3.2 | `vault` | `supabase_admin` |
| `uuid-ossp` | 1.1 | `extensions` | `postgres` |

`pgcrypto` and `postgis` are already installed, so migration 0001's
`CREATE EXTENSION IF NOT EXISTS` statements will be no-ops. That closes R-4 carry-forward
item 3 in the plan.

### 2.3 C3 — existing-object fingerprint (V-A6 basis)

| objects | schemas | relations | column_acls | functions | fingerprint |
|---|---|---|---|---|---|
| 914 | 9 | 51 | 0 | 854 | `0b062c8dea66a6da9eafdfd8f755a7ec` |

The scope is every schema other than `pg_catalog`, `information_schema`, `pg_toast*` and
`pg_temp_*`. The schemas present are `auth`, `extensions`, `graphql`, `graphql_public`,
`pgbouncer`, `public`, `realtime`, `storage` and `vault`.

### 2.4 C4 — full existing-object listing

- **Retained as:** `TEST_ENV_03_BASELINE_20261218_C4_existing_objects.csv`, in this folder
  (SHA-256 `788383e7aa27a968cac2a8a2969fafc084444f4ea532a77d18f0bb1bd7bf1d29`).
- **Size:** 914 data rows (854 functions, 51 relations, 9 schemas).
- **Completeness:** the MD5 of the rows joined in export order is
  `0b062c8dea66a6da9eafdfd8f755a7ec`, identical to C3, so the export is complete.
- **Owners:**

  | Owner | Objects |
  |---|---|
  | `supabase_admin` | 769 |
  | `postgres` | 55 |
  | `supabase_storage_admin` | 34 |
  | `supabase_auth_admin` | 32 |
  | `supabase_realtime_admin` | 22 |
  | `pgbouncer` | 1 |
  | `pg_database_owner` | 1 |

### 2.5 C5 — runtime check, pre-change (rolled back), and C6

```json
{"phase": "PRE-CHANGE", "session_user": "postgres", "current_user": "postgres",
 "role_setting": "none", "proacl": null,
 "anon": true, "authenticated": true, "service_role": true, "postgres": true}
```

C6: `probe_schema_gone = true`. No notice or warning.

## 3. Change applied (C7, the only committing step)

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

-- (in-transaction SELECT of the postgres rows; output below)
COMMIT;
```

**Output before commit:** the `postgres` rows, 7 in total.

| Schema | Type | ACL |
|---|---|---|
| `(global)` | `f` | `{postgres=X/postgres}` |
| `public` | `S` | `{postgres=rwU/postgres}` |
| `public` | `f` | `{postgres=X/postgres}` |
| `public` | `r` | `{postgres=arwdDxtm/postgres}` |
| `storage` | `S` | unchanged (row 4 above) |
| `storage` | `f` | unchanged (row 5 above) |
| `storage` | `r` | unchanged (row 6 above) |

The other statements of the session (C1–C6, C8) are exactly as in plan §7. C8 is a
read-only query, and C5 runs inside `BEGIN … ROLLBACK`.

## 4. Post-change verification

### 4.1 C8 — privilege checks

```json
{
  "V-A2_no_api_table_privs_public": true,
  "V-A3_no_api_sequence_privs_public": true,
  "A-Q10_no_api_execute_public": true,
  "V-A4_global_function_row_exists": true,
  "V-A4_no_public_execute_global": true,
  "V-A4_postgres_execute_found": true,
  "other_global_rows_postgres": 0,
  "remaining_public_entries": "12 entries, all grantee postgres: S {SELECT, UPDATE, USAGE}; f {EXECUTE}; r {DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE}"
}
```

### 4.2 C2 repeated (23:34:33 Z) — V-A5

- **Row count:** 25.
- **Compared with the pre-change capture:**
  - **Removed (3):** the original `postgres` / `public` rows `S`, `f` and `r` that granted
    the API roles.
  - **Added (4):** `postgres` / `(global)` / `f` = `{postgres=X/postgres}`; `postgres` /
    `public` / `S` = `{postgres=rwU/postgres}`; `postgres` / `public` / `f` =
    `{postgres=X/postgres}`; `postgres` / `public` / `r` = `{postgres=arwdDxtm/postgres}`.
  - **Unchanged:** all 18 `supabase_admin` / `supabase_auth_admin` rows (V-A5) and the 3
    `postgres` / `storage` rows.
- **A-Q5 items after the change:**
  - `global_rows_postgres` = `[{"objtype": "f", "acl": "{postgres=X/postgres}"}]`;
  - effective function default `{postgres=X/postgres}`;
  - `public_execute_effective = false`.
- **Extensions:** unchanged.

### 4.3 C3 repeated — V-A6

| objects | schemas | relations | column_acls | functions | fingerprint |
|---|---|---|---|---|---|
| 914 | 9 | 51 | 0 | 854 | `0b062c8dea66a6da9eafdfd8f755a7ec` |

Identical to the pre-change capture, so no existing object or privilege changed.

### 4.4 C5 repeated (runtime check, rolled back) and C6

```json
{"phase": "POST-CHANGE", "session_user": "postgres", "current_user": "postgres",
 "role_setting": "none", "proacl": "{postgres=X/postgres}",
 "anon": false, "authenticated": false, "service_role": false, "postgres": true}
```

C6: `probe_schema_gone = true`. No notice or warning was reported.

## 5. Items verified, and items still open

**Verified this session:**
- **The new global row.** It was expected to read `{postgres=X/postgres}`, and it does.
- **A-Q5 at runtime.** A newly created `postgres` function is not executable by `anon`,
  `authenticated` or `service_role`.

**Not exercised:**
- **Rollback (C9)** was not run. The expectation that rollback removes the global row
  therefore remains unverified (record §3.6.3 item 3).

**Carried forward (unchanged):**
1. **Migration-connection identity.** The Supabase CLI connection is checked at the start
   of session 2 (D1).
2. **Trigger functions at fire time.** Whether they need `EXECUTE` for non-owner roles is
   verified once `app_backend` exists.
3. **Future helpers.** Any future helper function (DEC-1) needs explicit grants to its
   callers.
4. **Out of scope and unchanged.** The `postgres` / `storage` defaults, the
   `supabase_admin` defaults and existing objects. That includes `public.demo_items`, whose
   disposition is open under Q-R5-5.
