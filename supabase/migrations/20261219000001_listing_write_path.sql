-- =============================================================================
-- CSE327 Smart Food Waste Exchange — listing submission and review
-- =============================================================================
-- Authorized under listings session 1 (plan Revision 1, D1–D7 as recommended).
-- Test project only.
--
-- Adds four SECURITY DEFINER functions in app_private (owner postgres,
-- search_path ''), following CL1-D2. EXECUTE goes to app_backend only:
--   submit_listing    an active donor submits food for review
--   pending_listings  an active admin reads the review queue
--   approve_listing   an active admin approves and publishes
--   reject_listing    an active admin rejects with a reason
--
-- Admin access (D3): the functions check users.role = 'admin' and an active
-- account. No admin RLS policy is added; DEC-1 stays open.
-- Safe-time limits (D6) are DEMO VALUES, not approved food-safety rules.
-- Photos (D5): the one-photo rule (design §5.4) is NOT enforced yet. This is a
-- temporary exception for the test environment.
--
-- Errors: SQLSTATE P0001 with a fixed MESSAGE key. The backend maps the keys
-- and never forwards database text.
--
-- Does NOT do: no table grant, no policy, no change to existing objects or
-- data, no edit, cancel or resubmit. Re-runnable (CREATE OR REPLACE).
-- =============================================================================

BEGIN;

-- 1. submit_listing -----------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.submit_listing(
  p_title text, p_description text, p_category text,
  p_quantity numeric, p_unit text, p_storage text, p_temperature numeric,
  p_allergens text[], p_prepared_at timestamptz, p_safe_until timestamptz,
  p_pickup_start timestamptz, p_pickup_end timestamptz,
  p_pickup_address text, p_pickup_instructions text, p_safety_declared boolean)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user    uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_hours   integer;
  v_rule    timestamptz;
  v_listing uuid;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.users u
        WHERE u.id = v_user AND u.role = 'donor' AND u.account_status = 'active') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_not_donor';
  END IF;

  IF p_safety_declared IS NOT TRUE
     OR p_quantity IS NULL OR p_quantity <= 0 OR p_quantity > 100000
     OR p_quantity <> round(p_quantity, 2)
     OR coalesce(btrim(p_title), '') = '' OR coalesce(btrim(p_pickup_address), '') = ''
     OR p_unit IS NULL OR coalesce(cardinality(p_allergens), 0) = 0
     OR p_prepared_at IS NULL OR p_safe_until IS NULL
     OR p_pickup_start IS NULL OR p_pickup_end IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_invalid';
  END IF;

  -- D6: hours after preparation. The category limit is for ambient storage.
  v_hours := CASE p_category
    WHEN 'cooked_meals' THEN 4
    WHEN 'bakery'       THEN 48
    WHEN 'raw_produce'  THEN 48
    WHEN 'beverages'    THEN 24
    WHEN 'packaged'     THEN 4320
  END;
  v_hours := CASE p_storage
    WHEN 'ambient'      THEN v_hours
    WHEN 'hot_holding'  THEN least(8, v_hours)
    WHEN 'refrigerated' THEN 72
    WHEN 'frozen'       THEN 720
  END;
  IF p_category IS NULL OR v_hours IS NULL
     OR p_category NOT IN ('cooked_meals', 'bakery', 'raw_produce', 'beverages', 'packaged') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_invalid';
  END IF;
  IF p_storage IN ('refrigerated', 'frozen') AND p_temperature IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_temperature_required';
  END IF;
  IF p_prepared_at > now() THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_prepared_in_future';
  END IF;

  v_rule := p_prepared_at + make_interval(hours => v_hours);
  IF p_safe_until <= now() OR p_safe_until <= p_prepared_at THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_safe_time_past';
  END IF;
  IF p_safe_until > v_rule THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_safe_time_too_long';
  END IF;
  IF p_pickup_start >= p_pickup_end OR p_pickup_end <= now()
     OR p_pickup_end > p_safe_until THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_bad_pickup';
  END IF;

  BEGIN
    INSERT INTO public.listings (
      donor_user_id, title, description, category, quantity_total, quantity_unit,
      total_weight_kg, storage_condition, temperature_c, temperature_checked_at,
      allergens, food_safety_declared, prepared_at, rule_safe_until, safe_until,
      pickup_start, pickup_end, pickup_address, pickup_instructions,
      status, review_status, submitted_at)
    VALUES (
      v_user, btrim(p_title), nullif(btrim(p_description), ''), p_category,
      p_quantity, p_unit, CASE WHEN p_unit = 'kg' THEN p_quantity END,
      p_storage, p_temperature, CASE WHEN p_temperature IS NOT NULL THEN now() END,
      p_allergens, true, p_prepared_at, v_rule, p_safe_until,
      p_pickup_start, p_pickup_end, btrim(p_pickup_address),
      nullif(btrim(p_pickup_instructions), ''),
      'draft', 'pending', now())
    RETURNING id INTO v_listing;
  EXCEPTION
    WHEN check_violation OR numeric_value_out_of_range THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_invalid';
  END;

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'donor', 'listing_submitted', 'listing', v_listing,
          jsonb_build_object('quantity', p_quantity, 'unit', p_unit,
                             'rule_hours', v_hours, 'photo_exception', 'listings session 1 D5'));

  RETURN v_listing;
END
$$;

-- 2. pending_listings ---------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.pending_listings()
RETURNS TABLE (
  id uuid, title text, description text, category text,
  quantity_total numeric, quantity_unit text, storage_condition text,
  temperature_c numeric, allergens text[], prepared_at timestamptz,
  rule_safe_until timestamptz, safe_until timestamptz,
  pickup_start timestamptz, pickup_end timestamptz, pickup_address text,
  submitted_at timestamptz, donor_name text, organisation_name text)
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
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_not_admin';
  END IF;

  RETURN QUERY
    SELECT l.id, l.title, l.description, l.category,
           l.quantity_total, l.quantity_unit, l.storage_condition,
           l.temperature_c, l.allergens, l.prepared_at,
           l.rule_safe_until, l.safe_until,
           l.pickup_start, l.pickup_end, l.pickup_address,
           l.submitted_at, u.full_name, o.name
      FROM public.listings l
      JOIN public.users u ON u.id = l.donor_user_id
      LEFT JOIN public.organisations o ON o.id = l.organisation_id
     WHERE l.status = 'draft' AND l.review_status = 'pending'
       AND l.submitted_at IS NOT NULL
     ORDER BY l.submitted_at DESC, l.id
     LIMIT 200;
END
$$;

-- 3. approve_listing ----------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.approve_listing(p_listing uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user    uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_listing public.listings%ROWTYPE;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.users u
        WHERE u.id = v_user AND u.role = 'admin' AND u.account_status = 'active') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_not_admin';
  END IF;

  SELECT * INTO v_listing FROM public.listings l WHERE l.id = p_listing FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_not_found';
  END IF;
  IF v_listing.status <> 'draft' OR v_listing.review_status <> 'pending'
     OR v_listing.submitted_at IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_not_pending';
  END IF;
  -- Approval never overrides food-safety limits (design §11.2).
  IF v_listing.safe_until <= now() OR v_listing.pickup_end <= now() THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_too_late';
  END IF;

  BEGIN
    UPDATE public.listings l
       SET status = 'published', review_status = 'approved',
           reviewed_by_user_id = v_user, reviewed_at = now(), published_at = now()
     WHERE l.id = p_listing;
  EXCEPTION
    WHEN check_violation THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_incomplete';
  END;

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'admin', 'listing_approved', 'listing', p_listing,
          jsonb_build_object('donor_user_id', v_listing.donor_user_id));
END
$$;

-- 4. reject_listing -----------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.reject_listing(p_listing uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user    uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_reason  text := btrim(coalesce(p_reason, ''));
  v_listing public.listings%ROWTYPE;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.users u
        WHERE u.id = v_user AND u.role = 'admin' AND u.account_status = 'active') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_not_admin';
  END IF;
  IF char_length(v_reason) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_bad_reason';
  END IF;

  SELECT * INTO v_listing FROM public.listings l WHERE l.id = p_listing FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_not_found';
  END IF;
  IF v_listing.status <> 'draft' OR v_listing.review_status <> 'pending'
     OR v_listing.submitted_at IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_not_pending';
  END IF;

  UPDATE public.listings l
     SET review_status = 'rejected', rejection_reason = v_reason,
         reviewed_by_user_id = v_user, reviewed_at = now()
   WHERE l.id = p_listing;

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'admin', 'listing_rejected', 'listing', p_listing,
          jsonb_build_object('donor_user_id', v_listing.donor_user_id, 'reason', v_reason));
END
$$;

-- 5. Ownership and EXECUTE ----------------------------------------------------

ALTER FUNCTION app_private.submit_listing(text, text, text, numeric, text, text, numeric, text[],
  timestamptz, timestamptz, timestamptz, timestamptz, text, text, boolean) OWNER TO postgres;
ALTER FUNCTION app_private.pending_listings() OWNER TO postgres;
ALTER FUNCTION app_private.approve_listing(uuid) OWNER TO postgres;
ALTER FUNCTION app_private.reject_listing(uuid, text) OWNER TO postgres;

REVOKE ALL ON FUNCTION
  app_private.submit_listing(text, text, text, numeric, text, text, numeric, text[],
    timestamptz, timestamptz, timestamptz, timestamptz, text, text, boolean),
  app_private.pending_listings(),
  app_private.approve_listing(uuid),
  app_private.reject_listing(uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
  app_private.submit_listing(text, text, text, numeric, text, text, numeric, text[],
    timestamptz, timestamptz, timestamptz, timestamptz, text, text, boolean),
  app_private.pending_listings(),
  app_private.approve_listing(uuid),
  app_private.reject_listing(uuid, text)
  TO app_backend;

COMMIT;
