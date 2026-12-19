-- =============================================================================
-- CSE327 Smart Food Waste Exchange — SRS gap closing
-- =============================================================================
-- Authorized by the Project Lead on 19 December 2026 ("Authorize P1-P7").
-- Test project only.
--
-- Changes two existing functions (same signature, owner and grants):
--   submit_listing   safe-time limits follow SRS 4.2.4 (replaces demo values D6)
--   create_claim     at most 3 active claims per recipient (BR-SRS-30)
-- Adds ten functions (EXECUTE: app_backend only):
--   cancel_listing, create_demand, my_demands, close_demand,
--   decide_membership with a written reason, admin_users, set_account_status,
--   admin_report, admin_donations, my_notifications
--
-- The older decide_membership(uuid, boolean) stays until the new backend is
-- online; the new backend does not call it.
--
-- Errors: SQLSTATE P0001 with a fixed MESSAGE key.
-- Does NOT do: no table grant, no policy, no change to existing data.
-- Re-runnable (CREATE OR REPLACE). Lock order: user, listing, claim.
-- =============================================================================

BEGIN;

-- 1. submit_listing (changed) -------------------------------------------------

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
  -- The lock makes this wait for an administrator who is suspending the donor.
  PERFORM 1 FROM public.users u
    WHERE u.id = v_user AND u.role = 'donor' AND u.account_status = 'active'
    FOR SHARE;
  IF NOT FOUND THEN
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

  -- SRS 4.2.4 (BR-SRS-47): hours after preparation, by food type.
  v_hours := CASE p_category
    WHEN 'cooked_meals' THEN
      CASE WHEN (p_storage = 'hot_holding' AND coalesce(p_temperature, 60) >= 60)
             OR (p_storage IN ('refrigerated', 'frozen') AND p_temperature <= 5)
           THEN 4 ELSE 2 END
    WHEN 'bakery'       THEN 12
    WHEN 'raw_produce'  THEN 24
    WHEN 'beverages'    THEN 6
    WHEN 'packaged'     THEN 4320
  END;
  IF p_category IS NULL OR v_hours IS NULL
     OR p_storage IS NULL
     OR p_storage NOT IN ('ambient', 'hot_holding', 'refrigerated', 'frozen') THEN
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

-- 2. create_claim (changed) ----------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.create_claim(p_listing uuid, p_quantity numeric)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user       uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_org        uuid := nullif(current_setting('app.org_id', true), '')::uuid;
  v_org_name   text;
  v_donor_org  text;
  v_listing    public.listings%ROWTYPE;
  v_hold       integer;
  v_grace      integer;
  v_claim      uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_no_identity';
  END IF;
  IF v_org IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_org_required';
  END IF;

  -- Eligibility (D3), re-checked here; the API checks are not trusted alone.
  -- The lock also counts this person's claims one request at a time.
  PERFORM 1 FROM public.users u
    WHERE u.id = v_user AND u.role = 'recipient' AND u.account_status = 'active'
    FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_not_eligible';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organisation_members m
                  WHERE m.user_id = v_user AND m.organisation_id = v_org
                    AND m.status = 'active') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_not_eligible';
  END IF;
  SELECT o.name INTO v_org_name
    FROM public.organisations o
   WHERE o.id = v_org AND o.verification_status = 'verified'
     AND o.deactivated_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_not_eligible';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity <> round(p_quantity, 2) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_bad_quantity';
  END IF;

  -- BR-SRS-30: at most 3 active claims per recipient.
  IF (SELECT count(*) FROM public.claims c
       WHERE c.recipient_user_id = v_user AND c.expires_at >= now()
         AND c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation'))
     >= coalesce((SELECT s.max_active_claims FROM public.platform_settings s WHERE s.id = 1), 3) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_limit_reached';
  END IF;

  -- Lock the listing first.
  SELECT * INTO v_listing FROM public.listings l WHERE l.id = p_listing FOR UPDATE;
  IF NOT FOUND OR v_listing.status <> 'published' OR v_listing.review_status <> 'approved' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_listing_not_found';
  END IF;

  SELECT s.claim_hold_minutes, s.pickup_grace_minutes INTO v_hold, v_grace
    FROM public.platform_settings s WHERE s.id = 1;
  v_hold := coalesce(v_hold, 15);
  v_grace := coalesce(v_grace, 15);

  IF (v_listing.safe_until IS NOT NULL AND v_listing.safe_until <= now())
     OR v_listing.pickup_end IS NULL
     OR v_listing.pickup_end + make_interval(mins => v_grace) <= now() THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_listing_unavailable';
  END IF;

  -- Release any stale hold on this listing (we already hold its lock).
  IF app_private.expire_stale_claims(p_listing) > 0 THEN
    SELECT * INTO v_listing FROM public.listings l WHERE l.id = p_listing;
  END IF;

  IF EXISTS (SELECT 1 FROM public.claims c
              WHERE c.listing_id = p_listing
                AND c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation')) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_listing_reserved';
  END IF;

  IF p_quantity > v_listing.available_quantity THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_bad_quantity';
  END IF;

  IF v_listing.organisation_id IS NOT NULL THEN
    SELECT o.name INTO v_donor_org FROM public.organisations o WHERE o.id = v_listing.organisation_id;
  END IF;

  UPDATE public.listings l
     SET reserved_quantity = l.reserved_quantity + p_quantity
   WHERE l.id = p_listing;

  INSERT INTO public.claims (
    listing_id, recipient_user_id, recipient_organisation_id, donor_organisation_id,
    recipient_organisation_name, donor_organisation_name, quantity_reserved,
    status, reserved_at, expires_at)
  VALUES (
    p_listing, v_user, v_org, v_listing.organisation_id,
    v_org_name, v_donor_org, p_quantity,
    'provisional', now(), now() + make_interval(mins => v_hold))
  RETURNING id INTO v_claim;

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'recipient', 'claim_created', 'claim', v_claim,
          jsonb_build_object('listing_id', p_listing, 'quantity', p_quantity,
                             'organisation_id', v_org));

  RETURN v_claim;
END
$$;

-- 3. cancel_listing (UC-05 A1) ------------------------------------------------
-- The donor withdraws a listing that is waiting or published. An active claim
-- is cancelled and its hold released in the same transaction.

CREATE OR REPLACE FUNCTION app_private.cancel_listing(p_listing uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_reason  text := btrim(coalesce(p_reason, ''));
  v_listing public.listings%ROWTYPE;
  v_claims  integer;
BEGIN
  IF char_length(v_reason) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_bad_cancel_reason';
  END IF;
  SELECT l.* INTO v_listing
    FROM public.listings l JOIN public.users u ON u.id = l.donor_user_id
   WHERE l.id = p_listing AND l.donor_user_id = v_user
     AND u.role = 'donor' AND u.account_status = 'active'
     FOR UPDATE OF l;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_not_found';
  END IF;
  IF v_listing.submitted_at IS NULL OR v_listing.safe_until <= now()
     OR NOT (v_listing.status = 'published'
             OR (v_listing.status = 'draft' AND v_listing.review_status = 'pending')) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'listing_not_open';
  END IF;

  UPDATE public.claims c
     SET status = 'cancelled', cancelled_at = now(),
         cancellation_reason = 'The donor withdrew this food'
   WHERE c.listing_id = p_listing AND c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation');
  GET DIAGNOSTICS v_claims = ROW_COUNT;

  UPDATE public.listings l
     SET status = 'cancelled', cancelled_at = now(), cancellation_reason = v_reason,
         reserved_quantity = 0
   WHERE l.id = p_listing;

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'donor', 'listing_cancelled', 'listing', p_listing,
          jsonb_build_object('claims_cancelled', v_claims));
END
$$;

-- 4. create_demand (UC-06) ----------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.create_demand(
  p_category text, p_quantity numeric, p_unit text, p_urgency text,
  p_dietary text[], p_needed_by timestamptz, p_transport text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_org   uuid;
  v_max   integer;
  v_hours integer;
  v_id    uuid;
BEGIN
  -- The row lock counts this person's open demands one request at a time.
  PERFORM 1 FROM public.users u
    WHERE u.id = v_user AND u.role = 'recipient' AND u.account_status = 'active'
    FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'demand_not_recipient';
  END IF;
  SELECT m.organisation_id INTO v_org
    FROM public.organisation_members m JOIN public.organisations o ON o.id = m.organisation_id
   WHERE m.user_id = v_user AND m.status = 'active'
     AND o.verification_status = 'verified' AND o.deactivated_at IS NULL
   ORDER BY m.joined_at, m.id LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'demand_no_organisation';
  END IF;

  IF p_category IS NULL
     OR p_category NOT IN ('cooked_meals', 'bakery', 'packaged', 'raw_produce', 'beverages')
     OR p_quantity IS NULL OR p_quantity <= 0 OR p_quantity > 100000
     OR p_quantity <> round(p_quantity, 2)
     OR p_unit IS NULL
     OR p_urgency IS NULL OR p_urgency NOT IN ('low', 'normal', 'high', 'urgent')
     OR p_dietary IS NULL OR cardinality(p_dietary) > 12
     OR (p_transport IS NOT NULL AND p_transport NOT IN ('van', 'bike', 'on_foot')) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'demand_invalid';
  END IF;
  IF p_needed_by IS NOT NULL AND p_needed_by <= now() THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'demand_time_past';
  END IF;

  SELECT s.max_open_demands, s.demand_expiry_hours INTO v_max, v_hours
    FROM public.platform_settings s WHERE s.id = 1;
  IF (SELECT count(*) FROM public.demands d
       WHERE d.recipient_user_id = v_user AND d.status = 'open' AND d.expires_at > now())
     >= coalesce(v_max, 3) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'demand_limit_reached';
  END IF;

  BEGIN
    INSERT INTO public.demands (
      recipient_user_id, organisation_id, title, category, quantity_needed,
      quantity_unit, urgency, dietary_needs, needed_by, transport_notes, expires_at)
    VALUES (
      v_user, v_org, initcap(replace(p_category, '_', ' ')), p_category, p_quantity,
      p_unit, p_urgency::public.urgency_level, p_dietary, p_needed_by, p_transport,
      now() + make_interval(hours => coalesce(v_hours, 24)))
    RETURNING id INTO v_id;
  EXCEPTION
    WHEN check_violation THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'demand_invalid';
  END;

  -- activity_logs has no 'demand' entity type, so the entry belongs to the person.
  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'recipient', 'demand_posted', 'user', v_user, jsonb_build_object('demand_id', v_id));
  RETURN v_id;
END
$$;

-- 5. my_demands ---------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.my_demands()
RETURNS TABLE (id uuid, category text, quantity_needed numeric, quantity_unit text,
               urgency text, dietary_needs text[], needed_by timestamptz, transport text,
               status text, expires_at timestamptz, created_at timestamptz)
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
        WHERE u.id = v_user AND u.role = 'recipient' AND u.account_status = 'active') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'demand_not_recipient';
  END IF;
  RETURN QUERY
    SELECT d.id, d.category, d.quantity_needed, d.quantity_unit, d.urgency::text,
           d.dietary_needs, d.needed_by, d.transport_notes,
           CASE WHEN d.status = 'open' AND d.expires_at <= now() THEN 'expired' ELSE d.status::text END,
           d.expires_at, d.created_at
      FROM public.demands d
     WHERE d.recipient_user_id = v_user
     ORDER BY d.created_at DESC, d.id
     LIMIT 50;
END
$$;

-- 6. close_demand -------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.close_demand(p_demand uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
BEGIN
  UPDATE public.demands d SET status = 'closed'
   WHERE d.id = p_demand AND d.recipient_user_id = v_user
     AND d.status = 'open' AND d.expires_at > now();
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'demand_not_open';
  END IF;
  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'recipient', 'demand_closed', 'user', v_user, jsonb_build_object('demand_id', p_demand));
END
$$;

-- 7. decide_membership with a reason (BR-SRS-05) ------------------------------

CREATE OR REPLACE FUNCTION app_private.decide_membership(
  p_membership uuid, p_approve boolean, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_reason text := btrim(coalesce(p_reason, ''));
BEGIN
  IF p_approve IS NOT TRUE AND char_length(v_reason) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_bad_reason';
  END IF;
  -- The older function checks the administrator, decides once and logs.
  PERFORM app_private.decide_membership(p_membership, p_approve);
  IF p_approve IS NOT TRUE THEN
    UPDATE public.organisation_members m SET decision_note = v_reason WHERE m.id = p_membership;
  END IF;
END
$$;

-- 8. admin_users --------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.admin_users()
RETURNS TABLE (id uuid, full_name text, role text, account_status text,
               organisations text, created_at timestamptz)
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
    SELECT u.id, u.full_name, u.role::text, u.account_status::text,
           (SELECT string_agg(o.name, ', ' ORDER BY o.name)
              FROM public.organisation_members m JOIN public.organisations o ON o.id = m.organisation_id
             WHERE m.user_id = u.id AND m.status = 'active'),
           u.created_at
      FROM public.users u
     ORDER BY u.created_at DESC, u.id
     LIMIT 500;
END
$$;

-- 9. set_account_status (UC-14) -----------------------------------------------
-- Suspends or reactivates a donor or recipient. Suspending also cancels that
-- person's open listings, claims and demands (UC-14 A1). Reactivating does not
-- bring them back.

CREATE OR REPLACE FUNCTION app_private.set_account_status(
  p_user uuid, p_suspend boolean, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_reason   text := btrim(coalesce(p_reason, ''));
  v_target   public.users%ROWTYPE;
  v_row      record;
  v_qty      numeric;
  v_listings integer := 0;
  v_claims   integer := 0;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.users u
        WHERE u.id = v_user AND u.role = 'admin' AND u.account_status = 'active') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'admin_only';
  END IF;
  IF p_suspend IS NULL OR char_length(v_reason) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'user_bad_reason';
  END IF;
  SELECT * INTO v_target FROM public.users u WHERE u.id = p_user FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'user_not_found';
  END IF;
  IF v_target.role = 'admin' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'user_is_admin';
  END IF;
  IF v_target.account_status <> (CASE WHEN p_suspend THEN 'active' ELSE 'suspended' END)::public.account_status THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'user_status_changed';
  END IF;

  UPDATE public.users u
     SET account_status = (CASE WHEN p_suspend THEN 'suspended' ELSE 'active' END)::public.account_status
   WHERE u.id = p_user;

  IF p_suspend THEN
    FOR v_row IN
      SELECT l.id FROM public.listings l
       WHERE l.donor_user_id = p_user
         AND (l.status = 'published'
              OR (l.status = 'draft' AND l.review_status = 'pending' AND l.submitted_at IS NOT NULL))
       ORDER BY l.id FOR UPDATE
    LOOP
      UPDATE public.claims c
         SET status = 'cancelled', cancelled_at = now(),
             cancellation_reason = 'The donor account was suspended'
       WHERE c.listing_id = v_row.id AND c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation');
      GET DIAGNOSTICS v_qty = ROW_COUNT;
      v_claims := v_claims + v_qty;
      UPDATE public.listings l
         SET status = 'cancelled', cancelled_at = now(), reserved_quantity = 0,
             cancellation_reason = 'The donor account was suspended'
       WHERE l.id = v_row.id;
      v_listings := v_listings + 1;
    END LOOP;

    FOR v_row IN
      SELECT l.id FROM public.listings l
       WHERE EXISTS (SELECT 1 FROM public.claims c
                      WHERE c.listing_id = l.id AND c.recipient_user_id = p_user AND c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation'))
       ORDER BY l.id FOR UPDATE
    LOOP
      UPDATE public.claims c
         SET status = 'cancelled', cancelled_at = now(),
             cancellation_reason = 'The recipient account was suspended'
       WHERE c.listing_id = v_row.id AND c.recipient_user_id = p_user AND c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation')
      RETURNING c.quantity_reserved INTO v_qty;
      IF FOUND THEN
        UPDATE public.listings l SET reserved_quantity = l.reserved_quantity - v_qty WHERE l.id = v_row.id;
        v_claims := v_claims + 1;
      END IF;
    END LOOP;

    UPDATE public.demands d SET status = 'closed'
     WHERE d.recipient_user_id = p_user AND d.status = 'open';
  END IF;

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'admin', CASE WHEN p_suspend THEN 'account_suspended' ELSE 'account_reactivated' END,
          'user', p_user,
          jsonb_build_object('reason', v_reason, 'listings_cancelled', v_listings,
                             'claims_cancelled', v_claims));
END
$$;

-- 10. admin_report (UC-13, admin totals) --------------------------------------
-- Only completed pickups count. Unknown weight is never estimated
-- (BR-SRS-41 to 43). Meals = kg / kg_per_meal (BR-SRS-40).

CREATE OR REPLACE FUNCTION app_private.admin_report()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_kg_per_meal numeric;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.users u
        WHERE u.id = v_user AND u.role = 'admin' AND u.account_status = 'active') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'admin_only';
  END IF;
  SELECT s.kg_per_meal INTO v_kg_per_meal FROM public.platform_settings s WHERE s.id = 1;
  v_kg_per_meal := coalesce(v_kg_per_meal, 0.4);

  RETURN (
    WITH done AS (
      SELECT c.collected_at, c.collected_weight_kg AS kg
        FROM public.claims c WHERE c.status = 'completed'
    ), months AS (
      SELECT generate_series(
               date_trunc('month', now() AT TIME ZONE 'Asia/Dhaka') - interval '5 months',
               date_trunc('month', now() AT TIME ZONE 'Asia/Dhaka'), interval '1 month') AS m
    )
    SELECT jsonb_build_object(
      'pickups', (SELECT count(*) FROM done),
      'kg', (SELECT coalesce(sum(kg), 0) FROM done),
      'meals', (SELECT floor(coalesce(sum(kg), 0) / v_kg_per_meal) FROM done),
      'without_weight', (SELECT count(*) FROM done WHERE kg IS NULL),
      'kg_per_meal', v_kg_per_meal,
      'donors', (SELECT count(*) FROM public.users u WHERE u.role = 'donor' AND u.account_status = 'active'),
      'recipients', (SELECT count(*) FROM public.users u WHERE u.role = 'recipient' AND u.account_status = 'active'),
      'organisations', (SELECT count(*) FROM public.organisations o
                         WHERE o.verification_status = 'verified' AND o.deactivated_at IS NULL),
      'months', (SELECT jsonb_agg(jsonb_build_object(
                   'month', to_char(months.m, 'YYYY-MM'),
                   'pickups', (SELECT count(*) FROM done
                                WHERE date_trunc('month', done.collected_at AT TIME ZONE 'Asia/Dhaka') = months.m),
                   'kg', (SELECT coalesce(sum(done.kg), 0) FROM done
                           WHERE date_trunc('month', done.collected_at AT TIME ZONE 'Asia/Dhaka') = months.m))
                   ORDER BY months.m) FROM months)
    )
  );
END
$$;

-- 11. admin_donations ---------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.admin_donations()
RETURNS TABLE (id uuid, title text, category text, quantity_total numeric, quantity_unit text,
               available_quantity numeric, status text, review_status text,
               safe_until timestamptz, submitted_at timestamptz, donor_name text)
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
    SELECT l.id, l.title, l.category, l.quantity_total, l.quantity_unit,
           l.available_quantity, l.status::text, l.review_status::text,
           l.safe_until, coalesce(l.submitted_at, l.created_at), u.full_name
      FROM public.listings l JOIN public.users u ON u.id = l.donor_user_id
     WHERE l.status <> 'draft' OR l.submitted_at IS NOT NULL
     ORDER BY coalesce(l.submitted_at, l.created_at) DESC, l.id
     LIMIT 200;
END
$$;

-- 12. my_notifications (UC-12, in-app) ----------------------------------------
-- What happened to the caller's own food, reservations and requests during the
-- last 30 days (BR-SRS-38), read from activity_logs. The caller's own actions
-- are left out.

CREATE OR REPLACE FUNCTION app_private.my_notifications()
RETURNS TABLE (id text, action text, subject text, created_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_role text;
BEGIN
  SELECT u.role::text INTO v_role FROM public.users u
   WHERE u.id = v_user AND u.account_status = 'active';
  IF v_role IS NULL OR v_role NOT IN ('donor', 'recipient') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'notification_not_allowed';
  END IF;
  RETURN QUERY
    SELECT a.id::text, a.action, x.subject, a.created_at
      FROM public.activity_logs a
      CROSS JOIN LATERAL (
        SELECT l.title AS subject FROM public.listings l
         WHERE a.entity_type = 'listing' AND l.id = a.entity_id AND v_role = 'donor' AND l.donor_user_id = v_user
        UNION ALL
        SELECT l.title FROM public.claims c JOIN public.listings l ON l.id = c.listing_id
         WHERE a.entity_type = 'claim' AND c.id = a.entity_id
           AND ((v_role = 'donor' AND l.donor_user_id = v_user)
                OR (v_role = 'recipient' AND c.recipient_user_id = v_user))
        UNION ALL
        SELECT l.title FROM public.claims c JOIN public.listings l ON l.id = c.listing_id
         WHERE a.entity_type = 'listing' AND a.action = 'listing_cancelled' AND l.id = a.entity_id
           AND v_role = 'recipient' AND c.recipient_user_id = v_user
           AND c.status = 'cancelled' AND c.cancelled_at = l.cancelled_at
        UNION ALL
        SELECT o.name FROM public.organisation_members m JOIN public.organisations o ON o.id = m.organisation_id
         WHERE a.entity_type = 'member' AND m.id = a.entity_id AND m.user_id = v_user
      ) x
     WHERE a.created_at > now() - interval '30 days'
       AND a.actor_user_id IS DISTINCT FROM v_user
       AND a.action IN ('listing_approved', 'listing_rejected', 'listing_cancelled', 'claim_created',
                        'claim_confirmed', 'claim_cancelled', 'claim_expired', 'claim_completed',
                        'membership_approved', 'membership_rejected')
     ORDER BY a.created_at DESC, a.id
     LIMIT 50;
END
$$;

-- 13. Ownership and EXECUTE ---------------------------------------------------

ALTER FUNCTION app_private.cancel_listing(uuid, text) OWNER TO postgres;
ALTER FUNCTION app_private.create_demand(text, numeric, text, text, text[], timestamptz, text) OWNER TO postgres;
ALTER FUNCTION app_private.my_demands() OWNER TO postgres;
ALTER FUNCTION app_private.close_demand(uuid) OWNER TO postgres;
ALTER FUNCTION app_private.decide_membership(uuid, boolean, text) OWNER TO postgres;
ALTER FUNCTION app_private.admin_users() OWNER TO postgres;
ALTER FUNCTION app_private.set_account_status(uuid, boolean, text) OWNER TO postgres;
ALTER FUNCTION app_private.admin_report() OWNER TO postgres;
ALTER FUNCTION app_private.admin_donations() OWNER TO postgres;
ALTER FUNCTION app_private.my_notifications() OWNER TO postgres;

REVOKE ALL ON FUNCTION
    app_private.cancel_listing(uuid, text),
    app_private.create_demand(text, numeric, text, text, text[], timestamptz, text),
    app_private.my_demands(),
    app_private.close_demand(uuid),
    app_private.decide_membership(uuid, boolean, text),
    app_private.admin_users(),
    app_private.set_account_status(uuid, boolean, text),
    app_private.admin_report(),
    app_private.admin_donations(),
    app_private.my_notifications()
  FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
    app_private.cancel_listing(uuid, text),
    app_private.create_demand(text, numeric, text, text, text[], timestamptz, text),
    app_private.my_demands(),
    app_private.close_demand(uuid),
    app_private.decide_membership(uuid, boolean, text),
    app_private.admin_users(),
    app_private.set_account_status(uuid, boolean, text),
    app_private.admin_report(),
    app_private.admin_donations(),
    app_private.my_notifications()
  TO app_backend;

COMMIT;
