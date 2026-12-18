# TEST-ENV-03 — Session 2 Baseline and Evidence (18 December 2026)

**Project:** `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`), PostgreSQL 17.12
**Plan:** `docs/architecture/TEST_ENV_03_SESSION_2_IMPLEMENTATION_PLAN.md`, Revision 1, with
the in-session D1 amendment
**Governing record:** `docs/architecture/TEST_ENV_03_SECURITY_CONFIGURATION_DECISION.md`,
Revision 5.10, §9.5
**Executed by:** Project Lead. SQL ran in the Supabase SQL Editor; CLI commands ran in a
local terminal. Claude prepared the statements, changed the repository files listed in §2,
and compared the results. Claude never connected to the database.
**Session window (database time):** 18 December 2026, from 08:39:18 Z (A1). E3 ran at
08:54:30 Z; Phases D, F and G carry no database timestamps.

> This file contains no passwords, access tokens, verification codes, API keys or
> connection strings. `auth.users` contents appear only as attributes of the 14 seeded IDs.
> No email address from the database is reproduced; the reserved-domain emails written by
> the seed come from the repository file.

---

## 1. Authorization and decisions

| Item | Value |
|---|---|
| Authorization | "Authorize session 2": plan Revision 1, D1–D6 as recommended |
| D1 (as amended) | Migrations applied through the **SQL Editor** (Option 2) after C4 failed to observe the CLI's push connection. The Project Lead said "Use SQL Editor". `supabase migration repair` was **not** run. |
| D2 | Guarded `auth.users` stub in migration 0001 |
| D3 | New migration `20261218000001_enable_rls.sql` |
| D4 | Option B: Auth-compatible seed rows with reserved email domains |
| D5 | Teammate invited with the **Developer** role (Project Lead's choice) |
| D6 | Claude writes this file and record Revision 5.10 |
| Preconditions | Confirmed by the Project Lead before GO A: the address bar shows `mvmwdbmipymmevoidbyf`, the Data API is off, and no one else is using the project |

## 2. Repository changes (Phase B; approved by the Project Lead, "Approve Phase B")

| File | Before (SHA-256) | After (SHA-256) | Lines |
|---|---|---|---|
| `supabase/migrations/20261217000001_initial_schema.sql` | `02d08d358e393180a4d28f98f26529a0a4583964681c28be450bd31c0f7c8c6e` | `7a00f889e1ad61e78d08fa364c1359e6af1d993d8b1774bf0ea8c25908cb3035` | 821 → 859 |
| `supabase/migrations/20261218000001_enable_rls.sql` | (new) | `77bacb6f4792eaa968254732d6473e6d96849326342cbc16fc811cd93794a52d` | 40 |
| `scripts/generate-seed-from-mock.mjs` | `690113b8f36d96e73b39637ed69eca1e3ca0855a193c1ff38641199ec6063360` | `b552426038953ac123df1780c472f84bbb8a52ae4cf33ab6230ec939c57fdfe1` | 927 → 973 |
| `supabase/seed/20261217000003_mock_seed.sql` (regenerated) | `d713623430096c8892b0339107586ef12d28d09e2b9d583d675e35e34db5a71a` | `50d08239f3632b942fb86da27cc6881e0472634a6ac809571a1f02125a0f7623` | 209 → 216 |
| `supabase/migrations/20261217000002_triggers_and_views.sql` | unchanged | `157f8d3bc78c1a9827356322673eb10f4eae841e1062fca54a34162ecbda48d8` | 172 |

**Migration 0001.**
- Deviation note 4 was added to the header.
- The `auth.users` stub is now wrapped in `DO $$ … IF to_regclass('auth.users') IS NULL THEN … END IF; … $$`.
  It gained 12 nullable Auth columns for local use.
- Nothing else in the file changed.

**Seed regeneration checks:**
- The original generator reproduced the original seed byte for byte.
- In the regenerated seed:
  - per-table row counts are identical;
  - all 85 entity UUIDs are unchanged, and the only added UUID is the all-zero `instance_id`;
  - only the 14 `auth.users` lines, the email values in the 11 `organisations` lines, and
    the header changed;
  - 15 distinct emails remain, and none uses a non-reserved domain.
- To run the original generator for this comparison, a temporary copy
  (`scripts/.orig-gen-tmp.mjs`) was created and then deleted.

**Files created by `supabase init` (C1):**

| File | SHA-256 |
|---|---|
| `supabase/config.jsonc`, 498 lines | `2c0713e4…9671c` |
| `supabase/.gitignore` | `507699eb…6919c` |
| `supabase/README.md` | `028cad90…8336f` |

None contains a secret value: the only secrets mentioned are `env(...)` references or
commented-out examples. `supabase link` also wrote `supabase/.temp/*`, which Git ignores.
Only `.temp/project-ref` was read.

## 3. Phase A: pre-checks (SQL Editor)

**A1** (08:39:18 Z):

| Key | Value |
|---|---|
| Identity | `session_user = current_user = postgres`, `role_setting = none` |
| Server version | 17.12 |
| `public_relations` | `["demo_items", "demo_items_id_seq"]` |
| `supabase_migrations_schema` | `false` |
| `default_acl_rows` | 25 |
| `global_postgres_rows` | `{"f": "{postgres=X/postgres}"}` |
| `public_postgres_rows` | `S` `{postgres=rwU/postgres}`, `f` `{postgres=X/postgres}`, `r` `{postgres=arwdDxtm/postgres}` |

All of these matched the end of session 1.

**A2:**

| Key | Value |
|---|---|
| `db_create`, `public_create`, `extensions_usage` | `true` |
| `auth_schema_create` | **`false`**, confirming D2 |
| `auth_users_insert`, `auth_users_references` | `true` |
| `auth_users_owner` | `supabase_auth_admin` |
| `auth_users_user_triggers` | `[]` |
| `auth_users_required_no_default` | `["id"]` |
| `extensions` | `postgis` 3.3.7 and `pgcrypto` 1.3, both in `extensions` |
| `ensure_rls_enabled` | `O` |

`auth.users` has 35 columns. The token columns `confirmation_token`, `recovery_token`,
`email_change_token_new` and `email_change` have no default. `email_change_token_current`,
`reauthentication_token`, `phone_change` and `phone_change_token` default to `''`.

The unique indexes on `auth.users` are:
- `users_pkey(id)`;
- partial unique indexes on the five token columns, `WHERE token !~ '^[0-9 ]*$'`, so `''`
  is excluded;
- `users_email_partial_key(email) WHERE is_sso_user = false`;
- `users_phone_key(phone)`.

**A3:** `914 | 9 | 51 | 0 | 854 | 0b062c8dea66a6da9eafdfd8f755a7ec`, identical to
session 1.

**GO / NO-GO A: GO.**

## 4. Phase C: CLI setup and identity check (terminal)

| Step | Result |
|---|---|
| C1 `supabase init` | Finished. Files listed in §2. The CLI stays at 3.6.0; the 3.7.0 notice was ignored. |
| C2 `supabase login` | Logged in. The verification code was typed in the terminal only. |
| C3 `supabase link --project-ref mvmwdbmipymmevoidbyf` | Finished. **No database password was requested.** `.temp/project-ref = mvmwdbmipymmevoidbyf`. |
| C4 `supabase db query --remote --read-only "SELECT session_user, …"` | Target printed: "project cse327-smart-food-waste-test (mvmwdbmipymmevoidbyf) · production". "Production" is Supabase's label for the main branch. Result: `supabase_read_only_user \| supabase_read_only_user \| none \| mgmt-api \| postgres \| false`. |

**Finding (MIG-04).**
- The `--read-only` query ran through the Supabase Management API as
  `supabase_read_only_user`. It did not use the direct database connection that
  `supabase db push` uses.
- The identity of the CLI's migration connection therefore remains **unverified**.
- C4 was a stop under D1.
- The Project Lead chose the SQL Editor for migrations, with no `migration repair`.

## 5. Phase D: migrations (SQL Editor)

| File | Result |
|---|---|
| `20261217000001_initial_schema.sql` | Success. No rows returned. |
| `20261217000002_triggers_and_views.sql` | The editor showed "Potential issue detected — destructive operations". This came from the 8 `DROP TRIGGER IF EXISTS` statements; 0001 creates no triggers, so each dropped nothing. Claude reviewed the warning and the Project Lead confirmed it. Success. No rows returned. |
| `20261218000001_enable_rls.sql` | Success. No rows returned. |

The CLI migration history (`supabase_migrations.schema_migrations`) was **not** created.

## 6. Phase E: verification (SQL Editor)

The first E1 run failed with `ERROR 42725: operator is not unique: text || "char"`. This
was a query defect (uncast `relkind`) in a read-only transaction, which was rolled back.
After the fix, E1 returned:

| Key | Result | Plan expectation |
|---|---|---|
| `app_tables_found` | 14 | 14 |
| `other_relations` | `["impact_stats:v"]` | same |
| `owners` | `["postgres"]` | same |
| `relation_acls` | `["<null>"]` | `{postgres=arwdDxtm/postgres}`; see the note below |
| `api_relation_privileges` | 0 | 0 |
| `column_acls` | 0 | 0 |
| `rls_enabled` / `rls_forced` / `public_policies` | 14 / 0 / 0 | same |
| `new_functions` | `["set_updated_at \| postgres \| {postgres=X/postgres}"]` | same |
| `api_function_execute` | 0 | 0 |
| `enum_types` / `user_triggers` | 16 / 8 | same |
| `fk_to_auth_users` | 11 | 1; see the note below |
| `auth_users_owner` | `supabase_auth_admin` | same |
| `platform_settings_rows` | 1 | 1 |

**Plan-expectation errors, confirmed by E1b:**

| Key | Value |
|---|---|
| `builtin_table_default_for_postgres` | `{postgres=arwdDxtm/postgres}` |
| `public_relations_with_non_null_acl` | 0 |
| `fks_from_public` | 1 |
| `fks_to_auth_users_by_source` | `auth.identities`, `auth.mfa_factors`, `auth.mfa_recovery_code_sets`, `auth.oauth_authorizations`, `auth.oauth_consents`, `auth.one_time_tokens`, `auth.scim_users`, `auth.sessions`, `auth.webauthn_challenges`, `auth.webauthn_credentials`, `users` |

- **NULL ACLs.** The merged default ACL equals PostgreSQL's built-in default for tables, so
  PostgreSQL stored a NULL ACL. The effective access is identical: owner only. Functions
  are stored explicitly because their built-in default includes `PUBLIC`.
- **Foreign keys.** The E1 count was unscoped. The 10 extra foreign keys belong to
  Supabase-managed `auth` tables.

**E2** (pre-existing objects, with session 2 objects excluded):
`914 | 9 | 51 | 0 | 854 | 0b062c8dea66a6da9eafdfd8f755a7ec`, identical to A3.

**E3** (08:54:30 Z):
- the identity and all 25 default-privilege rows are identical to A1;
- `public_relations` lists 17 names: the 14 tables, `impact_stats` and the two
  `demo_items` objects;
- `supabase_migrations_schema = false`. This is expected after the D1 amendment.

**GO / NO-GO E: GO.**

## 7. Phase F: synthetic data

**F1:** the seed ran in the SQL Editor. Success. No rows returned.

**F2:**

| Key | Result | Expected |
|---|---|---|
| `users` / `auth_users_seeded` | 14 / 14 | 14 / 14 |
| `organisations` / `organisation_members` | 11 / 10 | 11 / 10 |
| `organisation_documents` / `listing_photos` / `email_deliveries` | 0 / 0 / 0 | 0 / 0 / 0 |
| `listings` / `ai_assessments` | 13 / 2 | 13 / 2 |
| `demands` / `matches` | 2 / 3 | 2 / 3 |
| `claims` / `notifications` / `activity_logs` | 12 / 12 / 6 | 12 / 12 / 6 |
| `platform_settings` | 1 | 1 |
| `users_by_role` | admin 1, donor 7, recipient 6 | seed file: 1 / 7 / 6 |
| `impact_stats_rows` | 6 | 6, computed by Claude from the seed (4 completed claims with `collected_at`, donor and recipient sides, by month) |
| `seed_emails_not_reserved` | 0 | 0 |
| `seed_auth_null_tokens` (added) | 0 | 0 |

**F3:** Authentication → Users **loads without error** and displays 10 rows, with no
"load more" control.

**F3b** (attributes of the 14 seeded IDs; no emails): all 14 rows are uniform.
- `aud` and `role` are `authenticated`, and `instance_id` is all zeros.
- None is deleted, anonymous, SSO or banned.
- All are email-confirmed and confirmed, and none has an identity.
- `created_at` runs from 2025-01-09 to 2026-12-01 (UTC dates of Asia/Dhaka midnights).

No field distinguishes 4 rows, so the 10-row view is recorded as a **dashboard display
observation**, not a data difference. The database holds 14 rows (F2).

**GO / NO-GO F: GO.**

## 8. Phase G: teammate access

The Project Lead chose the **Developer** role for the teammate's dashboard invitation. No
password, key or connection string is shared.

A Developer can run SQL as `postgres`, which is full database control. Later sessions
therefore need the teammate to make no changes while a session runs, and the "Project Lead
is the only member" precondition no longer holds.

## 9. Not exercised and carried forward

1. **CLI migration-connection identity: unverified.** `supabase db push` and
   `supabase migration repair` must not be run against this project until that identity is
   checked. The CLI history must be repaired first:
   `20261217000001`, `20261217000002`, `20261218000001`.
2. **R1 and R2 rollbacks** were not run.
3. **Trigger-function `EXECUTE` at fire time.** Still to be verified once `app_backend`
   exists.
4. **`impact_stats` A5 `security_invoker`.** Not set.
5. **RLS policies, `app_backend` and application connection.** Phase 3, not authorized.
6. **Dashboard 10-of-14 display.** Unexplained, cosmetic.
