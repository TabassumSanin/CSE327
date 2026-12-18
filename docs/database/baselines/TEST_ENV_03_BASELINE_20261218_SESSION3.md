# TEST-ENV-03 Baseline — Session 3 Evidence (18 December 2026)

**Project:** `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`), PostgreSQL 17.12
**Plan:** `docs/architecture/TEST_ENV_03_SESSION_3_IMPLEMENTATION_PLAN.md`, Revision 1,
authorized 18 December 2026 with D1–D9 as recommended
**Record:** `docs/architecture/TEST_ENV_03_SECURITY_CONFIGURATION_DECISION.md`, Revision 5.11, §9.6
**Executed by:** the Project Lead (SQL Editor as `postgres`; `psql` as `app_backend` in their own terminal).
Claude prepared the files and statements and never connected.

> This file contains **no password, no SCRAM verifier and no connection string with
> credentials**. The pooler host is not a secret and is recorded.

## 1. Decisions in force

| # | Decision |
|---|---|
| D1 | Scope S1: read core (6 tables) + `activity_logs` insert; 12 policies |
| D2 | No admin policies (DEC-1 deferred) |
| D3 | `NOINHERIT`, zero memberships |
| D4 | Active membership checked inside each organisation policy; roster deferred |
| D5 | Password from a locally generated SCRAM verifier |
| D6 | Session pooler + local `psql` |
| D7 | Migration file run in the SQL Editor |
| D8 | Runtime credential not shared with the teammate yet |
| D9 | Claude writes the evidence and the record update |

## 2. Files

| File | Lines | SHA-256 (prefix) |
|---|---|---|
| `supabase/migrations/20261218000002_app_backend_runtime_access.sql` (new) | 157 | `5b20f1a1bc65e5b1` |
| `scripts/make_scram_verifier.py` (new) | 88 | `a2254aa01bb878d7` |
| `scripts/verify_app_backend.sql` (new) | 180 | `28ada8c1e763bd51` |

The SCRAM script's `--self-test` reproduces the RFC 7677 client proof and server
signature.

## 3. Phase A — pre-checks (SQL Editor, 09:17:20 Z)

**A1**
- `postgres` / `postgres` / `none`, 17.12
- `public_relations` 17; `supabase_migrations_schema` false
- `default_acl_rows` 25; global `f` `{postgres=X/postgres}`; `public` `S` `{postgres=rwU/postgres}`, `f` `{postgres=X/postgres}`, `r` `{postgres=arwdDxtm/postgres}`
- `public_non_null_acls` **2** (plan said 0 — plan error; see A1b)

**A1b** (follow-up): the two are the pre-existing objects, identical to the session 1 C4 rows:

| relname | kind | owner | acl |
|---|---|---|---|
| `demo_items` | r | postgres | `{postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}` |
| `demo_items_id_seq` | S | postgres | `{postgres=rwU/postgres,anon=rwU/postgres,authenticated=rwU/postgres,service_role=rwU/postgres}` |

**A2**

| Key | Value |
|---|---|
| `app_backend_exists` | false |
| `public_policies` | 0 |
| `rls_enabled_app_tables` | 14 |
| `public_schema_acl` | `{pg_database_owner=UC/pg_database_owner,=U/pg_database_owner,postgres=U/pg_database_owner,anon=U/pg_database_owner,authenticated=U/pg_database_owner,service_role=U/pg_database_owner}` (= session 1 C4) |
| `postgres_createrole` | true |
| `createrole_self_grant` | `''` |
| `password_encryption` | `scram-sha-256` |
| `seed_users` | 14 |

Preconditions confirmed by the Project Lead (address bar, Data API off, teammate told). **GO A.**

## 4. Phase B — repository changes

The three files in §2. Before Phase C, Claude dry-ran migrations 0001 (PostGIS types
replaced by `text`), 0002, `enable_rls`, the seed, this migration (twice) and the full
verification script in a throwaway local PostgreSQL 17.12 cluster, with a dummy password
set through the generator. All results were as expected. The cluster was stopped and the
dummy password deleted. Not evidence for the test project. **GO B** by the Project Lead.

## 5. Phase C — apply

The SQL Editor showed its "destructive operations" warning, caused by the 12
`DROP POLICY IF EXISTS` statements (A2: 0 policies existed). The Project Lead confirmed.
Result: **Success. No rows returned.**

## 6. Phase D — password

1. The first generator run was entered through the chat's command input, so its output
   entered the conversation transcript. **Treated as exposed.** Its verifier was applied
   once in the SQL Editor (Success).
2. The Project Lead then generated a new password in the macOS Terminal app, outside
   Claude, saved it in the macOS Passwords app, and applied the new verifier (Success).
3. A role holds one password, so the exposed one is superseded. It was never used to log
   in. Neither value is recorded anywhere in the repository.

## 7. Phase E — verification

**E1a (SQL Editor)**

| Key | Value |
|---|---|
| `role` | `login` true; `super`, `inherit`, `createrole`, `createdb`, `replication`, `bypassrls` false; `connlimit` -1 |
| `member_of` | `[]` |
| `members_of_app_backend` | `postgres admin=true inherit=false set=false` |
| `owns` | 0 |
| `table_grants` | `activity_logs:INSERT`, `claims:SELECT`, `listings:SELECT`, `organisation_members:SELECT`, `organisations:SELECT`, `platform_settings:SELECT`, `users:SELECT` |
| `public_schema_acl` | A2 value + `app_backend=U/pg_database_owner` |
| `policies` | the 12 plan §4 policies, each `TO app_backend` |
| `default_acl_rows` | 25 |

**E1b (SQL Editor, owner-computed reference)**

| label | users | organisations | organisation_members | listings | claims | platform_settings |
|---|---|---|---|---|---|---|
| I1 donor + own org | 1 4b0b112e7eab5832fac42dc771649a50 | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 1 d66f242a458bd47b89a5be1bd1fda38c | 8 38ef299229dc15adb276ebe0ae019d39 | 3 9c8a10864d58ace9e93472125e082c9c | 1 |
| I2 recipient + own org | 1 6665f567465ac698c823a0fe731d64ae | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 1 98728a9d5ae2dee7cebed68e2497c461 | 6 10031c7a85c2545ee552163a4911c300 | 1 06f9421018ee89a2f9318f633cc264a2 | 1 |
| I3 individual recipient | 1 6809f9e402c8b5de23948578bc41e302 | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 0 d41d8cd98f00b204e9800998ecf8427e | 6 10031c7a85c2545ee552163a4911c300 | 0 d41d8cd98f00b204e9800998ecf8427e | 1 |
| I4 pending member + org | 1 4aafa94542b4ce128ce521dbce30f910 | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 1 ec38fa6a6ff2c91ad6382bbb34892d21 | 6 10031c7a85c2545ee552163a4911c300 | 0 d41d8cd98f00b204e9800998ecf8427e | 1 |
| I5 spoofed org | 1 6809f9e402c8b5de23948578bc41e302 | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 0 d41d8cd98f00b204e9800998ecf8427e | 6 10031c7a85c2545ee552163a4911c300 | 0 d41d8cd98f00b204e9800998ecf8427e | 1 |
| I6 admin (no DEC-1) | 1 971dafdbcd4d07cee7e453fcc81e7ecd | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 0 d41d8cd98f00b204e9800998ecf8427e | 6 10031c7a85c2545ee552163a4911c300 | 0 d41d8cd98f00b204e9800998ecf8427e | 1 |

**E2 (`psql` as `app_backend`, session pooler `aws-1-ap-southeast-1.pooler.supabase.com:5432`, `sslmode=require`)**

The first attempt failed before connecting (a trailing `:` in the host gave a DNS error).
The second run's full output follows; it contains no secrets. It has 15 `ERROR` lines, all
expected (V6: 7, V7: 7, V8: 1). **V5 is identical to E1b on all 6 rows** (compared by
`diff`).

```text
Pager usage is off.

=== V1 identity ===
 session_user | current_user | role_setting | is_superuser | server_port | server_version 
--------------+--------------+--------------+--------------+-------------+----------------
 app_backend  | app_backend  | none         | off          |        5432 | 17.12


=== V2 effective privileges (expect exactly the 7 grants; everything else false) ===
                                                                table_privileges                                                                 
-------------------------------------------------------------------------------------------------------------------------------------------------
 activity_logs:INSERT, claims:SELECT, listings:SELECT, organisation_members:SELECT, organisations:SELECT, platform_settings:SELECT, users:SELECT

 sequence_privileges 
---------------------
 (none)

 public_usage | public_create | set_updated_at_execute | member_postgres | member_anon | member_authenticated | member_service_role | objects_owned 
--------------+---------------+------------------------+-----------------+-------------+----------------------+---------------------+---------------
 t            | f             | f                      | f               | f           | f                    | f                   |             0


=== V3 no identity set (expect every table 0 d41d8cd98f00b204e9800998ecf8427e, platform_settings 0, no error) ===
     label      |               users                |           organisations            |        organisation_members        |              listings              |               claims               | platform_settings 
----------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+-------------------
 V3 no identity | 0 d41d8cd98f00b204e9800998ecf8427e | 0 d41d8cd98f00b204e9800998ecf8427e | 0 d41d8cd98f00b204e9800998ecf8427e | 0 d41d8cd98f00b204e9800998ecf8427e | 0 d41d8cd98f00b204e9800998ecf8427e | 0


=== V4 stale setting after a committed transaction-local set (expect same as V3, no error) ===
BEGIN
 was_set 
---------
 t

COMMIT
 app_user_id_now 
-----------------
 

      label       |               users                |           organisations            |        organisation_members        |              listings              |               claims               | platform_settings 
------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+-------------------
 V4 stale setting | 0 d41d8cd98f00b204e9800998ecf8427e | 0 d41d8cd98f00b204e9800998ecf8427e | 0 d41d8cd98f00b204e9800998ecf8427e | 0 d41d8cd98f00b204e9800998ecf8427e | 0 d41d8cd98f00b204e9800998ecf8427e | 0


=== V5 identities I1-I6 (expect identical to the E1b reference, row for row) ===
BEGIN
 uid_set | org_set 
---------+---------
 t       | t

       label        |               users                |           organisations            |        organisation_members        |              listings              |               claims               | platform_settings 
--------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+-------------------
 I1 donor + own org | 1 4b0b112e7eab5832fac42dc771649a50 | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 1 d66f242a458bd47b89a5be1bd1fda38c | 8 38ef299229dc15adb276ebe0ae019d39 | 3 9c8a10864d58ace9e93472125e082c9c | 1

ROLLBACK
BEGIN
 uid_set | org_set 
---------+---------
 t       | t

         label          |               users                |           organisations            |        organisation_members        |              listings              |               claims               | platform_settings 
------------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+-------------------
 I2 recipient + own org | 1 6665f567465ac698c823a0fe731d64ae | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 1 98728a9d5ae2dee7cebed68e2497c461 | 6 10031c7a85c2545ee552163a4911c300 | 1 06f9421018ee89a2f9318f633cc264a2 | 1

ROLLBACK
BEGIN
 uid_set | org_set 
---------+---------
 t       | t

          label          |               users                |           organisations            |        organisation_members        |              listings              |               claims               | platform_settings 
-------------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+-------------------
 I3 individual recipient | 1 6809f9e402c8b5de23948578bc41e302 | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 0 d41d8cd98f00b204e9800998ecf8427e | 6 10031c7a85c2545ee552163a4911c300 | 0 d41d8cd98f00b204e9800998ecf8427e | 1

ROLLBACK
BEGIN
 uid_set | org_set 
---------+---------
 t       | t

          label          |               users                |           organisations            |        organisation_members        |              listings              |               claims               | platform_settings 
-------------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+-------------------
 I4 pending member + org | 1 4aafa94542b4ce128ce521dbce30f910 | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 1 ec38fa6a6ff2c91ad6382bbb34892d21 | 6 10031c7a85c2545ee552163a4911c300 | 0 d41d8cd98f00b204e9800998ecf8427e | 1

ROLLBACK
BEGIN
 uid_set | org_set 
---------+---------
 t       | t

     label      |               users                |           organisations            |        organisation_members        |              listings              |               claims               | platform_settings 
----------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+-------------------
 I5 spoofed org | 1 6809f9e402c8b5de23948578bc41e302 | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 0 d41d8cd98f00b204e9800998ecf8427e | 6 10031c7a85c2545ee552163a4911c300 | 0 d41d8cd98f00b204e9800998ecf8427e | 1

ROLLBACK
BEGIN
 uid_set | org_set 
---------+---------
 t       | t

        label        |               users                |           organisations            |        organisation_members        |              listings              |               claims               | platform_settings 
---------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+------------------------------------+-------------------
 I6 admin (no DEC-1) | 1 971dafdbcd4d07cee7e453fcc81e7ecd | 9 8b5ca06c96b0c60b9d629d0096ae9082 | 0 d41d8cd98f00b204e9800998ecf8427e | 6 10031c7a85c2545ee552163a4911c300 | 0 d41d8cd98f00b204e9800998ecf8427e | 1

ROLLBACK

=== V6 denied reads (expect permission denied for every statement) ===
BEGIN
psql:scripts/verify_app_backend.sql:148: ERROR:  permission denied for table demands
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:149: ERROR:  permission denied for table matches
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:150: ERROR:  permission denied for table notifications
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:151: ERROR:  permission denied for view impact_stats
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:152: ERROR:  permission denied for table demo_items
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:153: ERROR:  permission denied for schema auth
LINE 1: SELECT count(*) AS should_fail FROM auth.users;
                                            ^
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:154: ERROR:  permission denied for table activity_logs
ROLLBACK

=== V7 denied writes and escalation (expect every statement denied) ===
BEGIN
psql:scripts/verify_app_backend.sql:158: ERROR:  permission denied for table listings
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:159: ERROR:  permission denied for table users
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:160: ERROR:  permission denied for table claims
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:161: ERROR:  permission denied for table platform_settings
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:162: ERROR:  permission denied for schema public
LINE 1: CREATE TABLE public.session3_should_fail (id int);
                     ^
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:163: ERROR:  permission denied to set role "postgres"
ROLLBACK
BEGIN
psql:scripts/verify_app_backend.sql:164: ERROR:  permission denied to set role "service_role"
ROLLBACK

=== V8 audit insert (expect: first INSERT 0 1; second fails with row-level security; nothing persists) ===
BEGIN
 uid_set 
---------
 t

INSERT 0 1
ROLLBACK
BEGIN
 uid_set 
---------
 t

psql:scripts/verify_app_backend.sql:176: ERROR:  new row violates row-level security policy for table "activity_logs"
ROLLBACK

=== done ===
```

**E3 (SQL Editor)** — fingerprint with session 2 and 3 objects set aside (`public` schema
ACL compared without the `app_backend` entry):

| objects | schemas | relations | column_acls | functions | fingerprint | default_acl_rows | public postgres defaults | activity_logs rows |
|---|---|---|---|---|---|---|---|---|
| 914 | 9 | 51 | 0 | 854 | `0b062c8dea66a6da9eafdfd8f755a7ec` | 25 | `S` `{postgres=rwU/postgres}`, `f` `{postgres=X/postgres}`, `r` `{postgres=arwdDxtm/postgres}` | 6 |

**GO E** (all checks matched).

## 8. Carried forward

- DEC-1 (admin policies), A5 (`impact_stats`, `security_invoker`, DEC-2, DEC-5).
- A7 backend code: JWT verification, transactional `get_db()`, identity propagation,
  pool-isolation tests, first endpoints, `DATABASE_URL` as `app_backend`.
- Runtime credential not shared (D8). Column exposure left to the API.
- CLI migration identity (MIG-04) and history repair; MIG-03; B-Q1 SQL Editor question;
  Q-R5-5 (`demo_items`).
- Lesson: run credential-producing commands outside Claude.
