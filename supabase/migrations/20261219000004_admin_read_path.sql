-- =============================================================================
-- CSE327 Smart Food Waste Exchange — admin read path (Admin session 1)
-- =============================================================================
-- Authorized by the Project Lead on 19 December 2026 ("Authorize as written",
-- AD1-AD4). Test project only.
--
-- Adds two read-only SECURITY DEFINER functions in app_private (owner postgres,
-- search_path ''), following pending_listings(). EXECUTE: app_backend only.
--   admin_overview  totals, categories, latest donations and registrations
--   admin_claims    the 200 newest reservations
--
-- Both first check that the caller (app.user_id) is an active administrator.
-- They never return emails, phone numbers, addresses, pickup codes or any
-- other pickup-code data.
--
-- Reserved food whose hold has ended is reported as 'expired' even if the
-- clean-up (expire_stale_claims) has not run yet. Nothing is changed.
--
-- Errors: SQLSTATE P0001 with a fixed MESSAGE key.
-- Does NOT do: no table grant, no policy, no write, no change to existing
-- objects or data. Does not settle DEC-1. Re-runnable (CREATE OR REPLACE).
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION app_private.admin_overview()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.users u
        WHERE u.id = v_user AND u.role = 'admin' AND u.account_status = 'active') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'admin_only';
  END IF;

  RETURN (
    -- A draft counts once the donor has sent it for review.
    WITH donations AS (
      SELECT l.id, l.title, l.category, l.quantity_total, l.quantity_unit,
             l.available_quantity, l.status, l.review_status, l.safe_until,
             COALESCE(l.submitted_at, l.created_at) AS created, l.donor_user_id
        FROM public.listings l
       WHERE l.status <> 'draft' OR l.submitted_at IS NOT NULL
    ), active_claims AS (
      SELECT count(*) AS n FROM public.claims c
       WHERE c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation')
         AND c.expires_at >= now()
    )
    SELECT jsonb_build_object(
      'users', (SELECT count(*) FROM public.users),
      'donations', (SELECT count(*) FROM donations),
      'pending_reviews', (SELECT count(*) FROM donations d
                           WHERE d.status = 'draft' AND d.review_status = 'pending'),
      'active_reservations', (SELECT n FROM active_claims),
      'completed_collections', (SELECT count(*) FROM public.claims c
                                 WHERE c.status = 'completed'),
      'categories', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('category', g.category, 'count', g.n)
                         ORDER BY g.n DESC, g.category)
          FROM (SELECT d.category, count(*) AS n FROM donations d GROUP BY d.category) g
      ), '[]'::jsonb),
      'recent_donations', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
                 'id', r.id, 'title', r.title, 'category', r.category,
                 'quantity_total', r.quantity_total, 'quantity_unit', r.quantity_unit,
                 'available_quantity', r.available_quantity, 'status', r.status,
                 'review_status', r.review_status, 'safe_until', r.safe_until,
                 'created_at', r.created, 'donor_name', u.full_name)
               ORDER BY r.created DESC, r.id)
          FROM (SELECT * FROM donations d ORDER BY d.created DESC, d.id LIMIT 6) r
          JOIN public.users u ON u.id = r.donor_user_id
      ), '[]'::jsonb),
      'recent_users', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
                 'id', r.id, 'full_name', r.full_name, 'role', r.role,
                 'account_status', r.account_status, 'created_at', r.created_at)
               ORDER BY r.created_at DESC, r.id)
          FROM (SELECT * FROM public.users u ORDER BY u.created_at DESC, u.id LIMIT 6) r
      ), '[]'::jsonb)
    )
  );
END
$$;

CREATE OR REPLACE FUNCTION app_private.admin_claims()
RETURNS TABLE (
  id uuid, status text, quantity_reserved numeric, quantity_unit text,
  reserved_at timestamptz, expires_at timestamptz, collected_at timestamptz,
  listing_title text, donor_name text, recipient_name text,
  recipient_organisation_name text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.users u
        WHERE u.id = v_user AND u.role = 'admin' AND u.account_status = 'active') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'admin_only';
  END IF;

  RETURN QUERY
    SELECT c.id,
           CASE WHEN c.expires_at < now()
                 AND c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation')
                THEN 'expired' ELSE c.status::text END,
           c.quantity_reserved, l.quantity_unit,
           c.reserved_at, c.expires_at, c.collected_at,
           l.title, d.full_name, r.full_name, c.recipient_organisation_name
      FROM public.claims c
      JOIN public.listings l ON l.id = c.listing_id
      JOIN public.users d ON d.id = l.donor_user_id
      JOIN public.users r ON r.id = c.recipient_user_id
     ORDER BY c.reserved_at DESC, c.id
     LIMIT 200;
END
$$;

ALTER FUNCTION app_private.admin_overview() OWNER TO postgres;
ALTER FUNCTION app_private.admin_claims() OWNER TO postgres;

REVOKE ALL ON FUNCTION app_private.admin_overview(), app_private.admin_claims()
  FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.admin_overview(), app_private.admin_claims()
  TO app_backend;

COMMIT;
