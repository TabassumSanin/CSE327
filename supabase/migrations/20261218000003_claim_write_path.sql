-- =============================================================================
-- CSE327 Smart Food Waste Exchange — claim write path (claims session 1)
-- =============================================================================
-- Authorized under claims session 1 (plan Revision 1, D1–D10 as recommended,
-- amendment Revision 2: A-1 to A-3), 18 December 2026. Test project only.
--
-- What this does:
--   * Creates schema app_private (owner postgres). PUBLIC gets nothing;
--     app_backend gets USAGE only.
--   * Adds 5 SECURITY DEFINER functions (owner postgres, search_path ''):
--       create_claim, confirm_claim, cancel_claim, expire_stale_claims
--       (D2, U1/U2 lifecycle) and has_active_claim (D6 helper for P13).
--     EXECUTE is revoked from PUBLIC, anon, authenticated and service_role
--     and granted to app_backend only.
--   * Adds policy P13 listings_select_claimant (D6).
--
-- Rules the functions enforce (DATABASE_DESIGN_DECISIONS.md §4, §8.3, §14):
--   * Lock order: listing row first, then claim row, always.
--   * One active claim per listing (uq_active_claim_listing is the backstop).
--   * Quantity is held at creation, never re-reserved on confirm, and
--     released exactly once (guarded UPDATE ... RETURNING).
--   * Organisation claims only (Stage 4B.1 D7): recipient role, active
--     account, active membership, verified and not deactivated organisation.
--   * Organisation names are snapshotted on the claim (U13).
--   * Every transition writes one activity_logs row (D7).
--   * A-2: a claim whose release fails stays active, is logged once as
--     claim_expiry_failed, and never fails the caller's request.
--
-- Error contract (the backend maps MESSAGE keys, never forwards DB text):
--   SQLSTATE P0001 with MESSAGE one of
--     claim_no_identity, claim_org_required, claim_not_eligible,
--     claim_listing_not_found, claim_listing_unavailable,
--     claim_listing_reserved, claim_bad_quantity, claim_not_found,
--     claim_bad_reason
--   confirm_claim / cancel_claim RETURN a status word instead of raising for
--   stale state, so an expiry done in the same call is committed.
--
-- What this does NOT do, deliberately:
--   * No INSERT/UPDATE/DELETE grant on any table to app_backend.
--   * No change to existing policies P1–P12 or existing grants.
--   * No pickup codes, completion, remainder listings, notifications,
--     matches, admin override or pg_cron.
--   * No data changes. The A-1 counter repair is a separate, logged,
--     one-time statement run in Phase C.
--
-- Re-runnable: CREATE OR REPLACE / IF NOT EXISTS / DROP POLICY IF EXISTS.
-- =============================================================================

BEGIN;

-- 1. Schema ------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS app_private AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC;
GRANT USAGE ON SCHEMA app_private TO app_backend;

COMMENT ON SCHEMA app_private IS
  'CSE327 claims session 1 (D2): SECURITY DEFINER claim functions. Not exposed through the Data API. app_backend has USAGE only.';

-- 2. expire_stale_claims ------------------------------------------------------
-- Expires active claims whose deadline has passed and releases each hold
-- exactly once. With p_listing it handles only that listing (callers that
-- already hold the listing lock). Listings locked by another transaction are
-- skipped; that transaction or a later call handles them.

CREATE OR REPLACE FUNCTION app_private.expire_stale_claims(p_listing uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_listing uuid;
  v_claim   record;
  v_count   integer := 0;
BEGIN
  FOR v_listing IN
    SELECT DISTINCT c.listing_id
      FROM public.claims c
     WHERE c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation')
       AND c.expires_at < now()
       AND (p_listing IS NULL OR c.listing_id = p_listing)
  LOOP
    -- Lock order: listing first.
    PERFORM 1 FROM public.listings l WHERE l.id = v_listing FOR UPDATE SKIP LOCKED;
    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    FOR v_claim IN
      SELECT c.id
        FROM public.claims c
       WHERE c.listing_id = v_listing
         AND c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation')
         AND c.expires_at < now()
    LOOP
      DECLARE
        v_qty numeric;
      BEGIN
        UPDATE public.claims c
           SET status = 'expired'
         WHERE c.id = v_claim.id
           AND c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation')
           AND c.expires_at < now()
        RETURNING c.quantity_reserved INTO v_qty;

        IF FOUND THEN
          UPDATE public.listings l
             SET reserved_quantity = l.reserved_quantity - v_qty
           WHERE l.id = v_listing;

          INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
          VALUES (NULL, NULL, 'claim_expired', 'claim', v_claim.id,
                  jsonb_build_object('listing_id', v_listing, 'quantity_released', v_qty));
          v_count := v_count + 1;
        END IF;
      EXCEPTION
        WHEN check_violation OR not_null_violation THEN
          -- A-2: never fail the caller; record the problem once.
          IF NOT EXISTS (SELECT 1 FROM public.activity_logs a
                          WHERE a.entity_id = v_claim.id
                            AND a.action = 'claim_expiry_failed') THEN
            INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
            VALUES (NULL, NULL, 'claim_expiry_failed', 'claim', v_claim.id,
                    jsonb_build_object('listing_id', v_listing, 'sqlstate', SQLSTATE));
          END IF;
      END;
    END LOOP;
  END LOOP;

  RETURN v_count;
END
$$;

-- 3. create_claim -------------------------------------------------------------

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
  IF NOT EXISTS (SELECT 1 FROM public.users u
                  WHERE u.id = v_user AND u.role = 'recipient'
                    AND u.account_status = 'active') THEN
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

-- 4. confirm_claim ------------------------------------------------------------
-- Returns 'reserved', or 'expired' / 'not_provisional' / 'pickup_ended' for
-- stale state (the backend answers 409 after the transaction commits).

CREATE OR REPLACE FUNCTION app_private.confirm_claim(p_claim uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user     uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_listing  uuid;
  v_status   text;
  v_deadline timestamptz;
  v_grace    integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_no_identity';
  END IF;

  SELECT c.listing_id INTO v_listing
    FROM public.claims c WHERE c.id = p_claim AND c.recipient_user_id = v_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_not_found';
  END IF;

  PERFORM 1 FROM public.listings l WHERE l.id = v_listing FOR UPDATE;
  PERFORM app_private.expire_stale_claims(v_listing);

  SELECT c.status::text INTO v_status FROM public.claims c WHERE c.id = p_claim FOR UPDATE;
  IF v_status = 'expired' THEN
    RETURN 'expired';
  ELSIF v_status <> 'provisional' THEN
    RETURN 'not_provisional';
  END IF;

  SELECT s.pickup_grace_minutes INTO v_grace FROM public.platform_settings s WHERE s.id = 1;
  SELECT l.pickup_end + make_interval(mins => coalesce(v_grace, 15)) INTO v_deadline
    FROM public.listings l WHERE l.id = v_listing;
  IF v_deadline IS NULL OR v_deadline <= now() THEN
    RETURN 'pickup_ended';
  END IF;

  UPDATE public.claims c
     SET status = 'reserved', expires_at = v_deadline
   WHERE c.id = p_claim AND c.status = 'provisional';

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'recipient', 'claim_confirmed', 'claim', p_claim,
          jsonb_build_object('listing_id', v_listing, 'expires_at', v_deadline));

  RETURN 'reserved';
END
$$;

-- 5. cancel_claim -------------------------------------------------------------
-- Returns 'cancelled', or 'not_active' when nothing was released.

CREATE OR REPLACE FUNCTION app_private.cancel_claim(p_claim uuid, p_reason text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user    uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_reason  text := btrim(coalesce(p_reason, ''));
  v_listing uuid;
  v_qty     numeric;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_no_identity';
  END IF;
  IF char_length(v_reason) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_bad_reason';
  END IF;

  SELECT c.listing_id INTO v_listing
    FROM public.claims c WHERE c.id = p_claim AND c.recipient_user_id = v_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_not_found';
  END IF;

  PERFORM 1 FROM public.listings l WHERE l.id = v_listing FOR UPDATE;
  PERFORM app_private.expire_stale_claims(v_listing);

  UPDATE public.claims c
     SET status = 'cancelled', cancelled_at = now(), cancellation_reason = v_reason
   WHERE c.id = p_claim
     AND c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation')
  RETURNING c.quantity_reserved INTO v_qty;
  IF NOT FOUND THEN
    RETURN 'not_active';
  END IF;

  UPDATE public.listings l
     SET reserved_quantity = l.reserved_quantity - v_qty
   WHERE l.id = v_listing;

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'recipient', 'claim_cancelled', 'claim', p_claim,
          jsonb_build_object('listing_id', v_listing, 'quantity_released', v_qty));

  RETURN 'cancelled';
END
$$;

-- 6. has_active_claim (P13 helper) --------------------------------------------
-- Reads claims without RLS so the listings policy never recurses through
-- claims_select_donor (P9), which reads listings.

CREATE OR REPLACE FUNCTION app_private.has_active_claim(p_listing uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.claims c
     WHERE c.listing_id = p_listing
       AND c.recipient_user_id = nullif(current_setting('app.user_id', true), '')::uuid
       AND c.status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation'))
$$;

-- 7. Function ownership and EXECUTE -------------------------------------------

ALTER FUNCTION app_private.expire_stale_claims(uuid) OWNER TO postgres;
ALTER FUNCTION app_private.create_claim(uuid, numeric) OWNER TO postgres;
ALTER FUNCTION app_private.confirm_claim(uuid) OWNER TO postgres;
ALTER FUNCTION app_private.cancel_claim(uuid, text) OWNER TO postgres;
ALTER FUNCTION app_private.has_active_claim(uuid) OWNER TO postgres;

REVOKE ALL ON FUNCTION app_private.expire_stale_claims(uuid),
                       app_private.create_claim(uuid, numeric),
                       app_private.confirm_claim(uuid),
                       app_private.cancel_claim(uuid, text),
                       app_private.has_active_claim(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.expire_stale_claims(uuid),
                          app_private.create_claim(uuid, numeric),
                          app_private.confirm_claim(uuid),
                          app_private.cancel_claim(uuid, text),
                          app_private.has_active_claim(uuid)
  TO app_backend;

-- 8. P13 listings: listings the caller holds an active claim on (D6) ----------

DROP POLICY IF EXISTS listings_select_claimant ON public.listings;
CREATE POLICY listings_select_claimant ON public.listings
  AS PERMISSIVE FOR SELECT TO app_backend
  USING (app_private.has_active_claim(id));

COMMIT;
