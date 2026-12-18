-- =============================================================================
-- CSE327 Smart Food Waste Exchange — runtime role, grants and first RLS policies
-- =============================================================================
-- Authorized under TEST-ENV-03 session 3 (plan Revision 1, D1–D9 as
-- recommended), 18 December 2026. Test project only.
--
-- What this does:
--   * Creates app_backend (A6-D1): LOGIN, non-owner, NOBYPASSRLS, NOINHERIT,
--     no memberships. NO PASSWORD here: it is set separately from a SCRAM
--     verifier generated locally (scripts/make_scram_verifier.py).
--   * Grants the read core plus the audit insert (plan §3.2, D1 option S1).
--   * Adds 12 SELECT/INSERT policies, all TO app_backend and fail-closed.
--     They read the transaction-local app.user_id (A7-D1) and app.org_id
--     (A7-D2). With no identity set, every policy returns zero rows.
--
-- What this does NOT do, deliberately:
--   * No admin policies (DEC-1 undecided). The admin sees only own rows.
--   * No access to impact_stats. The view has no security_invoker, so a grant
--     would bypass RLS on the base tables (A5 undecided).
--   * No UPDATE/DELETE, and no INSERT except activity_logs.
--   * No grants or policies on organisation_documents, listing_photos,
--     ai_assessments, demands, matches, notifications, email_deliveries.
--   * No organisation roster policy (it would recurse on organisation_members).
--   * No helper functions, no ALTER DEFAULT PRIVILEGES, no FORCE RLS.
--   * Nothing on demo_items (Q-R5-5 open).
--
-- Re-runnable: the role is created only if missing, and each policy is
-- dropped before it is created.
-- =============================================================================

BEGIN;

-- 1. Runtime role ------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_backend') THEN
    CREATE ROLE app_backend LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
      NOREPLICATION NOBYPASSRLS;
  END IF;
END
$$;

COMMENT ON ROLE app_backend IS
  'CSE327 application runtime role (A6-D1). Non-owner, NOBYPASSRLS, NOINHERIT, no memberships. Password set out of band.';

-- 2. Grants ------------------------------------------------------------------

GRANT USAGE ON SCHEMA public TO app_backend;

GRANT SELECT ON public.users,
                public.organisations,
                public.organisation_members,
                public.listings,
                public.claims,
                public.platform_settings
  TO app_backend;

GRANT INSERT ON public.activity_logs TO app_backend;

-- 3. Policies ----------------------------------------------------------------
-- Identity expressions (fail-closed; '' after a local setting ends -> NULL):
--   caller: nullif(current_setting('app.user_id', true), '')::uuid
--   org:    nullif(current_setting('app.org_id',  true), '')::uuid

-- P1 users: own profile
DROP POLICY IF EXISTS users_select_own ON public.users;
CREATE POLICY users_select_own ON public.users
  AS PERMISSIVE FOR SELECT TO app_backend
  USING (id = nullif(current_setting('app.user_id', true), '')::uuid);

-- P2 organisation_members: own memberships
DROP POLICY IF EXISTS organisation_members_select_own ON public.organisation_members;
CREATE POLICY organisation_members_select_own ON public.organisation_members
  AS PERMISSIVE FOR SELECT TO app_backend
  USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid);

-- P3 organisations: verified organisations, to any identified caller
DROP POLICY IF EXISTS organisations_select_verified ON public.organisations;
CREATE POLICY organisations_select_verified ON public.organisations
  AS PERMISSIVE FOR SELECT TO app_backend
  USING (nullif(current_setting('app.user_id', true), '')::uuid IS NOT NULL
         AND verification_status = 'verified');

-- P4 organisations: organisations the caller is an active member of
DROP POLICY IF EXISTS organisations_select_member ON public.organisations;
CREATE POLICY organisations_select_member ON public.organisations
  AS PERMISSIVE FOR SELECT TO app_backend
  USING (EXISTS (SELECT 1 FROM public.organisation_members m
                 WHERE m.organisation_id = organisations.id
                   AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
                   AND m.status = 'active'));

-- P5 listings: browse (published, approved, available, still safe)
DROP POLICY IF EXISTS listings_select_browse ON public.listings;
CREATE POLICY listings_select_browse ON public.listings
  AS PERMISSIVE FOR SELECT TO app_backend
  USING (nullif(current_setting('app.user_id', true), '')::uuid IS NOT NULL
         AND status = 'published'
         AND review_status = 'approved'
         AND available_quantity > 0
         AND (safe_until IS NULL OR safe_until > now()));

-- P6 listings: own listings
DROP POLICY IF EXISTS listings_select_own ON public.listings;
CREATE POLICY listings_select_own ON public.listings
  AS PERMISSIVE FOR SELECT TO app_backend
  USING (donor_user_id = nullif(current_setting('app.user_id', true), '')::uuid);

-- P7 listings: current organisation's listings, active members only
DROP POLICY IF EXISTS listings_select_org ON public.listings;
CREATE POLICY listings_select_org ON public.listings
  AS PERMISSIVE FOR SELECT TO app_backend
  USING (organisation_id = nullif(current_setting('app.org_id', true), '')::uuid
         AND EXISTS (SELECT 1 FROM public.organisation_members m
                     WHERE m.organisation_id = nullif(current_setting('app.org_id', true), '')::uuid
                       AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
                       AND m.status = 'active'));

-- P8 claims: the caller's own claims as recipient
DROP POLICY IF EXISTS claims_select_recipient ON public.claims;
CREATE POLICY claims_select_recipient ON public.claims
  AS PERMISSIVE FOR SELECT TO app_backend
  USING (recipient_user_id = nullif(current_setting('app.user_id', true), '')::uuid);

-- P9 claims: claims on the caller's own listings
DROP POLICY IF EXISTS claims_select_donor ON public.claims;
CREATE POLICY claims_select_donor ON public.claims
  AS PERMISSIVE FOR SELECT TO app_backend
  USING (EXISTS (SELECT 1 FROM public.listings l
                 WHERE l.id = claims.listing_id
                   AND l.donor_user_id = nullif(current_setting('app.user_id', true), '')::uuid));

-- P10 claims: current organisation's claims (either side), active members only
DROP POLICY IF EXISTS claims_select_org ON public.claims;
CREATE POLICY claims_select_org ON public.claims
  AS PERMISSIVE FOR SELECT TO app_backend
  USING ((recipient_organisation_id = nullif(current_setting('app.org_id', true), '')::uuid
          OR donor_organisation_id = nullif(current_setting('app.org_id', true), '')::uuid)
         AND EXISTS (SELECT 1 FROM public.organisation_members m
                     WHERE m.organisation_id = nullif(current_setting('app.org_id', true), '')::uuid
                       AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
                       AND m.status = 'active'));

-- P11 platform_settings: any identified caller
DROP POLICY IF EXISTS platform_settings_select ON public.platform_settings;
CREATE POLICY platform_settings_select ON public.platform_settings
  AS PERMISSIVE FOR SELECT TO app_backend
  USING (nullif(current_setting('app.user_id', true), '')::uuid IS NOT NULL);

-- P12 activity_logs: insert audit rows as yourself only
DROP POLICY IF EXISTS activity_logs_insert_own ON public.activity_logs;
CREATE POLICY activity_logs_insert_own ON public.activity_logs
  AS PERMISSIVE FOR INSERT TO app_backend
  WITH CHECK (actor_user_id = nullif(current_setting('app.user_id', true), '')::uuid);

COMMIT;
