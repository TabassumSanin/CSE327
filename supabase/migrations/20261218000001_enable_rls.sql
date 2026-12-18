-- =============================================================================
-- CSE327 Smart Food Waste Exchange — explicit row-level security
-- =============================================================================
-- Authorized under TEST-ENV-03 session 2 (plan Revision 1, D3), 18 December
-- 2026.
--
-- Turns on RLS for every application table, as B-Q1 requires. B-Q1 says RLS
-- must be enabled and verified explicitly, without relying on the ensure_rls
-- event trigger. ENABLE ROW LEVEL SECURITY is idempotent, so this is correct
-- whether or not ensure_rls already enabled it.
--
-- What this does NOT do, deliberately:
--   * No policies. With RLS on and no policy, every role that is not the table
--     owner and lacks BYPASSRLS sees and changes no rows. Policies are DEC-1 /
--     A7 and Phase 3.
--   * No FORCE ROW LEVEL SECURITY. The owner (postgres) is therefore not
--     subject to RLS, so migrations, the seed and dashboard queries still
--     work.
--   * No GRANT, REVOKE, roles or default-privilege changes. API roles already
--     hold no privileges on these tables (TEST-ENV-03 Decision A, session 1).
-- =============================================================================

BEGIN;

ALTER TABLE public.users                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisations          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_members   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_photos         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_assessments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demands                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_deliveries       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings      ENABLE ROW LEVEL SECURITY;

COMMIT;
