-- =============================================================================
-- CSE327 Smart Food Waste Exchange — 0002 triggers, view, settings row
-- =============================================================================
-- THIS FILE HAS NOT BEEN EXECUTED. Writing it authorizes nothing.
--
-- Adds the three things the approved design documents but the ORM does not
-- model:
--   1. set_updated_at() and its triggers (DATA_DICTIONARY.md §1.2). Without
--      this, updated_at keeps its INSERT-time now() and never advances, because
--      no ORM column has onupdate.
--   2. The impact_stats view (DATA_DICTIONARY.md §16, U4/U14/U19). Two backend
--      tests deliberately assert this view is NOT in the ORM metadata; that is
--      about ORM metadata, not about the database, so it is unaffected.
--   3. The single platform_settings row (R-12 / AMB-2). ck_settings_single_row
--      permits only id = 1 and nothing in the ORM seeds it.
--
-- NOT INCLUDED: no roles, grants, RLS, policies, or ALTER DEFAULT PRIVILEGES.
-- =============================================================================

BEGIN;

SET LOCAL search_path = public, extensions;

-- -----------------------------------------------------------------------------
-- 1. set_updated_at() and triggers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Attached to every table carrying an updated_at column: users, organisations,
-- organisation_members, listings, demands, claims, email_deliveries,
-- platform_settings.
DROP TRIGGER IF EXISTS trg_users_set_updated_at ON users;
CREATE TRIGGER trg_users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_organisations_set_updated_at ON organisations;
CREATE TRIGGER trg_organisations_set_updated_at
  BEFORE UPDATE ON organisations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_organisation_members_set_updated_at ON organisation_members;
CREATE TRIGGER trg_organisation_members_set_updated_at
  BEFORE UPDATE ON organisation_members
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_listings_set_updated_at ON listings;
CREATE TRIGGER trg_listings_set_updated_at
  BEFORE UPDATE ON listings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_demands_set_updated_at ON demands;
CREATE TRIGGER trg_demands_set_updated_at
  BEFORE UPDATE ON demands
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_claims_set_updated_at ON claims;
CREATE TRIGGER trg_claims_set_updated_at
  BEFORE UPDATE ON claims
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_email_deliveries_set_updated_at ON email_deliveries;
CREATE TRIGGER trg_email_deliveries_set_updated_at
  BEFORE UPDATE ON email_deliveries
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_platform_settings_set_updated_at ON platform_settings;
CREATE TRIGGER trg_platform_settings_set_updated_at
  BEFORE UPDATE ON platform_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. platform_settings single row (R-12 / AMB-2)
-- -----------------------------------------------------------------------------
INSERT INTO platform_settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. impact_stats view (U4/U14/U19)
-- -----------------------------------------------------------------------------
-- Rules honoured:
--   * Only claims.status = 'completed' with collected_at IS NOT NULL count.
--   * pickups = count(*), never filtered by weight.
--   * kg_rescued sums KNOWN collected_weight_kg only; NULL if all unknown.
--   * Unknown weight is distinct from zero.
--   * One claim contributes one pickup per owner side; platform totals must
--     query claims directly, never sum donor + recipient rows.
--   * No join to matches or demands, so no row multiplication.
--   * meals_saved = kg_rescued / platform_settings.kg_per_meal.
--
-- A5 NOTE: security_invoker is deliberately NOT set. A5 is "approved approach;
-- verification pending" and explicitly requires PostgreSQL compatibility
-- testing, successful base-table RLS tests and a grant/column review before
-- use. No base-table RLS exists yet, so setting security_invoker here would be
-- an unverified security claim. Do not add it without the A5 verification.
CREATE OR REPLACE VIEW impact_stats AS
WITH completed AS (
  SELECT
    c.id,
    c.listing_id,
    c.recipient_user_id,
    c.recipient_organisation_id,
    c.donor_organisation_id,
    c.collected_at,
    c.collected_weight_kg,
    l.donor_user_id,
    l.organisation_id AS donor_listing_organisation_id,
    date_trunc('month', c.collected_at)::date AS period_month
  FROM claims c
  JOIN listings l ON l.id = c.listing_id
  WHERE c.status = 'completed'
    AND c.collected_at IS NOT NULL
),
sides AS (
  -- Recipient side: one row per completed claim.
  SELECT
    recipient_user_id AS owner_user_id,
    recipient_organisation_id AS owner_organisation_id,
    'recipient'::text AS owner_side,
    period_month,
    collected_weight_kg
  FROM completed

  UNION ALL

  -- Donor side: one row per completed claim.
  SELECT
    donor_user_id AS owner_user_id,
    donor_listing_organisation_id AS owner_organisation_id,
    'donor'::text AS owner_side,
    period_month,
    collected_weight_kg
  FROM completed
)
SELECT
  s.owner_user_id,
  s.owner_organisation_id,
  s.owner_side,
  s.period_month,
  count(*)::bigint AS pickups,
  count(s.collected_weight_kg)::bigint AS pickups_with_known_weight,
  (count(*) - count(s.collected_weight_kg))::bigint AS pickups_with_unknown_weight,
  -- NULL when every pickup in the group has unknown weight (U14).
  sum(s.collected_weight_kg) AS kg_rescued,
  CASE
    WHEN sum(s.collected_weight_kg) IS NULL THEN NULL
    ELSE sum(s.collected_weight_kg) / ps.kg_per_meal
  END AS meals_saved,
  now() AS computed_at
FROM sides s
CROSS JOIN platform_settings ps
WHERE ps.id = 1
GROUP BY
  s.owner_user_id,
  s.owner_organisation_id,
  s.owner_side,
  s.period_month,
  ps.kg_per_meal;

COMMENT ON VIEW impact_stats IS
  'U4/U14/U19 impact reporting from completed claims only. A5 security_invoker '
  'deliberately not set pending A5 verification. Platform totals must query '
  'claims directly, never sum donor + recipient rows.';

COMMIT;
