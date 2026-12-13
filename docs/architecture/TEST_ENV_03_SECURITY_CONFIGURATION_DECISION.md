# TEST-ENV-03 — Test Environment Security Configuration Decision Record

**Project:** CSE327 Smart Food Waste Exchange Platform
**Decision ID:** TEST-ENV-03
**Date:** 8 December 2026
**Decision authority:** Project Lead (Nasib)
**Status:** Approved — Decision A approved by Project Lead, 13 December 2026
**Revision:** 4 — records Decision A approval (13 December 2026)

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

---

## 1. Purpose

Record the proposed security configuration decisions for the newly created Supabase test
project, revised against the read-only inspection carried out in the Supabase SQL Editor.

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

---

## 3. Decision A — Default API privileges for future objects created by `postgres`

**Status: Approved by Project Lead — 13 December 2026, strictly as a policy decision and
strictly limited to A-Q1, A-Q2, A-Q3, A-Q4 and A-Q5. This approval does not authorize
implementation (§8, §9.3).**

### 3.1 Finding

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
| D1 | **Creator role** — `postgres` vs `supabase_admin` | Default privileges are keyed to the **creator** role. `postgres` defaults govern objects created by `postgres`; `supabase_admin` defaults govern objects created by `supabase_admin`. The two rows sets are independent and are not cumulative. |
| D2 | **Default privileges vs existing object privileges** | `pg_default_acl` describes **future** objects only. It says nothing about privileges on tables that already exist. The project currently has no application tables, so both layers are presently empty of application objects. |
| D3 | **Global vs schema-specific defaults** | A default-privilege row with `defaclnamespace IS NULL` is a **global** default; a row joined to a namespace is **schema-specific**. Global defaults and schema-specific defaults are **additive** — schema-specific entries are added to the global set. |
| D4 | **Table vs schema privileges** | Schema `USAGE` permits resolving names in the schema; it does not grant access to table rows. Row access requires a table-level privilege. The API roles' schema `USAGE` (§2.4) is unrelated to the table defaults at issue here. |
| D5 | **Table vs sequence privileges** | They are separate object types with separate default rows and separate privilege semantics. A decision about one does not affect the other. |
| D6 | **Explicit ACL entries vs implicit defaults** | An entry present in `pg_default_acl` is an **explicit** ACL. The absence of a row does **not** prove the absence of an implicit PostgreSQL default. The implicit default grant of `EXECUTE` on functions to `PUBLIC` is such a case (§3.6). |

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

### 3.5 Proposed decision — sequence privileges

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

**On the inspected state.** No sequence privileges were shown for the API roles in the
`postgres` / `public` rows, so this revocation also appears **already satisfied** for the
`postgres` creator role. The `supabase_admin` creator rows do show sequence `SELECT`,
`UPDATE` and `USAGE` for these roles (§2.3); those defaults are Supabase-managed and are
**not** in scope for this decision.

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

### 6.2 Decision A verification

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
| B — Automatic RLS activation behavior | Acknowledged by Project Lead — original proposal withdrawn; no change proposed |
| B-Q1 — automatic RLS enablement as a custom platform guarantee | Approved by Project Lead — not required or authorized; application tables must have RLS explicitly enabled and verified through the approved migration process (§4.4.1) |
| B-Q2 — event-trigger census and `ensure_rls` function inspection | Closed by Project Lead as a read-only catalog inspection — not a runtime test (§4.4.2) |
| B implementation | NOT AUTHORIZED |
| A implementation | NOT AUTHORIZED |
| Sequence privileges (§3.5) | **NOT APPROVED — outside Decision A** |

**Decision A is approved by the Project Lead on 13 December 2026, strictly as a policy
decision and strictly limited to A-Q1, A-Q2, A-Q3, A-Q4 and A-Q5.** The approved scope is:

| # | Approved revocation |
|---|---|
| **A-Q1** | Revoke `TRUNCATE` from `anon`, `authenticated` and `service_role` for future tables created by `postgres` in `public`. |
| **A-Q2** | Revoke `MAINTAIN` from those same roles, for future tables created by `postgres` in `public`. |
| **A-Q3** | Revoke `TRIGGER` from those same roles, for future tables created by `postgres` in `public`. |
| **A-Q4** | Revoke `REFERENCES` from those same roles, for future tables created by `postgres` in `public`. |
| **A-Q5** | Revoke the global default `EXECUTE` privilege from `PUBLIC` for future functions and procedures created by `postgres`, across all schemas in the current database. |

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
| — | *(no unresolved questions remain in this section)* | B-Q1 and B-Q2 are resolved and recorded at §4.4.1 and §4.4.2. |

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

Resolved by this revision and not carried forward as open questions: A-Q6 (no schema-specific function EXECUTE revocation proposed) and A-Q7 (Supabase-managed function defaults not changed).

### 9.2 Stop conditions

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

**Final rule:** No configuration-changing SQL may be executed until the Project Lead
explicitly approves the relevant decision in this record, and the implementation steps
have been reviewed.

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
