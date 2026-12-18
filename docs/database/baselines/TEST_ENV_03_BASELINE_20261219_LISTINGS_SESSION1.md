# TEST-ENV-03 Baseline — Listings Session 1 (19 December 2026)

**Environment:** Supabase **test** project `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`) only
**Plan:** `docs/architecture/LISTINGS_SESSION_1_IMPLEMENTATION_PLAN.md`, Revision 1
**Authorization:** Project Lead, 18–19 December 2026: "Authorize listings session 1 as written,
D1–D7 as recommended". GO B, C and D given in chat. GO E: given 19 December 2026.

All SQL was run by the Project Lead in the SQL Editor. Claude did not connect to Supabase.

## 1. What was delivered

| Item | Value |
|---|---|
| Backend | `6c10e42`: `submit_listing`, `pending_listings`, `approve_listing`, `reject_listing` in `app_private`, and their routes |
| Frontend | `726f24b`: live Add Donation, My Donations and admin Food Reviews |
| Migration | `20261219000001_listing_write_path.sql`, SHA-256 `accf8b8898e180cd332d2b370ca3dd461a534e79d63e5980b7510604d6c268ba` |
| Admin test account | `a7.admin@example.com`, "A7 Test Admin" (D4), created by the Project Lead |

## 2. Local verification

- Backend on throwaway PostgreSQL 17: **608 passed, 0 failed**. The migration applied twice cleanly.
- Frontend: 58 of 58 tests, type check and production build pass.
- Browser: the full flow passed against the real backend on local PostgreSQL with a simulated
  sign-in service. Demo mode still shows the sample-data screens.

## 3. Supabase results

| Value | Before | After migration and admin | After E1–E7 |
|---|---|---|---|
| Result | READY FOR UPDATE | UPDATE AND ADMIN READY | UPDATE AND ADMIN READY |
| Objects | 914 | 914 | 914 |
| Fingerprint | `0b062c8dea66a6da9eafdfd8f755a7ec` | same | same |
| `app_private` functions / with expected access | 5 / 5 | 9 / 9 | 9 / 9 |
| Default privilege rows | 25 | 25 | 25 |
| Policies | 13 | 13 | 13 |
| `activity_logs` | 25 | 26 | 32 |
| Listings | 13 | 13 | 15 |
| Claims (active) | 16 (0) | 16 (0) | 17 (0) |
| Mismatches | 0 | 0 | 0 |
| Users | 16 | 17 | 17 |

**Recent actions (Dhaka time):** 00:17 `test_admin_bootstrapped`, 00:30 and 00:33
`listing_submitted`, 00:35 `listing_rejected`, 00:41 `listing_approved`, 00:42
`claim_created`, 00:42 `claim_cancelled`. These seven rows explain 25 → 32.

**New listings:** "Food" (published, approved, 10.00 available) and "Demo reject Test"
(draft, rejected, "No ingredient label").

## 4. Signed-in checks (Project Lead's report)

| # | Check | Result | Stored data agrees |
|---|---|---|---|
| E1 | Submission waits for review and survives a refresh | Pass | Yes |
| E2 | Safe time beyond the limit is refused | Pass | Only two listings were stored |
| E3 | Recipient cannot see it before approval | Pass | Not recorded in data |
| E4 | Approval works | Pass | Yes |
| E5 | Reserve 1, cancel, back to 10 | Pass | Yes |
| E6 | Rejection needs a reason; the donor sees it | Pass | Reason stored |
| E7 | Donor is sent away from the admin page | Pass | Frontend log agrees |
| E8 | Reconciliation | Pass | §3 |

## 5. Deviations and events

- A Terminal command was pasted into the SQL Editor once. It failed at the first word; nothing ran.
- The admin insert was run once before the account existed. Its guard stopped it; nothing was written.
- The order of actions differed from the script (rejection before approval), with no effect.
- The first test listing was titled "Food" instead of the suggested name.

## 6. Limitations

- Safe-time limits (D6) are **demo values, not approved food-safety rules**.
- The one-photo rule of design §5.4 is **not enforced** (D5, temporary, test environment only).
- A temperature is required for refrigerated and frozen food but is **not range-checked**.
- Listings cannot be edited, cancelled or resubmitted (D1).
- The admin check reads `users.role` inside the functions (D3). DEC-1 stays open.
- Dashboards, donor and admin reservations and notification counts still use sample data.

## 7. SQL used

**Read-only check** (before, after and E8; the two last columns were added for E8):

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
         WHEN functions = 5 THEN 'READY FOR UPDATE'
         WHEN functions = 9 AND test_admin = 0 THEN 'UPDATE INSTALLED'
         WHEN functions = 9 AND test_admin = 1 THEN 'UPDATE AND ADMIN READY'
         ELSE 'STOP - send me this row'
       END AS result, now_state.*,
       (SELECT string_agg(to_char(x.created_at AT TIME ZONE 'Asia/Dhaka', 'HH24:MI') || ' ' || x.action, ' > ' ORDER BY x.created_at)
          FROM public.activity_logs x WHERE x.created_at > now() - interval '3 hours') AS recent_actions,
       (SELECT string_agg(l.title || ' = ' || l.status || '/' || l.review_status || ', available ' || l.available_quantity
                          || ', reason ' || COALESCE(l.rejection_reason, '-'), ' ; ' ORDER BY l.created_at)
          FROM public.listings l WHERE l.submitted_at > now() - interval '3 hours') AS new_listings
  FROM now_state;
```

**Admin test profile (D4):**

```sql
DO $$
DECLARE
  v_id uuid;
BEGIN
  SELECT id INTO v_id FROM auth.users
   WHERE email = 'a7.admin@example.com' AND email_confirmed_at IS NOT NULL;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'STOP: create a7.admin@example.com first, with Auto Confirm User ticked';
  END IF;
  IF EXISTS (SELECT 1 FROM public.users WHERE id = v_id) THEN
    RAISE EXCEPTION 'STOP: this account already has a profile. Nothing was changed';
  END IF;
  INSERT INTO public.users (id, full_name, role, account_status)
  VALUES (v_id, 'A7 Test Admin', 'admin', 'active');
  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (NULL, NULL, 'test_admin_bootstrapped', 'user', v_id,
          jsonb_build_object('reason', 'listings session 1 D4', 'authorized_by', 'Project Lead',
                             'environment', 'test only'));
END
$$;
SELECT u.full_name, u.role, u.account_status
  FROM public.users u JOIN auth.users a ON a.id = u.id
 WHERE a.email = 'a7.admin@example.com';
```
