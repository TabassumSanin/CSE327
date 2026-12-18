# TEST-ENV-03 — Test Environment Security Configuration Decision Record

**Project:** CSE327 Smart Food Waste Exchange Platform
**Decision ID:** TEST-ENV-03
**Date:** 8 December 2026
**Decision authority:** Project Lead (Nasib)
**Status:** Approved — Decision A approved by Project Lead, 13 December 2026
**Revision:** 5.17 — Revision 5.17 (19 December 2026) records collection session 1: pickup details, pickup codes and completed collection through three new `SECURITY DEFINER` functions in `app_private`, verified signed in against the test project (§9.12; changes listed at §2.24). Revision 5.16 (19 December 2026) records listings session 1: listing submission and administrator review through four new `SECURITY DEFINER` functions in `app_private`, and an authorized admin test account, verified signed in against the test project (§9.11; changes listed at §2.23). Revision 5.15 (18 December 2026) records frontend claims session 1: the live listing page with a reserve form and the live "My Reservations" page, with read-only response fields added to `/api/v1`, verified signed in against the test project (§9.10; changes listed at §2.22). Revision 5.14 (18 December 2026) records claims session 1: the first write path (reserve, confirm, cancel and expiry of claims) through `SECURITY DEFINER` functions in `app_private`, one new policy (P13) and a logged one-time repair of three seed counters, verified end to end against the test project (§9.9; changes listed at §2.21). Revision 5.13 (18 December 2026) records frontend session 1: Supabase email sign-in in the Next.js app and the first screen reading live listings through `/api/v1`, verified end to end against the test project (§9.8; changes listed at §2.20). Revision 5.12 (18 December 2026) records A7 session 1: Supabase JWT verification and the first RLS-backed read endpoints, verified end to end against the test project (§9.7; changes listed at §2.19). Revision 5.11 (18 December 2026) records test-project session 3: the `app_backend` runtime role, its grants and the first 12 RLS policies (§9.6; changes listed at §2.18). Revision 5.10 (18 December 2026) records test-project session 2: the application schema, explicit RLS and the synthetic seed (§9.5; changes listed at §2.17). Revision 5.9 (18 December 2026) records the implementation and verification of Decision A in the test project, session 1 (§9.4; changes listed at §2.16). Revision 5.8 (18 December 2026) records the Project Lead's review of stop condition 5(a) and the re-basing of the first two §9.2 bullets (§9.2.1; changes listed at §2.15). Revision 5.7 (18 December 2026) records the Project Lead's approval of the R-5 discharge rule (§6.1.1), which resolves Q-R5-4 (changes listed at §2.14). Revision 5.6 (18 December 2026) records the Project Lead's approval of the A-Q5 baseline, verification and rollback rule (§3.6.3), which resolves Q-R5-7 (changes listed at §2.13). Revision 5.5 (18 December 2026) records the Project Lead's approval of **A-Q10** (§3.6.2, `public` only), which resolves Q-R5-3 (changes listed at §2.12). Revision 5.4 (18 December 2026) records the Project Lead's approval of **A-Q9** (§3.5.1), which resolves Q-R5-2 (changes listed at §2.11). Revision 5.3 (18 December 2026) records the Project Lead's approval of **A-Q8** (§3.4.5), which resolves Q-R5-1 (changes listed at §2.10). Revision 5.2 (18 December 2026) records the fact-finding results for Q-R5-5, Q-R5-6 and Q-R5-8 (§2.9; changes listed at §2.9.7). Revision 5 (18 December 2026) recorded a live-catalog correction (§2.8). Revision 5.1 (18 December 2026) applies a read-only review of Revision 5: it corrects §2.8, revises the §3.3 and §3.6 notices, adds notices at §1, §6.2, §7.2, §9.1 and §9.2, and revises §8 and §9.1 (changes listed at §2.8.7). Revision 4 recorded the Decision A approval (13 December 2026).
**Review status:** Two §9.2 stop conditions are met. **Project Lead review is required** before any implementation step is considered (§2.8.4 item 5). No approval, status or date of A-Q1–A-Q5, B-Q1 or B-Q2 is changed.

> **This document records security configuration decisions only. It is not
> implementation authorization.** Decision A has been approved by the Project Lead on
> 13 December 2026, strictly as a policy decision and strictly limited to A-Q1, A-Q2,
> A-Q3, A-Q4 and A-Q5 (§3.4.1–§3.4.4, §3.6.1). Decision B has been acknowledged as not
> applicable in its original form, and the B-Q1 and B-Q2 questions have been decided
> (§4.4.1, §4.4.2). No SQL has been executed against the test project by this
> documentation task.
> No Supabase setting, database object, role, grant, privilege, policy, trigger or
> function has been created or modified. No test, build, migration or database command
> has been run in connection with this record.
>
> **This approval is a policy decision only.** It does not authorize SQL execution, any
> database change, any migration, any role or grant change, any trigger or function change,
> or any implementation. See §8 and §9.3.
>
> TEST-ENV-03 is documented **only in this file**. It has deliberately **not** been added
> to any architectural decision register, roadmap, environment decision record or other
> repository document. Those documents remain unchanged and continue to reflect the
> decisions they already recorded.

> **Revision 5.3 (18 December 2026).** A further sub-decision, **A-Q8**, was approved by the
> Project Lead on 18 December 2026, strictly as a policy decision (§3.4.5). The statement
> above about the 13 December 2026 approval is unchanged. Implementation of A-Q8 is NOT
> AUTHORIZED. A-Q8 is likewise recorded only in this file.

> **Revision 5.4 (18 December 2026).** A further sub-decision, **A-Q9** (sequence
> privileges, §3.5.1), was approved by the Project Lead on 18 December 2026, strictly as a
> policy decision. Implementation is NOT AUTHORIZED. It is recorded only in this file.

> **Revision 5.5 (18 December 2026).** A further sub-decision, **A-Q10** (function
> `EXECUTE` in `public`, §3.6.2), was approved by the Project Lead on 18 December 2026,
> strictly as a policy decision. Implementation is NOT AUTHORIZED. It is recorded only in
> this file.

> **Revision 5.6 (18 December 2026).** The Project Lead approved the rule for A-Q5's
> baseline, verification and rollback (§3.6.3), resolving Q-R5-7. This includes a required
> runtime check, approved in principle only. It completes the review of §9.2 stop
> condition 5(b). **Stop condition 5(a) still requires Project Lead review.**
> Implementation is NOT AUTHORIZED.

> **Revision 5.7 (18 December 2026).** The Project Lead approved the rule defining what
> discharges R-5 (§6.1.1), resolving Q-R5-4. The 18 December 2026 capture is a reference
> observation only. **R-5 is not discharged.** Implementation is NOT AUTHORIZED.

> **Revision 5.8 (18 December 2026).** The Project Lead recorded the review of stop
> condition 5(a) (§9.2.1). **Both §9.2 stop conditions noted in the Review status line
> above have now been reviewed.** That line is retained unaltered. R-4 and R-5 remain
> undischarged, and implementation is NOT AUTHORIZED.

> **Revision 5.9 (18 December 2026).** **Decision A (A-Q1–A-Q5, A-Q8–A-Q10) is implemented
> and verified in the test project only** (session 1, §9.4). The earlier "Implementation is
> NOT AUTHORIZED" statements are retained as written. They continue to apply to every
> other environment and to all later steps.

> **Revision 5.10 (18 December 2026).** **Test-project session 2 is complete** (§9.5).
> - The application schema (14 tables, 1 view, 1 function, 8 triggers, 16 types) is
>   applied, with RLS explicitly enabled on all 14 tables and no policies.
> - The synthetic seed is loaded.
> - Every new object is owned by `postgres` and grants no privilege to `anon`,
>   `authenticated` or `service_role`.
> - The identity of the Supabase CLI's migration connection remains **unverified**.

> **Revision 5.11 (18 December 2026).** **Test-project session 3 is complete** (§9.6).
> - The runtime role `app_backend` exists: `LOGIN`, non-owner, `NOBYPASSRLS`,
>   `NOINHERIT`, no memberships, with a password set from a locally generated SCRAM
>   verifier.
> - It holds `SELECT` on 6 tables and `INSERT` on `activity_logs`, and nothing else.
> - 12 fail-closed RLS policies key on the transaction-local `app.user_id` and `app.org_id`.
> - A connection as `app_backend` through the session pooler was verified against an
>   owner-computed reference for six identities.
> - This was a **scoped Phase 3 authorization for the test project only**. A6 remains OPEN.

> **Revision 5.12 (18 December 2026).** **A7 session 1 is complete** (§9.7). The backend
> verifies Supabase access tokens (ES256, project JWKS) and sets `app.user_id` per
> transaction as `app_backend`. A real sign-in on the test project returned only the
> caller's rows through `/api/v1`. No database object, role, grant or policy changed. One
> synthetic Auth user and profile were added. A7 remains OPEN.

> **Revision 5.13 (18 December 2026).** **Frontend session 1 is complete** (§9.8). The
> Next.js app signs in through Supabase Auth, takes the role only from `/api/v1/me`, and
> the recipient "Available food" screen shows live listings that matched an owner-side
> reference. No database object, role, grant or policy changed. One synthetic Auth user
> and profile (`a7.recipient@example.com`) were added. A5, A6 and A7 remain OPEN.

> **Revision 5.14 (18 December 2026).** **Claims session 1 is complete** (§9.9). Recipients
> acting for a verified organisation can reserve, confirm and cancel food through
> `/api/v1/claims`. Every write goes through one of five `SECURITY DEFINER` functions in the
> new `app_private` schema; `app_backend` still has **no** table write grant (design
> decision CL1-D2, §9.9). New objects: the schema, the five functions and policy P13. Data:
> three seed counters repaired with audit rows, six stale claims expired, one test
> membership and one cancelled test claim. The established fingerprint is unchanged.
> A5, A6 and A7 remain OPEN.

> **Revision 5.15 (18 December 2026).** **Frontend claims session 1 is complete** (§9.10). A
> signed-in recipient can open a live listing, reserve, confirm and cancel in the web app.
> The backend gained read-only response fields that use the existing RLS policies. No
> database object, role, grant or policy changed. Data: three test claims, none active. A5,
> A6 and A7 remain OPEN.

> **Revision 5.16 (19 December 2026).** **Listings session 1 is implemented and verified**
> (§9.11). A donor can submit food and an administrator can approve or reject it. Four
> functions were added to `app_private`; no table grant or policy changed. The administrator
> check inside them is for the **test environment only**, and DEC-1 stays open. A5, A6 and A7
> remain OPEN.

> **Revision 5.17 (19 December 2026).** **Collection session 1 is implemented and verified**
> (§9.12). A confirmed recipient gets a pickup code and the donor completes the collection with
> it. Three functions were added to `app_private`; no table grant or policy changed. A5, A6 and
> A7 remain OPEN.

---

## 1. Purpose

Record the proposed security configuration decisions for the newly created Supabase test
project, revised against the read-only inspection carried out in the Supabase SQL Editor.

> **Revision 5.1 notice (18 December 2026).** The first bullet below and the sentence "This
> revision corrects those assumptions" describe an inspection whose default-privilege
> results the live catalog of 18 December 2026 contradicts. The text below is retained
> unaltered. See §2.8.

The original revision of this record rested on a prior, partially incorrect description of
the test project's configuration. The inspection established that:

- the default privileges for objects created by `postgres` in `public` differ from what was
  previously reported;
- an automatic RLS event trigger `ensure_rls` and the function `public.rls_auto_enable()`
  it invokes **do exist** in the inspected project, and were confirmed present by the
  complete event-trigger census recorded under B-Q2 (§4.4.2).

This revision corrects those assumptions. It is limited to two environment-level controls:

1. Default privileges for future objects created by `postgres` in the `public` schema.
2. Automatic RLS activation behavior — **the original proposal remains withdrawn**, and
   the B-Q1 and B-Q2 questions that gated Decision A's approval have been decided
   (§4.4.1, §4.4.2).

**Decision A is approved as a policy decision** (§8). This approval is not authorization
for application schema implementation, migrations, or Phase 3.

### 1.1 Standing project status

The following remain unchanged by this document and are recorded here only to prevent
misreading this record as gate-closing work:

- **A5, A6 and A7 remain OPEN — NOT VERIFIED.**
- **Stage 4B.1 remains NOT CLOSED.**
- **Stage 4B.2 / Phase 3 remains NOT AUTHORIZED.**

---

## 2. Verified environment and inspection basis

### 2.1 Connection

| Item | Inspected value |
|---|---|
| Project | `cse327-smart-food-waste-test` |
| Project reference | `mvmwdbmipymmevoidbyf` |
| Connected database | `postgres` |
| Connected role | `postgres` |
| PostgreSQL version | 17.12 |
| Version number | `170012` |

All inspection was performed read-only in the Supabase SQL Editor by the Project Lead.

### 2.2 Observed default privileges — `postgres` as creator, `public` schema

> **Revision 5 correction (18 December 2026).** The live catalog contradicts this
> subsection. `pg_default_acl` for creator `postgres` in `public` grants `anon`,
> `authenticated` and `service_role` **all eight** table privileges (`arwdDxtm`: `INSERT`,
> `SELECT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN`), sequence
> `rwU` and function `X`. The table below is retained unaltered as the historical record of
> the earlier inspection. The current evidence is at §2.8.

The returned output showed the following table privileges for `anon`, `authenticated` and
`service_role`:

| Privilege | Present in `postgres` / `public` table default? |
|---|---|
| `SELECT` | **Not shown** |
| `INSERT` | **Not shown** |
| `UPDATE` | **Not shown** |
| `DELETE` | **Not shown** |
| `MAINTAIN` | Shown |
| `REFERENCES` | Shown |
| `TRIGGER` | Shown |
| `TRUNCATE` | Shown |

The returned output showed **no sequence privileges** and **no function privileges** for
these three API roles in the `postgres` / `public` rows.

### 2.3 Observed default privileges — `supabase_admin` as creator

For objects created by `supabase_admin`, the returned output showed:

| Object type | Privileges shown for `anon`, `authenticated`, `service_role` |
|---|---|
| Tables | CRUD **and** additional table privileges |
| Sequences | `SELECT`, `UPDATE`, `USAGE` |
| Functions | `EXECUTE` |

These are Supabase-managed defaults. **They are recorded here for context only. This
decision does not propose changing them**, and no change to them is authorized. See §5.

### 2.4 Observed `public` schema privileges

| Grantee | Schema privilege | Grantable |
|---|---|---|
| `PUBLIC` | `USAGE` | false |
| `anon` | `USAGE` | false |
| `authenticated` | `USAGE` | false |
| `service_role` | `USAGE` | false |
| `postgres` | `USAGE` | false |
| `pg_database_owner` | `CREATE`, `USAGE` | false |

The three API roles hold schema `USAGE`, **not** schema `CREATE`. Schema-level `USAGE`
does not by itself establish table-level row access. No change to schema privileges is
proposed on the basis of this query.

### 2.5 Observed event triggers

A complete read-only census of event triggers returned **seven** enabled triggers
(`Enabled - origin`):

| Trigger | Event | Enabled | Owner | Function |
|---|---|---|---|---|
| `ensure_rls` | `ddl_command_end` | O | `postgres` | `public.rls_auto_enable()` |
| `issue_graphql_placeholder` | `sql_drop` | O | `supabase_admin` | `set_graphql_placeholder()` |
| `issue_pg_cron_access` | `ddl_command_end` | O | `supabase_admin` | `grant_pg_cron_access()` |
| `issue_pg_graphql_access` | `ddl_command_end` | O | `supabase_admin` | `grant_pg_graphql_access()` |
| `issue_pg_net_access` | `ddl_command_end` | O | `supabase_admin` | `grant_pg_net_access()` |
| `pgrst_ddl_watch` | `ddl_command_end` | O | `supabase_admin` | `pgrst_ddl_watch()` |
| `pgrst_drop_watch` | `sql_drop` | O | `supabase_admin` | `pgrst_drop_watch()` |

**An enabled `ensure_rls` event trigger exists**, attached to `public.rls_auto_enable()`,
firing on `ddl_command_end`, owned by `postgres`. The six remaining triggers are
Supabase-managed. **None of these seven triggers is modified, disabled or dropped by this
decision** (§4.4.1).

### 2.6 Observed `public.rls_auto_enable()`

The function attached to the `ensure_rls` event trigger **exists**. Its catalog properties
are:

| Property | Observed value |
|---|---|
| Schema | `public` |
| Name | `rls_auto_enable()` |
| Owner | `postgres` |
| Security | `SECURITY DEFINER` |
| `search_path` | `pg_catalog` |
| Event | `ddl_command_end` |

The function is attached to the `ensure_rls` event trigger, and its behavior on qualifying
table-creation commands in the `public` schema is described at §4.4.2.

**The runtime effectiveness of this function and its event trigger is UNVERIFIED.** No
runtime test has been performed against the test project, and no such test is authorized
by this record. See §4.4.2 and §6.4.

### 2.7 Correcting the previous revision's claims

> **Revision 5 correction (18 December 2026).** The live catalog **contradicts** the first
> two conclusions of this subsection. The `postgres` / `public` defaults **do** carry the
> API-role CRUD privileges, and sequence and function defaults **are** present for the API
> roles. On those two points, the earlier revision's statements summarized in the first
> paragraph below match the live catalog. That earlier revision is **not** Revision 2:
> the second paragraph below records that Revision 2 stated the opposite on the third
> point. Its revision number is not recorded in this file. The third conclusion
> (`ensure_rls` present and enabled) is consistent with the live catalog. The text below
> is retained unaltered for the audit trail. See §2.8.

The previous revision of this record stated that API-role CRUD privileges were still
present in the `postgres` defaults, that sequence `SELECT`/`USAGE`/`UPDATE` and function
`EXECUTE` defaults were present, and that an `ensure_rls` trigger with
`public.rls_auto_enable()` was present and enabled.

**The inspection contradicts the first two statements and confirms the third.** The
`postgres` / `public` table defaults do not carry the API-role CRUD privileges, and the
sequence and function defaults are as recorded at §2.2. The `ensure_rls` trigger and
`public.rls_auto_enable()` function **are** present and enabled, as recorded at §2.5 and
§2.6. Revision 2 of this record stated the opposite on that third point; this revision
supersedes it.

### 2.8 Revision 5 — live catalog correction (18 December 2026)

**Status:** factual correction of the inspected state. **It changes no decision.** Decision
A (A-Q1–A-Q5), B-Q1 and B-Q2 keep their recorded statuses and dates. Nothing in this
subsection approves or authorizes anything.

#### 2.8.1 Inspection basis

| Item | Value |
|---|---|
| Date | 18 December 2026 |
| Project | `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`) |
| Performed by | Project Lead, in the Supabase SQL Editor |
| Session | `session_user = current_user = postgres`; `application_name = supabase/dashboard-query-editor`; SSL on |
| Write protection | Each of the six queries (Q1–Q6) was issued wrapped in `BEGIN READ ONLY … ROLLBACK`. `transaction_read_only = on` was confirmed **only in the Q1 output**. For Q2–Q6, execution inside the read-only transaction is as instructed but not confirmed. A fallback of running only the `SELECT` was offered and would have bypassed the wrapper. Every Q1–Q6 statement is a `SELECT` on catalogs and built-in functions, so none could write in either case. |
| Queries | Six catalog-only `SELECT`s (Q1–Q6) reading `pg_roles`, `pg_auth_members`, `pg_database`, `pg_extension`, `pg_namespace`, `pg_class`, `pg_attribute`, `pg_attrdef`, `pg_type`, `pg_constraint`, `pg_indexes`, `pg_trigger`, `pg_proc`, `pg_event_trigger`, `pg_policies`, `pg_default_acl`, `pg_stat_ssl` and `aclexplode(relacl)`, plus `current_setting()`, `version()`, `inet_server_port()`, `to_regclass()`, `has_schema_privilege()` and `has_table_privilege()`. A seventh query (migration-ledger contents) was **not run**, because Q2 had already shown both ledger tables absent. No user, authentication or application rows were read. |
| Changes made | None. No DDL, DML, grant, setting or Supabase configuration change. |

#### 2.8.2 Default privileges observed (complete `pg_default_acl` result)

**`postgres` as creator, schema `public`:**

| Object type | Observed ACL |
|---|---|
| Tables (`r`) | `postgres=arwdDxtm`, `anon=arwdDxtm`, `authenticated=arwdDxtm`, `service_role=arwdDxtm` (grantor `postgres`) |
| Sequences (`S`) | `postgres=rwU`, `anon=rwU`, `authenticated=rwU`, `service_role=rwU` (grantor `postgres`) |
| Functions (`f`) | `postgres=X`, `anon=X`, `authenticated=X`, `service_role=X` (grantor `postgres`) |

`a` = `INSERT`, `r` = `SELECT`, `w` = `UPDATE`, `d` = `DELETE`, `D` = `TRUNCATE`,
`x` = `REFERENCES`, `t` = `TRIGGER`, `m` = `MAINTAIN`; `U` = `USAGE`; `X` = `EXECUTE`.

**`supabase_admin` as creator, schema `public`:** tables `arwdDxtm`, sequences `rwU`, and
functions `X`, each for `postgres`, `anon`, `authenticated` and `service_role`. This is
consistent with §2.3.

**Global rows (`defaclnamespace = 0`):** **none present.** Consistent with §3.6.

**What the absence of a global row means (Revision 5.1).** PostgreSQL documents that a
global `pg_default_acl` entry, where present, *overrides* the hard-wired default
privileges, and that a per-schema entry *adds to* the global or hard-wired defaults. With
no global row for `postgres`, the hard-wired defaults therefore apply to objects
`postgres` creates. For functions and procedures, those defaults include `EXECUTE` for
`PUBLIC`. The global `PUBLIC` `EXECUTE` default that A-Q5 addresses is therefore **in
effect**, granted by the hard-wired default and not by an explicit row. This conclusion
rests on the catalog observation together with documented PostgreSQL semantics. **It has
not been tested at runtime.** §3.6's statement that the absence of a row "does not prove"
the absence of the implicit default remains literally true, but it understates the
position. See §2.8.4 item 5 and Q-R5-7.

> **Revision 5.6 (18 December 2026).** Q-R5-7 is resolved. For A-Q5, the baseline records
> `PUBLIC` `EXECUTE` as granted by the built-in default where no global row exists, and a
> runtime check is required (§3.6.3).

**Other schemas:**
- `storage` (creator `postgres`) carries the same API-role table, sequence and function
  defaults as `public`.
- `auth` defaults (creator `supabase_auth_admin`) grant `postgres` and `dashboard_user` only.
- `graphql`, `graphql_public`, `realtime` and `extensions` rows are Supabase-managed
  (creator `supabase_admin`).

The schema-specific `storage` rows are outside A-Q1–A-Q4, which are limited to `public`.
**A-Q5 is global**, however, and covers future `postgres`-created functions and procedures
in every schema. The explicit `storage` function row granting `EXECUTE` to `anon`,
`authenticated` and `service_role` is not removed by A-Q5, for the same reason as the
`public` row (§2.8.4 item 3). The `supabase_auth_admin` and `supabase_admin` rows are
outside Decision A (A-Q7).

The full 24-row result is reproduced verbatim at §2.8.8.

#### 2.8.3 What the correction changes in this record

| Location | Earlier statement | Live catalog (18 December 2026) |
|---|---|---|
| §2.2 | Table `SELECT`, `INSERT`, `UPDATE`, `DELETE` "Not shown" | **Present** for `anon`, `authenticated`, `service_role` |
| §2.2 | No sequence or function privileges for the API roles | **Present:** sequences `rwU`, functions `X` |
| §2.7 | "do not carry the API-role CRUD privileges" | **Contradicted.** On these two points, an earlier revision's statements (not Revision 2; revision number not recorded) match the live catalog |
| §3.1 | Table defaults limited to `MAINTAIN`, `REFERENCES`, `TRIGGER`, `TRUNCATE` | **All eight** table privileges present |
| §3.3 note | Revocation of the four CRUD privileges "already is" satisfied | **Not satisfied** |
| §3.5 note | Sequence revocation "appears already satisfied" | **Not satisfied** |
| §3.6 | Function defaults discussed only as the global / implicit `PUBLIC` question; A-Q6 proposes no schema-specific revocation | **Explicit schema-specific rows** in `public` and `storage` grant `EXECUTE` to `anon`, `authenticated` and `service_role`. **No global row**, so the hard-wired `PUBLIC` `EXECUTE` default applies (§2.8.2) |
| §6.2 V-A2, V-A3 | Expected results: all eight table privileges and all three sequence privileges absent | Present now. See §2.8.4 item 6 |
| §9.2 | Stop conditions not met | **Two stop conditions met** (§2.8.4 item 5) |
| §2.4, §2.5, §2.6 | Schema ACL, seven event triggers, `rls_auto_enable()` catalog properties | **Consistent with the live catalog.** The runtime behaviour of `ensure_rls` was not examined (§4.4.2 finding 11) |

**Cause of the discrepancy:** **UNDETERMINED.** The query behind the earlier §2.2 result is
not recorded in this file. It cannot be established from the available evidence whether
that query or its output was filtered or misread, or whether the defaults changed after the
earlier inspection. Both possibilities remain open.

> **Revision 5.2 (18 December 2026).** Probable cause identified with high confidence: an
> error in reading or summarizing the earlier output, not a change in the database. Not
> proven. See §2.9.3.

#### 2.8.4 Consequences for Decision A (recorded, not decided)

1. **Whether CRUD revocation is approved is unclear, because the record is internally
   inconsistent.** Both readings are supported by the text:
   - **Narrow reading.** §3.4.1–§3.4.4 and the §8 approved-scope table approve exactly one
     table privilege each: `TRUNCATE`, `MAINTAIN`, `TRIGGER`, `REFERENCES`. §8 states the
     approval is "strictly limited to A-Q1, A-Q2, A-Q3, A-Q4 and A-Q5". On this reading,
     `SELECT`, `INSERT`, `UPDATE` and `DELETE` are not approved for revocation. Implemented
     on this reading, Decision A would **leave full CRUD defaults** for `anon`,
     `authenticated` and `service_role` on future tables created by `postgres` in `public`.
   - **Broad reading.** §3.3 lists all eight privileges as "Intended to be revoked" and
     states that "Every table privilege listed above is approved for revocation". The §3.3
     implementation boundary refers to revoking "the eight listed privileges". §6.2 V-A2
     expects all eight absent, and §7.2 describes rolling back all eight.

   The §3.3 note treated the four CRUD privileges as already absent. That may explain why no
   separate CRUD sub-decision was recorded, but the record does not say so. **Until the
   Project Lead resolves Q-R5-1, no implementation may rely on the broad reading**, because
   §8 limits the approval strictly to A-Q1–A-Q5 and §9.2's final rule requires explicit
   approval of the relevant decision. *Revision 5.3: resolved. The narrow reading is
   confirmed for 13 December 2026, and the CRUD revocation is approved as A-Q8 (§3.4.5).*
2. **Sequence defaults are live and unapproved.** §3.5 is NOT APPROVED, and its premise
   ("already satisfied") is contradicted. §6.2 V-A3 and §7.2 nonetheless describe the
   sequence revocation as if it formed part of the implementation (item 6).
   *Revision 5.4: resolved. The sequence proposal is approved as A-Q9 (§3.5.1).*
3. **A-Q5 does not remove the schema-specific function grants.** A-Q5 revokes only the
   global `PUBLIC` `EXECUTE` default. The explicit `postgres` rows for `public` **and
   `storage`** grant `EXECUTE` directly to the three API roles. Global and schema-specific
   defaults are additive (§3.2 D3), so A-Q5 does not subtract them. A-Q6 recorded that no
   schema-specific function revocation was proposed, and §9.1 lists A-Q6 as resolved.
   **Q-R5-3 therefore reopens A-Q6.** *Revision 5.5: resolved for `public` by A-Q10
   (§3.6.2). `storage` is excluded.*
4. **Potential exposure if application tables were created now (conditional).** Every table
   whose effective creating role is `postgres` (§3.2.1) in `public` would receive full CRUD
   for `anon`, `authenticated` and `service_role`. The following qualify this:
   - `anon` and `authenticated` cannot log in (Q6: `rolcanlogin = false`). They are reached
     only through Supabase API services that switch into them. Whether the test project's
     Data API is enabled was **not established** by this inspection (Q-R5-8). §5 lists
     enabling it as not authorized. *Revision 5.2: established as **disabled** on 18
     December 2026, so the exposure is latent (§2.9.2).*
   - `service_role` holds `BYPASSRLS`, so RLS does not constrain it.
   - Under B-Q1, protection for the other two roles would rest on explicit RLS from the
     approved migration process. The repository's initial schema migration contains no RLS
     statements, and the runtime effectiveness of `ensure_rls` remains UNVERIFIED (§4.4.2).
   - `TRUNCATE` is not subject to RLS.
5. **Two §9.2 stop conditions are met.**
   - (a) "The live catalog differs from the results recorded in §2", and the `postgres` /
     `public` rows "contain the CRUD … or sequence privileges". This is shown directly by
     the catalog.
   - (b) "The captured baseline shows that the global `PUBLIC` `EXECUTE` default is granted
     to `PUBLIC` by a mechanism other than an explicit global default-privilege row". No
     global row exists, so the `PUBLIC` `EXECUTE` default is the hard-wired one (§2.8.2).
     This is met on catalog evidence plus documented PostgreSQL semantics, not on a
     runtime test.

   Project Lead review is required before any implementation step is considered.
   *Revision 5.6: the review of (b) is recorded as completed by the Q-R5-7 decision
   (§3.6.3). (a) still requires Project Lead review.*
   *Revision 5.8: the review of (a) is recorded as completed (§9.2.1). Both (a) and (b) have
   now been reviewed.*
6. **§6.2 and §7.2 are inconsistent with the approved scope on the live baseline.**
   - V-A2 expects `SELECT`, `INSERT`, `UPDATE` and `DELETE` to be absent. On the narrow
     reading of item 1, an implementation of only A-Q1–A-Q4 would **fail V-A2**.
   - V-A3 expects the sequence privileges to be absent, but the sequence proposal is NOT
     APPROVED (§3.5). An implementation of the approvals would **fail V-A3**.
   - §7.2 describes rollback of CRUD and sequence revocations that are not approved on the
     narrow reading.
   - These sections stand or fall with Q-R5-1 and Q-R5-2. They are annotated in place but
     not amended.

#### 2.8.5 Existing objects observed (outside Decision A)

`public.demo_items` (table, owner `postgres`, RLS enabled and not forced, no policies) and a
sequence `public.demo_items_id_seq` exist. The sequence's link to the table is inferred
from its name; sequence ownership was not queried. Neither object is part of the
repository schema. Their grants match the §2.8.2 defaults: full table privileges and
sequence `rwU` for `anon`, `authenticated` and `service_role`. Existing objects are outside
Decision A (§3.4.1–§3.4.4). Their origin is undetermined. No action on them is proposed or
authorized here.

> **Revision 5.2 (18 December 2026).** Origin established: created and populated in a
> dashboard session as `postgres` on 17 December 2026, 16:07–16:08 UTC. The sequence
> belongs to the identity column `id`. Disposition remains a Project Lead decision. See
> §2.9.4.

#### 2.8.6 Relationship to R-5

**R-5 is not recorded as discharged.** Whether any capture discharges R-5 is a Project Lead
decision (Q-R5-4). The table compares the R-5 / §6.1 criteria with what the 18 December
2026 inspection provides:

| R-5 / §6.1 / §6.2 criterion | Status of the 18 December 2026 evidence |
|---|---|
| `postgres` / `public` default rows for tables, sequences and functions | **Captured** (§2.8.2, verbatim at §2.8.8) |
| Presence or absence of global rows | **Captured:** absent. The consequence is open (§2.8.2, Q-R5-7) |
| `supabase_admin` creator rows for comparison | **Captured,** verbatim at §2.8.8 |
| Grantor information (§7.2) | **Captured** for every row, at §2.8.8 |
| Retained | **Partly.** The default-privilege rows are reproduced at §2.8.8. Whether this file is an acceptable retention location is undecided. The raw Q1–Q6 output is not retained elsewhere in the repository. |
| `session_user`, `current_user` and `SET ROLE` on **every** connection through which objects may be created (§6.1, V-A8) | **SQL Editor only.** Not captured for the connection the Supabase CLI migration would use (MIG-01, MIG-02, MIG-04) |
| Existing-object privileges, for comparison under V-A6 | **Partly.** `public` relations only (`demo_items` and its sequence). Function ACLs and objects in other schemas reached by A-Q5 were not captured. |

**Evidence still missing before Q-R5-4 can be answered:**

1. `session_user` and `current_user`, and whether `SET ROLE` is issued, on the actual
   migration connection.
2. An agreed retention location for the verbatim baseline output, with its timestamp.
3. A freshness rule. §3.3 requires re-verification "immediately before any
   implementation", so a capture taken now cannot stand in for that.
4. Existing-object privileges, including function ACLs, in every schema that A-Q5 reaches
   (V-A6).
5. Identification of the legitimate `EXECUTE` grantees. This is required by R-4, which no
   catalog capture addresses.
6. Until the cause of the discrepancy is known (Q-R5-6), a second capture at a later date,
   to detect platform drift.

> **Revision 5.2 (18 December 2026).** Q-R5-6 now has a probable cause, and no top-level
> change to these defaults is recorded since the project was created. That reduces item 6
> but does not remove it. Items 1–5 are unchanged. See §2.9.6 item 3.

> **Revision 5.7 (18 December 2026): Q-R5-4 resolved.** The Project Lead decided that the
> 18 December 2026 capture does **not** discharge R-5. It remains a reference observation.
> R-5 is discharged only by a fresh, complete capture taken in the same authorized session,
> immediately before the change, on the actual connections (§6.1.1). §6.1.1 addresses items
> 1–4 and 6. Item 5 remains with R-4. **R-5 is not discharged.**

#### 2.8.7 Changes made by Revision 5.1 (18 December 2026)

Revision 5.1 applies the findings of a read-only review of Revision 5. It changes **no
approval, status or date** of A-Q1–A-Q5, B-Q1 or B-Q2, and authorizes nothing.

| Revision 5 text | Revision 5.1 change |
|---|---|
| §2.7 notice and §2.8.3 attributed the earlier statements to "Revision 2" | Corrected: an earlier revision, not Revision 2; number not recorded |
| §2.8.1 stated that every query ran inside the read-only transaction | Qualified: confirmed only for Q1; catalog list completed; Q7 not run |
| §2.8.2 described the missing global row only as "does not prove absence"; stated that `storage` rows are outside Decision A | Implicit `PUBLIC` `EXECUTE` default now in effect (documented semantics, not runtime-tested); `storage` function row within A-Q5's reach |
| §2.8.4 item 1 stated as fact that CRUD revocation is not approved | Both readings recorded; narrow reading governs until Q-R5-1 is resolved |
| §2.8.4 item 4 stated an unqualified exposure | Made conditional on the effective creating role, Data API status, and role login |
| §2.8.4 item 5 recorded one stop condition | Second stop condition (A-Q5 baseline) added |
| — | §2.8.4 item 6 added: §6.2 V-A2/V-A3 and §7.2 inconsistency |
| §2.8.5 "its sequence" | Link marked as inferred |
| §2.8.6 claimed to "record every `pg_default_acl` row" | Replaced by the criteria table, the missing-evidence list and the verbatim §2.8.8 |
| Notices only at §2.2, §2.7, §3.1, §3.3, §3.5, §3.6 | §3.3 and §3.6 notices revised; notices added at §1, §6.2, §7.2, §9.1 (A-Q6) and §9.2 |
| §8 included the factual correction row; Q-R5 labels inconsistent | §8 rows revised (§8); Q-R5-4 and Q-R5-7 added |
| §9.1 Q-R5-1 to Q-R5-6 | Q-R5-1, Q-R5-3, Q-R5-4, Q-R5-5, Q-R5-6 revised; Q-R5-7 and Q-R5-8 added; each marked as decision or fact-finding |

#### 2.8.8 Verbatim default-privilege output (Q6, 18 December 2026)

Reproduced from the Q6 output in the order returned. `schema` is
`defaclnamespace::regnamespace`, and a global row would read `(global)`; none was returned.

| # | Creator | Schema | Object type | ACL |
|---|---|---|---|---|
| 1 | `postgres` | `public` | `r` | `{postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}` |
| 2 | `postgres` | `public` | `f` | `{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}` |
| 3 | `postgres` | `public` | `S` | `{postgres=rwU/postgres,anon=rwU/postgres,authenticated=rwU/postgres,service_role=rwU/postgres}` |
| 4 | `supabase_admin` | `public` | `S` | `{postgres=rwU/supabase_admin,anon=rwU/supabase_admin,authenticated=rwU/supabase_admin,service_role=rwU/supabase_admin}` |
| 5 | `supabase_admin` | `public` | `r` | `{postgres=arwdDxtm/supabase_admin,anon=arwdDxtm/supabase_admin,authenticated=arwdDxtm/supabase_admin,service_role=arwdDxtm/supabase_admin}` |
| 6 | `supabase_admin` | `public` | `f` | `{postgres=X/supabase_admin,anon=X/supabase_admin,authenticated=X/supabase_admin,service_role=X/supabase_admin}` |
| 7 | `postgres` | `storage` | `r` | `{postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}` |
| 8 | `postgres` | `storage` | `f` | `{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}` |
| 9 | `postgres` | `storage` | `S` | `{postgres=rwU/postgres,anon=rwU/postgres,authenticated=rwU/postgres,service_role=rwU/postgres}` |
| 10 | `supabase_auth_admin` | `auth` | `r` | `{postgres=arwdDxtm/supabase_auth_admin,dashboard_user=arwdDxtm/supabase_auth_admin}` |
| 11 | `supabase_auth_admin` | `auth` | `S` | `{postgres=rwU/supabase_auth_admin,dashboard_user=rwU/supabase_auth_admin}` |
| 12 | `supabase_auth_admin` | `auth` | `f` | `{postgres=X/supabase_auth_admin,dashboard_user=X/supabase_auth_admin}` |
| 13 | `supabase_admin` | `graphql_public` | `S` | `{postgres=rwU/supabase_admin,anon=rwU/supabase_admin,authenticated=rwU/supabase_admin,service_role=rwU/supabase_admin}` |
| 14 | `supabase_admin` | `graphql_public` | `r` | `{postgres=arwdDxtm/supabase_admin,anon=arwdDxtm/supabase_admin,authenticated=arwdDxtm/supabase_admin,service_role=arwdDxtm/supabase_admin}` |
| 15 | `supabase_admin` | `graphql_public` | `f` | `{postgres=X/supabase_admin,anon=X/supabase_admin,authenticated=X/supabase_admin,service_role=X/supabase_admin}` |
| 16 | `supabase_admin` | `extensions` | `r` | `{postgres=a*r*w*d*D*x*t*m*/supabase_admin}` |
| 17 | `supabase_admin` | `extensions` | `f` | `{postgres=X*/supabase_admin}` |
| 18 | `supabase_admin` | `extensions` | `S` | `{postgres=r*w*U*/supabase_admin}` |
| 19 | `supabase_admin` | `graphql` | `r` | `{postgres=arwdDxtm/supabase_admin,anon=arwdDxtm/supabase_admin,authenticated=arwdDxtm/supabase_admin,service_role=arwdDxtm/supabase_admin}` |
| 20 | `supabase_admin` | `graphql` | `f` | `{postgres=X/supabase_admin,anon=X/supabase_admin,authenticated=X/supabase_admin,service_role=X/supabase_admin}` |
| 21 | `supabase_admin` | `graphql` | `S` | `{postgres=rwU/supabase_admin,anon=rwU/supabase_admin,authenticated=rwU/supabase_admin,service_role=rwU/supabase_admin}` |
| 22 | `supabase_admin` | `realtime` | `S` | `{postgres=rwU/supabase_admin,dashboard_user=rwU/supabase_admin}` |
| 23 | `supabase_admin` | `realtime` | `f` | `{postgres=X/supabase_admin,dashboard_user=X/supabase_admin}` |
| 24 | `supabase_admin` | `realtime` | `r` | `{postgres=a*r*wdDxtm/supabase_admin,dashboard_user=arwdDxtm/supabase_admin}` |

The grantor follows the `/` in each entry. A `*` marks a privilege held with grant option.

### 2.9 Revision 5.2 — fact-finding results (18 December 2026)

**Status:** factual record of fact-finding for Q-R5-5, Q-R5-6 and Q-R5-8. **It changes no
decision.** A-Q1–A-Q5, B-Q1 and B-Q2 keep their recorded statuses and dates. Nothing in
this section approves or authorizes anything.

#### 2.9.1 Basis

| Source | Performed by | What it read |
|---|---|---|
| Supabase dashboard, test project only | Project Lead, view only | **Integrations → Data API**, Overview and Settings tabs; organization **Team** page. No setting was changed. |
| Q8 | Project Lead, SQL Editor, `BEGIN READ ONLY … ROLLBACK` | `pg_stat_statements` rows whose statement text contains "default privileges", `demo_items` or `pg_default_acl`. Text containing "password", "secret" or "token" was excluded, and each text was truncated to 600 characters. Literal values are normalized to `$n` by the extension. **No table rows were read.** |
| Q9 | Project Lead, SQL Editor, `BEGIN READ ONLY … ROLLBACK` | `pg_stat_statements` configuration and counters only |
| Supabase documentation | Reviewer, public web pages | Behaviour of the Data API settings (§2.9.3) |
| Project Lead's recollection | Project Lead | Asked whether the setting had been changed or `demo_items` created after 13 December: **"unknown / not confirmed"** |

**Q9 result (`pg_stat_statements` coverage):**

| Setting | Value | Meaning |
|---|---|---|
| `stats_reset` (from Q8) | 2026-12-07 19:43:11 UTC | Start of the recorded history, at about the time the project was created |
| `track_utility` (from Q8) | `on` | DDL and other utility statements are recorded |
| `track` | `top` | Only top-level statements are recorded. Statements executed inside functions, `DO` blocks or event triggers are **not** recorded separately. |
| `max` / `entries` | 5000 / 812 | Well below capacity |
| `dealloc` | 0 | **No entries have been evicted** since `stats_reset` |

So the absence of a matching **top-level** statement since 2026-12-07 19:43:11 UTC is
reliable. A statement executed **inside** a function, called by a top-level statement whose
text does not match the Q8 filters, would not appear.

#### 2.9.2 Q-R5-8 — Data API status: **answered**

| Item | Finding | Evidence |
|---|---|---|
| Data API (REST) | **Disabled.** Overview: "Enable Data API" off. Settings: "Data API is disabled", and its settings cannot be configured while it is disabled. | Project Lead, dashboard, 18 December 2026 |
| GraphQL | The `pg_graphql` extension is **not installed** (Q1 extension list), so the GraphQL API is very likely unavailable | Catalog-verified (Q1). Unavailability is an inference. |
| Team access | The Project Lead is the **only** member with access | Project Lead, dashboard |

**Consequence for §2.8.4 item 4.** The API-role grants in §2.8.2 cannot currently be reached
through the Data API: Supabase documents that when it is disabled, none of the REST
endpoints respond, regardless of grants or RLS. The grants remain a **latent** exposure.
They would take effect for every table created under the current defaults if the Data API
were enabled. Whether other Supabase services (Realtime, Storage) reach the `public` grants
is **NOT VERIFIED**. Enabling the Data API remains not authorized (§5).

#### 2.9.3 Q-R5-6 — cause of the §2.2 discrepancy: **probable cause identified**

**Statement history (Q8, Q9):**

| First seen (UTC) | Role | Statement (summarized; normalized text) |
|---|---|---|
| 2026-12-07 19:44:47 | `supabase_admin`, `supabase_storage_admin` | Supabase platform setup of the `realtime` and `storage` schemas, including `ALTER DEFAULT PRIVILEGES` **for `supabase_admin` in `realtime`** and **for `supabase_storage_admin` in `storage`** |
| 2026-12-07 19:53:24 | `postgres` | `SELECT pg_get_userbyid(d.defaclrole) AS owner_role, n.nspname AS schema_name, d.defaclobjtype AS object_type, d.defaclacl AS default_privileges FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace WHERE n.nspname = $1 ORDER BY owner_role, object_type limit $2` |
| 2026-12-07 19:57:59 | `postgres` | `SELECT CASE d.defaclobjtype WHEN $1 THEN $2 WHEN $3 THEN $4 WHEN $5 THEN $6 END AS object_type, a.grantee::regrole AS granted_to, string_agg( a.privilege_type, $7 ORDER BY a.privilege_type ) AS privileges FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) a WHERE d.defaclrole = $8::regrole AND d.defaclnamespace = $9::regnamespace AND a.grantee IN ( $10::regrole, $11::regrole, $12::regrole ) GROUP BY d.defaclobjtype, a.grantee ORDER BY object_type, granted_to limit $13` |
| 2026-12-17 16:07:40 | `postgres` | `CREATE TABLE public.demo_items (…)` (§2.9.4) |
| 2026-12-17 22:21:08 | `postgres` | The default-privilege inspection query recorded in §2.8 (Q6). 22:21 UTC on 17 December is 18 December in time zones of UTC+2 and later. |

**Findings:**

1. **No top-level statement changed the `postgres` / `public` default privileges** between
   2026-12-07 19:43:11 UTC and the Q8 run. The only recorded `ALTER DEFAULT PRIVILEGES`
   statements are the 19:44:47 UTC platform setup for other creator roles and schemas. No
   statement matching the documented "Automatically expose new tables" revoke or grant
   appears, and no entries were evicted (§2.9.1).
2. **The two 7 December queries are very probably the earlier inspection behind §2.2.**
   They are the only `pg_default_acl` queries in the history apart from the 18 December
   inspection. 19:53–19:57 UTC on 7 December is 8 December in time zones of UTC+5 and
   later, matching this record's date. Their literal parameters (schema, role, grantees,
   labels) were normalized away and **cannot be recovered**.
3. **`public.demo_items` received full API-role table grants on 17 December** without any
   recorded `GRANT` statement (§2.8.5, §2.9.4). This is consistent with the full CRUD
   defaults of §2.8.2 already being in effect then.
4. **The earlier §2.2 result matches no documented Supabase state.** The Data API
   "Automatically expose new tables" setting, when off, removes `SELECT`, `INSERT`,
   `UPDATE` and `DELETE` from new tables in `public` but keeps sequence `UPDATE`, and does
   not change function `EXECUTE`. §2.2 recorded no sequence or function privileges. The
   setting also cannot be configured while the Data API is disabled (§2.9.2).

**Assessment:** **probable cause, held with high confidence but not proven.** The default
privileges for `postgres` in `public` were very probably the same at the time of the 7–8
December inspection as on 18 December. The §2.2 observation most probably arose from how the
output of the earlier queries was read or summarized, not from a change in the database.

**Residual uncertainty:**
- A change executed inside a function, called by a top-level statement whose text does not
  match the Q8 filters, would not appear (`track = top`).
- The earlier queries' parameters are unknown, so the earlier output cannot be reconstructed.
- No audit trail records who acted in the dashboard.

#### 2.9.4 Q-R5-5 — origin of `public.demo_items`: **origin established; disposition open**

| First seen (UTC) | Statement (normalized; no values recorded) |
|---|---|
| 2026-12-17 16:07:40 | `CREATE TABLE public.demo_items (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL, description text, quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0), price_cents integer NOT NULL DEFAULT 0 CHECK (price_cents >= 0), is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())` |
| 2026-12-17 16:07:40 | `CREATE INDEX demo_items_name_idx ON public.demo_items (name)` |
| 2026-12-17 16:07:47 onward | Paged row-browsing and size-estimate queries consistent with the dashboard Table Editor |
| 2026-12-17 16:08:08 | One `INSERT INTO public.demo_items (name, description, quantity, price_cents) VALUES …` of **four rows**. The values were not recorded, and the rows were not read. |

**Findings:**
- `demo_items` was created and populated by the `postgres` role on 17 December 2026 at
  16:07–16:08 UTC, in what the statement patterns indicate was a Supabase dashboard
  session. This is **after** the 7–8 December inspection.
- The Project Lead is the only team member (§2.9.2). The session was therefore made with
  the Project Lead's account, or by a tool using its access. The Project Lead does not
  confirm it from memory. Who acted is an inference.
- The identity column `id` explains `demo_items_id_seq`, recorded in §2.8.5 as inferred
  from its name.
- The table is a scratch or sample table, unrelated to the repository schema.

**Disposition:** keeping or dropping `demo_items` is a **Project Lead decision**, outside
this record's scope (§1). Dropping it, or changing its grants, would be a database change
requiring separate authorization. It holds four rows of sample data.

#### 2.9.5 Observation bearing on B-Q2 (`ensure_rls` at runtime)

- `demo_items` was created by a plain top-level `CREATE TABLE` in `public` by `postgres`
  (§2.9.4), which does not itself enable RLS.
- Its RLS is enabled (18 December inspection).
- No top-level statement enabling RLS on it was recorded, and no history was evicted.
- A statement executed inside the event-trigger function would not be recorded
  (`track = top`).

This is **consistent with `ensure_rls` → `public.rls_auto_enable()` having fired** and
enabled RLS on `demo_items`.

**Evidence level: observational, fairly strong.** It is **not** a controlled runtime test
under §6.4, and it does not establish behaviour for other commands (`CREATE TABLE AS`,
`SELECT INTO`), other schemas, or failure handling. **B-Q2's status and finding 11
("Runtime effectiveness remains explicitly UNVERIFIED") are unchanged** unless the Project
Lead decides otherwise. B-Q1 is unchanged: application tables must still have RLS
explicitly enabled and verified through the approved migration process.

#### 2.9.6 Consequences recorded (not decided)

1. **Observations from the 7–8 December inspection that the 18 December inspection did
   not re-confirm are to be treated as unconfirmed.** Q-R5-6's probable cause is an error
   in reading or summarizing that inspection's output.
   - Re-confirmed on 18 December: §2.3–§2.6 and B-Q2 findings 1–7.
   - **Not re-confirmed:** B-Q2 findings 8, 9 and 10, which describe what
     `public.rls_auto_enable()` does (§4.4.2). The 18 December inspection did not read the
     function's body.
   - Supabase's Event Triggers guide describes a function of the same name with that
     behaviour. Whether this project's function body matches it was not checked.
2. **Q-R5-1 to Q-R5-3 are unaffected.** The live defaults (§2.8.2) have most probably been
   in place since the project was created. Decision A was approved on a §2.2 baseline that
   did not reflect them.
3. **R-5 (Q-R5-4).** The default privileges appear stable since creation, which reduces
   item 6 of the §2.8.6 missing-evidence list (a second capture to detect drift). It does
   not remove it, because a dashboard or platform action could still change the defaults
   without leaving a top-level SQL record attributable to a person. Items 1–5 are
   unchanged, including the freshness rule (item 3).
4. **The record's own risk statements stand as written.** The exposure in §2.8.4 item 4 is
   latent while the Data API remains disabled (§2.9.2).

#### 2.9.7 Changes made by Revision 5.2 (18 December 2026)

| Location | Change |
|---|---|
| Header | Revision line updated |
| §2.9 | New: fact-finding results (this section) |
| §2.8.3, §2.8.4 item 4, §2.8.5, §2.8.6 | Revision 5.2 pointers added. Revision 5 / 5.1 text retained unaltered. |
| §4.4.2 | Revision 5.2 notice: findings 8–10 not re-confirmed; §2.9.5 observation; B-Q2 status unchanged |
| §9.1 | Revision 5.2 status notice for Q-R5-4, Q-R5-5, Q-R5-6 and Q-R5-8 |

### 2.10 Revision 5.3 — A-Q8 recorded (18 December 2026)

The Project Lead approved **A-Q8** on 18 December 2026, resolving Q-R5-1. A-Q8 revokes
`SELECT`, `INSERT`, `UPDATE` and `DELETE` from `anon`, `authenticated` and `service_role`
on future tables created by `postgres` in `public`. The Project Lead also recorded that the
13 December 2026 approval covered only A-Q1–A-Q5. **A-Q8 is a policy decision only;
implementation is NOT AUTHORIZED.** No approval, status or date of A-Q1–A-Q5, B-Q1 or B-Q2
is changed.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the header statement |
| §2.8.4 item 1 | Resolution pointer appended |
| §3 | Notice after the Decision A status |
| §3.3 | Resolution added to the Revision 5 / 5.1 notice |
| §3.4.5 | **New:** A-Q8 approved decision |
| §6.2 | Revision 5.3 notice: V-A2 matches approved decisions; V-A3 depends on Q-R5-2 |
| §7.2 | Revision 5.3 notice on the CRUD rollback |
| §8 | A-Q8 row added; Q-R5-1 row marked resolved; notice after the 13 December 2026 scope table |
| §9.1 | A-Q8 resolution paragraph; Revision 5.3 status notice |
| §9.3.2, §9.3.4 | R-5 and implementation authorization stated to apply to A-Q8 |

### 2.11 Revision 5.4 — A-Q9 recorded (18 December 2026)

The Project Lead approved **A-Q9** on 18 December 2026, resolving Q-R5-2 and approving the
§3.5 sequence proposal in full. A-Q9 revokes `SELECT`, `USAGE` and `UPDATE` from `anon`,
`authenticated` and `service_role` on future sequences created by `postgres` in `public`.
**A-Q9 is a policy decision only; implementation is NOT AUTHORIZED.** No approval, status
or date of A-Q1–A-Q5, A-Q8, B-Q1 or B-Q2 is changed.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the header statement |
| §2.8.4 item 2 | Resolution pointer appended |
| §3.5 | Notice after the heading; resolution added to the Revision 5 / 5.1 notice |
| §3.5.1 | **New:** A-Q9 approved decision |
| §6.2 | Revision 5.4 notice: V-A3 now matches an approved decision |
| §7.2 | Revision 5.4 notice on the sequence rollback |
| §8 | A-Q9 row added; Q-R5-2 row marked resolved; notice after the 13 December 2026 scope table |
| §9.1 | A-Q9 resolution paragraph; Revision 5.4 status notice |
| §9.3.2, §9.3.3, §9.3.4 | R-5 and implementation authorization stated to apply to A-Q9; §9.3.3 sequence bullet annotated |

### 2.12 Revision 5.5 — A-Q10 recorded (18 December 2026)

The Project Lead approved **A-Q10** on 18 December 2026, resolving Q-R5-3 for the `public`
schema only. A-Q10 revokes `EXECUTE` from `anon`, `authenticated` and `service_role` on
future functions and procedures created by `postgres` in `public`. For `public` it
supersedes A-Q6. The `postgres` / `storage` function default is excluded and unchanged.
**A-Q10 is a policy decision only; implementation is NOT AUTHORIZED.** No approval, status
or date of A-Q1–A-Q5, A-Q7, A-Q8, A-Q9, B-Q1 or B-Q2 is changed.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the header statement |
| §2.8.4 item 3 | Resolution pointer appended |
| §3.6 | Resolution added to the Revision 5 / 5.1 notice |
| §3.6.2 | **New:** A-Q10 approved decision |
| §6.2 | Revision 5.5 notice: A-Q10 verification requirement, distinct from V-A4 |
| §7.2 | Revision 5.5 notice: A-Q10 rollback, schema-specific and conditional on the baseline |
| §8 | A-Q10 row added; Q-R5-3 row marked resolved; notice after the 13 December 2026 scope table |
| §9.1 | A-Q10 resolution paragraph; A-Q6 notice updated; Revision 5.5 status notice |
| §9.3.1–§9.3.4 | R-4 and R-5 stated to apply to A-Q10; implementation authorization and standing-status notices |

### 2.13 Revision 5.6 — Q-R5-7 resolved (18 December 2026)

The Project Lead approved **Option 2 of Q-R5-7** on 18 December 2026.
- A-Q5 is baselined, verified and rolled back by the **effective** global `PUBLIC`
  `EXECUTE` default. Where no global row exists, that is the built-in default.
- A required runtime check (`has_function_privilege` on a temporary function in a
  dedicated temporary schema) supplements the catalog evidence. It is approved in principle
  only.
- This completes the Project Lead review of §9.2 stop condition 5(b). Stop condition 5(a)
  remains.
- A-Q5's scope and its 8 December 2026 date are unchanged.
- **Policy decision only; implementation is NOT AUTHORIZED.** No approval, status or date
  of A-Q1–A-Q10, B-Q1 or B-Q2 is changed.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the header statement |
| §2.8.2 | Notice after the paragraph on the absence of a global row |
| §2.8.4 item 5 | Review status of (a) and (b) appended |
| §3.6.3 | **New:** approved A-Q5 baseline, verification and rollback rule |
| §6.1 | Notice: additional A-Q5 baseline items |
| §6.2 | Notice: V-A4 pass criteria |
| §6.4 | Notice: the runtime check is not a general behavioural test and is not authorized |
| §7.2 | Notice: point 2 resolved; A-Q5 rollback by effective state |
| §8 | Rule row added; Q-R5-7 row marked resolved; notice after the 13 December 2026 scope table |
| §9.1 | Resolution paragraph; Revision 5.6 status notice |
| §9.2 | Notice: 5(b) reviewed, 5(a) outstanding; the runtime check meets the function-creation bullet |
| §9.3.2–§9.3.4 | Baseline, standing-status and authorization notices |

### 2.14 Revision 5.7 — Q-R5-4 resolved (18 December 2026)

The Project Lead approved **Option 1 of Q-R5-4** on 18 December 2026.
- The 18 December 2026 capture does **not** discharge R-5. It remains a reference
  observation.
- R-5 is discharged only by a fresh, complete capture with these properties (§6.1.1):
  - taken in the same authorized session, immediately before the change;
  - taken on the executing connection and on any separate migration connection;
  - including all default-privilege rows, the §3.6.3 items and the existing-object ACLs;
  - compared against the reference observation;
  - retained verbatim under `docs/database/baselines/`.
- **Policy decision only.** R-5 is not discharged, and nothing is authorized. No approval,
  status or date of A-Q1–A-Q10, the §3.6.3 rule, B-Q1 or B-Q2 is changed.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the header statement |
| §2.8.6 | Notice: Q-R5-4 resolved; mapping to the missing-evidence items |
| §3.3 | Notice: re-verification defined by §6.1.1 |
| §6.1.1 | **New:** approved R-5 discharge rule |
| §8 | Rule row added; Q-R5-4 row marked resolved; notice after the 13 December 2026 scope table |
| §9.1 | Resolution paragraph; Revision 5.7 status notice |
| §9.3.2–§9.3.4 | R-5, standing-status and authorization notices |

### 2.15 Revision 5.8 — stop condition 5(a) reviewed (18 December 2026)

The Project Lead chose **Option 1** on 18 December 2026.
- Stop condition 5(a) is recorded as reviewed for the 18 December 2026 observation.
- The first two §9.2 bullets are re-based onto the §2.8.8 reference observation. The
  privileges listed there are the expected starting state, and any difference from them
  remains a stop condition.
- Every other §9.2 bullet is unchanged.
- Both recorded stop conditions are now reviewed. **No implementation is authorized.** No
  approval, status or date of A-Q1–A-Q10, the §3.6.3 or §6.1.1 rules, B-Q1 or B-Q2 is
  changed.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the header statement |
| §2.8.4 item 5 | Review of (a) recorded |
| §8 | Review row added; notice after the 13 December 2026 scope table |
| §9.1 | Review paragraph; Revision 5.8 status notice |
| §9.2 | Notice on the re-basing |
| §9.2.1 | **New:** stop condition 5(a) review and re-basing |
| §9.3.3, §9.3.4 | Standing-status and authorization notices |

### 2.16 Revision 5.9 — Decision A implemented in the test project (18 December 2026)

Session 1 was authorized by the Project Lead and executed by the Project Lead in the
Supabase SQL Editor. It applied A-Q1–A-Q5 and A-Q8–A-Q10 to the test project, and every
verification passed (§9.4).
- **Evidence:** retained in `docs/database/baselines/TEST_ENV_03_BASELINE_20261218.md`.
- **Unchanged:** no approval, scope or date of any decision; B-Q1 and B-Q2; and the
  A5 / A6 / A7, Stage 4B.1 and Phase 3 statuses.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the header statement |
| §6.2 | Notice: verifications performed and passed |
| §7.2 | Notice: no rollback performed |
| §8 | Implementation row added (test project only); notice after the 13 December 2026 scope table |
| §9.1 | Revision 5.9 status notice |
| §9.3.1, §9.3.2, §9.3.3 | R-4 satisfied, R-5 discharged (migration connection deferred under D1), standing status unchanged |
| §9.4 | **New:** implementation record |

### 2.17 Revision 5.10 — test-project session 2 (18 December 2026)

Session 2 was authorized by the Project Lead and executed by the Project Lead. It applied
migrations 0001, 0002 and `20261218000001_enable_rls`, and loaded the synthetic seed.
Every verification passed (§9.5).
- **Evidence:** retained in
  `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_SESSION2.md`.
- **Unchanged:** no approval, scope or date of any decision, and the A5 / A6 / A7,
  Stage 4B.1 and Phase 3 statuses.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the Revision 5.9 header notice |
| §4.4.1 | Notice: B-Q1 explicit RLS applied and verified on the 14 application tables |
| §8 | Session 2 row added; notice after the Revision 5.9 notice |
| §9.1 | Revision 5.10 status notice |
| §9.3.2 | Notice: migration-connection outcome for R-5 requirement 3 |
| §9.3.3 | Notice: standing status unchanged |
| §9.5 | **New:** session 2 implementation record |

### 2.18 Revision 5.11 — test-project session 3 (18 December 2026)

Session 3 was authorized by the Project Lead ("authorize session 3 as written, with D1–D9
as recommended") and executed by the Project Lead. It applied migration
`20261218000002_app_backend_runtime_access`, set the `app_backend` password from a SCRAM
verifier, and verified the runtime connection. Every verification passed (§9.6).
- **Evidence:** retained in
  `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_SESSION3.md`.
- **Unchanged:** no approval, scope or date of any decision; A5 / A6 / A7 remain OPEN;
  Stage 4B.1 remains NOT CLOSED; Phase 3 is authorized only for the session 3 slice in the
  test project.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the Revision 5.10 header notice |
| §8 | Session 3 row added; notice after the Revision 5.10 notice |
| §9.1 | Revision 5.11 status notice |
| §9.3.3 | Notice: standing statuses |
| §9.6 | **New:** session 3 implementation record |

### 2.19 Revision 5.12 — A7 session 1 (18 December 2026)

A7 session 1 (`docs/architecture/A7_SESSION_1_IMPLEMENTATION_PLAN.md`, Revision 1) was
authorized by the Project Lead ("Authorize A7 session 1") and verified (§9.7).
- **Evidence:** retained in
  `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_A7_SESSION1.md`.
- **Unchanged:** no decision, and the A5 / A6 / A7 and Stage 4B.1 statuses.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the Revision 5.11 header notice |
| §9.7 | **New:** A7 session 1 record |

### 2.20 Revision 5.13 — frontend session 1 (18 December 2026)

Frontend session 1 (`docs/architecture/FE_SESSION_1_IMPLEMENTATION_PLAN.md`, Revision 1)
was authorized by the Project Lead ("Authorize as written") and verified (§9.8).
- **Evidence:** retained in
  `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_FE_SESSION1.md`.
- **Unchanged:** no decision, and the A5 / A6 / A7 and Stage 4B.1 statuses.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the Revision 5.12 header notice |
| §9.8 | **New:** frontend session 1 record |

### 2.21 Revision 5.14 — claims session 1 (18 December 2026)

Claims session 1 (`docs/architecture/CLAIMS_SESSION_1_IMPLEMENTATION_PLAN.md`, Revision 1)
was authorized by the Project Lead ("Authorize as written"). Amendment Revision 2 (A-1 to
A-3, after a Phase A mismatch) was approved ("Approve A-1 to A-3"). The session was
verified (§9.9).
- **Evidence:** retained in
  `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_CLAIMS_SESSION1.md`.
- **New decision:** CL1-D2 (§9.9), which amends REC-3 of the A6/A7/A5 minimum plan.
- **Unchanged:** every earlier decision, and the A5 / A6 / A7 and Stage 4B.1 statuses.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the Revision 5.13 header notice |
| §9.9 | **New:** claims session 1 record, including CL1-D2 |

### 2.22 Revision 5.15 — frontend claims session 1 (18 December 2026)

Frontend claims session 1 (`docs/architecture/FE_CLAIMS_SESSION_1_IMPLEMENTATION_PLAN.md`,
Revision 1) was authorized by the Project Lead ("Authorize as written") and verified (§9.10).
- **Evidence:** retained in
  `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_FE_CLAIMS_SESSION1.md`.
- **Unchanged:** every earlier decision, and the A5 / A6 / A7 and Stage 4B.1 statuses.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the Revision 5.14 header notice |
| §9.10 | **New:** frontend claims session 1 record |

### 2.23 Revision 5.16 — listings session 1 (19 December 2026)

Listings session 1 (`docs/architecture/LISTINGS_SESSION_1_IMPLEMENTATION_PLAN.md`, Revision 1)
was authorized by the Project Lead ("Authorize listings session 1 as written, D1–D7 as
recommended") and verified (§9.11).
- **Evidence:** retained in
  `docs/database/baselines/TEST_ENV_03_BASELINE_20261219_LISTINGS_SESSION1.md`.
- **Unchanged:** every earlier decision, and the A5 / A6 / A7, DEC-1 and Stage 4B.1 statuses.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the Revision 5.15 header notice |
| §9.11 | **New:** listings session 1 record |

### 2.24 Revision 5.17 — collection session 1 (19 December 2026)

Collection session 1 (`docs/architecture/COLLECTION_SESSION_1_IMPLEMENTATION_PLAN.md`,
Revision 1) was authorized by the Project Lead ("Authorize as written") and verified (§9.12).
- **Evidence:** retained in
  `docs/database/baselines/TEST_ENV_03_BASELINE_20261219_COLLECTION_SESSION1.md`.
- **Unchanged:** every earlier decision, and the A5 / A6 / A7, DEC-1 and Stage 4B.1 statuses.

| Location | Change |
|---|---|
| Header | Revision line updated; notice added after the Revision 5.16 header notice |
| §9.12 | **New:** collection session 1 record |

---

## 3. Decision A — Default API privileges for future objects created by `postgres`

**Status: Approved by Project Lead — 13 December 2026, strictly as a policy decision and
strictly limited to A-Q1, A-Q2, A-Q3, A-Q4 and A-Q5. This approval does not authorize
implementation (§8, §9.3).**

> **Revision 5.3 (18 December 2026).** A-Q8 was approved separately on 18 December 2026,
> as a policy decision only (§3.4.5). It does not change the scope or date of the 13
> December 2026 approval.

### 3.1 Finding

> **Revision 5 correction (18 December 2026).** This finding is contradicted by the live
> catalog. The `postgres` / `public` table defaults grant all eight table privileges,
> including `SELECT`, `INSERT`, `UPDATE` and `DELETE`, to the three API roles. Sequence and
> function defaults are also present. The text below is retained unaltered. See §2.8.

For objects created by `postgres` in the `public` schema, the API roles `anon`,
`authenticated` and `service_role` hold table defaults limited to `MAINTAIN`,
`REFERENCES`, `TRIGGER` and `TRUNCATE`. Ordinary table CRUD privileges were not shown for
these roles in the `postgres` / `public` rows, and no sequence or function defaults were
shown for them there.

The table CRUD defaults that were previously reported for the `postgres` creator role were
in fact observed on the `supabase_admin` creator rows (§2.3).

### 3.2 Concepts that must be kept distinct

The following distinctions govern how this decision is read and verified. Conflating any of
them produces incorrect conclusions.

| # | Distinction | Correct reading of the inspected state |
|---|---|---|
| D1 | **Creator role** — `postgres` vs `supabase_admin` | Default privileges are keyed to the **effective object-creating role** — that is, to `current_user` at the moment each object is created. `postgres` defaults govern objects whose effective creating role is `postgres`; `supabase_admin` defaults govern objects whose effective creating role is `supabase_admin`. The two row sets are independent and are not cumulative. The creator role is **not necessarily** the authenticated session role: `SET ROLE` changes `current_user` without changing `session_user`, so the two must be kept distinct (see §3.2.1). |
| D2 | **Default privileges vs existing object privileges** | `pg_default_acl` describes **future** objects only. It says nothing about privileges on tables that already exist. The project currently has no application tables, so both layers are presently empty of application objects. |
| D3 | **Global vs schema-specific defaults** | A default-privilege row with `defaclnamespace IS NULL` is a **global** default; a row joined to a namespace is **schema-specific**. Global defaults and schema-specific defaults are **additive** — schema-specific entries are added to the global set. |
| D4 | **Table vs schema privileges** | Schema `USAGE` permits resolving names in the schema; it does not grant access to table rows. Row access requires a table-level privilege. The API roles' schema `USAGE` (§2.4) is unrelated to the table defaults at issue here. |
| D5 | **Table vs sequence privileges** | They are separate object types with separate default rows and separate privilege semantics. A decision about one does not affect the other. |
| D6 | **Explicit ACL entries vs implicit defaults** | An entry present in `pg_default_acl` is an **explicit** ACL. The absence of a row does **not** prove the absence of an implicit PostgreSQL default. The implicit default grant of `EXECUTE` on functions to `PUBLIC` is such a case (§3.6). |

#### 3.2.1 The effective object-creating role, and the scope of Decision A

Decision A's baseline (§6.1), verification (V-A1–V-A7, §6.2) and rollback (§7) are expressed in
terms of **objects created by `postgres`**. That wording is accurate only where `postgres` is the
**effective object-creating role** — `current_user` — at the moment each object is created. Two
further properties of PostgreSQL default privileges govern how that phrase must be read:

- Default privileges apply for `current_user` at the moment an object is created. They are **not
  inherited from role memberships**, and they are **not retroactive** to objects that already exist.
- `SET ROLE` changes `current_user` but does **not** change `session_user`. An object created after
  `SET ROLE` is governed by the default privileges of the **assumed** role, not of the authenticated
  role.

The three cases are therefore distinct:

| # | Case | Covered by Decision A's baseline, verification and rollback? |
|---|---|---|
| 1 | The effective object-creating role is `postgres` (no `SET ROLE` is issued on the migration path) | **Yes** — this is the case the record describes. |
| 2 | The migration path issues `SET ROLE`, so objects are created by the assumed role | **No.** The baseline, verification and rollback do not cover those objects. This is a **residual risk**, not a covered case. |
| 3 | **Production** | **No baseline exists at all.** The production migration principal is **UNDECIDED** (MIG-03). |

**This subsection does not expand Decision A.** The approval of 13 December 2026 remains strictly a
policy decision strictly limited to A-Q1, A-Q2, A-Q3, A-Q4 and A-Q5, in the `postgres` /
`public` and global-`PUBLIC` terms already recorded. Nothing here approves any additional default
privilege, schema, role or production change, and nothing here authorizes implementation. R-4 and
R-5 remain binding prerequisites that are **not discharged** by Decision A.

Separately recorded migration-policy decisions — the Supabase CLI migration system (MIG-01), the
test-environment migration principal `postgres` (MIG-02), and the requirement that future migrations
verify `session_user` and `current_user` and must not use `SET ROLE` unless separately reviewed and
approved (MIG-04) — are recorded in `BACKEND_ARCHITECTURE.md` §4.3 and
`docs/database/DATABASE_DESIGN_DECISIONS.md` §24. They are cited here only to state the coverage
boundary above; they are **not** approved by this record, and citing them changes no status in
§9.3.3. **Selecting `postgres` as the migration principal does not by itself prove which role's
default privileges will apply to every created object.**

### 3.3 Proposed decision — table privileges

Retain the least-privilege objective for future objects created by `postgres` in `public`.

**Intended to be revoked** for `anon`, `authenticated` and `service_role`:

| Privilege | Effect of holding it |
|---|---|
| `SELECT` | Read rows of the table |
| `INSERT` | Add rows to the table |
| `UPDATE` | Modify rows of the table |
| `DELETE` | Remove rows from the table |
| `TRUNCATE` | Remove all rows in the table |
| `MAINTAIN` | Perform the `VACUUM`, `ANALYZE`, `REINDEX`, `CLUSTER` and other maintenance operations |
| `TRIGGER` | Create triggers on the table |
| `REFERENCES` | Create foreign keys referencing the table |

`TRUNCATE` is included in the revocation set following the Project Lead's approval of
A-Q1 (§3.4.1). It is a destructive privilege and, as a default privilege, would be
inherited by every future table created by `postgres` in `public`.

`MAINTAIN` is included in the revocation set following the Project Lead's approval of
A-Q2 (§3.4.2). It permits `VACUUM`, `ANALYZE`, `REINDEX`, `CLUSTER` and other maintenance
operations on the table, and, as a default privilege, would likewise be inherited by every
future table created by `postgres` in `public`.

`TRIGGER` is included in the revocation set following the Project Lead's approval of
A-Q3 (§3.4.3). It permits the creation of triggers on the table and, as a default
privilege, would likewise be inherited by every future table created by `postgres` in
`public`.

`REFERENCES` is included in the revocation set following the Project Lead's approval of
A-Q4 (§3.4.4). It permits the creation of foreign keys referencing the table and, as a
default privilege, would likewise be inherited by every future table created by `postgres`
in `public`.

**`TRIGGER` and `REFERENCES` here are table privileges.** They are distinct from the
function `EXECUTE` privilege, which is a privilege on functions rather than on tables and
is not part of this revocation set. The effective global `PUBLIC` `EXECUTE` default is a
separate matter, decided under A-Q5 (§3.6, §3.6.1), and is not affected by this
revocation set.

**Intended to be retained** for the same roles:

**None.** Following the Project Lead's approval of A-Q1, A-Q2, A-Q3 and A-Q4, **no table
privileges are approved for retention** in this default-privilege policy. Every table
privilege listed above is approved for revocation from `anon`, `authenticated` and
`service_role` on future tables created by `postgres` in `public`.

This concerns **table** privileges only. Sequence privileges are a separate object type
with separate default rows and separate privilege semantics, and function `EXECUTE` is a
separate object type again (§3.2 D5, §3.5, §3.6). Neither is changed by this record.

> **Revision 5 correction (18 December 2026; revised in Revision 5.1).** The note below
> is contradicted. All eight privileges are present on the live `postgres` / `public`
> table default, so **none** of the revocations is satisfied. The boundary's condition
> "only if any of them is present" is now met for all eight.
>
> The paragraph above, "Every table privilege listed above is approved for revocation",
> and this boundary can be read as approving the revocation of `SELECT`, `INSERT`,
> `UPDATE` and `DELETE`. §3.4.1–§3.4.4 and §8, however, approve only `TRUNCATE`,
> `MAINTAIN`, `TRIGGER` and `REFERENCES`, "strictly limited to A-Q1…A-Q5". Until the
> Project Lead resolves this (§2.8.4 item 1; §9.1, Q-R5-1), no implementation may rely on
> the broader reading.
>
> **Revision 5.3 (18 December 2026): resolved.** The Project Lead records that the 13
> December 2026 approval covered only A-Q1–A-Q5. The revocation of `SELECT`, `INSERT`,
> `UPDATE` and `DELETE` is approved separately as **A-Q8** (§3.4.5). All eight privileges
> listed above are now approved for revocation.

**Note on the inspected state.** On the inspected `postgres` / `public` table defaults, the
four privileges `SELECT`, `INSERT`, `UPDATE` and `DELETE` are **already absent**; the
fifth, `TRUNCATE`, is **already shown** for `anon`, `authenticated` and `service_role`
(§2.2), the sixth, `MAINTAIN`, is **also already shown** (§2.2), the seventh, `TRIGGER`, is
**also already shown** (§2.2), and the eighth, `REFERENCES`, is **also already shown**
(§2.2). On current evidence, therefore, the revocation of `TRUNCATE`, of `MAINTAIN`, of
`TRIGGER` and of `REFERENCES` **is not yet satisfied** for the `postgres` creator role,
while the revocation of the four CRUD privileges already is. This must be re-verified
immediately before any implementation, because default privileges can be re-granted by
other means, including by Supabase platform actions.

> **Revision 5.7 (18 December 2026).** The re-verification required here is defined by the
> R-5 discharge rule (§6.1.1): a fresh, complete capture in the same authorized session,
> immediately before the change.

**Proposed implementation boundary:** confirm the current `postgres` / `public` table
default row, and revoke the eight listed privileges only if any of them is present. Do not
broaden the revocation beyond these eight.

### 3.4 Least-privilege concern about retained privileges — A-Q1, A-Q2, A-Q3 and A-Q4 approved

The retained set was proposed deliberately, and `TRUNCATE` deserved specific attention
because it is destructive. It was listed as an unresolved decision point rather than being
silently accepted or silently removed. The Project Lead has now decided A-Q1, A-Q2, A-Q3
and A-Q4:

| # | Question for the Project Lead |
|---|---|
| **A-Q1** | ~~Should `TRUNCATE` remain granted to the API roles on future tables?~~ **Approved by Project Lead — Revoke `TRUNCATE` from the three API roles on future `postgres`-created tables in `public`.** |
| **A-Q2** | ~~Should `MAINTAIN` remain granted to the API roles on future tables? `MAINTAIN` allows `VACUUM`, `ANALYZE` and `REINDEX` on the table.~~ **Approved by Project Lead — Revoke `MAINTAIN` from the three API roles on future `postgres`-created tables in `public`.** |
| **A-Q3** | ~~Should `TRIGGER` remain granted? It permits creation of triggers on the table.~~ **Approved by Project Lead — Revoke `TRIGGER` from the three API roles on future `postgres`-created tables in `public`.** |
| **A-Q4** | ~~Should `REFERENCES` remain granted? It permits creation of foreign keys referencing the table.~~ **Approved by Project Lead — Revoke `REFERENCES` from the three API roles on future `postgres`-created tables in `public`.** |

#### 3.4.1 A-Q1 — approved decision

**Decision:** Revoke the `TRUNCATE` default privilege for `anon`, `authenticated` and
`service_role` on future tables created by `postgres` in the `public` schema.

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Decision date:** 8 December 2026

**Approved scope:**

- Revoke `TRUNCATE` from `anon`.
- Revoke `TRUNCATE` from `authenticated`.
- Revoke `TRUNCATE` from `service_role`.
- Scope: default table privileges for future tables created by `postgres` in `public`.
- Existing database objects are outside this decision.
- `supabase_admin` creator defaults are outside this decision and must remain untouched.

**This is an approved policy decision. It is not authorization to execute SQL or to change
database privileges.** No implementation of this decision is authorized by this record.
Implementation requires separate authorization, the baseline capture required by §6.1, and
verification as specified in §6.2.

These are recorded as open questions because a default privilege is inherited by every
future table created by `postgres`. If any of them is later revoked, the change affects
every subsequently created table and cannot be applied retroactively without touching
existing objects — which would be a separate decision.

#### 3.4.2 A-Q2 — approved decision

**Decision:** Revoke the `MAINTAIN` default privilege for `anon`, `authenticated` and
`service_role` on future tables created by `postgres` in the `public` schema.

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Decision date:** 8 December 2026

**Approved scope:**

- Revoke `MAINTAIN` from `anon`.
- Revoke `MAINTAIN` from `authenticated`.
- Revoke `MAINTAIN` from `service_role`.
- Creator role: `postgres`.
- Schema: `public`.
- Scope: default table privileges affecting future tables only.
- Existing database objects are outside this decision.
- `supabase_admin` creator defaults are outside this decision and must remain untouched.

**This is an approved policy decision. It is not authorization to execute SQL or to change
database privileges.** No implementation of this decision is authorized by this record.
Implementation requires separate authorization, the baseline capture required by §6.1, and
verification as specified in §6.2.

This decision does not alter the A-Q1 decision or its scope (§3.4.1). The two approvals are
recorded independently, and each authorizes only the revocation of the single privilege it
names.

#### 3.4.3 A-Q3 — approved decision

**Decision:** Revoke the `TRIGGER` default privilege for `anon`, `authenticated` and
`service_role` on future tables created by `postgres` in the `public` schema.

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Decision date:** 8 December 2026

**Approved scope:**

- Revoke `TRIGGER` from `anon`.
- Revoke `TRIGGER` from `authenticated`.
- Revoke `TRIGGER` from `service_role`.
- Creator role: `postgres`.
- Schema: `public`.
- Scope: default table privileges affecting future tables only.
- Existing database objects are outside this decision.
- `supabase_admin` creator defaults are outside this decision and must remain untouched.

**This is an approved policy decision. It is not authorization to execute SQL or to change
database privileges.** No implementation of this decision is authorized by this record.
Implementation requires separate authorization, the baseline capture required by §6.1, and
verification as specified in §6.2.

This decision does not alter the A-Q1 or A-Q2 decisions or their scopes (§3.4.1, §3.4.2).
The three approvals are recorded independently, and each authorizes only the revocation of
the single privilege it names.

**`TRIGGER` here is the table privilege** permitting the creation of triggers on a table.
It is distinct from the function `EXECUTE` privilege, which applies to functions rather
than tables, is not part of this revocation set, and is not affected by this decision. The
effective global `PUBLIC` `EXECUTE` default is a separate matter, decided under A-Q5
(§3.6, §3.6.1), and is not affected by this decision.

**No change to the retained set is authorized by this document** beyond the approved A-Q1
revocation of `TRUNCATE`, the approved A-Q2 revocation of `MAINTAIN`, the approved A-Q3
revocation of `TRIGGER` and the approved A-Q4 revocation of `REFERENCES`. **No table
privileges remain in the retained set.**

#### 3.4.4 A-Q4 — approved decision

**Decision:** Revoke the `REFERENCES` default privilege for `anon`, `authenticated` and
`service_role` on future tables created by `postgres` in the `public` schema.

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Decision date:** 8 December 2026

**Approved scope:**

- Revoke `REFERENCES` from `anon`.
- Revoke `REFERENCES` from `authenticated`.
- Revoke `REFERENCES` from `service_role`.
- Creator role: `postgres`.
- Schema: `public`.
- Scope: default table privileges affecting future tables only.
- Existing database objects are outside this decision.
- `supabase_admin` creator defaults are outside this decision and must remain untouched.

**This is an approved policy decision. It is not authorization to execute SQL or to change
database privileges.** No implementation of this decision is authorized by this record.
Implementation requires separate authorization, the baseline capture required by §6.1, and
verification as specified in §6.2.

This decision does not alter the A-Q1, A-Q2 or A-Q3 decisions or their scopes (§3.4.1,
§3.4.2, §3.4.3). The four approvals are recorded independently, and each authorizes only
the revocation of the single privilege it names.

**`REFERENCES` here is the table privilege** permitting the creation of foreign keys
referencing a table. It is distinct from the function `EXECUTE` privilege, which applies
to functions rather than tables, is not part of this revocation set, and is not affected by
this decision. The effective global `PUBLIC` `EXECUTE` default is a separate matter,
decided under A-Q5 (§3.6, §3.6.1), and is not affected by this decision.

**The retained table-privilege set is now empty.** With this decision, no table privilege
is approved for retention in this default-privilege policy. This concerns table
privileges only; sequence privileges (§3.5) and function `EXECUTE` privileges (§3.6) are
separate object types and are not changed by this decision.

#### 3.4.5 A-Q8 — approved decision (Revision 5.3)

**Decision:** Revoke the `SELECT`, `INSERT`, `UPDATE` and `DELETE` default privileges for
`anon`, `authenticated` and `service_role` on future tables created by `postgres` in the
`public` schema.

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Decision date:** 18 December 2026

**Resolves:** Q-R5-1 (§9.1, §2.8.4 item 1).

**Approved scope:**

- Revoke `SELECT`, `INSERT`, `UPDATE` and `DELETE` from `anon`.
- Revoke `SELECT`, `INSERT`, `UPDATE` and `DELETE` from `authenticated`.
- Revoke `SELECT`, `INSERT`, `UPDATE` and `DELETE` from `service_role`.
- Creator role: `postgres`.
- Schema: `public`.
- Scope: default table privileges affecting future tables only.
- Existing database objects, including `public.demo_items` (§2.9.4), are outside this
  decision.
- `supabase_admin` creator defaults are outside this decision and must remain untouched.

**Clarification of the 13 December 2026 approval (Q-R5-1(a)).** The Project Lead records
that the approval of Decision A on 13 December 2026 covered **only** A-Q1–A-Q5, as stated in
§8 (the narrow reading of §2.8.4 item 1). It did **not** approve revoking `SELECT`,
`INSERT`, `UPDATE` or `DELETE`. Those privileges were recorded as already absent on the
basis of an observation now known to be incorrect (§2.8, §2.9.3).

Three earlier statements could be read as approving all eight table privileges:
- §3.3: "Every table privilege listed above is approved for revocation".
- The §3.3 boundary.
- §3.4.4: "The retained table-privilege set is now empty".

These are retained unaltered. Under this clarification, they are read as describing the
intended least-privilege end state. From 18 December 2026, A-Q8 is the approval that
covers the four privileges.

**Combined table-privilege position.** With A-Q1–A-Q4 (approved 8 December 2026, within
Decision A of 13 December 2026) and A-Q8 (approved 18 December 2026), **all eight table
privileges** are approved for revocation from the three API roles on future tables created
by `postgres` in `public`: `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `MAINTAIN`,
`TRIGGER`, `REFERENCES`. The retained table-privilege set is empty. §6.2 V-A2 and the
table-privilege rollback in §7.2 now match approved decisions.

**Basis recorded with the decision:**
- The planned application does not use the API roles for business data. The frontend
  never calls PostgREST for business data (`BACKEND_ARCHITECTURE.md` §2.2), and FastAPI
  connects as the dedicated runtime role (A6).
- A read-only repository search on 18 December 2026 found no use of `service_role`, the
  anon key, the Supabase JavaScript client, Realtime or PostgREST in `backend/app`, `src`,
  `scripts` or `package.json`.
- Without A-Q8, Decision A would leave full CRUD defaults on every future table (§2.8.4
  item 1).

**Consequences recorded:**
- **Effect today.** The Data API is disabled (§2.9.2), so this decision has no immediate
  effect on reachability. It removes the latent exposure for tables created after
  implementation.
- **Explicit grants.** Any role that legitimately needs access to a future application
  table must receive an explicit grant on that table. This includes the runtime role
  (A6), and `service_role` if any administrative tooling is ever approved to use it. That
  is a matter for separately authorized implementation.

**This is an approved policy decision. It is not authorization to execute SQL or to change
database privileges.** No implementation of this decision is authorized by this record.
Implementation requires separate authorization, the baseline capture required by §6.1 (R-5,
§9.3.2), and verification as specified in §6.2. The §9.2 stop conditions recorded as met
(§2.8.4 item 5) continue to require Project Lead review before any implementation step.

This decision does not alter the A-Q1–A-Q5 decisions, their scopes or their dates
(§3.4.1–§3.4.4, §3.6.1). It does not decide Q-R5-2 (sequences), Q-R5-3 (schema-specific
function `EXECUTE`), Q-R5-4 (R-5) or Q-R5-7 (the hard-wired `PUBLIC` `EXECUTE` default).
B-Q1 and B-Q2 are unchanged. Application tables must still have RLS explicitly enabled and
verified through the approved migration process (B-Q1).

### 3.5 Proposed decision — sequence privileges

> **Revision 5.4 (18 December 2026).** **This proposal was approved by the Project Lead on
> 18 December 2026 as A-Q9** (§3.5.1), as a policy decision only. Implementation is NOT
> AUTHORIZED. The "NOT APPROVED" text below is retained unaltered as the record of its
> earlier status.

**NOT APPROVED — this proposal is outside Decision A.** The sequence privilege proposal
in this section is **not** part of the approval recorded on 13 December 2026, which covers
A-Q1 through A-Q5 only. A-Q1–A-Q4 concern **table** privileges and A-Q5 concerns
**function and procedure** `EXECUTE` privileges. Sequence privileges are a separate
object type with separate default rows and separate privilege semantics (§3.2, D5), and
no approved decision in this record covers them.

Any approval of the sequence proposal below would require a separate, explicit decision
by the Project Lead. Until then, no sequence default privilege is revoked by this record,
and no implementation of this section is authorized.

**A correction to the previous revision of this record is required.**

The previous revision described the sequence default as "`SELECT`, `USAGE` and `UPDATE`"
and proposed revoking those three privileges, without stating their behavioural effect.
The effect of each privilege is:

| Privilege | Permits |
|---|---|
| `USAGE` | `nextval()` |
| `SELECT` | `currval()` |
| `UPDATE` | `setval()` |

**`USAGE` or `UPDATE` permits `nextval()`. `SELECT` permits `currval()`. `UPDATE` also
permits `setval()`.** Consequently, revoking `SELECT`, `USAGE` **and** `UPDATE` together
would prevent the API roles from performing `nextval()`, `currval()` and `setval()` on
future sequences created by `postgres` — assuming no other effective privilege grants them
access.

The revocation of **`UPDATE`** is therefore **part of the proposed scope**, and is called
out explicitly here rather than being folded silently into a general statement.

> **Revision 5 correction (18 December 2026).** The note below is contradicted. The live
> `postgres` / `public` sequence default grants `rwU` (`SELECT`, `UPDATE`, `USAGE`) to
> `anon`, `authenticated` and `service_role`. The sequence proposal remains **NOT
> APPROVED**. Its premise is now false and it requires a Project Lead decision (§9.1,
> Q-R5-2).
>
> **Revision 5.4 (18 December 2026): resolved.** Approved as A-Q9 (§3.5.1).

**On the inspected state.** No sequence privileges were shown for the API roles in the
`postgres` / `public` rows, so this revocation also appears **already satisfied** for the
`postgres` creator role. The `supabase_admin` creator rows do show sequence `SELECT`,
`UPDATE` and `USAGE` for these roles (§2.3); those defaults are Supabase-managed and are
**not** in scope for this decision.

#### 3.5.1 A-Q9 — approved decision (Revision 5.4)

**Decision:** Revoke the `SELECT`, `USAGE` and `UPDATE` default privileges for `anon`,
`authenticated` and `service_role` on future sequences created by `postgres` in the
`public` schema.

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Decision date:** 18 December 2026

**Resolves:** Q-R5-2 (§9.1, §2.8.4 item 2). It approves the sequence proposal of this §3.5
in full, including `UPDATE`.

**Approved scope:**

- Revoke `SELECT`, `USAGE` and `UPDATE` from `anon`.
- Revoke `SELECT`, `USAGE` and `UPDATE` from `authenticated`.
- Revoke `SELECT`, `USAGE` and `UPDATE` from `service_role`.
- Creator role: `postgres`.
- Schema: `public`.
- Scope: default sequence privileges affecting future sequences only.
- Existing database objects, including `public.demo_items_id_seq` (§2.8.5, §2.9.4), are
  outside this decision.
- `supabase_admin` creator defaults are outside this decision and must remain untouched.

**Effect, assuming no other effective privilege grants access:** the three API roles
could not call `nextval()`, `currval()` or `setval()` on future `postgres`-created
sequences in `public`.

**Basis recorded with the decision:**
- **Live state.** The `postgres` / `public` sequence default grants `rwU` to the three API
  roles (§2.8.2, §2.8.8 row 3), so the "already satisfied" premise of this section was false.
- **The planned schema uses no sequences.** A read-only repository search on 18 December
  2026 found 13 `uuid PRIMARY KEY DEFAULT gen_random_uuid()` keys in the initial schema
  migration, and no `serial`, `bigserial`, `smallserial`, identity column,
  `CREATE SEQUENCE`, `nextval` or `setval` in `supabase/migrations`, `supabase/seed`,
  `backend/app` or `scripts`. The decision therefore has no functional effect on the
  application as designed. It governs any sequence added later.
- **Consistency with A-Q8.** The API roles hold no approved table access (§3.4.5), so
  sequence access serves no purpose for them. Retaining it would only allow sequence values
  to be consumed (`nextval`) or reset (`setval`).
- **Why `UPDATE` is included.** Supabase's "Automatically expose new tables" setting, when
  off, keeps sequence `UPDATE` (§2.9.3). That would still allow `nextval()` and `setval()`,
  so this decision is deliberately stricter than that setting.

**Consequences recorded:**
- **Effect today.** The Data API is disabled (§2.9.2), so this decision has no immediate
  effect on reachability.
- **Explicit grants.** If a future table uses a sequence-backed key, any role that must
  draw from the sequence, including the runtime role (A6), needs an explicit grant on that
  sequence. That is a matter for separately authorized implementation.
- **Verification and rollback.** §6.2 V-A3 and the sequence rollback in §7.2 now match an
  approved decision.

**This is an approved policy decision. It is not authorization to execute SQL or to change
database privileges.** No implementation of this decision is authorized by this record.
Implementation requires separate authorization, the baseline capture required by §6.1 (R-5,
§9.3.2), and verification as specified in §6.2. The §9.2 stop conditions recorded as met
(§2.8.4 item 5) continue to require Project Lead review before any implementation step.

This decision does not alter A-Q1–A-Q5 or A-Q8, their scopes or their dates. It does not
decide Q-R5-3, Q-R5-4 or Q-R5-7. B-Q1 and B-Q2 are unchanged. The statements in this §3.5
that the proposal is "NOT APPROVED" and "outside Decision A" are retained unaltered as the
record of its status before 18 December 2026.

### 3.6 Decision — function `EXECUTE` and the global `PUBLIC` default (A-Q5 approved)

**Status: A-Q5 approved by Project Lead — global `PUBLIC` `EXECUTE` default to be revoked
for future `postgres`-created functions and procedures. Implementation NOT AUTHORIZED.**

**A correction to the previous revision of this record is required.**

The previous revision proposed revoking function `EXECUTE` for the API roles through a
**schema-specific** default-privilege statement, and implied that doing so would remove
the API roles' ability to execute future functions.

**That implication cannot be relied upon.** PostgreSQL's global defaults and
schema-specific defaults are additive, and a privilege granted globally to `PUBLIC` is not
subtracted by a schema-specific revoke against named roles. The previous revision also
contained a related error: it described `REVOKE ... ON FUNCTIONS` as affecting only the
API roles while implying the `PUBLIC` default was separately handled, without establishing
that the schema-specific form achieves any effect on the `PUBLIC` grant.

> **Revision 5 correction (18 December 2026; revised in Revision 5.1).** The live catalog
> shows **explicit schema-specific** `postgres` function defaults, in `public` **and in
> `storage`**, granting `EXECUTE` to `anon`, `authenticated` and `service_role`. A-Q5's
> global `PUBLIC` revocation does not remove these named-role grants (§3.2 D3). A-Q6
> proposed no schema-specific revocation, so future `postgres`-created functions in those
> schemas would remain executable by the three API roles. Q-R5-3 reopens A-Q6 for a
> Project Lead decision (§9.1).
>
> No global rows were present. Under documented PostgreSQL semantics, the hard-wired
> default, including `EXECUTE` for `PUBLIC` on functions and procedures, therefore applies
> to `postgres`-created functions. The "does not prove" statement below remains literally
> true but understates the position (§2.8.2; §9.1, Q-R5-7). This has not been tested at
> runtime.
>
> **Revision 5.5 (18 December 2026): Q-R5-3 resolved for `public`.** The Project Lead
> approved **A-Q10** (§3.6.2): revoke `EXECUTE` from the three API roles on future
> `postgres`-created functions and procedures in `public`. For `public`, this supersedes
> A-Q6 in the table below. The `storage` row is excluded and unchanged, and A-Q6 continues to
> apply there. The global `PUBLIC` question remains open (Q-R5-7).

Further, the inspection returned **no `(global)` rows** in the default-privilege output.
**This does not prove that the implicit PostgreSQL defaults are absent.** An implicit
default leaves no row in `pg_default_acl`; only an explicit `GRANT` or `REVOKE`
materialises one. The implicit default grant of `EXECUTE` on functions to `PUBLIC`
therefore remained an open question that the available output could not answer.

**The global default must be addressed directly; a schema-specific revoke alone does not
remove PostgreSQL's built-in global default.** PostgreSQL ships with a built-in default
that grants `EXECUTE` on functions and procedures to `PUBLIC`. Because global and
schema-specific default privileges are additive (§3.2, D3), a schema-specific revoke
against named roles — including the three API roles — **cannot subtract** that global
`PUBLIC` grant. The only default-privilege form that addresses the global `PUBLIC`
`EXECUTE` default is a **global** default-privilege statement for the `postgres` creator
role with no schema restriction. This is now the approved policy under A-Q5.

Accordingly:

| # | Position |
|---|---|
| **A-Q5** | **Approved by Project Lead (8 December 2026).** Revoke the global default `EXECUTE` privilege from `PUBLIC` for future functions and procedures created by `postgres`, across all schemas in the current database. See §3.6.1. |
| **A-Q6** | No schema-specific function `EXECUTE` revocation is proposed in this record, because its effect on the implicit global `PUBLIC` grant cannot be established. A-Q5 does not change this: it addresses the global default, not a schema-specific one. |
| **A-Q7** | Supabase-managed function defaults are **not** to be changed. A-Q5 does not change this. |

**This record does not contain global `ALTER DEFAULT PRIVILEGES` text.** It is a
documentation-only record and no SQL in it is authorized for execution.

#### 3.6.1 A-Q5 — approved decision

**Decision:** Revoke the global default `EXECUTE` privilege from `PUBLIC` for future
functions and procedures created by `postgres`, across all schemas in the current
database.

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Decision date:** 8 December 2026

**Approved scope:**

- Revoke the global default `EXECUTE` privilege from `PUBLIC`.
- Applies to future functions and procedures created by `postgres`.
- Applies **globally across all schemas** in the current database, not only `public`.
- Does not affect existing functions or procedures.
- Does not modify default privileges for `supabase_admin` or other creator roles.
- Explicit grants must be provided to the roles that legitimately require function
  execution.

**This is an approved policy decision. It is not authorization to execute SQL, to change
database privileges, to change Supabase settings, or to implement anything.** No
implementation of this decision is authorized by this record. Implementation requires
separate authorization, the baseline capture required by §6.1, and verification as
specified in §6.2.

This decision does not alter the A-Q1, A-Q2, A-Q3 or A-Q4 decisions or their scopes
(§3.4.1–§3.4.4). The five approvals are recorded independently, and each authorizes only
the change it names.

**Because the revocation is global, the effect is not confined to the `public` schema.**
Any future function or procedure created by `postgres` in **any** schema of the current
database will be affected, and not only for the three API roles but for `PUBLIC` as a
whole. This is a deliberate and materially broader scope than the schema-specific
`postgres` / `public` table defaults addressed by A-Q1–A-Q4, and it is recorded here
explicitly so that its reach is not understated.

**Explicit grants must be provided to the roles that legitimately require function
execution.** Revoking the global `PUBLIC` `EXECUTE` default removes `PUBLIC`'s ability to
execute future functions for every role that currently relies on that implicit grant
rather than on an explicit one. Any such role must be given an explicit grant on the
functions it needs. The set of roles requiring such grants is a matter for the separately
authorized implementation, and it must be established before the revocation is applied.

**The global default must be addressed directly.** A schema-specific revoke alone does not
remove PostgreSQL's built-in global default grant of `EXECUTE` to `PUBLIC`, because global
and schema-specific default privileges are additive. A-Q5 therefore requires the change to
be made at the global level for the `postgres` creator role.

**Interaction with the table decisions A-Q1–A-Q4.** Those decisions concern **table**
privileges on the `postgres` / `public` table default. A-Q5 concerns **function and
procedure** privileges on the **global** default for the `postgres` creator role. They are
separate object types with separate default rows and separate privilege semantics (§3.2,
D5), and each approval authorizes only the change it names.

**Interaction with A-Q7.** A-Q5 revokes the global `PUBLIC` `EXECUTE` default for objects
created by `postgres`. It does **not** modify the `supabase_admin` creator defaults, which
remain out of scope under A-Q7. Objects created by `supabase_admin` continue to be
governed by the `supabase_admin` creator rows.

**Not established by this decision.** This decision does not establish that any existing
function or procedure is affected, that any role currently lacks an explicit grant, or
that any specific role will break. Those are matters for the separately authorized
implementation and its baseline capture.

#### 3.6.2 A-Q10 — approved decision (Revision 5.5)

**Decision:** Revoke the `EXECUTE` default privilege for `anon`, `authenticated` and
`service_role` on future functions and procedures created by `postgres` in the `public`
schema.

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Decision date:** 18 December 2026

**Resolves:** Q-R5-3 (§9.1, §2.8.4 item 3). For the `public` schema, it **supersedes A-Q6**,
which recorded that no schema-specific function `EXECUTE` revocation was proposed.

**Approved scope:**

- Revoke `EXECUTE` from `anon`.
- Revoke `EXECUTE` from `authenticated`.
- Revoke `EXECUTE` from `service_role`.
- Creator role: `postgres`.
- Schema: `public` **only**.
- Object type: functions and procedures. PostgreSQL's default-privilege object type for
  functions also covers procedures.
- Scope: default privileges affecting future functions and procedures only.
- Existing functions and procedures, including `public.rls_auto_enable()` (§2.6), are
  outside this decision.
- **The `postgres` / `storage` function default (§2.8.8 row 8) is outside this decision and
  is not changed.** A-Q6's position, that no schema-specific function revocation is
  proposed, continues to apply to `storage`.
- `supabase_admin` creator defaults are outside this decision and must remain untouched
  (A-Q7).

**Relationship to A-Q5.** A-Q5 revokes the global `PUBLIC` `EXECUTE` default for future
`postgres`-created functions and procedures in all schemas (§3.6.1). A-Q10 revokes the
explicit named-role grants in the `postgres` / `public` row, which A-Q5 does not subtract
(§3.2 D3, §2.8.4 item 3). With both implemented, future `postgres`-created functions and
procedures in `public` would be executable only by roles given an explicit grant, the
owner apart. Each decision authorizes only the change it names.

**Why `storage` is excluded.**
- The `storage` schema serves Supabase Storage, and the application creates no functions
  there.
- The `postgres` / `storage` default row was set up by the platform when the project was
  provisioned. Changing it would reach into Supabase-managed territory, in the spirit of
  A-Q7, with unknown interaction with Storage upgrades.
- The application's planned Storage bucket rules rely on `auth.uid()` in the `auth`
  schema (`BACKEND_ARCHITECTURE.md` §6.3), which neither row affects.

If the project ever creates functions in `storage`, this exclusion must be revisited.

**Basis recorded with the decision:**
- **Live state.** The `postgres` / `public` function default grants `EXECUTE` to the three
  API roles (§2.8.2, §2.8.8 row 2).
- **The escalation risk.** A `SECURITY DEFINER` helper is a candidate for the
  administrator-entitlement mechanism (DEC-1, Approach C in
  `A6_A7_A5_MINIMUM_IMPLEMENTATION_PLAN.md`). If created by `postgres` in `public` under the
  current defaults, it would be executable by `anon`. If the Data API were enabled, it would
  be callable over HTTP. That plan rates the introduction of an unreviewed `SECURITY DEFINER`
  helper as a Critical-impact risk.
- **No effect on the planned application.** A read-only repository search on 18 December
  2026 found:
  - one function, the trigger function `set_updated_at()` in the second migration;
  - no RPC use (`.rpc(` or `/rest/v1/rpc`) in `src` or `backend/app`.

  The runtime role (A6) is not an API role. Under A-Q5 it needs explicit grants on any
  function it calls in any case (R-4).

**Consequences recorded:**
- **Effect today.** The Data API is disabled (§2.9.2), so this decision has no immediate
  effect on reachability.
- **Explicit grants.** Any API-role path that must call a custom `public` function needs an
  explicit `EXECUTE` grant on that function. An example is a future Storage policy that
  calls a helper in `public`. Identifying such grantees forms part of R-4 (§9.3.1).
- **Trigger functions (to be verified, not assumed).** PostgreSQL requires `EXECUTE` on a
  trigger function for the role that creates the trigger, normally the migration principal.
  Its documentation does not describe an `EXECUTE` check when the trigger fires. **This must
  be verified during any authorized implementation, not assumed.**
- **Verification and rollback.** See the Revision 5.5 notices at §6.2 and §7.2.

**This is an approved policy decision. It is not authorization to execute SQL or to change
database privileges.** No implementation of this decision is authorized by this record.
Implementation requires separate authorization, R-4 (§9.3.1), the baseline capture required
by §6.1 (R-5, §9.3.2), and verification. The §9.2 stop conditions recorded as met (§2.8.4
item 5) continue to require Project Lead review before any implementation step.

This decision does not alter A-Q1–A-Q5, A-Q7, A-Q8 or A-Q9, their scopes or their dates. It
does not decide Q-R5-4 or Q-R5-7. B-Q1 and B-Q2 are unchanged. The A-Q6 text in §3.6 and
§9.1 is retained unaltered as the record of its position before 18 December 2026.

#### 3.6.3 A-Q5 baseline, verification and rollback rule — approved decision (Revision 5.6)

**Decision:** For A-Q5, the global `PUBLIC` `EXECUTE` default for future functions and
procedures created by `postgres` is assessed by its **effective state**, not by whether a
stored global default-privilege row exists. Catalog evidence is supplemented by a
**required runtime check** during any separately authorized implementation and its
rollback. (Option 2 of Q-R5-7.)

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Decision date:** 18 December 2026

**Resolves:** Q-R5-7 (§9.1). It records the Project Lead review required by the §9.2 stop
condition at §2.8.4 item 5(b).

**What this decision is not.** It changes neither A-Q5's scope (§3.6.1) nor its approval
date of 8 December 2026. It governs only how A-Q5 is baselined, verified and rolled back.
It is not assigned a separate A-Q number.

**Basis.** No global row exists for `postgres` (§2.8.2, §2.8.8). Under documented
PostgreSQL semantics, the built-in defaults therefore apply, and for functions and
procedures they include `EXECUTE` for `PUBLIC`. The §7.2 rule restores the grant only where
a stored global row showed it, so on the observed state it would never restore the grant,
and A-Q5 would become irreversible in practice (§7.2, Revision 5.1 notice, point 2).

**Approved rule.**

1. **Baseline** (adds to §6.1). The capture must record, for the `postgres` creator role:
   - whether a **global** function default row exists (`defaclnamespace = 0`,
     `defaclobjtype = 'f'`), and its ACL if it does;
   - the output of `acldefault('f', <oid of postgres>)`, which reports PostgreSQL's
     built-in default for functions;
   - the **effective** default, which is the global row if one exists and otherwise the
     built-in default. Where no global row exists and the built-in default includes
     `EXECUTE` for `PUBLIC`, the baseline records `PUBLIC` `EXECUTE` as **granted by the
     built-in default**. A missing row is never recorded as an absent grant;
   - the pre-change result of the runtime check (item 4).
2. **Verification (V-A4).** V-A4 passes only when all of the following hold:
   - a global function default row exists for `postgres`, and `aclexplode()` of it shows
     no `EXECUTE` for `PUBLIC` (grantee `0`);
   - `postgres`'s own `EXECUTE` in that row is reported as found. It is expected to remain,
     and any difference is reported, not assumed;
   - no schema-specific row is relied on in place of the global row (§3.2 D3);
   - the `supabase_admin` rows are unchanged (V-A5), and privileges on existing functions
     and procedures are unchanged (V-A6);
   - the post-change runtime check (item 4) gives the expected result.
3. **Rollback** (supersedes the condition in the §7.2 A-Q5 rollback):
   - `PUBLIC` `EXECUTE` is restored at the **global** level whenever the **effective**
     baseline included it, whether through an explicit global row or through the
     built-in default.
   - The §7.2 rule "If the captured state shows the global `PUBLIC` `EXECUTE` grant was
     already absent, no restoration is performed" applies only where the **effective**
     baseline lacked that grant. A missing row alone never qualifies.
   - Rollback succeeds only when the effective state again equals the baseline. Where the
     baseline had no global row, the expected result is that no global row remains,
     because PostgreSQL removes a global entry that equals the built-in default. **That
     expectation comes from PostgreSQL's source code, not its documentation, and must be
     verified, not assumed.** If a residual global row remains, it is reported as a
     deviation for Project Lead review. It must not be removed without authorization.
   - The runtime check (item 4) is repeated after rollback.
4. **Runtime check (required).** This applies during any separately authorized
   implementation of A-Q5, and during its rollback, **in the test project only**:
   - connected as `postgres`, with `current_user = session_user = postgres` and no
     `SET ROLE` (§6.1, MIG-04), create a temporary function in a **dedicated temporary
     schema** that has no schema-specific default-privilege rows. This keeps the result
     dependent on the global or built-in default alone. Schemas with their own rows, such
     as `public` or `storage`, would confound it;
   - record `has_function_privilege(<role>, <function>, 'EXECUTE')` for `anon`,
     `authenticated` and `service_role`. These roles hold no named grant in that schema,
     so the result reflects `PUBLIC`;
   - expected results: `true` before implementation, `false` after implementation, and
     `true` after rollback. Any other result is a stop condition requiring Project Lead
     review;
   - drop the temporary function and schema afterwards, and confirm that they are gone;
   - observe and report any event-trigger effect of these statements.

   **Creating the temporary schema and function meets the §9.2 stop condition on creating
   a function.** This decision approves that check **in principle only**, as part of a
   future authorized implementation. The exact SQL, connection, object names and timing
   form part of that implementation's authorization. **Nothing in this record authorizes
   creating them now.**

**Stop conditions.** The Project Lead review required by §9.2 for item 5(b) of §2.8.4 is
recorded as completed by this decision. **Stop condition 5(a)** (the live table and sequence
privileges) is **not** addressed here and still requires Project Lead review before any
implementation step.

**This is an approved policy decision. It is not authorization to execute SQL, to create
any object or to change database privileges.** No implementation is authorized by this
record. A-Q5 implementation still requires separate authorization, R-4 (§9.3.1) and R-5
(§9.3.2). The §6.2 V-A4 text and the §7.2 A-Q5 rollback text are retained unaltered. Where
they conflict with this decision, this decision governs. This decision does not alter
A-Q1–A-Q10, their scopes or their dates, and does not decide Q-R5-4. B-Q1 and B-Q2 are
unchanged.

### 3.7 Proposed decision — schema privileges

No change is proposed to `public` schema privileges. The API roles hold `USAGE`, not
`CREATE`, and schema-level `USAGE` does not establish table-level row access (§3.2, D4).
This query alone is not a basis for a change.

---

## 4. Decision B — Automatic RLS activation behavior

**Status: Acknowledged by Project Lead — Not applicable to the inspected test-project
configuration**

**Implementation status: NOT AUTHORIZED.** Acknowledgement of the inspection finding is
not approval of any security configuration decision and does not authorize the creation,
replacement, modification or removal of any trigger, function or other database object.

### 4.1 Finding

The original Decision B concerned the existing `ensure_rls` event trigger and the
`public.rls_auto_enable()` function it invokes. The read-only catalog inspection recorded
under B-Q2 established that:

- an enabled event trigger named `ensure_rls` **exists** (§2.5);
- it is attached to the function `public.rls_auto_enable()`, which **exists** (§2.6);
- the event is `ddl_command_end` and the enabled status is `O` (Origin);
- the function owner is `postgres`, the function is `SECURITY DEFINER`, and its
  `search_path` is `pg_catalog`;
- the complete census identified seven enabled event triggers in total (§2.5).

### 4.2 Consequence — the original proposal is withdrawn

**The proposed function replacement is withdrawn.** No replacement trigger or function is
to be created, and the existing `ensure_rls` event trigger and `public.rls_auto_enable()`
function are not to be created, replaced, modified, disabled or dropped.

The original revision of this record set out to answer specific questions about the
installed function — whether the exception handler re-raises, whether `SECURITY DEFINER`
and the restricted `search_path` are present, and what the function owner is. **Those
questions are now answered as a matter of catalog inspection:** the function is
`SECURITY DEFINER`, its `search_path` is `pg_catalog`, and its owner is `postgres`. It
catches errors and logs failures (§4.4.2).

Accordingly, this decision records **no proposed change** to any trigger or function, and:

- **No replacement trigger or function is to be created.** Creating one would be a new
  object, not a correction, and would exceed the scope of this record.
- **The seven existing event triggers, including `ensure_rls` and the six Supabase-managed
  triggers, are not to be modified**, disabled, or dropped.
- No statement is made that the behavior of `ensure_rls` is correct, incorrect, or
  equivalent to anything previously described.

### 4.3 What this finding does not establish

**The presence of `ensure_rls` is not proof that automatic RLS behavior is effective at
runtime.** The catalog inspection establishes the existence, ownership, security
properties, search path and event of the trigger and its function. It does not establish
that the trigger actually fires on a given table-creation command, that it successfully
enables RLS on the table it targets, or that the behavior holds for every qualifying
command.

**It is not established that future application tables created in `public` will have
row-level security enabled automatically.** That behavior has not been runtime-tested and
no such guarantee is recorded here.

**The activation of RLS on future application tables remains UNVERIFIED.** If a guarantee
is required for the A5/A6/A7 gates, it requires a separately approved test plan and
explicit authorization — including authorization for the object creation that such a test
would necessarily involve (§6.4).

**The project's approved posture does not rely on this trigger.** Application tables must
have RLS explicitly enabled and verified through the approved database migration process
(B-Q1, §4.4.1). The existence of `ensure_rls` does not discharge that obligation and does
not substitute for it.

**No inference is drawn about the development Supabase project's configuration.** The
findings in this record apply to the test project `cse327-smart-food-waste-test` only.

### 4.4 Proposed decision

**None.** Decision B records **no proposed change** to any trigger or function.

The original question — whether automatic RLS enablement on future `public` tables should
be established in the test project as an explicit platform guarantee — has been decided
under B-Q1, and the supporting catalog inspection has been completed and closed under
B-Q2. Both are recorded below.

#### 4.4.1 B-Q1 — approved decision

**Decision:** No custom platform-level automatic-RLS guarantee, established through a newly
created event trigger or function, is required or authorized for this environment.

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Approved policy:**

- No custom event trigger or function is to be created to automatically enable RLS on
  future `public` tables.
- Application tables must have RLS **explicitly enabled and verified through the
  approved database migration process**.
- This decision **does not assert that the platform provides no automatic RLS behavior.**
  The `ensure_rls` trigger and `public.rls_auto_enable()` function exist in the inspected
  project (§2.5, §2.6); their runtime effectiveness is UNVERIFIED (§4.4.2, §6.4).
- The existing `ensure_rls` event trigger and `public.rls_auto_enable()` function are not
  to be created, replaced, modified, disabled or dropped.

> **Revision 5.10 (18 December 2026).** **In the test project, RLS is explicitly enabled
> and verified on all 14 application tables** (§9.5).
> - **How it was enabled.** `ALTER TABLE … ENABLE ROW LEVEL SECURITY` in the migration
>   file `supabase/migrations/20261218000001_enable_rls.sql`.
> - **How it was applied.** Through the Supabase SQL Editor, not the Supabase CLI, under an
>   in-session amendment approved by the Project Lead. The CLI's migration history
>   therefore does not record it.
> - **Open review point.** Whether a migration file applied this way counts as "the
>   approved database migration process" is for the Project Lead to confirm.
> - **What was verified:** 14 of 14 tables have RLS enabled, 0 forced, and 0 policies in
>   `public`.
> - **Unchanged.** `ensure_rls` and `public.rls_auto_enable()` were not touched, and their
>   runtime effectiveness is still not separately tested.

**This is an approved policy decision. It is not authorization to execute SQL, to create
any trigger or function, or to change any database object.**

#### 4.4.2 B-Q2 — closed as a read-only catalog inspection

**Status:** Closed by Project Lead as a read-only catalog inspection. **Not a runtime
test.**

**Closure basis:** The complete event-trigger census and function-property inspection
recorded at §2.5 and §2.6.

**Preserved findings:**

1. An enabled event trigger named `ensure_rls` exists.
2. It is attached to `public.rls_auto_enable()`.
3. Event: `ddl_command_end`.
4. Enabled status: `O` (Origin).
5. Function owner: `postgres`.
6. Function is `SECURITY DEFINER`.
7. Search path is `pg_catalog`.
8. It enables RLS for qualifying table-creation commands in the `public` schema.
9. It does not create RLS policies or enable FORCE RLS.
10. It catches errors and logs failures.
11. **Runtime effectiveness remains explicitly UNVERIFIED.**
12. B-Q2 is closed as a catalog inspection, **not as a runtime test**.

> **Revision 5.2 notice (18 December 2026).** The findings above are retained unaltered.
> B-Q2's status is unchanged.
> - **Findings 1–7** are consistent with the 18 December 2026 inspection (§2.8.3).
> - **Findings 8, 9 and 10** describe the function's behaviour. They come from the 7–8
>   December inspection, whose default-privilege output was most probably misread
>   (§2.9.3). They were **not re-confirmed**, because the 18 December inspection did not
>   read the function body. Treat them as unconfirmed until re-checked.
> - **Finding 11:** an observation consistent with `ensure_rls` having fired at runtime on
>   17 December 2026 is recorded at §2.9.5. It is observational, not a §6.4 runtime test,
>   and does not change this finding.

**The complete event-trigger census identified seven enabled event triggers:**

- `ensure_rls`
- `issue_graphql_placeholder`
- `issue_pg_cron_access`
- `issue_pg_graphql_access`
- `issue_pg_net_access`
- `pgrst_ddl_watch`
- `pgrst_drop_watch`

**No claim is made that the automatic RLS mechanism has been runtime-tested.** The
closure of B-Q2 establishes catalog facts only. It does not establish that
`ensure_rls` fires, that it succeeds, or that RLS is actually enabled on any table as a
result. Any such runtime evidence requires a separately approved test plan and explicit
authorization (§6.4).

### 4.5 Project Lead acknowledgement

**Acknowledged by:** Project Lead (Nasib)
**Date of acknowledgement:** 8 December 2026

The Project Lead's authorized acknowledgement wording, recorded verbatim:

> I acknowledge that the inspection of the test project found no `ensure_rls` event
> trigger and no `public.rls_auto_enable()` function, and that the original Decision B
> proposal is therefore not applicable to the inspected test-project configuration.
>
> This acknowledgement covers only the inspection finding for Decision B. It is not
> approval of a security configuration decision and it does not authorize implementation.
> No trigger or function is to be created, replaced, modified, disabled or dropped on the
> basis of this acknowledgement.
>
> Automatic RLS enablement on future `public` tables remains unverified, and this
> acknowledgement does not assert that such behavior is absent from the platform or that
> future tables are protected automatically.

**Revision 3 note.** The acknowledgement wording above is retained verbatim as the
record of the 8 December 2026 acknowledgement. The finding it recites — that no
`ensure_rls` trigger and no `public.rls_auto_enable()` function were found — is
**superseded** by the later catalog inspection recorded at §2.5 and §2.6 and by the B-Q2
closure at §4.4.2. That later inspection found the trigger and the function present. The
acknowledgement's operative limits are unaffected and remain in force: it is not approval
of a security configuration decision, it does not authorize implementation, no trigger or
function is to be created, replaced, modified, disabled or dropped on its basis, and
automatic RLS enablement on future `public` tables remains unverified.

The scope of this acknowledgement is limited to the inspection finding recorded in §4.1.
It does not approve Decision A, and does not change the overall status of this record
(§8). B-Q1 and B-Q2 are decided at §4.4.1 and §4.4.2.

---

## 5. Explicit exclusions

This decision does not authorize:

- Creating application tables or views.
- Creating PostgreSQL roles, including `app_backend`.
- Changing role membership, ownership, or grants.
- Creating RLS policies.
- Creating `impact_stats`.
- Creating or running migrations.
- Creating, replacing, dropping, disabling or modifying any event trigger or function,
  including the `ensure_rls` event trigger, `public.rls_auto_enable()` and the six
  Supabase-managed triggers.
- Changing Supabase-managed `supabase_admin` default privileges.
- Changing global PostgreSQL default privileges other than the single global `PUBLIC`
  `EXECUTE` revocation on future `postgres`-created functions and procedures approved
  under A-Q5 (§3.6.1). That change is approved as policy only; its execution is not
  authorized here.
- Changing `public` schema privileges.
- Changing the development Supabase project.
- Changing Supabase Auth configuration.
- Enabling the Data API.
- Modifying repository files other than this record, or `.env`.
- Running application tests or integration tests.
- Beginning Stage 4B.2 or Phase 3.
- Any change to privileges on objects that already exist.
- Selecting, creating or using any **production** migration principal. The production migration
  principal is **UNDECIDED** (MIG-03); this record records no production baseline, verification or
  rollback for objects created in production.
- Approving or using `SET ROLE` on any migration path. Under MIG-04 `SET ROLE` is prohibited unless
  separately reviewed and explicitly approved, and an approved exception does not extend this
  record's baseline, verification or rollback to objects created under the assumed role (§3.2.1).

---

## 6. Verification requirements after any separately authorized implementation

**These are requirements for a future, separately authorized implementation. They are not
authorization, and they are not a checklist to be worked through now.**

### 6.1 Prerequisite — capture the starting state first

Before any implementation is considered, the **actual current default-privilege rows must
be captured and retained**. Without that capture, the accuracy of any subsequent
verification cannot be assessed, and the exactness of any rollback cannot be claimed.

The capture must record, at minimum, for the `postgres` creator role: the default-privilege
rows for `public`, the presence or absence of global rows, and the
`supabase_admin` creator rows for comparison.

The capture must also record, for **every** connection through which objects may be created:
`session_user` (the authenticated role), `current_user` (the effective role), and whether any
`SET ROLE` is issued on the path. Without that record, the baseline cannot be attributed to a
specific effective object-creating role (§3.2.1), and the coverage claims of §6.2 and §7 cannot
be assessed. Default privileges are keyed to `current_user` at the moment each object is
created; they are not inherited from role memberships and are not retroactive.

> **Revision 5.6 (18 December 2026).** For A-Q5, the capture must also record the output of
> `acldefault('f', <oid of postgres>)` and the **effective** function default, together
> with the pre-change runtime check result. A missing global row is never recorded as an
> absent grant (§3.6.3, items 1 and 4).

#### 6.1.1 R-5 discharge rule — approved decision (Revision 5.7)

**Decision:** The 18 December 2026 capture does **not** discharge R-5. R-5 is discharged
only by a fresh, complete capture that meets every requirement below. (Option 1 of
Q-R5-4.)

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Decision date:** 18 December 2026

**Resolves:** Q-R5-4 (§9.1, §2.8.6). It is not assigned a separate A-Q number. It
specifies how the existing R-5 prerequisite (§9.3.2) is met, for every Decision A item:
A-Q1–A-Q5, A-Q8, A-Q9, A-Q10, and the A-Q5 rule in §3.6.3.

**Approved requirements:**

1. **Status of the 18 December 2026 capture.** It remains a **reference observation**
   (§2.8.2, verbatim at §2.8.8), used for comparison and drift detection only. It is not
   the baseline.
2. **Timing.** The capture is taken **in the same separately authorized session in which
   the change is executed, immediately before the change**.
   - No other DDL may be issued against the project between the capture and the change.
   - If the session is interrupted, or other DDL occurs in between, the capture must be
     repeated.
   - This gives effect to §3.3's requirement to re-verify "immediately before any
     implementation".
3. **Connections.**
   - The capture is taken on the connection that will execute the change.
   - If migrations will create objects through a different connection, for example the
     Supabase CLI (MIG-01), the capture is also taken on that connection.
   - Each connection records `session_user`, `current_user`, and whether `SET ROLE` is
     issued, including any `SET ROLE` issued by client tooling or a temporary login role.
   - Any `SET ROLE`, or any difference between `current_user` and `session_user`, is a
     MIG-04 / §9.2 stop condition.
   - **Whether the Supabase CLI connects through a temporary login role and then issues
     `SET ROLE postgres` is unverified.** It must be observed, not assumed.
4. **Contents.** The capture must include all of the following:
   - (a) every `pg_default_acl` row, verbatim, with grantors, for all creator roles and
     schemas, and the presence or absence of global rows;
   - (b) the A-Q5 items in §3.6.3 item 1: `acldefault('f', <oid of postgres>)`, the
     effective function default, and the pre-change runtime check result;
   - (c) for the V-A6 comparison, the ACLs of existing tables, views, sequences, functions
     and procedures in every schema other than `pg_catalog`, `information_schema`,
     `pg_toast` and temporary schemas. This covers every schema that A-Q5 reaches;
   - (d) the UTC timestamp, the project reference and the PostgreSQL version;
   - (e) a comparison with the 18 December 2026 reference observation. **Any difference
     in the `pg_default_acl` rows is a stop condition requiring Project Lead review.**
5. **Retention.**
   - The raw output is retained verbatim in a dedicated baseline file in the repository,
     under `docs/database/baselines/`, named for the capture date. This record refers to
     that file.
   - The file must contain no passwords, API keys, tokens or connection strings.
   - Creating that directory and file, and committing them, form part of the authorized
     implementation. **Neither is authorized by this record.**
6. **Read-only capture.** The catalog queries run inside a read-only transaction. The only
   exception is the A-Q5 runtime check (§3.6.3 item 4), which creates temporary objects and
   runs only under implementation authorization.
7. **R-4 is separate.** Identifying the legitimate `EXECUTE` grantees (§9.3.1) is not
   discharged by any capture.

**How this answers the §2.8.6 missing-evidence list:**

| §2.8.6 item | Addressed by |
|---|---|
| 1 — migration-connection roles and `SET ROLE` | Requirement 3 |
| 2 — retention location and timestamp | Requirements 4(d) and 5 |
| 3 — freshness rule | Requirement 2 |
| 4 — existing-object privileges, including function ACLs | Requirement 4(c) |
| 5 — legitimate `EXECUTE` grantees | Not addressed: R-4, requirement 7 |
| 6 — drift since the earlier capture | Requirement 4(e) |

**Not yet discharged.** These requirements define what discharges R-5. **R-5 itself
remains undischarged until a qualifying capture is taken under separate authorization.**

**This is an approved policy decision. It is not authorization to connect to the
database, run any query, create any file or directory, or implement anything.** It does not
alter A-Q1–A-Q10 or the §3.6.3 rule, their scopes or their dates. Stop condition 5(a)
(§2.8.4) still requires Project Lead review. B-Q1 and B-Q2 are unchanged.

### 6.2 Decision A verification

> **Revision 5.1 notice (18 December 2026).** On the live baseline (§2.8.2), V-A2 and V-A3
> do not match the approved scope on its narrow reading.
> - V-A2 expects `SELECT`, `INSERT`, `UPDATE` and `DELETE` absent. These are not approved
>   for revocation on the narrow reading of §8 (Q-R5-1).
> - V-A3 expects the sequence privileges absent. The sequence proposal is NOT APPROVED
>   (§3.5, Q-R5-2).
>
> An implementation of A-Q1–A-Q4 alone would therefore fail V-A2 and V-A3. These checks
> stand or fall with Q-R5-1 and Q-R5-2. The text is retained unaltered (§2.8.4 item 6).
>
> **Revision 5.3 (18 December 2026).** **V-A2 now matches approved decisions.** All eight
> table privileges are approved for revocation, by A-Q1–A-Q4 and A-Q8 (§3.4.5). **V-A3
> still depends on Q-R5-2**, because the sequence proposal remains NOT APPROVED.
>
> **Revision 5.4 (18 December 2026).** **V-A3 now matches an approved decision:** the
> sequence privileges are approved for revocation by A-Q9 (§3.5.1). Both V-A2 and V-A3 now
> correspond to approved decisions.
>
> **Revision 5.5 (18 December 2026): verification requirement for A-Q10 (§3.6.2).** Any
> separately authorized implementation of A-Q10 must be verified in the same
> privilege-specific way as V-A2 and V-A3:
> - Expand the `postgres` / `public` **function** default row with `aclexplode()`, and
>   confirm that `EXECUTE` is **not** granted to `anon`, `authenticated` or `service_role`,
>   each checked individually.
> - Confirm that the `postgres` / `storage` function default row is **unchanged** from the
>   captured baseline.
> - Confirm that the `supabase_admin` rows are unchanged (V-A5).
> - Confirm that privileges on existing functions are unchanged (V-A6).
>
> This check is distinct from V-A4, which concerns the global `PUBLIC` row under A-Q5, and
> the two must not be conflated (§3.2 D3). Whether trigger functions need `EXECUTE` at fire
> time must also be verified (§3.6.2). No verification has been performed.
>
> **Revision 5.6 (18 December 2026): V-A4 pass criteria (§3.6.3, item 2).** V-A4 passes
> only when all of the following hold:
> - a global function default row exists for `postgres` and grants no `EXECUTE` to `PUBLIC`
>   (grantee `0`, via `aclexplode()`);
> - `postgres`'s own `EXECUTE` is reported as found;
> - no schema-specific row is relied on in its place;
> - V-A5 and V-A6 hold;
> - the post-change runtime check gives `false` for `anon`, `authenticated` and
>   `service_role` on a temporary function in a dedicated temporary schema.
>
> Where the V-A4 text above conflicts with this, §3.6.3 governs.
>
> **Revision 5.9 (18 December 2026).** **These verifications were performed for the
> session 1 implementation in the test project.** V-A1–V-A6, the A-Q10 check and the
> runtime check all passed (§9.4). The statement above that no verification has been
> performed is retained as the record of the position before 18 December 2026.

Verification must test the **specific privileges that are intended to be absent**, and
must not treat the presence of any remaining ACL entry for an API role as a failure. The
retained table-privilege set is **empty**, so no table privilege is expected to remain.

The verification must therefore:

| # | Check | Expected result |
|---|---|---|
| V-A1 | Record the `postgres` / `public` default-privilege rows for tables, sequences and functions, plus any global rows. | Captured baseline, compared before and after. |
| V-A2 | Confirm that `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `MAINTAIN`, `TRIGGER` and `REFERENCES` are **not** granted to `anon`, `authenticated` or `service_role` on the `postgres` / `public` **table** default. | Absent for all three roles, for each of the eight privileges individually. |
| V-A3 | Confirm that the sequence privileges `SELECT`, `USAGE` and `UPDATE` are **not** granted to those roles on the `postgres` / `public` **sequence** default. | Absent for all three roles. |
| V-A4 | Report function-execution defaults **separately**, including any global row and the effective global `PUBLIC` situation, and confirm that the global default `EXECUTE` privilege is **not** granted to `PUBLIC` for future `postgres`-created functions and procedures. | Reported, not assumed. The global `PUBLIC` situation is now decided (A-Q5); the check is expressed against the named privilege and grantee. |
| V-A5 | Confirm the `supabase_admin` creator rows are **unchanged** from the pre-change capture. | Identical to capture. |
| V-A6 | Confirm privileges on **existing** objects are unchanged. | Identical to capture. |
| V-A7 | Record `public` schema privileges. | Unchanged; no change proposed. |
| V-A8 | Record `session_user` and `current_user` on every connection through which objects may be created, and whether any `SET ROLE` was issued on the path. | Captured and retained, before and after. This establishes which effective object-creating role the V-A1–V-A7 results may be attributed to (§3.2.1). If any object was created under an assumed role, this record's baseline, verification and rollback do **not** cover it. |

V-A2 and V-A3 must be expressed as a check on the **named prohibited privileges** — for
example, by expanding the ACL with `aclexplode()` and testing the resulting
`(grantee, privilege_type)` pairs — rather than by testing whether an API role appears in
the ACL text at all. The earlier revision of this record used the latter form, which
reports a failure whenever the intentionally retained privileges are present, and which
therefore reports a false failure against the inspected state.

A privilege-specific check is performed by expanding each default-ACL row and testing the
individual privilege entries. It must test the prohibited privilege names
(`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `MAINTAIN`, `TRIGGER`, `REFERENCES`
for tables; `SELECT`, `USAGE`, `UPDATE` for sequences) against the three API role
grantees, and must not require the grantee to be absent from the row entirely.

The eight table privileges are to be verified **individually** — each of `SELECT`,
`INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `MAINTAIN`, `TRIGGER` and `REFERENCES` is
confirmed absent for each of `anon`, `authenticated` and `service_role` — so that the
result for one privilege or one role cannot mask the presence of another. The retained
table-privilege set is **empty**, so no table privilege is expected to remain.

**`TRIGGER` and `REFERENCES` here are table privileges** and are verified on the
`postgres` / `public` **table** default under V-A2. They are distinct from the function
`EXECUTE` privilege, which is verified separately under V-A4 on the **function**
defaults. The two must not be conflated: V-A2 tests the absence of the table `TRIGGER`
and table `REFERENCES` privileges, while V-A4 tests the global `PUBLIC` `EXECUTE` default
for functions and procedures. The revocation of the table `TRIGGER` and table
`REFERENCES` privileges does not resolve, narrow or otherwise affect A-Q5, and A-Q5 does
not alter V-A2 or V-A3.

**The A-Q5 global function `EXECUTE` check (V-A4).** Under A-Q5 (§3.6.1) the global
default `EXECUTE` privilege is to be revoked from `PUBLIC` for future functions and
procedures created by `postgres`, across all schemas. The verification must therefore:

- be expressed against the **named privilege and grantee** — the `EXECUTE` privilege and
  the `PUBLIC` grantee — rather than by testing whether any row mentions `PUBLIC` in the
  ACL text;
- confirm that the **global** default row for the `postgres` creator role no longer grants
  `EXECUTE` to `PUBLIC`, for both functions and procedures;
- distinguish the **global** row from any **schema-specific** row, which must not be
  conflated with it (§3.2, D3);
- confirm that the `supabase_admin` creator rows are unchanged (V-A5), so that the change
  is not silently absorbed into the Supabase-managed defaults;
- confirm that privileges on **existing** functions and procedures are unchanged (V-A6),
  since A-Q5 governs future objects only;
- record any explicit grants that were made to roles that legitimately require function
  execution, as required by A-Q5 (§3.6.1).

Because the A-Q5 revocation is global, the verification must cover **all schemas** in the
current database, not only `public`. A check restricted to the `public` schema would not
establish the approved outcome.

**No verification has been performed.** These are requirements for a future, separately
authorized implementation. Nothing in this section records that any check has been run,
before or after implementation.

The three default-privilege sources remain distinct and must not be conflated:

- **Schema-specific defaults for objects created by `postgres`** — the subject of V-A2 and
  V-A3.
- **Global defaults for objects created by `postgres`** — the subject of V-A4, and the
  only global default this decision proposes to change (A-Q5).
- **Supabase-managed defaults for objects created by `supabase_admin`** — recorded for
  comparison only (V-A5); not to be changed.

### 6.3 Decision B verification

**Not applicable.** There is no proposed change to verify. The catalog state — the
`ensure_rls` event trigger, the `public.rls_auto_enable()` function and the complete
seven-trigger census — is recorded at §2.5, §2.6 and §4.4.2.

**B-Q2 was closed as a catalog inspection, not as a runtime test.** The runtime
effectiveness of `ensure_rls` remains UNVERIFIED and is not verified by this record.

### 6.4 Future behavioral testing

Testing whether RLS is enabled automatically on future tables would require creating
database objects. **No such test is authorized by this record.** It requires a separately
approved test plan and explicit authorization.

**The runtime effectiveness of `ensure_rls` remains UNVERIFIED** (§4.4.2, finding 11). The
existence of the trigger and its catalog properties is established; its actual runtime
effect on table creation is not. This limitation is retained deliberately and is not
discharged by the closure of B-Q2, by the approval of B-Q1, or by any approval of
Decision A.

> **Revision 5.6 (18 December 2026).** The A-Q5 runtime check (§3.6.3, item 4) is a
> narrowly defined part of any future authorized A-Q5 implementation and rollback. It is
> not a general behavioural test plan. It does not test `ensure_rls`, and it is **not
> authorized** by this record.

---

## 7. Rollback requirements for any future implementation

### 7.1 General rule

**A rollback cannot be claimed to be exact without capturing the actual starting ACL
state.** The capture required by §6.1 is a precondition of implementation, not an optional
step. Any rollback description that does not reference a captured baseline is a
description of intent, not a guarantee.

Rollback applies only to default privileges, which govern **future** objects. Default
privileges cannot be rolled back onto objects that were already created; such objects
would require separate, explicit grants and are outside the scope of any default-privilege
change.

### 7.2 Decision A

> **Revision 5.1 notice (18 December 2026).** Two points:
> 1. The CRUD and sequence rollbacks below presuppose revocations that are not approved on
>    the narrow reading of §8 (Q-R5-1, Q-R5-2).
> 2. On the A-Q5 rollback: the 18 December 2026 inspection found **no global row** for
>    `postgres`. A missing global row does **not** mean the `PUBLIC` `EXECUTE` grant was
>    absent. It means the hard-wired default, which includes that grant, was in effect
>    (§2.8.2). The rule below, "If the captured state shows the global `PUBLIC` `EXECUTE`
>    grant was already absent, no restoration is performed", must not be applied on the
>    strength of a missing row alone.
>
> This meets the §9.2 stop condition on the A-Q5 baseline (§2.8.4 item 5(b); Q-R5-7). The
> text below is retained unaltered.
>
> **Revision 5.3 (18 December 2026).** Point 1 is resolved for the table privileges: the
> `SELECT`, `INSERT`, `UPDATE` and `DELETE` rollback now corresponds to the approved
> revocation in A-Q8 (§3.4.5). As for the other table privileges, it is **conditional on
> the captured baseline**: each is restored only to the extent the baseline records it as
> granted. The 18 December 2026 observation records all four as granted to the three API
> roles (§2.8.2, §2.8.8), but R-5 is not discharged (Q-R5-4). The sequence rollback still
> depends on Q-R5-2. Point 2 is unchanged.
>
> **Revision 5.4 (18 December 2026).** The sequence rollback now corresponds to the
> approved revocation in A-Q9 (§3.5.1). It is conditional on the captured baseline in the
> same way: each privilege is restored only to the extent the baseline records it as
> granted. The 18 December 2026 observation records `rwU` for the three API roles (§2.8.2,
> §2.8.8), but R-5 is not discharged (Q-R5-4). Point 1 is now resolved for tables and
> sequences. Point 2 is unchanged.
>
> **Revision 5.5 (18 December 2026): A-Q10 rollback (§3.6.2).** Rolling back A-Q10
> restores `EXECUTE` to `anon`, `authenticated` and `service_role` on the `postgres` /
> `public` **function** default, at the **schema-specific** level. It must not be restored as
> a global grant. Like the other rollbacks, it is **conditional on the captured baseline**:
> each grant is restored only to the extent the baseline records it. The 18 December 2026
> observation records `X` for all three roles (§2.8.2, §2.8.8 row 2), but R-5 is not
> discharged (Q-R5-4). The rollback affects future functions only and does not touch the
> `storage` row.
>
> **Revision 5.6 (18 December 2026): point 2 resolved (§3.6.3, item 3).** The A-Q5
> rollback restores `PUBLIC` `EXECUTE` at the global level whenever the **effective**
> baseline included it, whether through an explicit global row or the built-in default. A
> missing row alone never satisfies the "already absent" condition below. Rollback
> succeeds only when the effective state again equals the baseline. Where the baseline had
> no global row, no global row is expected to remain. That expectation is from PostgreSQL
> source code and must be verified. A residual row is reported for Project Lead review and
> is not removed without authorization. The runtime check is repeated after rollback.
>
> **Revision 5.9 (18 December 2026).** **No rollback has been performed.** The session 1
> implementation passed verification (§9.4). The rollback script remains prepared at plan
> step C9. The expectation that rollback removes the global row remains unverified.

If the eight table privileges (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`,
`MAINTAIN`, `TRIGGER`, `REFERENCES`) and the three sequence privileges are revoked from the
`postgres` / `public` defaults, restoring them restores the intended original grants for
those privileges, subject to the grantor recorded in the default-ACL row and the
pre-existing ACL state captured under §6.1.

**The `TRUNCATE` rollback is conditional on the captured baseline.** `TRUNCATE` is part
of the approved revocation set (A-Q1, §3.4.1), and the rollback restores it **only if the
captured baseline shows that `TRUNCATE` was originally granted** to the affected role in
the `postgres` / `public` table default. If the baseline shows it was not granted, no
restoration of `TRUNCATE` is performed, and granting it during a rollback would introduce
a privilege the baseline did not hold.

**The `MAINTAIN` rollback is conditional on the captured baseline in the same way.**
`MAINTAIN` is part of the approved revocation set (A-Q2, §3.4.2), and the rollback
restores it **only if the captured baseline shows that `MAINTAIN` was originally
granted** to the affected role in the `postgres` / `public` table default. If the
baseline shows it was not granted, no restoration of `MAINTAIN` is performed, and
granting it during a rollback would introduce a privilege the baseline did not hold.

**The `TRIGGER` rollback is conditional on the captured baseline in the same way.**
`TRIGGER` is part of the approved revocation set (A-Q3, §3.4.3), and the rollback
restores it **only if the captured baseline shows that `TRIGGER` was originally
granted** to the affected role in the `postgres` / `public` table default. If the
baseline shows it was not granted, no restoration of `TRIGGER` is performed, and
granting it during a rollback would introduce a privilege the baseline did not hold.

**The `REFERENCES` rollback is conditional on the captured baseline in the same way.**
`REFERENCES` is part of the approved revocation set (A-Q4, §3.4.4), and the rollback
restores it **only if the captured baseline shows that `REFERENCES` was originally
granted** to the affected role in the `postgres` / `public` table default. If the
baseline shows it was not granted, no restoration of `REFERENCES` is performed, and
granting it during a rollback would introduce a privilege the baseline did not hold.

The other affected privileges — `SELECT`, `INSERT`, `UPDATE`, `DELETE` for tables and
`SELECT`, `USAGE`, `UPDATE` for sequences — are restored **according to the captured
baseline**, that is, each is restored only to the extent the baseline records it as
granted.

The `TRIGGER` and `REFERENCES` restorations above concern the **table** privileges only.
Function and procedure `EXECUTE` privileges are a separate object type and a separate
default row, and are addressed separately below under the A-Q5 global revocation.

**The A-Q5 global `PUBLIC` `EXECUTE` rollback.** A-Q5 (§3.6.1) revokes the global
default `EXECUTE` privilege from `PUBLIC` for future functions and procedures created by
`postgres`, across all schemas. Its rollback is **conditional on the captured baseline**
in the same way as the table privileges above, and it must not be assumed:

- **How the original behavior is restored.** The rollback restores the global default
  `EXECUTE` grant to `PUBLIC` for functions and procedures created by `postgres`, at the
  **global** level with no schema restriction. A schema-specific restore would not
  reproduce the original behavior, because the original grant was global (§3.2, D3).
- **When restoration is performed.** It is performed **only if the captured baseline
  shows that the global `EXECUTE` privilege was originally granted to `PUBLIC`** for the
  `postgres` creator role. The baseline must be inspected for the **global** row
  specifically — `defaclnamespace IS NULL` — because an implicit built-in default leaves
  no row in `pg_default_acl` at all (§2.2, §3.6). If the captured state shows the global
  `PUBLIC` `EXECUTE` grant was already absent, no restoration is performed.
- **Why the baseline is decisive.** Restoring a grant that the baseline did not hold
  would introduce a privilege the original configuration did not have. The captured
  baseline is therefore the precondition for this rollback, exactly as it is for the table
  and sequence rollbacks above (§6.1, §7.1).
- **Scope of the restoration.** The restoration is global and therefore affects future
  functions and procedures created by `postgres` in **all** schemas, matching the scope
  of the approved change.
- **Explicit grants.** Any explicit grants made to roles that legitimately require
  function execution, as required by A-Q5, are recorded during implementation and are
  handled separately; the global default rollback does not by itself restore them.

**No exact rollback can be claimed without the original ACL state and the grantor
information.** The capture required by §6.1 is a precondition of implementation (§7.1),
and a rollback description that does not reference that capture is a description of
intent, not a guarantee.

**A default-privilege rollback affects future objects only.** It does not retroactively
modify existing tables or existing functions and procedures: privileges on objects that
already exist are not altered by any change to `pg_default_acl`, and restoring a default
privilege does not restore it on objects created while it was revoked (§7.1). Existing
objects remain outside the scope of this decision.

The retained table-privilege set is **empty**, so there is no retained table privilege
requiring restoration.

If the retained set is later changed under §3.4, that is a **separate change**, and its
rollback would have to restore those retained privileges as well.

### 7.3 Decision B

Not applicable. No change is proposed, so no rollback is required. The `ensure_rls` event
trigger and `public.rls_auto_enable()` function are untouched by this record, and
nothing in Decision A alters them.

---

## 8. Approval record

| Decision | Status |
|---|---|
| A — Least-privilege default API privileges for future objects created by `postgres` in `public` | **Approved by Project Lead — 13 December 2026 — policy decision only, covering A-Q1 through A-Q5 only (§3.4.1–§3.4.4, §3.6.1)** |
| A-Q1 — `TRUNCATE` for the API roles on future `postgres`-created tables in `public` | Approved by Project Lead — 8 December 2026 (§3.4.1) |
| A-Q2 — `MAINTAIN` for the API roles on future `postgres`-created tables in `public` | Approved by Project Lead — 8 December 2026 (§3.4.2) |
| A-Q3 — `TRIGGER` for the API roles on future `postgres`-created tables in `public` | Approved by Project Lead — 8 December 2026 (§3.4.3) |
| A-Q4 — `REFERENCES` for the API roles on future `postgres`-created tables in `public` | Approved by Project Lead — 8 December 2026 (§3.4.4) |
| A-Q5 — global `PUBLIC` `EXECUTE` default for future `postgres`-created functions and procedures, all schemas | Approved by Project Lead — 8 December 2026 (§3.6.1) |
| A-Q8 — `SELECT`, `INSERT`, `UPDATE`, `DELETE` for the API roles on future `postgres`-created tables in `public` | **Approved by Project Lead — 18 December 2026 — policy decision only (§3.4.5).** Added in Revision 5.3; not part of the 13 December 2026 approval. |
| A-Q9 — `SELECT`, `USAGE`, `UPDATE` for the API roles on future `postgres`-created sequences in `public` (the §3.5 proposal) | **Approved by Project Lead — 18 December 2026 — policy decision only (§3.5.1).** Added in Revision 5.4; not part of the 13 December 2026 approval. It supersedes the "NOT APPROVED" status in the "Sequence privileges (§3.5)" row below. |
| A-Q10 — `EXECUTE` for the API roles on future `postgres`-created functions and procedures in `public` (`storage` excluded); supersedes A-Q6 for `public` | **Approved by Project Lead — 18 December 2026 — policy decision only (§3.6.2).** Added in Revision 5.5; not part of the 13 December 2026 approval. |
| A-Q5 baseline, verification and rollback rule (Q-R5-7, Option 2) | **Approved by Project Lead — 18 December 2026 — policy decision only (§3.6.3).** Added in Revision 5.6. It changes neither A-Q5's scope nor its 8 December 2026 date. |
| R-5 discharge rule (Q-R5-4, Option 1) | **Approved by Project Lead — 18 December 2026 — policy decision only (§6.1.1).** Added in Revision 5.7. R-5 itself is **not discharged**. |
| Stop condition 5(a) review and re-basing of the first two §9.2 bullets onto §2.8.8 (Option 1) | **Reviewed by Project Lead — 18 December 2026 (§9.2.1).** Added in Revision 5.8. Authorizes no implementation. |
| Decision A implementation — **test project only** (A-Q1–A-Q5, A-Q8–A-Q10), session 1 | **Implemented and verified — 18 December 2026 (§9.4).** Added in Revision 5.9. Production: not implemented. |
| Test-project session 2: schema (migrations 0001, 0002), explicit RLS (`20261218000001_enable_rls`), synthetic seed | **Applied and verified — 18 December 2026 (§9.5).** Added in Revision 5.10. Applied through the SQL Editor. CLI migration history not recorded. Production: not applied. |
| Test-project session 3: `app_backend` runtime role, grants and 12 RLS policies (`20261218000002_app_backend_runtime_access`) | **Applied and verified — 18 December 2026 (§9.6).** Added in Revision 5.11. Scoped Phase 3 authorization, test project only. Production: not applied. |
| B — Automatic RLS activation behavior | Acknowledged by Project Lead — original proposal withdrawn; no change proposed |
| B-Q1 — automatic RLS enablement as a custom platform guarantee | Approved by Project Lead — not required or authorized; application tables must have RLS explicitly enabled and verified through the approved migration process (§4.4.1) |
| B-Q2 — event-trigger census and `ensure_rls` function inspection | Closed by Project Lead as a read-only catalog inspection — not a runtime test (§4.4.2) |
| B implementation | NOT AUTHORIZED |
| A implementation | NOT AUTHORIZED |
| Sequence privileges (§3.5) | **NOT APPROVED — outside Decision A** |
| Q-R5-1 — whether revocation of `SELECT`, `INSERT`, `UPDATE`, `DELETE` table defaults for the API roles is approved (§3.3 wording vs §8 scope) | **RESOLVED 18 December 2026 (Revision 5.3):** the 13 December 2026 approval covered only A-Q1–A-Q5; the revocation is approved separately as A-Q8 (§3.4.5) |
| Q-R5-2 — whether to approve the §3.5 sequence proposal (same item as the row above) | **RESOLVED 18 December 2026 (Revision 5.4):** approved as A-Q9 (§3.5.1) |
| Q-R5-3 — explicit schema-specific function `EXECUTE` defaults for the API roles (`public`, `storage`); reopens A-Q6 | **RESOLVED 18 December 2026 (Revision 5.5):** approved for `public` only as A-Q10 (§3.6.2); `storage` excluded |
| Q-R5-4 — whether a capture discharges R-5 | **RESOLVED 18 December 2026 (Revision 5.7):** the 18 December 2026 capture does not discharge R-5; R-5 discharge rule approved (§6.1.1) |
| Q-R5-7 — how A-Q5's baseline, verification and rollback treat the hard-wired `PUBLIC` `EXECUTE` default | **RESOLVED 18 December 2026 (Revision 5.6):** effective-state rule with a required runtime check (§3.6.3) |

> **Revision 5 / 5.1 note (18 December 2026).** The Q-R5 rows above are open decisions, not
> approvals. The live-catalog correction itself is a factual record at §2.8 and is not an
> approval. Q-R5-5, Q-R5-6 and Q-R5-8 are fact-finding questions and have no row here
> (§9.1).

**Decision A is approved by the Project Lead on 13 December 2026, strictly as a policy
decision and strictly limited to A-Q1, A-Q2, A-Q3, A-Q4 and A-Q5.** The approved scope is:

| # | Approved revocation |
|---|---|
| **A-Q1** | Revoke `TRUNCATE` from `anon`, `authenticated` and `service_role` for future tables created by `postgres` in `public`. |
| **A-Q2** | Revoke `MAINTAIN` from those same roles, for future tables created by `postgres` in `public`. |
| **A-Q3** | Revoke `TRIGGER` from those same roles, for future tables created by `postgres` in `public`. |
| **A-Q4** | Revoke `REFERENCES` from those same roles, for future tables created by `postgres` in `public`. |
| **A-Q5** | Revoke the global default `EXECUTE` privilege from `PUBLIC` for future functions and procedures created by `postgres`, across all schemas in the current database. |

> **Revision 5.3 (18 December 2026).** The table above records the 13 December 2026
> approval and is retained unaltered. A-Q8 was approved separately on 18 December 2026:
> revoke `SELECT`, `INSERT`, `UPDATE` and `DELETE` from `anon`, `authenticated` and
> `service_role`, for future tables created by `postgres` in `public` (§3.4.5). It is
> likewise a policy decision only, and its implementation is NOT AUTHORIZED.

> **Revision 5.4 (18 December 2026).** A-Q9 was approved separately on 18 December 2026:
> revoke `SELECT`, `USAGE` and `UPDATE` from `anon`, `authenticated` and `service_role`,
> for future sequences created by `postgres` in `public` (§3.5.1). It is likewise a policy
> decision only, and its implementation is NOT AUTHORIZED.

> **Revision 5.5 (18 December 2026).** A-Q10 was approved separately on 18 December 2026:
> revoke `EXECUTE` from `anon`, `authenticated` and `service_role`, for future functions
> and procedures created by `postgres` in `public`, with `storage` excluded (§3.6.2). It is
> likewise a policy decision only, and its implementation is NOT AUTHORIZED.

> **Revision 5.6 (18 December 2026).** The Project Lead separately approved the rule by
> which A-Q5 is baselined, verified and rolled back. The effective state governs, and a
> runtime check is required (§3.6.3). A-Q5's scope and date are unchanged. This is a
> policy decision only, and nothing is authorized for implementation.

> **Revision 5.7 (18 December 2026).** The Project Lead separately approved the rule that
> defines what discharges R-5 (§6.1.1). The 18 December 2026 capture is a reference
> observation only. This is a policy decision only. R-5 is not discharged, and nothing is
> authorized for implementation.

> **Revision 5.8 (18 December 2026).** The Project Lead recorded the review of stop
> condition 5(a) and re-based the first two §9.2 bullets onto the §2.8.8 reference
> observation (§9.2.1). Both stop conditions have now been reviewed. Nothing is authorized
> for implementation.

> **Revision 5.9 (18 December 2026).** The row "A implementation | NOT AUTHORIZED" above is
> retained as written. **For the test project only,** implementation was authorized on 18
> December 2026 (session 1), and it has been carried out and verified (§9.4). No other
> environment is affected.

> **Revision 5.10 (18 December 2026).** Test-project session 2 was authorized and carried
> out on 18 December 2026 (§9.5). It applied the schema, explicit RLS and the synthetic
> seed. It changed no decision in this table.

> **Revision 5.11 (18 December 2026).** Test-project session 3 was authorized and carried
> out on 18 December 2026 (§9.6). It created the `app_backend` runtime role, its grants and
> the first RLS policies. It changed no decision in this table.

**The approval date for Decision A is 13 December 2026.** The A-Q1–A-Q5 sub-decisions
carry their original individual approval dates of 8 December 2026, which are unchanged.

**B-Q1 and B-Q2 statuses and findings are unchanged by this approval.** B-Q1 remains
approved as recorded at §4.4.1, and B-Q2 remains closed as a read-only catalog inspection
and not a runtime test, with all twelve preserved findings intact (§4.4.2). Decision B
records no proposed change; its original proposal was withdrawn and the existing
`ensure_rls` event trigger and `public.rls_auto_enable()` function are not to be created,
replaced, modified, disabled or dropped. **The runtime effectiveness of the automatic
RLS mechanism remains UNVERIFIED**, and this approval does not alter that status.

The Project Lead's acknowledgement of Decision B records that the original proposal was
withdrawn and does not authorize the creation of any trigger or function.

**The A-Q1–A-Q5 approvals are approved policy decisions only. They do not authorize the
execution of SQL, any change to database privileges, any change to Supabase settings, any
migration, any role or grant change, any trigger or function change, or any
implementation.** Implementation of A-Q1, A-Q2, A-Q3, A-Q4 or A-Q5 requires separate
authorization, the baseline capture required by §6.1, and verification as specified by
§6.2. See §9.3.

**Scope of the approval.** It covers only the narrowly defined default-privilege
corrections for the `postgres` creator role — the schema-specific `postgres` / `public`
**table** defaults under A-Q1–A-Q4, and the single global `PUBLIC` `EXECUTE` revocation
for future `postgres`-created functions and procedures under A-Q5. It does **not** cover
the sequence privilege proposal in §3.5, which is not approved and remains outside
Decision A. It does not authorize any application database implementation, any change to
Supabase-managed `supabase_admin` defaults, any other change to global defaults, or any
change to privileges on objects that already exist.

---

## 9. Unresolved questions and stop conditions

### 9.1 Unresolved questions

| # | Question | Why it matters |
|---|---|---|
| Q-R5-1 | **Decision.** (a) Did §3.3's statement "Every table privilege listed above is approved for revocation" record an approval to revoke `SELECT`, `INSERT`, `UPDATE` and `DELETE` from `anon`, `authenticated` and `service_role` on future tables created by `postgres` in `public`? (b) Whatever the answer to (a), should that revocation be recorded as an explicit, separately numbered approval or rejection? | §2.8.4 item 1. The record supports both readings. These privileges are present on the live default. On the narrow §8 reading, Decision A would leave full CRUD defaults. The answer also determines whether V-A2 and the CRUD rollback in §7.2 stand (§2.8.4 item 6). |
| Q-R5-2 | **Decision.** Should the sequence proposal (§3.5) be approved now that `rwU` is present for the API roles? | §2.8.4 item 2. §3.5's "already satisfied" premise is false. The answer also determines whether V-A3 and the sequence rollback in §7.2 stand. |
| Q-R5-3 | **Decision (reopens A-Q6).** Should the explicit schema-specific function `EXECUTE` defaults for `anon`, `authenticated` and `service_role` be revoked, in addition to A-Q5? If so, for `public` only, or for every schema with such a `postgres` row (`public`, `storage`)? | §2.8.4 item 3. A-Q5 does not subtract explicit named-role grants. |
| Q-R5-4 | **Decision.** Does the 18 December 2026 capture discharge R-5, or must the capture be repeated? If repeated: on which connection, how close to implementation, and retained where? | §2.8.6 lists the criteria and the six pieces of evidence still missing. |
| Q-R5-5 | **Fact-finding, then a decision outside this record.** What is the origin and intended disposition of `public.demo_items`? | §2.8.5. Existing objects are outside this record's scope (§1), but this is an unapproved object with full API-role grants. |
| Q-R5-6 | **Fact-finding.** What caused the §2.2 discrepancy? The query used for the earlier inspection may still be available to the Project Lead. | §2.8.3. It is undetermined and affects confidence in other observations from the earlier inspection. It overlaps Q-R5-4: platform drift would also limit how long a capture stays valid. |
| Q-R5-7 | **Decision.** No global `postgres` row exists, so the hard-wired `PUBLIC` `EXECUTE` default applies. How should A-Q5's baseline, its V-A4 verification and its §7.2 rollback treat that default, given the §9.2 stop condition it meets? | §2.8.2; §2.8.4 item 5(b); the §7.2 notice. It is related to R-4, which still requires the legitimate `EXECUTE` grantees to be identified. |
| Q-R5-8 | **Fact-finding.** Is the test project's Data API (and GraphQL) enabled? | §2.8.4 item 4. It determines whether the API-role grants are reachable today. §5 lists enabling the Data API as not authorized. |

> **Revision 5 (18 December 2026; extended in Revision 5.1):** the row that stood here read
> "*(no unresolved questions remain in this section)*". It is superseded by Q-R5-1 to
> Q-R5-8 above. B-Q1 and B-Q2 remain resolved as recorded at §4.4.1 and §4.4.2.

> **Revision 5.2 status (18 December 2026).** The question rows above are retained
> unaltered.
>
> | # | Status after fact-finding (§2.9) |
> |---|---|
> | Q-R5-1, Q-R5-2, Q-R5-3, Q-R5-7 | **OPEN decisions.** Unaffected by the fact-finding (§2.9.6 item 2). |
> | Q-R5-4 | **OPEN decision.** Missing-evidence item 6 is reduced; items 1–5 stand (§2.9.6 item 3). |
> | Q-R5-5 | **Origin answered** (§2.9.4). **Disposition open**, as a Project Lead decision outside this record. |
> | Q-R5-6 | **Probable cause identified with high confidence:** an error in reading or summarizing the earlier output (§2.9.3). Not proven. No further fact-finding is proposed. |
> | Q-R5-8 | **Answered and closed:** the Data API is disabled; the GraphQL extension is not installed (§2.9.2). |

> **Revision 5.3 status (18 December 2026).** **Q-R5-1 is resolved.** The 13 December 2026
> approval covered only A-Q1–A-Q5, and the CRUD revocation is approved separately as A-Q8
> (§3.4.5). Q-R5-2, Q-R5-3, Q-R5-4 and Q-R5-7 remain **OPEN decisions**. Q-R5-5's
> disposition remains open.

> **Revision 5.4 status (18 December 2026).** **Q-R5-2 is resolved:** the §3.5 sequence
> proposal is approved as A-Q9 (§3.5.1). Q-R5-3, Q-R5-4 and Q-R5-7 remain **OPEN
> decisions**. Q-R5-5's disposition remains open.

> **Revision 5.5 status (18 December 2026).** **Q-R5-3 is resolved:** approved for `public`
> only as A-Q10 (§3.6.2), with `storage` excluded. Q-R5-4 and Q-R5-7 remain **OPEN
> decisions**. Q-R5-5's disposition remains open.

> **Revision 5.6 status (18 December 2026).** **Q-R5-7 is resolved** (§3.6.3). **Q-R5-4
> remains the only OPEN decision** among Q-R5-1 to Q-R5-8. Q-R5-5's disposition
> (`demo_items`) remains open.

> **Revision 5.7 status (18 December 2026).** **Q-R5-4 is resolved** (§6.1.1). **All
> decision questions Q-R5-1 to Q-R5-8 are now resolved or answered.** Q-R5-5's disposition
> (`demo_items`) remains open. R-4 and R-5 remain undischarged prerequisites. Stop
> condition 5(a) still requires Project Lead review.

> **Revision 5.8 status (18 December 2026).** **Stop condition 5(a) is reviewed**
> (§9.2.1), so both recorded stop conditions are now reviewed. Q-R5-5's disposition
> (`demo_items`) remains open. R-4 and R-5 remain undischarged. Implementation is NOT
> AUTHORIZED.

> **Revision 5.9 status (18 December 2026).** Decision A is **implemented and verified in
> the test project** (§9.4). R-4 and R-5 are satisfied for that implementation, with the
> migration-connection identity deferred to session 2. Q-R5-5's disposition (`demo_items`)
> remains open.

> **Revision 5.10 status (18 December 2026).** Test-project session 2 is complete (§9.5).
> Two new open items are recorded there:
> - the identity of the Supabase CLI's migration connection is unverified, and the CLI
>   migration history is empty;
> - whether SQL Editor application satisfies B-Q1's "approved database migration process".
>
> Q-R5-5 (`demo_items`) remains open.

> **Revision 5.11 status (18 December 2026).** Test-project session 3 is complete (§9.6).
> Still open after it: DEC-1 (administrator access), A5 (`impact_stats`,
> `security_invoker`, DEC-2, DEC-5), the CLI migration identity (MIG-04), MIG-03, B-Q1's
> SQL Editor question and Q-R5-5. The runtime credential is not yet shared with the
> teammate (session 3 D8).

B-Q1 is resolved: it was approved by the Project Lead — no custom platform-level
automatic-RLS guarantee through a newly created event trigger or function is required or
authorized; application tables must have RLS explicitly enabled and verified through the
approved database migration process (§4.4.1).

B-Q2 is resolved: it was closed by the Project Lead as a read-only catalog inspection,
not a runtime test. The `ensure_rls` event trigger and the `public.rls_auto_enable()`
function are present in the inspected project (§2.5, §2.6, §4.4.2). **The runtime
effectiveness of the automatic RLS mechanism remains UNVERIFIED** (§4.4.2, finding 11;
§6.4).

A-Q1 is resolved: it was approved by the Project Lead on 8 December 2026 — revoke
`TRUNCATE` from `anon`, `authenticated` and `service_role` on future tables created by
`postgres` in the `public` schema (§3.4.1).

A-Q2 is resolved: it was approved by the Project Lead on 8 December 2026 — revoke
`MAINTAIN` from `anon`, `authenticated` and `service_role` on future tables created by
`postgres` in the `public` schema (§3.4.2).

A-Q3 is resolved: it was approved by the Project Lead on 8 December 2026 — revoke
`TRIGGER` from `anon`, `authenticated` and `service_role` on future tables created by
`postgres` in the `public` schema (§3.4.3). This concerns the **table** `TRIGGER`
privilege and does not affect A-Q5.

A-Q4 is resolved: it was approved by the Project Lead on 8 December 2026 — revoke
`REFERENCES` from `anon`, `authenticated` and `service_role` on future tables created by
`postgres` in the `public` schema (§3.4.4). This concerns the **table** `REFERENCES`
privilege and does not affect A-Q5. With this decision, no table privilege remains in the
retained set.

A-Q5 is resolved: it was approved by the Project Lead on 8 December 2026 — revoke the
global default `EXECUTE` privilege from `PUBLIC` for future functions and procedures
created by `postgres`, across all schemas in the current database (§3.6.1). The global
default must be addressed directly, because a schema-specific revoke alone does not remove
PostgreSQL's built-in global default (§3.6). Explicit grants must be provided to the roles
that legitimately require function execution.

A-Q8 is resolved (Revision 5.3): it was approved by the Project Lead on 18 December 2026.
Revoke `SELECT`, `INSERT`, `UPDATE` and `DELETE` from `anon`, `authenticated` and
`service_role` on future tables created by `postgres` in the `public` schema (§3.4.5). It
resolves Q-R5-1. With A-Q1–A-Q4, all eight table privileges are approved for revocation.

A-Q9 is resolved (Revision 5.4): it was approved by the Project Lead on 18 December 2026.
Revoke `SELECT`, `USAGE` and `UPDATE` from `anon`, `authenticated` and `service_role` on
future sequences created by `postgres` in the `public` schema (§3.5.1). It resolves Q-R5-2
and approves the §3.5 proposal in full.

A-Q10 is resolved (Revision 5.5): it was approved by the Project Lead on 18 December 2026.
Revoke `EXECUTE` from `anon`, `authenticated` and `service_role` on future functions and
procedures created by `postgres` in the `public` schema (§3.6.2). It resolves Q-R5-3 and,
for `public`, supersedes A-Q6. The `postgres` / `storage` function default is excluded, and
A-Q6 continues to apply there.

Q-R5-7 is resolved (Revision 5.6): the Project Lead approved Option 2 on 18 December 2026
(§3.6.3). A-Q5 is baselined, verified and rolled back by the **effective** global
`PUBLIC` `EXECUTE` default. With no global row, that is the built-in default. Catalog
evidence is supplemented by a required runtime check during any authorized implementation
and rollback. This records the Project Lead review for stop condition 5(b) (§2.8.4).

Q-R5-4 is resolved (Revision 5.7): the Project Lead approved Option 1 on 18 December 2026
(§6.1.1). The 18 December 2026 capture does not discharge R-5 and remains a reference
observation. R-5 is discharged only by a fresh, complete capture with these properties:
- taken in the same authorized session, immediately before the change;
- taken on the connection that executes the change, and on any separate migration
  connection, recording roles and `SET ROLE`;
- including all default-privilege rows, the §3.6.3 items and the existing-object ACLs;
- compared against the 18 December 2026 reference;
- retained verbatim under `docs/database/baselines/`.

R-4 remains separate.

Stop condition 5(a) is reviewed (Revision 5.8): the Project Lead chose Option 1 on 18
December 2026 (§9.2.1). For the first two §9.2 bullets, the reference is now the §2.8.8
observation. The privileges listed there are the expected starting state, and any
difference from them remains a stop condition. Both stop conditions recorded at §2.8.4
item 5 have now been reviewed.

Resolved by this revision and not carried forward as open questions: A-Q6 (no schema-specific function EXECUTE revocation proposed) and A-Q7 (Supabase-managed function defaults not changed).

> **Revision 5.1 notice (18 December 2026).** A-Q6 is **reopened** by Q-R5-3. Its rationale
> concerned the implicit `PUBLIC` grant, not the explicit named-role grants now observed in
> `public` and `storage` (§2.8.4 item 3). A-Q7 is unaffected.
>
> **Revision 5.5 (18 December 2026).** For `public`, A-Q6 is **superseded by A-Q10**
> (§3.6.2). For `storage`, A-Q6's position continues to apply: no schema-specific function
> revocation is proposed.

### 9.2 Stop conditions

> **Revision 5.1 notice (18 December 2026).** **Two of the conditions below are met** by the
> 18 December 2026 inspection (§2.8.4 item 5):
> - The first and second bullets: the live catalog differs from §2, and the `postgres` /
>   `public` rows contain the CRUD and sequence privileges. Shown directly by the catalog.
> - The bullet on the global `PUBLIC` `EXECUTE` default being granted by a mechanism other
>   than an explicit global row. Met on catalog evidence plus documented PostgreSQL
>   semantics; not runtime-tested.
>
> The phrase "the recorded baseline" in the second bullet refers to the superseded §2.2
> observation. The current observation is at §2.8. Project Lead review is required.
>
> **Revision 5.6 (18 December 2026).** The review for the global `PUBLIC` `EXECUTE` bullet
> is recorded as completed (§3.6.3). The CRUD and sequence bullets (§2.8.4 item 5(a))
> still require Project Lead review. The A-Q5 runtime check would create a temporary
> schema and function, which meets the bullet on creating a function. It is approved in
> principle only and requires implementation authorization (§3.6.3, item 4).
>
> **Revision 5.8 (18 December 2026).** The review for the CRUD and sequence bullets
> (§2.8.4 item 5(a)) is recorded as completed (§9.2.1). For the first two bullets below,
> "the results recorded in §2" and "the recorded baseline" now mean the §2.8.8 reference
> observation. Any difference from §2.8.8 remains a stop condition.

Stop and request Project Lead review if:

- The live catalog differs from the results recorded in §2.
- The `postgres` / `public` default-privilege rows are found to contain the CRUD,
  `TRUNCATE`, `MAINTAIN`, `TRIGGER`, `REFERENCES` or sequence privileges proposed for
  revocation at inspection time, since that would contradict the recorded baseline.
- Any proposed change would affect Supabase-managed `supabase_admin` defaults.
- Any proposed change would affect global PostgreSQL defaults other than the single global
  `PUBLIC` `EXECUTE` revocation approved under A-Q5 (§3.6.1).
- Any proposed change would affect privileges on objects that already exist.
- The captured baseline shows that the global `PUBLIC` `EXECUTE` default is granted to
  `PUBLIC` by a mechanism other than an explicit global default-privilege row, since the
  rollback for A-Q5 is defined in terms of that captured global row (§7.2).
- Any proposed change would require creating a role, a migration, a trigger, a function,
  a table or a policy.
- The change would require enabling the Data API.
- A paid upgrade or add-on is requested.
- The migration path issues `SET ROLE`, or `current_user` differs from `session_user` at the
  moment any object is created. That would place the created objects outside this record's
  baseline, verification and rollback (§3.2.1). Under MIG-04, `SET ROLE` is prohibited unless
  separately reviewed and explicitly approved, and any such exception requires separate
  assessment of the target role's default privileges and the resulting object ownership.
- A **production** migration principal is required. The production migration principal is
  **UNDECIDED** (MIG-03) and this record provides no production baseline.

**Final rule:** No configuration-changing SQL may be executed until the Project Lead
explicitly approves the relevant decision in this record, and the implementation steps
have been reviewed.

#### 9.2.1 Stop condition 5(a) — Project Lead review recorded (Revision 5.8)

**Decision:** The Project Lead has reviewed stop condition 5(a) (§2.8.4 item 5(a)) for the
18 December 2026 observation. For the first two §9.2 bullets, the reference is **re-based
onto the §2.8.8 reference observation**. (Option 1.)

**Status:** Approved by Project Lead.

**Decision authority:** Project Lead (Nasib)

**Decision date:** 18 December 2026

**What was reviewed:**
- **The discrepancy.** On 18 December 2026, the live `postgres` / `public` defaults
  granted the three API roles all eight table privileges, sequence `rwU` and function `X`
  (§2.8.2, §2.8.8). §2.2 had recorded otherwise.
- **Its cause.** The earlier output was misread, with high confidence. No top-level change
  to these defaults has been recorded since the project was created (Q-R5-6, §2.9.3).
- **Its coverage.** Every privilege observed in the `postgres` / `public` rows is now
  covered by an approved revocation:
  - tables: A-Q1–A-Q4 and A-Q8;
  - sequences: A-Q9;
  - functions: A-Q10 for `public`, and A-Q5 with the §3.6.3 rule for the global default.
- **Verification and rollback.** V-A2 and V-A3 match approved decisions. The rollbacks are
  conditional on a captured baseline (§7.2), and what discharges R-5 is defined (§6.1.1).

**Re-basing of the first two §9.2 bullets:**
1. In the bullet "The live catalog differs from the results recorded in §2", the
   reference is the **§2.8.8 reference observation**, not the superseded §2.2 table.
2. The bullet on the `postgres` / `public` rows containing the privileges proposed for
   revocation, "since that would contradict the recorded baseline", is read against
   §2.8.8. **The privileges listed at §2.8.8 are the expected starting state**, and they
   are what the approved decisions revoke. Their presence at inspection time is therefore
   not a stop condition.
3. **Any difference between a fresh capture and §2.8.8 remains a stop condition**,
   consistent with §6.1.1 requirement 4(e). That includes a privilege present, absent, or
   granted by a different grantor.
4. **Every other §9.2 bullet remains in force unchanged.** That includes the bullets on
   `supabase_admin` defaults, other global defaults, existing objects, object creation, the
   Data API, paid upgrades, `SET ROLE`, and the production migration principal. The §9.2
   text is retained unaltered; where it conflicts with this subsection, this subsection
   governs.

**Scope note.** The `postgres` / `storage` table and sequence defaults (§2.8.2, §2.8.8 rows
7 and 9) carry the same API-role grants. They fall outside both bullets and outside
Decision A, which covers `public`, and they are not affected by this review. The `storage`
function row (row 8) remains within A-Q5's global reach and is excluded from A-Q10
(§3.6.2).

**Result.** With 5(b) reviewed on 18 December 2026 (§3.6.3), **both §9.2 stop conditions
recorded at §2.8.4 item 5 have now been reviewed by the Project Lead.**

**This review is not authorization to implement anything.** Implementation of every
Decision A item still requires:
- explicit Project Lead authorization;
- R-4 (§9.3.1);
- R-5, discharged under §6.1.1 (§9.3.2);
- review of the implementation steps against §6.1–§6.2 and §9.2.

This decision changes no approval, scope or date of A-Q1–A-Q10, the §3.6.3 rule, the
§6.1.1 rule, B-Q1 or B-Q2. Q-R5-5's disposition (`demo_items`) remains open.

### 9.3 Implementation prerequisites and standing status

**Decision A is approved as a policy decision only (13 December 2026).** This section
records what remains outstanding before any implementation could be considered. It does
not itself authorize anything.

#### 9.3.1 R-4 — legitimate `EXECUTE` grantees must be identified first

**R-4 remains an implementation prerequisite for A-Q5.** Because the A-Q5 revocation is
global, it removes `PUBLIC`'s ability to execute future functions and procedures created
by `postgres` across **all** schemas, for every role that relies on the implicit grant
rather than an explicit one. The set of roles that legitimately require function
execution **must be established before the revocation is applied**, and explicit grants
must be provided to them (§3.6.1).

**R-4 is not discharged by the approval of Decision A.** No implementation of A-Q5 may
begin until R-4 is satisfied under separate authorization.

> **Revision 5.5 (18 December 2026).** R-4 also applies to **A-Q10** (§3.6.2). Before
> A-Q10 is implemented, any role that legitimately needs to execute a future `public`
> function, and would lose that ability under A-Q10, must be identified and given an
> explicit grant. An example is an API role reached through a Storage policy that calls a
> `public` helper. No implementation of A-Q10 may begin until this is satisfied under
> separate authorization.
>
> **Revision 5.9 (18 December 2026).** **R-4 is satisfied for the session 1 implementation
> in the test project** (§9.4). The Project Lead accepted the determination that no role
> besides `postgres` needs `EXECUTE` on future `postgres`-created functions at present.
> Explicit grants for `app_backend` and future helpers remain required when they are
> introduced.

#### 9.3.2 R-5 — the §6.1 baseline capture must be taken first

**R-5 remains an implementation prerequisite for all of A-Q1–A-Q5.** The actual current
`pg_default_acl` rows must be captured and retained before any implementation is
considered: the `postgres` / `public` rows for tables, sequences and functions, the
presence or absence of global rows (`defaclnamespace IS NULL`), and the
`supabase_admin` creator rows for comparison (§6.1).

Without that capture, the accuracy of any subsequent verification cannot be assessed and
the exactness of any rollback cannot be claimed (§7.1). The `TRUNCATE`, `MAINTAIN`,
`TRIGGER` and `REFERENCES` rollbacks and the A-Q5 global `PUBLIC` `EXECUTE` rollback are
each **conditional on the captured baseline** (§7.2).

**R-5 is not discharged by the approval of Decision A.** No implementation of A-Q1, A-Q2,
A-Q3, A-Q4 or A-Q5 may begin until R-5 is satisfied under separate authorization.

> **Revision 5.3 (18 December 2026).** R-5 is equally an implementation prerequisite for
> **A-Q8** (§3.4.5). No implementation of A-Q8 may begin until R-5 is satisfied under
> separate authorization. Whether any capture discharges R-5 remains open (Q-R5-4,
> §2.8.6).
>
> **Revision 5.4 (18 December 2026).** The same applies to **A-Q9** (§3.5.1).
>
> **Revision 5.5 (18 December 2026).** The same applies to **A-Q10** (§3.6.2).
>
> **Revision 5.6 (18 December 2026).** For A-Q5, the capture must also include the
> additional baseline items in §3.6.3, item 1. Whether any capture discharges R-5 remains
> open (Q-R5-4).
>
> **Revision 5.7 (18 December 2026).** Q-R5-4 is resolved. **What discharges R-5 is defined
> in §6.1.1.** The 18 December 2026 capture does not discharge it. R-5 applies to every
> Decision A item and remains **undischarged** until a qualifying capture is taken under
> separate authorization.
>
> **Revision 5.9 (18 December 2026).** **R-5 is discharged for the session 1
> implementation in the test project** (§9.4). The qualifying capture met §6.1.1
> requirements 1, 2, 4, 5 and 6 on the executing connection. Requirement 3's
> migration-connection identity is deferred, under D1, to the start of session 2, before
> any object is created. The capture is retained at
> `docs/database/baselines/TEST_ENV_03_BASELINE_20261218.md`. Any future implementation
> needs its own capture.
>
> **Revision 5.10 (18 December 2026).** The deferred requirement 3 was taken up at the
> start of session 2 (§9.5).
> - **CLI check.** `supabase db query --remote --read-only` ran through the Management API
>   as `supabase_read_only_user`, so it did not observe the CLI's direct migration
>   connection. That identity remains **unverified**.
> - **What was used instead.** By the Project Lead's decision, the session 2 objects were
>   created through the SQL Editor. Its identity was observed at the start of session 2 as
>   `postgres` / `postgres` / `none`.
> - **Evidence.** Every new object is owned by `postgres`, and the default privileges were
>   unchanged before and after.
> - **Status.** For the objects created so far, the creating connection is identified and
>   R-5 requirement 3 is met through the SQL Editor. Any future use of the CLI against this
>   project needs its own identity check first.

#### 9.3.3 Standing project status — unchanged by this approval

The following remain unchanged by the approval of Decision A and are recorded here to
prevent this record being read as gate-closing work:

- **A5, A6 and A7 remain OPEN — NOT VERIFIED.**
- **Stage 4B.1 remains NOT CLOSED.**
- **Stage 4B.2 / Phase 3 remains NOT AUTHORIZED.**
- **The runtime effectiveness of `ensure_rls` remains UNVERIFIED** (§4.4.2, finding 11;
  §6.4). The B-Q1 and B-Q2 statuses and findings are unchanged by this approval.
- **The sequence privilege proposal in §3.5 remains NOT APPROVED** and outside
  Decision A.
- **Existing objects are unaffected.** The approvals govern future objects only.
- **Supabase-managed `supabase_admin` default privileges remain outside scope** and must
  not be changed.
- **The migration-principal decisions change no status here.** MIG-01 (Supabase CLI as the
  migration system), MIG-02 (`postgres` as the **test-environment** migration principal),
  MIG-03 (production migration principal — **UNDECIDED**) and MIG-04 (role verification and
  the `SET ROLE` prohibition) are recorded elsewhere
  (`BACKEND_ARCHITECTURE.md` §4.3; `docs/database/DATABASE_DESIGN_DECISIONS.md` §24).
  Citing them in §3.2.1 states this record's coverage boundary only. They do not approve
  anything in this record, they do not discharge R-4 or R-5, they do not close any gate
  listed above, and they do not authorize any connection, SQL, migration or implementation.
  **MIG-02 selects no trusted administrator-provisioning writer**, and none of MIG-01–MIG-04
  selects or excludes any role from that future responsibility.

> **Revision 5.4 (18 December 2026).** The bullet above stating that the §3.5 sequence
> proposal "remains NOT APPROVED" records its status before 18 December 2026 and is
> retained unaltered. **The proposal is now approved as A-Q9** (§3.5.1), as a policy
> decision only. A-Q8 and A-Q9 are likewise implementation NOT AUTHORIZED. Every other
> item above is unchanged.
>
> **Revision 5.5 (18 December 2026).** A-Q10 (§3.6.2) is likewise a policy decision only;
> implementation is NOT AUTHORIZED. Supabase-managed defaults remain untouched. The
> `postgres` / `storage` function default is also excluded from A-Q10.
>
> **Revision 5.6 (18 December 2026).** The A-Q5 baseline, verification and rollback rule
> (§3.6.3) is likewise a policy decision only. One of the two §9.2 stop conditions (5(b))
> has been reviewed. The other (5(a)) remains outstanding. Every other item above is
> unchanged.
>
> **Revision 5.7 (18 December 2026).** The R-5 discharge rule (§6.1.1) is likewise a
> policy decision only. **R-5 and R-4 remain undischarged.** Every other item above is
> unchanged.
>
> **Revision 5.8 (18 December 2026).** Both §9.2 stop conditions recorded at §2.8.4 item 5
> have now been reviewed (§3.6.3, §9.2.1). That does not change any status above. A5, A6
> and A7 remain OPEN, Stage 4B.1 remains NOT CLOSED, and Stage 4B.2 / Phase 3 remains NOT
> AUTHORIZED.
>
> **Revision 5.9 (18 December 2026).** Decision A is implemented and verified in the test
> project (§9.4). **None of the statuses above changes as a result.** A5, A6 and A7 remain
> OPEN, Stage 4B.1 remains NOT CLOSED, and Stage 4B.2 / Phase 3 remains NOT AUTHORIZED.
>
> **Revision 5.10 (18 December 2026).** Session 2 (§9.5) **changes none of the statuses
> above.** A5, A6 and A7 remain OPEN, Stage 4B.1 remains NOT CLOSED, and Stage 4B.2 /
> Phase 3 remains NOT AUTHORIZED.
>
> **Revision 5.11 (18 December 2026).** Session 3 (§9.6) was a **scoped Phase 3
> authorization for the test project only**. Otherwise Phase 3 remains NOT AUTHORIZED.
> A5, A6 and A7 remain OPEN: A6 needs the production principal (MIG-03) and the A7 code;
> A7 needs JWT verification, transactional identity propagation and pool-isolation tests in
> the backend. Stage 4B.1 remains NOT CLOSED.

#### 9.3.4 What the approval does not authorize

The approval of Decision A on 13 December 2026 is a **policy decision only**. It does
**not** authorize:

- Executing any SQL against the test project or any other database.
- Any change to database privileges, default privileges, grants, roles, schemas or
  objects.
- Any migration, or the creation of any table, view, role, policy, trigger or function.
- Any change to Supabase-managed defaults, Supabase settings, Supabase Auth configuration
  or the Data API.
- Any change to the development Supabase project.
- Beginning Stage 4B.2 or Phase 3.
- Any runtime test of `ensure_rls` (§6.4) — that requires a separately approved test
  plan and explicit authorization.

**Implementation authorization is separate from this approval.** No implementation of
A-Q1, A-Q2, A-Q3, A-Q4 or A-Q5 may begin until the Project Lead explicitly authorizes it,
the R-4 and R-5 prerequisites above are satisfied, and the implementation steps have been
reviewed against §6.1–§6.2 and §9.2.

> **Revision 5.3 (18 December 2026).** The same applies to **A-Q8** (§3.4.5). Its approval
> is a policy decision only. No implementation of A-Q8 may begin until the Project Lead
> explicitly authorizes it and R-5 is satisfied. The implementation steps must also have
> been reviewed against §6.1–§6.2 and §9.2.
>
> **Revision 5.4 (18 December 2026).** The same applies to **A-Q9** (§3.5.1).
>
> **Revision 5.5 (18 December 2026).** The same applies to **A-Q10** (§3.6.2), which also
> requires R-4 (§9.3.1).
>
> **Revision 5.6 (18 December 2026).** The A-Q5 runtime check (§3.6.3, item 4) creates a
> temporary schema and function. It may be performed only as part of an explicitly
> authorized A-Q5 implementation or rollback, in the test project. **This record does not
> authorize it.**
>
> **Revision 5.7 (18 December 2026).** The R-5 discharge rule (§6.1.1) does not authorize
> any connection, any query, or creating the baseline directory or file. These may take
> place only as part of an explicitly authorized implementation.
>
> **Revision 5.8 (18 December 2026).** The review of the stop conditions (§9.2.1) is not
> implementation authorization, and it does not discharge R-4 or R-5.

### 9.4 Implementation record — test project, session 1 (Revision 5.9)

**Status: IMPLEMENTED AND VERIFIED in the test project only.**
- **Decisions:** A-Q1, A-Q2, A-Q3, A-Q4, A-Q5, A-Q8, A-Q9 and A-Q10 were applied to project
  `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`) on 18 December 2026 (local).
- **Time:** database time 17 December 2026, between 23:25 Z and about 23:35 Z.
- **Production:** nothing was changed in any production environment or in the original
  CSE327 project.

| Item | Value |
|---|---|
| Authorization | Project Lead, 18 December 2026: "Authorize session 1", for plan Revision 1 with D1–D4 as recommended (`docs/architecture/TEST_ENV_03_SESSION_1_IMPLEMENTATION_PLAN.md`) |
| Executed by | Project Lead in the Supabase SQL Editor (`session_user = current_user = postgres`, `role = none`). Claude prepared and compared the statements and did not connect. |
| Statements committed | One transaction (C7): three `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE …` statements (tables, sequences, functions) and one global `ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` |
| Baseline and evidence | `docs/database/baselines/TEST_ENV_03_BASELINE_20261218.md`, with `…_C4_existing_objects.csv` (914 rows) |
| Rollback | Not run. C9 remains prepared. |

**Verification results (§6.2; §3.6.3):**

| Check | Result |
|---|---|
| V-A1 baseline vs §2.8.8 | 24 of 24 rows identical before the change, so there was no drift |
| V-A2: table privileges | PASS. No API-role entry in the `postgres` / `public` table default. |
| V-A3: sequence privileges | PASS |
| A-Q10: `public` function `EXECUTE` | PASS |
| V-A4: global `PUBLIC` `EXECUTE` | PASS. The global row exists, reads `{postgres=X/postgres}`, contains no `PUBLIC` `EXECUTE`, and `postgres`'s own `EXECUTE` was found. |
| V-A5: Supabase-managed rows | PASS. 18 rows unchanged. The `postgres` / `storage` rows are also unchanged. |
| V-A6: existing objects | PASS. Fingerprint identical before and after (914 objects, `0b062c8d…a7ec`). |
| V-A8: connection identity | Recorded for the executing connection. The migration connection is checked at the start of session 2 (D1). |
| Runtime check (§3.6.3 item 4) | PASS. API roles could execute a new `postgres` function before the change (`true`) and cannot after it (`false`). Both probes rolled back; no residue. |

**Prerequisites:**
- **R-4 is satisfied for this implementation.** The Project Lead accepted the
  determination (plan §6, D3): no role besides `postgres` needs `EXECUTE` on future
  `postgres`-created functions at present. `pgcrypto` and `postgis` are already installed,
  which closes the plan's carry-forward item 3.
- **R-5 is discharged for this implementation** under §6.1.1, on the executing connection.
  The migration-connection identity required by requirement 3 is deferred, under D1, to
  the start of session 2, before any object is created.

**Carried forward:**
1. **Migration-connection identity.** Checked at the start of session 2; any `SET ROLE`
   or identity other than `postgres` is a stop condition.
2. **Trigger functions at fire time.** Whether they need `EXECUTE` for non-owner roles is
   verified once `app_backend` exists.
3. **Future helpers.** Explicit grants for any future helper function (DEC-1).
4. **Rollback.** The post-rollback removal of the global row remains unverified, because
   rollback was not exercised.
5. **`demo_items`.** Its disposition (Q-R5-5) remains open.

**Unchanged by this implementation:**
- A5, A6 and A7 remain **OPEN**. A5 additionally needs explicit RLS on the application
  tables, and A6 the `app_backend` role.
- Stage 4B.1 remains **NOT CLOSED**.
- Stage 4B.2 / Phase 3 remains **NOT AUTHORIZED**.
- B-Q1 and B-Q2 are unchanged.
- Running migrations, the seed, or any later session requires separate authorization.

### 9.5 Implementation record — test project, session 2 (Revision 5.10)

**Status: APPLIED AND VERIFIED in the test project only.**
- **Project:** `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`), 18 December 2026.
  Database time starts at 08:39:18 Z.
- **Production:** nothing was changed in any production environment or in the original
  CSE327 project.

| Item | Value |
|---|---|
| Authorization | Project Lead, 18 December 2026: "Authorize session 2", for plan Revision 1 with D1–D6 as recommended (`docs/architecture/TEST_ENV_03_SESSION_2_IMPLEMENTATION_PLAN.md`) |
| In-session amendment | D1 changed to the SQL Editor ("Use SQL Editor"); `supabase migration repair` not run |
| Executed by | Project Lead. SQL ran in the Supabase SQL Editor (`postgres` / `postgres` / `none`); CLI setup ran in a local terminal. Claude prepared the statements and repository changes and did not connect. |
| Applied | `20261217000001_initial_schema.sql` (with the D2 guard), `20261217000002_triggers_and_views.sql`, `20261218000001_enable_rls.sql`, then `supabase/seed/20261217000003_mock_seed.sql` (D4 Option B) |
| Evidence | `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_SESSION2.md` |
| Rollback | Not run (plan R1 and R2) |

**Verification:**

| Check | Result |
|---|---|
| Pre-checks A1–A3 | Identity, the 25 default-privilege rows and the 914-object fingerprint all matched the end of session 1 |
| New objects | 14 tables, 1 view, 1 function, 8 triggers and 16 types, all owned by `postgres` |
| API-role access (Decision A in effect) | 0 table privileges and 0 function `EXECUTE` for `anon`, `authenticated` and `service_role`; 0 column ACLs. Relation ACLs are stored as NULL because they equal the built-in owner-only default; functions store `{postgres=X/postgres}`. |
| RLS (B-Q1) | Enabled on 14 of 14 tables; 0 forced; 0 policies |
| Existing objects | The 914-object fingerprint is unchanged (`0b062c8d…a7ec`) |
| Default privileges | Unchanged: 25 rows |
| `auth.users` | Still owned by `supabase_auth_admin`. Exactly 1 foreign key from `public` (`public.users`). |
| Synthetic data | 85 application rows, matching expected counts. 14 Auth-compatible `auth.users` rows: reserved email domains, no NULL token columns, no identities. `impact_stats` returns 6 rows, matching a calculation from the seed. |
| Auth dashboard | The Users page loads without error. It displays 10 of the 14 uniform rows, a cosmetic observation. |

**Findings and corrections:**
1. **CLI migration-connection identity: unverified (MIG-04).** The CLI's read-only query
   ran through the Management API as `supabase_read_only_user`. The CLI migration history
   is empty. `supabase db push` and `supabase migration repair` must not be used against
   this project until that identity is verified.
2. **Migration 0001 corrected before first use (D2).** The original
   `CREATE TABLE IF NOT EXISTS auth.users` needed `CREATE` on schema `auth`, which
   `postgres` lacks (`auth_schema_create = false`).
3. **Plan expectation errors, not database faults:**
   - relation ACLs are NULL rather than explicit;
   - the foreign-key count to `auth.users` was unscoped.
   Both were confirmed by a follow-up query.
4. **Teammate access.** The Project Lead chose the Developer role for the teammate's
   dashboard invitation. A Developer can run SQL as `postgres`, so the "Project Lead is the
   only member" precondition no longer holds for later sessions.

**Unchanged by session 2:**
- A5, A6 and A7 remain **OPEN**.
- Stage 4B.1 remains **NOT CLOSED**.
- Stage 4B.2 / Phase 3 remains **NOT AUTHORIZED**.
- No role, grant, policy or default privilege was created or changed.
- `ensure_rls`, `public.rls_auto_enable()` and `demo_items` were not touched.
- The application has no database connection yet. That needs `app_backend` (A6), RLS
  policies (DEC-1) and data endpoints, which are Phase 3.

### 9.6 Implementation record — test project, session 3 (Revision 5.11)

**Status: APPLIED AND VERIFIED in the test project only.**
- **Project:** `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`), 18 December 2026.
  Database time starts at 09:17:20 Z.
- **Production:** nothing was changed in any production environment or in the original
  CSE327 project.

| Item | Value |
|---|---|
| Authorization | Project Lead, 18 December 2026: "authorize session 3 as written, with D1–D9 as recommended" (`docs/architecture/TEST_ENV_03_SESSION_3_IMPLEMENTATION_PLAN.md`, Revision 1). A scoped Phase 3 authorization, test project only. |
| Executed by | Project Lead. SQL ran in the Supabase SQL Editor (`postgres` / `postgres` / `none`); the password generator and the `psql` verification ran in the Project Lead's own terminal. Claude prepared the files and statements and did not connect. |
| Applied | `supabase/migrations/20261218000002_app_backend_runtime_access.sql`; then `ALTER ROLE app_backend PASSWORD '<SCRAM verifier>'` from `scripts/make_scram_verifier.py` |
| Runtime connection | Supabase session pooler, port 5432, user `app_backend.mvmwdbmipymmevoidbyf`, `sslmode=require` |
| Evidence | `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_SESSION3.md` |
| Rollback | Not run (plan R1) |

**Verification:**

| Check | Result |
|---|---|
| Pre-checks A1–A2 | Identity, 25 default-privilege rows, 17 `public` relations, no role or policy present, RLS on 14 tables, 14 seed users |
| Role (E1a) | `LOGIN` only; not superuser, `NOINHERIT`, `NOBYPASSRLS`, no `CREATEROLE` / `CREATEDB` / `REPLICATION`; member of nothing; owns nothing. `postgres` holds `ADMIN` over it with `INHERIT` and `SET` false (PostgreSQL 16+ automatic grant). |
| Grants (E1a, V2) | Exactly `SELECT` on `users`, `organisations`, `organisation_members`, `listings`, `claims`, `platform_settings` and `INSERT` on `activity_logs`; `USAGE` on `public` (`app_backend=U/pg_database_owner`); no `CREATE`; no `EXECUTE` on `public.set_updated_at()` |
| Policies (E1a) | 12, all `TO app_backend` |
| Identity (V1) | `session_user = current_user = app_backend`, not superuser, through the pooler |
| Fail-closed (V3, V4) | With no identity, and with a stale transaction-local setting, every table returns 0 rows and no error |
| Row isolation (V5 vs E1b) | For six identities (donor, recipient, individual, pending member, spoofed organisation, admin), the `app_backend` results equal the owner-computed reference row for row |
| Denials (V6, V7) | 7 reads denied (including `impact_stats`, `demo_items`, `auth.users`, `activity_logs`); 7 writes or escalations denied (including `CREATE` in `public` and `SET ROLE postgres`) |
| Audit insert (V8) | Own `actor_user_id` accepted; another user's rejected by RLS; rolled back (`activity_logs` still 6 rows) |
| Existing objects (E3) | 914-object fingerprint unchanged (`0b062c8d…a7ec`), with session 2 and 3 objects set aside |
| Default privileges (E3) | Unchanged: 25 rows |

**Findings and corrections:**
1. **Credential exposure, remediated before use.** The first generator run was entered
   through the chat's command input, so its output (password and verifier) entered the
   conversation transcript. That verifier was applied once; the Project Lead then generated
   a new password in the macOS Terminal app, outside Claude, and applied its verifier. A
   role holds one password, so the exposed one is superseded; it was never used to log in.
   The value is recorded nowhere in the repository. **Lesson:** credential-producing
   commands must be run outside Claude.
2. **Plan expectation errors, not database faults:**
   - A1 counted non-NULL ACLs across all of `public`; the 2 found are the pre-existing
     `demo_items` objects (unchanged since session 1);
   - the schema grant's grantor is `pg_database_owner`, not `postgres`.
3. **Pooler support for custom roles (plan D6 risk): confirmed** for this project.
4. **Local dry run.** Claude ran the migrations, seed, this migration and the
   verification script in a throwaway local PostgreSQL 17.12 cluster before Phase C. It
   was not evidence for the test project.

**Known limitations, carried forward:**
- Column-level exposure (for example `listings.pickup_address`, `claims.pickup_code_hash`)
  is controlled only by the API's column selection.
- No administrator policies (DEC-1); no access to `impact_stats` (A5).
- A recipient cannot see a claimed listing once it leaves browse; no organisation roster.
- The runtime credential is not shared with the teammate (D8).

**What the application still needs before it can read this data (not authorized):**
JWT verification against the project JWKS, an explicit transaction in `get_db()`,
`set_config('app.user_id', …, true)` from the verified `sub`, organisation verification
before `app.org_id`, pool-isolation tests, first read endpoints, `DATABASE_URL` using
`app_backend`, and the frontend on Supabase Auth (AUTH-01).

**Unchanged by session 3:**
- A5, A6 and A7 remain **OPEN**.
- Stage 4B.1 remains **NOT CLOSED**.
- Phase 3 is authorized only for this slice in the test project.
- No default privilege was changed. `ensure_rls`, `public.rls_auto_enable()` and
  `demo_items` were not touched.

### 9.7 Implementation record — A7 session 1 (Revision 5.12)

**Status: IMPLEMENTED AND VERIFIED; backend code in the repository, runtime checks against
the test project only.**

| Item | Value |
|---|---|
| Authorization | Project Lead, 18 December 2026: "Authorize A7 session 1" (plan Revision 1, D1–D12 as recommended). Scoped Phase 3. |
| Code | Commits `09cebeb` (pre-existing backend, first tracked) and `db045e7` (A7: `app/identity/`, `app/api/v1/`, tests) |
| Package | PyJWT 2.15.1 with cryptography 51.0.1, in the local `.venv` |
| Database changes | **None** to objects, roles, grants or policies. Data: one Auth user (`a7.donor@example.com`, created in the dashboard, auto-confirmed) and one `public.users` profile (`A7 Test Donor`, donor, active). |
| Evidence | `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_A7_SESSION1.md` |

**Verification:**

| Check | Result |
|---|---|
| Signing mode (A1) | Project JWKS: one EC P-256 key, `ES256`. Asymmetric-only verification applies (D3). |
| Unit and integration tests | 450 pass by default. With a throwaway local PostgreSQL 17.12 database built from the repository migrations, seed and session 3 migration, 464 pass. That includes the RLS reference comparison and sequential and concurrent pool isolation, with a leak control case. |
| End to end, test project | A real sign-in produced an ES256 token with the expected `iss`, `aud`, `role` and `sub`. Results: no token 401; malformed token 401; `/me` 200 with own profile; `/listings` 200 with 6 rows whose IDs hash equals an owner-side reference taken at the same time (`10031c7a…`) and no sensitive fields; `/claims` 200 with 0 rows; non-member organisation header 403; `/health` 200. |
| Existing objects | Fingerprint `914 \| 9 \| 51 \| 0 \| 854 \| 0b062c8d…a7ec`; 25 default-privilege rows; 12 policies; `users` 15 rows; `activity_logs` 6 rows |

**Unchanged:** A5, A6 and A7 remain **OPEN** (A7.9 DEC-1, A7.12 U17 override, the rest of
A7.5, policies for the remaining tables). Stage 4B.1 remains NOT CLOSED. The custom Google
OAuth code is unchanged and still unapproved (AUTH-01 §26.2). The frontend is not yet
connected.

> **Commit ID correction (18 December 2026).** The commit messages on `nasib` were later
> rewritten at the Project Lead's request to remove a co-author line. File contents,
> authors and dates are unchanged, but the commit IDs in the table above changed: `09cebeb`
> is now `dc8ed22`, and `db045e7` is now `1380013`. The table is kept as originally written.

### 9.8 Implementation record — frontend session 1 (Revision 5.13)

**Status: IMPLEMENTED AND VERIFIED; frontend code in the repository, runtime checks against
the test project only.**

| Item | Value |
|---|---|
| Authorization | Project Lead, 18 December 2026: "Authorize as written" (plan Revision 1, D1–D10 as recommended). Scoped Phase 3. |
| Code | `021c467` (pre-existing frontend work, first committed), `f625fe5` (Supabase sign-in, session, role guard, API client, live "Available food"), `0864080` (merge of GitHub `nasib` after `main` was merged into it), `dfe4bbf` (restores an import the GitHub web merge dropped), `97c9dcc` (tests moved to Vitest) |
| Package | `@supabase/supabase-js` 2.120.1 (exact) |
| Database changes | **None** to objects, roles, grants or policies. Data: one Auth user (`a7.recipient@example.com`, created in the dashboard, auto-confirmed) and one `public.users` profile (`A7 Test Recipient`, recipient, active). |
| Evidence | `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_FE_SESSION1.md` |

**Verification:**

| Check | Result |
|---|---|
| Local | Type check and production build pass. 39 Vitest tests pass (24 project tests including 18 new, plus 15 from `main`). |
| End to end, test project | Signed-out access redirected to `/login`; a wrong password gave a generic error; the recipient and donor test users landed on their own dashboards with their real names; "Available food" showed 5 live listings whose names equal an owner-side reference taken at the same time; a wrong-role URL redirected; sign-out worked; with the backend stopped, sign-in showed "server could not be reached". |
| Existing objects | Fingerprint `914 \| 9 \| 51 \| 0 \| 854 \| 0b062c8d…a7ec`; 25 default-privilege rows; 12 policies; `users` 16 rows; `activity_logs` 6 rows |

**Unchanged:** A5, A6 and A7 remain **OPEN**. Stage 4B.1 remains NOT CLOSED. The custom
Google OAuth code is unchanged and still unapproved; its button is no longer shown. Write
endpoints, registration and every other screen are not connected yet.

### 9.9 Implementation record — claims session 1 (Revision 5.14)

**Status: IMPLEMENTED AND VERIFIED; migration applied to the test project only.**

| Item | Value |
|---|---|
| Authorization | Project Lead, 18 December 2026: "Authorize as written" (plan Revision 1, D1–D10 as recommended); "Approve A-1 to A-3" (amendment Revision 2). Scoped Phase 3. |
| Code | `960dab9` (migration `20261218000003_claim_write_path.sql`, sha256 `61c13eb4b2af…`; backend claim service and routes; 65 new tests) |
| Database objects | **New:** schema `app_private` (owner `postgres`, USAGE for `app_backend` only); functions `create_claim`, `confirm_claim`, `cancel_claim`, `expire_stale_claims`, `has_active_claim` (owner `postgres`, `SECURITY DEFINER`, `search_path=""`, EXECUTE for `app_backend` only); policy P13 `listings_select_claimant`. **Unchanged:** every existing object, grant and policy. `app_backend` table privileges are still SELECT plus `activity_logs` INSERT. |
| Data | A-1: three `listings.reserved_quantity` values set to their active-claim sums, with 3 `listing_counter_reconciled` audit rows. Six stale seed claims expired by one manual `expire_stale_claims()` run, with 6 audit rows. One test membership (`a7.recipient` → Hope Community Kitchen, staff, active). One test claim, created, confirmed and cancelled, with 3 audit rows. |
| Evidence | `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_CLAIMS_SESSION1.md` |

**Design decision CL1-D2 (approved with the plan, 18 December 2026).**
- Claim writes go only through `SECURITY DEFINER` functions in `app_private`. `app_backend`
  receives EXECUTE on those functions and **no** INSERT, UPDATE or DELETE on `claims` or
  `listings`.
- **Rationale:** one atomic place for the lock order (listing, then claim), the counter
  cache and the exactly-once release; a cross-user expiry path that RLS would otherwise
  block; and no listings ↔ claims policy recursion.
- This amends REC-3 of `A6_A7_A5_MINIMUM_IMPLEMENTATION_PLAN.md`, which had listed
  `claims` INSERT/UPDATE as a deferred grant. That document is left unchanged.

**Verification:**

| Check | Result |
|---|---|
| Local | Throwaway PostgreSQL 17 with all migrations, the seed, the A-1 repair and expiry: 528 tests pass, in two runs, including concurrent claims (exactly one wins) and the cancel-against-expiry race (one release). One pre-existing, environment-dependent failure in the old custom-auth tests. |
| Catalog, test project | 5 functions as designed; no PUBLIC, `anon`, `authenticated` or `service_role` EXECUTE; P13 as designed; `app_backend` writes `activity_logs:INSERT` only |
| End to end, test project | Detail 200; no organisation 400; too much 422; reserve 201 with a 15-minute hold; second reserve 409; confirm 200 with deadline `pickup_end + 15 min`; cancel 200 with quantity restored; second cancel 409; donor 403; reconciliation 0 mismatches |
| Existing objects | Established fingerprint, with session 2/3 and `app_private` objects set aside: `914 \| 9 \| 51 \| 0 \| 854 \| 0b062c8d…a7ec`, **unchanged**; 25 default-privilege rows; 13 policies; `users` 16; `activity_logs` 18 |

**Unchanged:** A5, A6 and A7 remain **OPEN**. Stage 4B.1 remains NOT CLOSED. Individual
claims remain unavailable (D7 deferral). The mock seed file still contains the stale claims
and counter mismatches (A-3). Collection, pickup codes, completion, notifications and the
claims screens in the frontend are not built yet.

### 9.10 Implementation record — frontend claims session 1 (Revision 5.15)

**Status: IMPLEMENTED AND VERIFIED against the test project only.**

| Item | Value |
|---|---|
| Authorization | Project Lead, 18 December 2026: "Authorize as written" (plan Revision 1, D1–D12 as recommended). Scoped Phase 3. GO A, B, C and E given in chat. |
| Code | `672baa3` (read fields in `/me`, listings and claims), `f286957` (API client `post` and error mapping, reserve form, live "My Reservations") |
| Database objects | **None changed.** The new fields are read through the existing RLS policies. |
| Data | Three test claims by `a7.recipient` (two cancelled, one expired) with 7 audit rows; 0 active afterwards |
| Evidence | `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_FE_CLAIMS_SESSION1.md` |

**Verification:**

| Check | Result |
|---|---|
| Local | Backend on PostgreSQL 17: 535 pass plus one known failure. Frontend: 52 tests, type check and build pass; demo mode unchanged. |
| Signed in, test project | Reserve, double-booking refusal, confirm, cancel, hold expiry, role guard and stopped-backend message as expected (E1–E9) |
| Reconciliation | Established fingerprint `914 … 0b062c8d…` **unchanged**; 13 policies; `activity_logs` 18 → 25; claims 13 → 16; 0 active; 0 mismatches |

**Unchanged:** A5, A6 and A7 remain **OPEN**. Stage 4B.1 remains NOT CLOSED. Pickup details,
collection, pickup codes, completion, notifications, registration and live donor and admin
screens are not built yet.

### 9.11 Implementation record — listings session 1 (Revision 5.16)

**Status: IMPLEMENTED AND VERIFIED against the test project only.**

| Item | Value |
|---|---|
| Authorization | Project Lead: "Authorize listings session 1 as written, D1–D7 as recommended". Scoped Phase 3. GO B, C and D given in chat; GO E: given 19 December 2026. |
| Code | `6c10e42` (migration, backend, tests), `726f24b` (live donor form, My Donations, Food Reviews) |
| Database objects | `app_private.submit_listing`, `pending_listings`, `approve_listing`, `reject_listing`: `SECURITY DEFINER`, owner `postgres`, `search_path = ''`, EXECUTE for `app_backend` only |
| Admin test account (D4) | `a7.admin@example.com`, created by the Project Lead, with audit row `test_admin_bootstrapped` (D14-06 demo bootstrap) |
| Evidence | `docs/database/baselines/TEST_ENV_03_BASELINE_20261219_LISTINGS_SESSION1.md` |

**Verification:**

| Check | Result |
|---|---|
| Local | Backend on PostgreSQL 17: 608 pass. Frontend: 58 tests, type check and build pass. |
| Signed in, test project | Submit, safe-time refusal, hidden before approval, approve, reserve and cancel, reject with a reason, role guard (E1–E7) |
| Reconciliation (E8) | Established fingerprint `914 … 0b062c8d…` **unchanged**; 13 policies; functions 5 → 9; `activity_logs` 25 → 32; listings 13 → 15; claims 16 → 17; 0 active; 0 mismatches |

**Temporary, test environment only:** the one-photo rule is not enforced (D5); the safe-time
limits are demo values, not approved food-safety rules (D6); administrators are recognised by
`users.role` inside the functions (D3).

**Unchanged:** A5, A6, A7 and DEC-1 remain **OPEN**. Stage 4B.1 remains NOT CLOSED. Photos,
registration, pickup codes, completion, notifications and live impact figures are not built yet.

### 9.12 Implementation record — collection session 1 (Revision 5.17)

**Status: IMPLEMENTED AND VERIFIED against the test project only.**

| Item | Value |
|---|---|
| Authorization | Project Lead: "Authorize as written" (D1–D7 as recommended). Scoped Phase 3. GO C and D given in chat; GO E: given 19 December 2026. |
| Code | `43e337b` (migration, backend, tests), `1f3a97d` (recipient pickup panel, donor Reservations) |
| Database objects | `app_private.claim_pickup_details`, `issue_pickup_code`, `complete_claim`: `SECURITY DEFINER`, owner `postgres`, `search_path = ''`, EXECUTE for `app_backend` only |
| Pickup code (U16, TQ6) | Six random digits, shown once, stored only as HMAC-SHA-256 keyed with `PICKUP_CODE_SECRET` and bound to the claim; locked after 5 wrong attempts; never logged |
| Evidence | `docs/database/baselines/TEST_ENV_03_BASELINE_20261219_COLLECTION_SESSION1.md` |

**Verification:**

| Check | Result |
|---|---|
| Local | Backend on PostgreSQL 17: 626 pass. Frontend: 62 tests, type check and build pass. |
| Signed in, test project | Address after confirming, code shown once, wrong code refused, right code completes, quantity reduced (E1–E5) |
| Reconciliation (E6) | Established fingerprint `914 … 0b062c8d…` **unchanged**; 13 policies; functions 9 → 12; `activity_logs` 32 → 39; claims 17 → 18; completed claims 4 → 5; 0 active; 0 mismatches |

**Unchanged:** A5, A6, A7 and DEC-1 remain **OPEN**. Stage 4B.1 remains NOT CLOSED. Photos,
registration, partial collection, notifications and live impact figures are not built yet.
