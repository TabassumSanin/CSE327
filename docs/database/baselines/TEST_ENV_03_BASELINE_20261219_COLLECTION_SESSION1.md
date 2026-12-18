# TEST-ENV-03 Baseline — Collection Session 1 (19 December 2026)

**Environment:** Supabase **test** project `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`) only
**Plan:** `docs/architecture/COLLECTION_SESSION_1_IMPLEMENTATION_PLAN.md`, Revision 1
**Authorization:** Project Lead, 19 December 2026: "Authorize as written" (D1–D7 as recommended).
GO C and GO D given in chat. GO E: given 19 December 2026.

All SQL was run by the Project Lead in the SQL Editor. Claude did not connect to Supabase.

## 1. What was delivered

| Item | Value |
|---|---|
| Backend | `43e337b`: `claim_pickup_details`, `issue_pickup_code`, `complete_claim` in `app_private`, and their routes |
| Frontend | `1f3a97d`: pickup address and code in My Reservations; live donor Reservations with code entry |
| Migration | `20261219000002_collection_write_path.sql`, SHA-256 `83aac891c701abff799418cd287599c1272499ce768eeab072a07d72be1ce564` |
| Secret | `PICKUP_CODE_SECRET` generated on the Project Lead's machine into `backend/.env` (D6), never displayed |

## 2. Local verification

- Backend on throwaway PostgreSQL 17: **626 passed, 0 failed** (18 new). The migration applied twice cleanly.
- Frontend: 62 of 62 tests, type check and production build pass.
- Browser: the full flow passed against the real backend on local PostgreSQL with a simulated
  sign-in service, including phone width. Demo mode still shows the sample-data screens.

## 3. Supabase results

The baseline is the E8 result of listings session 1 (plan §5).

| Value | Before | After migration | After E1–E5 |
|---|---|---|---|
| Result | UPDATE AND ADMIN READY | UPDATE READY | UPDATE READY |
| Objects | 914 | 914 | 914 |
| Fingerprint | `0b062c8dea66a6da9eafdfd8f755a7ec` | same | same |
| `app_private` functions / with expected access | 9 / 9 | 12 / 12 | 12 / 12 |
| Default privilege rows | 25 | 25 | 25 |
| Policies | 13 | 13 | 13 |
| `activity_logs` | 32 | 32 | 39 |
| Listings | 15 | 15 | 15 |
| Claims (active) | 17 (0) | 17 (0) | 18 (0) |
| Completed claims | not measured | 4 | 5 |
| Mismatches | 0 | 0 | 0 |
| Users | 17 | 17 | 17 |

**New log rows (Dhaka time):** 01:07 `claim_created`, 01:07 `claim_confirmed`,
`pickup_code_issued` at 01:07, 01:08 and 01:09, 01:09 `pickup_code_refused`, 01:10
`claim_completed`. These seven rows explain 32 → 39.

**Listing "Food":** 9.00 available, 1.00 collected.

## 4. Signed-in checks (Project Lead's report)

| # | Check | Result | Stored data agrees |
|---|---|---|---|
| E1 | The address appears only after confirming | Pass | Not recorded in data |
| E2 | The code is shown once and gone after a refresh | Pass | Not recorded in data |
| E3 | A wrong code is refused | Pass | One refusal logged |
| E4 | The right code completes the collection | Pass | Yes |
| E5 | "Food" shows 9 of 10 available | Pass | Yes |
| E6 | Reconciliation | Pass | §3 |

## 5. Deviations and events

- 37 log rows were expected and 39 found: the pickup code was issued three times, not once.
- The old website process was not stopped at first, so two ran on ports 3000 and 3001 and shared
  one build folder. `/login` returned 500 once. One website was running before GO D was given.
- The prepared SQL was overwritten on the clipboard once and copied again before it was run.

## 6. Limitations

- Full collection only (D2). `on_the_way` and `awaiting_confirmation` are not used (D3).
- Giving the donor the code counts as the recipient's confirmation (D1).
- The pickup start time is shown but not enforced (D4). No administrator override (D7).
- The five-attempt lock (D5) is covered by automated tests, not by a signed-in check.
- Dashboards, history, admin reservations, notifications and impact figures still use sample data.

## 7. SQL used

**Read-only check** (after the migration and at E6):

```sql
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
),
pre AS (
  SELECT kind, name, sub,
         CASE WHEN kind = 'schema' AND name = 'public'
              THEN replace(acl, ',app_backend=U/pg_database_owner', '') ELSE acl END AS acl,
         owner
    FROM objs
   WHERE NOT (kind = 'schema' AND name = 'supabase_migrations')
     AND name NOT LIKE 'supabase\_migrations.%'
     AND NOT (kind = 'schema' AND name = 'app_private')
     AND name NOT LIKE 'app\_private.%'
     AND NOT (kind = 'function' AND name = 'public.set_updated_at()')
     AND NOT (kind IN ('relation', 'column') AND split_part(name, '.', 1) = 'public'
              AND split_part(name, '.', 2) IN ('users','organisations','organisation_members',
                'organisation_documents','listings','listing_photos','ai_assessments','demands',
                'matches','claims','notifications','email_deliveries','activity_logs',
                'platform_settings','impact_stats'))
), now_state AS (
  SELECT count(*) AS objects,
         md5(string_agg(kind || '|' || name || '|' || sub || '|'
                        || COALESCE(acl, '<default>') || '|' || owner,
                        E'\n' ORDER BY kind, name, sub)) AS fingerprint,
         (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'app_private') AS functions,
         (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'app_private' AND p.prosecdef AND pg_get_userbyid(p.proowner) = 'postgres'
             AND has_function_privilege('app_backend', p.oid, 'EXECUTE')
             AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
             AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
             AND NOT has_function_privilege('service_role', p.oid, 'EXECUTE')) AS safe_functions,
         (SELECT count(*) FROM pg_default_acl) AS default_acl,
         (SELECT count(*) FROM pg_policies WHERE schemaname = 'public') AS policies,
         (SELECT count(*) FROM public.activity_logs) AS logs,
         (SELECT count(*) FROM public.listings) AS listings,
         (SELECT count(*) FROM public.claims) AS claims,
         (SELECT count(*) FROM public.claims WHERE status IN ('provisional','reserved','on_the_way','awaiting_confirmation')) AS active_claims,
         (SELECT count(*) FROM public.listings l
           WHERE l.reserved_quantity <> COALESCE((SELECT sum(c.quantity_reserved) FROM public.claims c
                  WHERE c.listing_id = l.id AND c.status IN ('provisional','reserved','on_the_way','awaiting_confirmation')), 0)) AS mismatches,
         (SELECT count(*) FROM public.users) AS users,
         (SELECT count(*) FROM public.users u JOIN auth.users a ON a.id = u.id
           WHERE a.email = 'a7.admin@example.com' AND u.role = 'admin' AND u.account_status = 'active') AS test_admin
    FROM pre
)
SELECT CASE
         WHEN objects <> 914 OR fingerprint <> '0b062c8dea66a6da9eafdfd8f755a7ec'
              OR policies <> 13 OR default_acl <> 25 OR mismatches <> 0
              OR safe_functions <> functions THEN 'STOP - send me this row'
         WHEN functions = 9 THEN 'READY FOR UPDATE'
         WHEN functions = 12 THEN 'UPDATE READY'
         ELSE 'STOP - send me this row'
       END AS result, now_state.*,
       (SELECT string_agg(to_char(x.created_at AT TIME ZONE 'Asia/Dhaka', 'HH24:MI') || ' ' || x.action, ' > ' ORDER BY x.created_at)
          FROM public.activity_logs x WHERE x.created_at > now() - interval '3 hours') AS recent_actions,
       (SELECT count(*) FROM public.claims c WHERE c.status = 'completed') AS completed_claims,
       (SELECT string_agg(l.title || ' = ' || l.status || '/' || l.review_status || ', available ' || l.available_quantity || ', collected ' || l.collected_quantity
                          || ', reason ' || COALESCE(l.rejection_reason, '-'), ' ; ' ORDER BY l.created_at)
          FROM public.listings l WHERE l.submitted_at > now() - interval '3 hours') AS new_listings
  FROM now_state;
```
