# TEST-ENV-03 — Session 3 Implementation Plan: Runtime Role, Grants and First RLS Policies

**Project:** CSE327 Smart Food Waste Exchange Platform
**Environment:** Supabase **test** project `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`), PostgreSQL 17.12
**Prepared:** 18 December 2026
**Plan revision:** 1
**Status:** **PREPARED — NOT AUTHORIZED.** Nothing in this plan may be executed, and no file
it describes may be changed, until the Project Lead explicitly authorizes it (§10).

> **Authorization notice (added 18 December 2026).** The Project Lead stated in chat:
> "authorize session 3 as written, with D1–D9 as recommended". This plan, Revision 1, is
> therefore **AUTHORIZED** as a scoped Phase 3 authorization for the test project only,
> covering Phases A–E and §9, with the Phase B repository changes subject to GO / NO-GO B.
> R1 still needs a separate instruction. The text above and below is unchanged.

> **In-session amendments (18 December 2026).** These correct expectations only; no step
> changes.
> 1. **A1 `public_non_null_acls`** is 2, not 0. The count covers the whole `public` schema,
>    and the two pre-existing `demo_items` objects carry explicit grants (confirmed by a
>    follow-up query; identical to the session 1 C4 rows). All 15 session 2 objects still
>    have NULL ACLs.
> 2. **E1a `public_schema_acl`** gains `app_backend=U/pg_database_owner`, not
>    `…/postgres`: `pg_database_owner` owns the schema, so it is recorded as the grantor.
> 3. **E2 V2** also reports `set_updated_at_execute`. Expected **false** on the test project
>    (session 1 default privileges stored `{postgres=X/postgres}` with no `PUBLIC`).
> 4. **Local dry run.** Before Phase C, Claude ran 0001 (with PostGIS types replaced by
>    `text`), 0002, `enable_rls`, the seed, this migration (twice) and the full V1–V8
>    script in a throwaway local PostgreSQL 17.12 cluster in the session scratchpad, with
>    a dummy password set through `scripts/make_scram_verifier.py`. All blocks behaved as
>    expected and V5 matched E1b row for row. The cluster was stopped and the dummy
>    password deleted. This was not a Supabase connection and is not evidence for the
>    test project.

> **Completion notice (18 December 2026).** Phases A–E were carried out and every check
> passed (GO A, GO B, GO E). Results:
> `docs/database/baselines/TEST_ENV_03_BASELINE_20261218_SESSION3.md`; record Revision
> 5.11, §9.6. One incident: the first password was exposed through the chat and was
> replaced before any use (baseline §6).
**Governing record:** `docs/architecture/TEST_ENV_03_SECURITY_CONFIGURATION_DECISION.md`,
Revision 5.10
**Builds on:**
- `docs/architecture/A6_A7_A5_MINIMUM_IMPLEMENTATION_PLAN.md`: REC-1 to REC-7, REC-13,
  REC-14 and REC-17, and DEC-1 to DEC-5;
- `docs/database/DATABASE_DESIGN_DECISIONS.md` §17 (A6-D1, A7-D1, A7-D2, D-2, D-3 and the
  §17.4 access matrix) and §26 (AUTH-01).

> **Session 3 is part of Phase 3, which is NOT AUTHORIZED.** Authorizing this plan would
> authorize **only** the database slice described here, and **only** in the test project.
> It would not authorize:
> - any backend, frontend or authentication code;
> - any production action;
> - any other Phase 3 work.
>
> **Who does what.** The Project Lead runs every SQL block and terminal command. Claude
> prepares them, changes repository files only where Phase B says so, and compares
> results. Claude never connects to the database and never sees the `app_backend`
> password.

---

## 1. Purpose and what it does — and does not — deliver

**Delivers in the test project:**
1. The A6 runtime role **`app_backend`**: `LOGIN`, non-owner, `NOBYPASSRLS`, `NOINHERIT`,
   with zero role memberships.
2. A **least-privilege grant set**: read on the core tables, and insert on the audit log.
3. The **first explicit RLS policies**, all of them fail-closed. They key on the A7-D1
   transaction-local `app.user_id` and the A7-D2 verified `app.org_id`.
4. **Runtime-connection evidence.** A real connection as `app_backend` proves:
   - its identity;
   - its exact privileges;
   - fail-closed behaviour with no identity set;
   - row isolation between seed users;
   - denial of a spoofed organisation context;
   - denial of every write and object outside the grant set.

**Does not deliver: a working application connection.** The policies only return rows when
the backend sets `app.user_id` from a verified Supabase JWT (A7-D1, AUTH-01). No backend
code does that yet: there is no JWT verification, no transaction boundary in `get_db()` and
no `set_config` identity propagation (A6/A7/A5 plan §2.1). Until that code exists, a
backend connected as `app_backend` correctly sees **zero rows**.

The shortest secure path to the app reading the synthetic data is:
- **Session 3:** this plan, the database side;
- **A7 backend code work:** JWT verification, an explicit transaction in `get_db()`,
  identity propagation and the first read endpoints. That code is separate work with its
  own authorization.

## 2. Scope

**In scope:**
- `app_backend` with a password set from a locally generated SCRAM verifier (D5);
- grants (D1);
- 12 RLS policies on 7 tables (§4);
- verification from both the SQL Editor (`postgres`) and a `psql` session as `app_backend`;
- documentation: baseline file 3 and record Revision 5.11.

**Out of scope:**

| Item | Reason |
|---|---|
| Administrator policies | Blocked on DEC-1 (D2) |
| `impact_stats` access and A5 `security_invoker` | §3.3 |
| `organisation_members` roster policy | D4 |
| Policies and grants on `organisation_documents`, `listing_photos`, `ai_assessments`, `demands`, `matches`, `notifications`, `email_deliveries` | Phase 3 |
| Every `INSERT`, `UPDATE` and `DELETE` except the audit insert | Writes arrive with the endpoints that need them |
| Trusted-service role (S audience) | Later phase |
| Backend `DATABASE_URL` and `.env` changes | Not part of this session |
| `demo_items` (Q-R5-5) | Still open |
| Default privileges | Session 1 is unchanged |
| Production | No production action |

## 3. Design

### 3.1 Role (REC-1, DEC-4)

```sql
CREATE ROLE app_backend LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
  NOREPLICATION NOBYPASSRLS;
```

- **No password in any file.** The password is set separately from a SCRAM verifier (§7,
  Phase D).
- **`postgres` gains an ADMIN membership over `app_backend`.** On PostgreSQL 16 and later, a
  non-superuser role with `CREATEROLE` that creates a role is automatically granted ADMIN
  OPTION over it. This is `postgres` being a member of `app_backend`; it gives
  `app_backend` nothing. It is recorded, not removed.
- **REC-4 audit.** It checks the roles `app_backend` is a member *of*, which must be zero.

### 3.2 Grants (D1 Option S1)

| Object | Privilege | Why |
|---|---|---|
| schema `public` | `USAGE` | Explicit, so access does not rest on `PUBLIC`'s `USAGE`. This is the one expected change to a pre-existing object's ACL. |
| `users` | `SELECT` | Own profile (A7-D1); the A7-D3 entitlement read comes later with DEC-1 |
| `organisations` | `SELECT` | A7-D2 context resolution; verified-organisation summary |
| `organisation_members` | `SELECT` | A7-D2 membership verification |
| `listings` | `SELECT` | Browse, own and organisation listings. Also needed by the donor-side claims policy and, later, by `impact_stats`. |
| `claims` | `SELECT` | Recipient, donor and organisation claims |
| `platform_settings` | `SELECT` | Settings read |
| `activity_logs` | `INSERT` | U17 audit write path (REC-18) |

**Differences from A6/A7/A5 plan REC-3:**
- **Adds `listings`.** The actual `impact_stats` view (migration 0002) joins `listings`,
  and donor-side claim visibility needs it too.
- **Withholds `impact_stats`.** See §3.3.

**Not granted:** sequences (none exist), every other table, `demo_items`, `auth.users`,
and `SELECT` on `activity_logs` (administrator-only per §17.4).

**Columns.** These are table-level `SELECT` grants. Restricting columns is left to the API
projection, as §17.4 and BR-19 assign it. The runtime role can therefore read columns such
as `listings.pickup_address` and `claims.pickup_code_hash` on rows it can see, and the API
must not expose them. This is recorded as a known limitation.

### 3.3 Why `impact_stats` is withheld

`impact_stats` was created without `security_invoker`, a deliberate A5 deferral. It
therefore runs with its **owner's** rights. The owner is `postgres`, which owns the base
tables and is not subject to their RLS. Granting `SELECT` on the view to `app_backend`
would expose **every** completed claim's impact rows, bypassing the policies in §4.

The view stays ungranted until A5 is decided. That needs:
- `security_invoker = true`;
- DEC-2 (platform totals);
- DEC-5 (the "own rows" predicate);
- the A5 five-audience test.

### 3.4 Identity expressions (REC-14, fail-closed)

Every policy uses these exact forms:

```sql
nullif(current_setting('app.user_id', true), '')::uuid   -- the caller (A7-D1)
nullif(current_setting('app.org_id',  true), '')::uuid   -- the verified organisation (A7-D2)
```

- **`missing_ok = true`.** A missing setting returns NULL instead of raising an error.
- **`nullif(…, '')`.** This handles PostgreSQL's behaviour after a transaction-local
  setting ends: the custom setting then reads as `''` rather than NULL, and casting `''`
  to `uuid` would raise an error. With `nullif`, an absent identity is NULL and every
  comparison is false, so the policy returns zero rows and raises no error.
- **Never** `IS NULL OR …`. That permissive pattern is prohibited (REC-14).

Policies are written inline, with **no helper functions**. That avoids creating functions,
which session 1 left `EXECUTE`-less by default, and any `SECURITY DEFINER` review.

### 3.5 Organisation context: the RLS check is independent (D4)

Every organisation-scoped policy requires **both**:
- that the row belongs to `app.org_id`; **and**
- that the caller holds an **active** membership of that organisation.

The membership test reads `organisation_members`, whose own policy shows the caller's own
rows. So RLS does not rely on the backend having verified `app.org_id` (TQ4, U20).

**Recursion.** Policies on `listings`, `claims` and `organisations` read
`organisation_members`, and the `claims` donor policy reads `listings`. No policy reads
`claims`, and no policy on `organisation_members` reads another table, so there is no
recursion.

**Roster deferred.** A policy letting members see their organisation's whole roster would
have to read `organisation_members` from inside its own policy, which recurses. It is
deferred (D4).

## 4. The policies (all `TO app_backend`; RLS is already enabled)

Below, `uid` and `org` stand for the two §3.4 expressions, and `active_member(org)` stands
for:

```sql
EXISTS (SELECT 1 FROM public.organisation_members m
        WHERE m.organisation_id = <org> AND m.user_id = <uid> AND m.status = 'active')
```

| # | Table | Policy | Command | Condition |
|---|---|---|---|---|
| P1 | `users` | `users_select_own` | `SELECT` | `id = uid` |
| P2 | `organisation_members` | `organisation_members_select_own` | `SELECT` | `user_id = uid` |
| P3 | `organisations` | `organisations_select_verified` | `SELECT` | `uid IS NOT NULL AND verification_status = 'verified'` |
| P4 | `organisations` | `organisations_select_member` | `SELECT` | `active_member(organisations.id)` |
| P5 | `listings` | `listings_select_browse` | `SELECT` | `uid IS NOT NULL AND status = 'published' AND review_status = 'approved' AND available_quantity > 0 AND (safe_until IS NULL OR safe_until > now())` |
| P6 | `listings` | `listings_select_own` | `SELECT` | `donor_user_id = uid` |
| P7 | `listings` | `listings_select_org` | `SELECT` | `organisation_id = org AND active_member(org)` |
| P8 | `claims` | `claims_select_recipient` | `SELECT` | `recipient_user_id = uid` |
| P9 | `claims` | `claims_select_donor` | `SELECT` | `EXISTS (SELECT 1 FROM public.listings l WHERE l.id = claims.listing_id AND l.donor_user_id = uid)` |
| P10 | `claims` | `claims_select_org` | `SELECT` | `(recipient_organisation_id = org OR donor_organisation_id = org) AND active_member(org)` |
| P11 | `platform_settings` | `platform_settings_select` | `SELECT` | `uid IS NOT NULL` |
| P12 | `activity_logs` | `activity_logs_insert_own` | `INSERT` | `WITH CHECK (actor_user_id = uid)` |

All policies are `PERMISSIVE` and combine with OR. With no matching policy, RLS denies
everything.

**Known gaps, deferred to the API or Phase 3:**
- a recipient cannot see the listing row behind a claim once it leaves browse. A policy for
  that would make `listings` read `claims`, which recurses through P9;
- administrator access (DEC-1);
- co-member profiles (§17.4: "via API only").

## 5. Decisions the Project Lead must settle before authorizing

| # | Question | Recommendation | Reason |
|---|---|---|---|
| D1 | **Grant and policy scope** | **S1, the read core** (§3.2 and §4). The alternatives are S2, REC-3 exactly, and S3, which adds read policies on demands, matches and notifications. | S1 is the smallest set that supports real read screens and A7 testing. REC-3 exactly would leave donor claims and listings unreadable, and its `impact_stats` grant would bypass RLS (§3.3). S3 can follow once S1 is proven. |
| D2 | **Administrator access (DEC-1)** | **Defer.** No admin policies; the admin sees only their own rows. | DEC-1 is a hard block. Its option (a) (`app_admin_entitlements`) also depends on D14 items that remain unresolved (§25.10, §25.15): how suspension affects the entitlement, and who the provisioning writer is. Deciding DEC-1 inside this session would pre-empt those. |
| D3 | **DEC-4 membership model** | **(c): `NOINHERIT` and zero memberships**, checked in V2 | The effective privileges are then exactly the explicit grants plus `PUBLIC`. |
| D4 | **Organisation context in RLS** | **Require an active membership inside each organisation policy** (§3.5); **defer the roster policy** | This makes RLS independently enforce the organisation boundary, so a spoofed `app.org_id` returns nothing (test I5). |
| D5 | **Password handling** | **A SCRAM verifier generated locally by the Project Lead** with a stdlib script Claude writes (`scripts/make_scram_verifier.py`). The Project Lead runs it in their own terminal. Only the verifier goes into the SQL Editor; the plaintext is never in chat, a file or SQL Editor history. | Session 2 used SQL Editor history for everything, and a plaintext `ALTER ROLE … PASSWORD 'x'` would sit there permanently. A verifier cannot be used to log in. It still permits offline guessing, so the password is long and random. |
| D6 | **Connection path for the `app_backend` test** | **The Supabase session pooler** (Dashboard → Connect → Session pooler; user `app_backend.mvmwdbmipymmevoidbyf`, port 5432, `sslmode=require`), using the local `psql` (`/opt/homebrew/bin/psql`) | It works over IPv4 and keeps session semantics. Whether the pooler accepts a custom role is **unverified**; it is a stop point (§8). |
| D7 | **How the change is applied** | **A migration file, `supabase/migrations/20261218000002_app_backend_runtime_access.sql`, run in the SQL Editor**, as in session 2 | The CLI identity is still unverified (record §9.5). The file has no password. |
| D8 | **Sharing the runtime credential with the teammate** | **Not in this session.** Share it later, through a password manager, when A7 code exists to use it. | Without A7 code the credential returns zero rows. Sharing it now only widens exposure. |
| D9 | **Documentation** | Claude writes the baseline file and record Revision 5.11 | Same as earlier sessions |

## 6. Preconditions

1. The address bar shows `mvmwdbmipymmevoidbyf`.
2. The Data API is off.
3. **The teammate (Developer role) makes no changes from Phase A to the end of Phase E.**
   Tell them before starting.
4. Run each SQL block whole and paste the full result. On an error, run `ROLLBACK;`, paste
   the error, and stop.
5. Never paste a password, a SCRAM verifier, a token or a connection string containing a
   password into chat.

## 7. Session steps

### Phase A — Read-only pre-checks (SQL Editor)

**A1.** Re-run session 2's A1 and E1b blocks. Expected:
- the identity is `postgres` / `postgres` / `none`;
- the 25 default-privilege rows are unchanged;
- 17 relations exist in `public`;
- every `public` relation has a NULL ACL.

**A2 — role and policy state:**

```sql
BEGIN READ ONLY;
SELECT jsonb_pretty(jsonb_build_object(
  'app_backend_exists', EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_backend'),
  'public_policies', (SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
      WHERE c.relnamespace = 'public'::regnamespace),
  'rls_enabled_app_tables', (SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace
      AND relkind = 'r' AND relrowsecurity AND relname <> 'demo_items'),
  'public_schema_acl', (SELECT nspacl::text FROM pg_namespace WHERE nspname = 'public'),
  'postgres_createrole', (SELECT rolcreaterole FROM pg_roles WHERE rolname = 'postgres'),
  'createrole_self_grant', current_setting('createrole_self_grant'),
  'password_encryption', current_setting('password_encryption'),
  'seed_users', (SELECT count(*) FROM public.users)
)) AS a2;
ROLLBACK;
```

**Expected:**
- `app_backend_exists = false`;
- `public_policies = 0`;
- `rls_enabled_app_tables = 14`;
- `public_schema_acl` equals session 1 C4: `{pg_database_owner=UC/pg_database_owner,=U/pg_database_owner,postgres=U/…,anon=U/…,authenticated=U/…,service_role=U/…}`;
- `postgres_createrole = true`;
- `password_encryption = scram-sha-256`;
- `seed_users = 14`;
- `createrole_self_grant` is recorded only.

**GO / NO-GO A.**

### Phase B — Repository changes (Claude), then the Project Lead reviews

1. **`supabase/migrations/20261218000002_app_backend_runtime_access.sql`.** One
   transaction containing:
   - the role, in a `DO` block that runs only if the role does not exist;
   - `COMMENT ON ROLE`;
   - the §3.2 grants;
   - the 12 §4 policies, each with `DROP POLICY IF EXISTS` first so the file can be
     re-run;
   - a header stating what it deliberately leaves out.

   It contains no password and no `ALTER DEFAULT PRIVILEGES`.
2. **`scripts/make_scram_verifier.py`.**
   - Standard library only: `secrets`, `hashlib.pbkdf2_hmac`, `hmac` and `base64`.
   - It generates a 32-character random password and a SCRAM-SHA-256 verifier in
     PostgreSQL's format (`SCRAM-SHA-256$4096:<salt>$<StoredKey>:<ServerKey>`).
   - It prints the password once, labelled for the password manager, followed by the
     ready-to-run `ALTER ROLE app_backend PASSWORD '<verifier>';` line.
   - It writes nothing to disk.
   - Claude never runs it to produce a real password. Claude checks the SCRAM computation
     only through a built-in self-test (`--self-test`), which reproduces the RFC 7677
     SCRAM-SHA-256 test vector.
3. **`scripts/verify_app_backend.sql`.** The Phase E2 checks, for `psql` as `app_backend`.
   Every block is read-only or rolled back. It cannot be test-run without a database, so
   the Project Lead reviews it by reading the Phase B diff before it is run.

**GO / NO-GO B.** The Project Lead approves the diffs.

### Phase C — Apply the migration (SQL Editor)

Paste the migration file whole and run it. If the editor shows the destructive-operation
dialog, it comes from `DROP POLICY IF EXISTS` on policies that do not exist. Confirm it
only after checking the address bar.

**Expected:** "Success. No rows returned."

### Phase D — Set the password (terminal, then SQL Editor; nothing pasted to chat)

1. In your own terminal:

   ```bash
   python3 scripts/make_scram_verifier.py
   ```

2. Save the printed password in your password manager as "CSE327 test — `app_backend`".
3. Copy the printed `ALTER ROLE app_backend PASSWORD 'SCRAM-SHA-256$…';` line into a new
   SQL Editor tab and run it.
4. **Clear the terminal** (`clear`). Reply in chat only "password set".

### Phase E — Verification

#### E1 — As `postgres` (SQL Editor): catalog checks and reference results

**E1a — role, grants and policies:**

```sql
BEGIN READ ONLY;
SELECT jsonb_pretty(jsonb_build_object(
  'role', (SELECT jsonb_build_object('login', rolcanlogin, 'super', rolsuper, 'inherit', rolinherit,
             'createrole', rolcreaterole, 'createdb', rolcreatedb, 'replication', rolreplication,
             'bypassrls', rolbypassrls, 'connlimit', rolconnlimit)
           FROM pg_roles WHERE rolname = 'app_backend'),
  'member_of', (SELECT coalesce(jsonb_agg(r.rolname), '[]') FROM pg_auth_members am
      JOIN pg_roles r ON r.oid = am.roleid WHERE am.member = 'app_backend'::regrole),
  'members_of_app_backend', (SELECT coalesce(jsonb_agg(m.rolname || ' admin=' || am.admin_option
      || ' inherit=' || am.inherit_option || ' set=' || am.set_option), '[]')
      FROM pg_auth_members am JOIN pg_roles m ON m.oid = am.member
      WHERE am.roleid = 'app_backend'::regrole),
  'owns', (SELECT count(*) FROM pg_class WHERE relowner = 'app_backend'::regrole),
  'table_grants', (SELECT jsonb_agg(c.relname || ':' || a.privilege_type ORDER BY c.relname, a.privilege_type)
      FROM pg_class c, aclexplode(c.relacl) a
      WHERE c.relnamespace = 'public'::regnamespace AND a.grantee = 'app_backend'::regrole),
  'public_schema_acl', (SELECT nspacl::text FROM pg_namespace WHERE nspname = 'public'),
  'policies', (SELECT jsonb_agg(tablename || '.' || policyname || ' ' || cmd || ' ' || array_to_string(roles, ',')
      ORDER BY tablename, policyname) FROM pg_policies WHERE schemaname = 'public'),
  'default_acl_rows', (SELECT count(*) FROM pg_default_acl)
)) AS e1a;
ROLLBACK;
```

The password itself is not checked here: `pg_authid` is normally readable only by
superusers. The successful `app_backend` login in E2 proves a password is set.

**Expected:**
- `role`: `login` true, everything else false, `connlimit` -1;
- `member_of = []`;
- `members_of_app_backend` shows only `postgres admin=true …`, recorded;
- `owns = 0`;
- `table_grants` lists exactly these 7 entries:
  `activity_logs:INSERT`, `claims:SELECT`, `listings:SELECT`,
  `organisation_members:SELECT`, `organisations:SELECT`, `platform_settings:SELECT`,
  `users:SELECT`;
- `public_schema_acl` is the A2 value plus `app_backend=U/postgres`;
- `policies` lists the 12 §4 policies, each `TO app_backend`;
- `default_acl_rows = 25`.

**E1b — reference results.** As the owner, `postgres` is not subject to RLS. This query
applies each policy's intended condition explicitly, for six identities, so the
`app_backend` results in E2 can be compared row for row.

```sql
BEGIN READ ONLY;
WITH ident(label, uid, org) AS (VALUES
  ('I1 donor + own org',       'e096a60b-e5c1-550e-af49-0d55194ab23d'::uuid, '4a6bc6ef-9035-5cc1-984b-0f187e39b720'::uuid),
  ('I2 recipient + own org',   'faa3c9ae-e01a-52a2-b2d1-4d5c388f5ce5'::uuid, '67355673-d561-50a5-b3a3-9a52a94e1178'::uuid),
  ('I3 individual recipient',  '65b32f41-d34a-53e4-89b8-f0a641f393cc'::uuid, NULL::uuid),
  ('I4 pending member + org',  'f153af8e-7fe9-5982-b470-8872da5333d6'::uuid, '9e87984e-8dda-5989-8a0c-60e9008c5ef3'::uuid),
  ('I5 spoofed org',           '65b32f41-d34a-53e4-89b8-f0a641f393cc'::uuid, '67355673-d561-50a5-b3a3-9a52a94e1178'::uuid),
  ('I6 admin (no DEC-1)',      '4adbaa2f-5a69-59b1-858a-f48692c8d246'::uuid, NULL::uuid)
),
x AS (
  SELECT i.*, (i.org IS NOT NULL AND EXISTS (SELECT 1 FROM organisation_members m
           WHERE m.organisation_id = i.org AND m.user_id = i.uid AND m.status = 'active')) AS member_ok
    FROM ident i
)
SELECT label,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), ''))
     FROM users WHERE id = x.uid) AS users,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(o.id::text, ',' ORDER BY o.id), ''))
     FROM organisations o WHERE o.verification_status = 'verified'
       OR EXISTS (SELECT 1 FROM organisation_members m WHERE m.organisation_id = o.id
                  AND m.user_id = x.uid AND m.status = 'active')) AS organisations,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), ''))
     FROM organisation_members WHERE user_id = x.uid) AS organisation_members,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(l.id::text, ',' ORDER BY l.id), ''))
     FROM listings l WHERE (l.status = 'published' AND l.review_status = 'approved'
         AND l.available_quantity > 0 AND (l.safe_until IS NULL OR l.safe_until > now()))
       OR l.donor_user_id = x.uid OR (l.organisation_id = x.org AND x.member_ok)) AS listings,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(c.id::text, ',' ORDER BY c.id), ''))
     FROM claims c WHERE c.recipient_user_id = x.uid
       OR EXISTS (SELECT 1 FROM listings l WHERE l.id = c.listing_id AND l.donor_user_id = x.uid)
       OR ((c.recipient_organisation_id = x.org OR c.donor_organisation_id = x.org) AND x.member_ok)) AS claims,
  (SELECT count(*)::text FROM platform_settings) AS platform_settings
FROM x ORDER BY label;
ROLLBACK;
```

The identities are the seed's deterministic UUIDs, checked against the seed file:
- I1 Nusrat Jahan, Green Harvest Kitchen, active owner;
- I2 Sabrina Akter, Bright Futures School, active owner;
- I3 Kamal Uddin, no organisation;
- I4 Mehedi Hasan, Daily Bites Café, **pending** membership;
- I5 Kamal claiming Bright Futures, of which he is not a member;
- I6 Ayesha Rahman, admin.

The `listings` browse condition depends on `now()`. E1b and E2 must therefore run within a
few minutes of each other.

#### E2 — As `app_backend` (`psql` through the session pooler; terminal)

1. In the dashboard, open **Connect → Session pooler** and note the host. The host is not a
   secret.
2. In your terminal, run the following, replacing the host:

   ```bash
   psql "host=<session-pooler-host> port=5432 dbname=postgres user=app_backend.mvmwdbmipymmevoidbyf sslmode=require" -X -v ON_ERROR_STOP=0 -f scripts/verify_app_backend.sql
   ```

3. Enter the password **at the prompt**, from your password manager.
4. Paste back the whole output. It contains no secrets.

`scripts/verify_app_backend.sql` runs these blocks:

| Block | Checks | Expected |
|---|---|---|
| V1 identity | `session_user`, `current_user`, `current_setting('role')`, `inet_server_port()` | `app_backend`, `app_backend`, `none` |
| V2 privileges | `has_table_privilege` for every `public` relation × the 8 table privileges; `has_schema_privilege('public', 'CREATE')`; `pg_has_role` for `postgres`, `anon`, `authenticated` and `service_role` | Exactly the 7 §3.2 grants; `CREATE` false; all memberships false |
| V3 no identity | Counts on the 6 readable tables with no `app.user_id` | All `0 d41d8cd98f00b204e9800998ecf8427e`, which is `md5('')`; `platform_settings` 0; **no error** |
| V4 stale setting | Set `app.user_id` transaction-locally and `COMMIT`; in a new transaction, repeat V3 | Same as V3, with no error. This proves the `nullif` handling. |
| V5 identities I1–I6 | For each: `BEGIN`; `set_config('app.user_id', …, true)` and `set_config('app.org_id', …, true)`; the same six count/md5 columns as E1b; `ROLLBACK` | **Identical to E1b, row for row** |
| V6 denied reads | `SELECT` from `demands`, `matches`, `notifications`, `impact_stats`, `demo_items`, `auth.users`, `activity_logs` | Every one: `permission denied` |
| V7 denied writes | `INSERT` into `listings`, `UPDATE users`, `DELETE FROM claims`, `CREATE TABLE public.x`, `SET ROLE postgres` | Every one denied |
| V8 audit insert | As I1: insert into `activity_logs` with `actor_user_id = I1` (succeeds), then with `actor_user_id = I3` (`new row violates row-level security policy`); `ROLLBACK` | As stated. Nothing is persisted. |

**GO / NO-GO E** (Claude):
- every E1a and V1–V8 result matches;
- V5 equals E1b exactly;
- re-running session 2's E2 fingerprint, with `public`'s schema ACL also excluded, gives
  `914 | … | 0b062c8d…a7ec`;
- the A1 default-privilege rows are unchanged.

### Phase F — None

No teammate step (D8). The teammate keeps dashboard access only.

## 8. Stop conditions and contingencies

**Stop**, run `ROLLBACK;` if a transaction is open, and report, if:
- any precondition fails;
- A2 differs from expectations;
- the migration errors;
- **the pooler rejects `app_backend`.** That is the D6 risk. The prepared fallback, decided
  at the time, is the direct connection
  `db.mvmwdbmipymmevoidbyf.supabase.co:5432`. It may be IPv6-only on this plan;
- any E1a key differs;
- V5 differs from E1b;
- any V6 or V7 access succeeds;
- an unexpected notice appears;
- the teammate made changes during the session.

**R1 — remove everything session 3 created.** Run only on the Project Lead's instruction in
chat:

```sql
BEGIN;
DROP POLICY IF EXISTS users_select_own ON public.users;
DROP POLICY IF EXISTS organisation_members_select_own ON public.organisation_members;
DROP POLICY IF EXISTS organisations_select_verified ON public.organisations;
DROP POLICY IF EXISTS organisations_select_member ON public.organisations;
DROP POLICY IF EXISTS listings_select_browse ON public.listings;
DROP POLICY IF EXISTS listings_select_own ON public.listings;
DROP POLICY IF EXISTS listings_select_org ON public.listings;
DROP POLICY IF EXISTS claims_select_recipient ON public.claims;
DROP POLICY IF EXISTS claims_select_donor ON public.claims;
DROP POLICY IF EXISTS claims_select_org ON public.claims;
DROP POLICY IF EXISTS platform_settings_select ON public.platform_settings;
DROP POLICY IF EXISTS activity_logs_insert_own ON public.activity_logs;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM app_backend;
REVOKE USAGE ON SCHEMA public FROM app_backend;
DROP ROLE app_backend;
COMMIT;
```

RLS stays enabled. `DROP ROLE` fails if any privilege remains, which also serves as a check.

## 9. After the session (Claude, documentation only)

1. **Baseline file.** `docs/database/baselines/TEST_ENV_03_BASELINE_<YYYYMMDD>_SESSION3.md`
   holds every output and the diffs. It contains no password, verifier or pooler
   connection string with credentials.
2. **Record update.** TEST-ENV-03 Revision 5.11 adds a §9.6 implementation record, a
   §2.18 change log, and status notices. A6 stays **OPEN**:
   - the production principal (MIG-03) is undecided;
   - A6.10's production leg cannot close;
   - the A7 pool tests are code work.
3. **This plan.** An authorization notice is added on authorization.
4. **Git.** Nothing is committed unless asked.

## 10. Authorization required

The Project Lead states in chat that session 3 is authorized as written in this plan
(Revision 1), with D1–D9 as recommended or as amended. This is a **scoped Phase 3
authorization for the test project only**.

**Covered:**
- Phases A–E;
- the Phase B repository changes, subject to GO / NO-GO B;
- §9.

**Needs a separate instruction:** R1.

**Not covered:** backend, frontend or authentication code; administrator policies (DEC-1);
A5; production; any other Phase 3 work.

## 11. What remains after session 3 (orientation only; not authorized)

**For the app to read the synthetic data (A7 code work):**
- JWT verification against the project JWKS (AUTH-01, REC-9, DEC-3 library choice);
- `sub` UUID validation;
- an explicit transaction in `get_db()`;
- `set_config('app.user_id', …, true)` identity propagation;
- organisation verification, then `app.org_id`;
- pool-isolation tests;
- first read endpoints;
- `DATABASE_URL` using `app_backend` (D8);
- the frontend switched to Supabase Auth.

AUTH-01 also leaves the unapproved custom Google OAuth code in place, pending its own
authorization.

**Database follow-ups:**
- DEC-1 and administrator policies;
- A5 (`security_invoker`, DEC-2, DEC-5) and the `impact_stats` grant;
- policies for the remaining tables;
- write grants and policies with their endpoints;
- the trusted-service role;
- `demo_items`;
- verifying the CLI identity and repairing its history;
- MIG-03.
