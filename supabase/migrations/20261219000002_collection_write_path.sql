-- =============================================================================
-- CSE327 Smart Food Waste Exchange — pickup code and completed collection
-- =============================================================================
-- Authorized under collection session 1 (plan Revision 1, D1–D7 as
-- recommended). Test project only.
--
-- Adds three SECURITY DEFINER functions in app_private (owner postgres,
-- search_path ''), following CL1-D2. EXECUTE goes to app_backend only:
--   claim_pickup_details  the recipient of a confirmed claim reads the address
--   issue_pickup_code     the recipient stores a new keyed hash (U16)
--   complete_claim        the listing's donor proves the code; completes once
--
-- The code itself never reaches the database: only HMAC-SHA-256 made by the
-- backend with a server-side secret (U16, TQ6). It is never logged.
-- D1: giving the donor the code counts as the recipient's confirmation.
-- D2: full collection only, so no remainder listing is needed (design §10.3).
--
-- Errors: SQLSTATE P0001 with a fixed MESSAGE key. complete_claim RETURNS a
-- status word for a refused code, so the failed attempt is committed.
--
-- Does NOT do: no table grant, no policy, no change to existing objects or
-- data. Re-runnable (CREATE OR REPLACE).
-- =============================================================================

BEGIN;

-- 1. claim_pickup_details -----------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.claim_pickup_details(p_claim uuid)
RETURNS TABLE (pickup_address text, pickup_instructions text,
               pickup_start timestamptz, pickup_end timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_user    uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_claim   public.claims%ROWTYPE;
BEGIN
  SELECT * INTO v_claim FROM public.claims c
   WHERE c.id = p_claim AND c.recipient_user_id = v_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_not_found';
  END IF;
  IF v_claim.status <> 'reserved' OR v_claim.expires_at <= now() THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_not_confirmed';
  END IF;

  RETURN QUERY
    SELECT l.pickup_address, l.pickup_instructions, l.pickup_start, l.pickup_end
      FROM public.listings l WHERE l.id = v_claim.listing_id;
END
$$;

-- 2. issue_pickup_code --------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.issue_pickup_code(p_claim uuid, p_hash text)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user    uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_listing uuid;
  v_safe    timestamptz;
  v_claim   public.claims%ROWTYPE;
  v_expires timestamptz;
BEGIN
  IF p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_bad_code';
  END IF;

  SELECT c.listing_id INTO v_listing FROM public.claims c
   WHERE c.id = p_claim AND c.recipient_user_id = v_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_not_found';
  END IF;

  -- Lock order: listing first, then claim (design §4.5).
  SELECT l.safe_until INTO v_safe FROM public.listings l WHERE l.id = v_listing FOR UPDATE;
  SELECT * INTO v_claim FROM public.claims c WHERE c.id = p_claim FOR UPDATE;

  IF v_claim.status <> 'reserved' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_not_confirmed';
  END IF;
  v_expires := least(v_claim.expires_at, v_safe);
  IF v_expires IS NULL OR v_expires <= now() THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_pickup_ended';
  END IF;

  UPDATE public.claims c
     SET pickup_code_hash = p_hash, pickup_code_issued_at = now(),
         pickup_code_expires_at = v_expires, pickup_code_used_at = NULL,
         pickup_code_attempts = 0, pickup_code_last_attempt_at = NULL
   WHERE c.id = p_claim;

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'recipient', 'pickup_code_issued', 'claim', p_claim,
          jsonb_build_object('listing_id', v_listing, 'expires_at', v_expires,
                             'replaced', v_claim.pickup_code_hash IS NOT NULL));
  RETURN v_expires;
END
$$;

-- 3. complete_claim -----------------------------------------------------------

CREATE OR REPLACE FUNCTION app_private.complete_claim(p_claim uuid, p_hash text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_max_attempts constant integer := 5;  -- D5
  v_user    uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_listing public.listings%ROWTYPE;
  v_claim   public.claims%ROWTYPE;
BEGIN
  IF p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_bad_code';
  END IF;

  -- Only the donor who owns the listing, with an active donor account.
  SELECT l.* INTO v_listing
    FROM public.listings l
    JOIN public.claims c ON c.listing_id = l.id
    JOIN public.users u ON u.id = l.donor_user_id
   WHERE c.id = p_claim AND l.donor_user_id = v_user
     AND u.role = 'donor' AND u.account_status = 'active'
     FOR UPDATE OF l;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'claim_not_found';
  END IF;
  SELECT * INTO v_claim FROM public.claims c WHERE c.id = p_claim FOR UPDATE;

  IF v_claim.status <> 'reserved' THEN
    RETURN 'not_open';
  ELSIF v_claim.pickup_code_hash IS NULL THEN
    RETURN 'no_code';
  ELSIF v_claim.expires_at <= now() OR v_claim.pickup_code_expires_at <= now()
        OR v_listing.safe_until <= now() THEN
    RETURN 'pickup_ended';
  ELSIF v_claim.pickup_code_attempts >= c_max_attempts THEN
    RETURN 'locked';
  END IF;

  IF v_claim.pickup_code_hash <> p_hash THEN
    UPDATE public.claims c
       SET pickup_code_attempts = c.pickup_code_attempts + 1,
           pickup_code_last_attempt_at = now()
     WHERE c.id = p_claim;
    INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
    VALUES (v_user, 'donor', 'pickup_code_refused', 'claim', p_claim,
            jsonb_build_object('attempt', v_claim.pickup_code_attempts + 1));
    RETURN CASE WHEN v_claim.pickup_code_attempts + 1 >= c_max_attempts
                THEN 'locked' ELSE 'wrong_code' END;
  END IF;

  UPDATE public.claims c
     SET status = 'completed',
         quantity_collected = c.quantity_reserved,
         collected_weight_kg = CASE WHEN v_listing.quantity_unit = 'kg'
                                    THEN c.quantity_reserved END,
         collected_at = now(), recipient_confirmed_at = now(),
         donor_confirmed_at = now(), pickup_code_used_at = now()
   WHERE c.id = p_claim;

  UPDATE public.listings l
     SET reserved_quantity = l.reserved_quantity - v_claim.quantity_reserved,
         collected_quantity = l.collected_quantity + v_claim.quantity_reserved
   WHERE l.id = v_listing.id;

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'donor', 'claim_completed', 'claim', p_claim,
          jsonb_build_object('listing_id', v_listing.id,
                             'quantity_collected', v_claim.quantity_reserved,
                             'recipient_confirmation', 'pickup code'));
  RETURN 'completed';
END
$$;

-- 4. Ownership and EXECUTE ----------------------------------------------------

ALTER FUNCTION app_private.claim_pickup_details(uuid) OWNER TO postgres;
ALTER FUNCTION app_private.issue_pickup_code(uuid, text) OWNER TO postgres;
ALTER FUNCTION app_private.complete_claim(uuid, text) OWNER TO postgres;

REVOKE ALL ON FUNCTION app_private.claim_pickup_details(uuid),
                       app_private.issue_pickup_code(uuid, text),
                       app_private.complete_claim(uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.claim_pickup_details(uuid),
                          app_private.issue_pickup_code(uuid, text),
                          app_private.complete_claim(uuid, text)
  TO app_backend;

COMMIT;
