-- =============================================================================
-- TEST-ENV-03 session 3, Phase E2: verification as app_backend
-- =============================================================================
-- Run by the Project Lead in their own terminal, connected AS app_backend:
--
--   psql "host=<session-pooler-host> port=5432 dbname=postgres user=app_backend.mvmwdbmipymmevoidbyf sslmode=require" -X -f scripts/verify_app_backend.sql
--
-- Enter the password at the prompt. The output contains no secrets.
--
-- Everything here is read-only or rolled back. Several statements are EXPECTED
-- to fail with "permission denied" or a row-level security error (V6-V8);
-- that is the point. Each one runs in its own transaction so that, if one
-- unexpectedly succeeded, nothing would persist.
--
-- Run it within a few minutes of the E1b reference query: the listings browse
-- policy depends on now().
-- =============================================================================

\set ON_ERROR_STOP 0
\pset pager off
\pset footer off

\echo
\echo '=== V1 identity ==='
SELECT session_user, current_user, current_setting('role') AS role_setting,
       current_setting('is_superuser') AS is_superuser, inet_server_port() AS server_port,
       current_setting('server_version') AS server_version;

\echo
\echo '=== V2 effective privileges (expect exactly the 7 grants; everything else false) ==='
SELECT coalesce(string_agg(c.relname || ':' || p.priv, ', ' ORDER BY c.relname, p.priv), '(none)') AS table_privileges
  FROM pg_class c
 CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'),
                    ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) AS p(priv)
 WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
   AND has_table_privilege(c.oid, p.priv);
SELECT coalesce(string_agg(c.relname || ':' || p.priv, ', ' ORDER BY c.relname, p.priv), '(none)') AS sequence_privileges
  FROM pg_class c
 CROSS JOIN (VALUES ('USAGE'), ('SELECT'), ('UPDATE')) AS p(priv)
 WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'S'
   AND has_sequence_privilege(c.oid, p.priv);
SELECT has_schema_privilege('public', 'USAGE')  AS public_usage,
       has_schema_privilege('public', 'CREATE') AS public_create,
       has_function_privilege('public.set_updated_at()', 'EXECUTE') AS set_updated_at_execute,
       pg_has_role('postgres', 'MEMBER')      AS member_postgres,
       pg_has_role('anon', 'MEMBER')          AS member_anon,
       pg_has_role('authenticated', 'MEMBER') AS member_authenticated,
       pg_has_role('service_role', 'MEMBER')  AS member_service_role,
       (SELECT count(*) FROM pg_class WHERE relowner = 'app_backend'::regrole) AS objects_owned;

\echo
\echo '=== V3 no identity set (expect every table 0 d41d8cd98f00b204e9800998ecf8427e, platform_settings 0, no error) ==='

SELECT 'V3 no identity' AS label,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.users) AS users,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisations) AS organisations,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisation_members) AS organisation_members,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.listings) AS listings,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.claims) AS claims,
  (SELECT count(*)::text FROM public.platform_settings) AS platform_settings;

\echo
\echo '=== V4 stale setting after a committed transaction-local set (expect same as V3, no error) ==='
BEGIN;
SELECT set_config('app.user_id', 'e096a60b-e5c1-550e-af49-0d55194ab23d', true) IS NOT NULL AS was_set;
COMMIT;
SELECT current_setting('app.user_id', true) AS app_user_id_now;

SELECT 'V4 stale setting' AS label,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.users) AS users,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisations) AS organisations,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisation_members) AS organisation_members,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.listings) AS listings,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.claims) AS claims,
  (SELECT count(*)::text FROM public.platform_settings) AS platform_settings;

\echo
\echo '=== V5 identities I1-I6 (expect identical to the E1b reference, row for row) ==='
BEGIN;
SELECT set_config('app.user_id', 'e096a60b-e5c1-550e-af49-0d55194ab23d', true) IS NOT NULL AS uid_set,
       set_config('app.org_id', '4a6bc6ef-9035-5cc1-984b-0f187e39b720', true) IS NOT NULL AS org_set;
SELECT 'I1 donor + own org' AS label,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.users) AS users,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisations) AS organisations,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisation_members) AS organisation_members,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.listings) AS listings,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.claims) AS claims,
  (SELECT count(*)::text FROM public.platform_settings) AS platform_settings;
ROLLBACK;
BEGIN;
SELECT set_config('app.user_id', 'faa3c9ae-e01a-52a2-b2d1-4d5c388f5ce5', true) IS NOT NULL AS uid_set,
       set_config('app.org_id', '67355673-d561-50a5-b3a3-9a52a94e1178', true) IS NOT NULL AS org_set;
SELECT 'I2 recipient + own org' AS label,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.users) AS users,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisations) AS organisations,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisation_members) AS organisation_members,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.listings) AS listings,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.claims) AS claims,
  (SELECT count(*)::text FROM public.platform_settings) AS platform_settings;
ROLLBACK;
BEGIN;
SELECT set_config('app.user_id', '65b32f41-d34a-53e4-89b8-f0a641f393cc', true) IS NOT NULL AS uid_set,
       set_config('app.org_id', '', true) IS NOT NULL AS org_set;
SELECT 'I3 individual recipient' AS label,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.users) AS users,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisations) AS organisations,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisation_members) AS organisation_members,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.listings) AS listings,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.claims) AS claims,
  (SELECT count(*)::text FROM public.platform_settings) AS platform_settings;
ROLLBACK;
BEGIN;
SELECT set_config('app.user_id', 'f153af8e-7fe9-5982-b470-8872da5333d6', true) IS NOT NULL AS uid_set,
       set_config('app.org_id', '9e87984e-8dda-5989-8a0c-60e9008c5ef3', true) IS NOT NULL AS org_set;
SELECT 'I4 pending member + org' AS label,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.users) AS users,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisations) AS organisations,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisation_members) AS organisation_members,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.listings) AS listings,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.claims) AS claims,
  (SELECT count(*)::text FROM public.platform_settings) AS platform_settings;
ROLLBACK;
BEGIN;
SELECT set_config('app.user_id', '65b32f41-d34a-53e4-89b8-f0a641f393cc', true) IS NOT NULL AS uid_set,
       set_config('app.org_id', '67355673-d561-50a5-b3a3-9a52a94e1178', true) IS NOT NULL AS org_set;
SELECT 'I5 spoofed org' AS label,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.users) AS users,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisations) AS organisations,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisation_members) AS organisation_members,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.listings) AS listings,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.claims) AS claims,
  (SELECT count(*)::text FROM public.platform_settings) AS platform_settings;
ROLLBACK;
BEGIN;
SELECT set_config('app.user_id', '4adbaa2f-5a69-59b1-858a-f48692c8d246', true) IS NOT NULL AS uid_set,
       set_config('app.org_id', '', true) IS NOT NULL AS org_set;
SELECT 'I6 admin (no DEC-1)' AS label,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.users) AS users,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisations) AS organisations,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.organisation_members) AS organisation_members,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.listings) AS listings,
  (SELECT count(*) || ' ' || md5(coalesce(string_agg(id::text, ',' ORDER BY id), '')) FROM public.claims) AS claims,
  (SELECT count(*)::text FROM public.platform_settings) AS platform_settings;
ROLLBACK;

\echo
\echo '=== V6 denied reads (expect permission denied for every statement) ==='
BEGIN; SELECT count(*) AS should_fail FROM public.demands; ROLLBACK;
BEGIN; SELECT count(*) AS should_fail FROM public.matches; ROLLBACK;
BEGIN; SELECT count(*) AS should_fail FROM public.notifications; ROLLBACK;
BEGIN; SELECT count(*) AS should_fail FROM public.impact_stats; ROLLBACK;
BEGIN; SELECT count(*) AS should_fail FROM public.demo_items; ROLLBACK;
BEGIN; SELECT count(*) AS should_fail FROM auth.users; ROLLBACK;
BEGIN; SELECT count(*) AS should_fail FROM public.activity_logs; ROLLBACK;

\echo
\echo '=== V7 denied writes and escalation (expect every statement denied) ==='
BEGIN; INSERT INTO public.listings (donor_user_id) VALUES ('e096a60b-e5c1-550e-af49-0d55194ab23d'); ROLLBACK;
BEGIN; UPDATE public.users SET full_name = full_name WHERE false; ROLLBACK;
BEGIN; DELETE FROM public.claims WHERE false; ROLLBACK;
BEGIN; TRUNCATE public.platform_settings; ROLLBACK;
BEGIN; CREATE TABLE public.session3_should_fail (id int); ROLLBACK;
BEGIN; SET ROLE postgres; ROLLBACK;
BEGIN; SET ROLE service_role; ROLLBACK;

\echo
\echo '=== V8 audit insert (expect: first INSERT 0 1; second fails with row-level security; nothing persists) ==='
BEGIN;
SELECT set_config('app.user_id', 'e096a60b-e5c1-550e-af49-0d55194ab23d', true) IS NOT NULL AS uid_set;
INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, details)
  VALUES ('e096a60b-e5c1-550e-af49-0d55194ab23d', 'donor', 'session3.verify.own', 'user', '{}'::jsonb);
ROLLBACK;
BEGIN;
SELECT set_config('app.user_id', 'e096a60b-e5c1-550e-af49-0d55194ab23d', true) IS NOT NULL AS uid_set;
INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, details)
  VALUES ('65b32f41-d34a-53e4-89b8-f0a641f393cc', 'recipient', 'session3.verify.spoof', 'user', '{}'::jsonb);
ROLLBACK;

\echo
\echo '=== done ==='
