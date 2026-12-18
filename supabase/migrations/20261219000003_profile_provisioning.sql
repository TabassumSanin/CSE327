-- =============================================================================
-- CSE327 Smart Food Waste Exchange — profile for a new Google user
-- =============================================================================
-- Authorized by the Project Lead on 19 December 2026 ("Authorize number 2").
-- Test project only.
--
-- Adds one SECURITY DEFINER function in app_private (owner postgres,
-- search_path ''), following CL1-D2. EXECUTE goes to app_backend only:
--   create_own_profile  a person who signed in with Google through Supabase
--                       Auth (AUTH-01) gets their own public.users row
--
-- Rules (D14-02, A7-D3):
--   * the account is the caller's own (app.user_id), never a parameter;
--   * only 'donor' or 'recipient'; an administrator is never self-made;
--   * only a Google account with a confirmed email;
--   * the name comes from the Google account, not from the request;
--   * calling it again with the same role changes nothing.
-- A new recipient still needs an active membership in a verified organisation
-- before reserving; create_claim checks that and is unchanged.
--
-- It reads one auth.users row and writes nothing in the auth schema.
-- Errors: SQLSTATE P0001 with a fixed MESSAGE key.
-- Does NOT do: no table grant, no policy, no change to existing objects or
-- data. Re-runnable (CREATE OR REPLACE).
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION app_private.create_own_profile(p_role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user     uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_app      jsonb;
  v_meta     jsonb;
  v_verified timestamptz;
  v_name     text;
  v_existing public.user_role;
BEGIN
  IF p_role IS NULL OR p_role NOT IN ('donor', 'recipient') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'profile_bad_role';
  END IF;

  SELECT a.raw_app_meta_data, a.raw_user_meta_data, a.email_confirmed_at
    INTO v_app, v_meta, v_verified
    FROM auth.users a WHERE a.id = v_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'profile_no_account';
  END IF;

  SELECT u.role INTO v_existing FROM public.users u WHERE u.id = v_user;
  IF NOT FOUND THEN
    IF v_verified IS NULL
       OR NOT COALESCE(v_app -> 'providers' ? 'google', v_app ->> 'provider' = 'google', false) THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'profile_not_google';
    END IF;

    v_name := left(btrim(regexp_replace(
                COALESCE(nullif(btrim(v_meta ->> 'full_name'), ''), v_meta ->> 'name', ''),
                '[[:space:][:cntrl:]]+', ' ', 'g')), 120);
    IF v_name = '' THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'profile_no_name';
    END IF;

    INSERT INTO public.users (id, full_name, role, account_status)
    VALUES (v_user, v_name, p_role::public.user_role, 'active')
    ON CONFLICT (id) DO NOTHING;
    IF FOUND THEN
      INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
      VALUES (v_user, p_role::public.user_role, 'profile_created', 'user', v_user,
              jsonb_build_object('role', p_role, 'provider', 'google'));
      RETURN;
    END IF;
    -- Two requests at once: the other one created the row.
    SELECT u.role INTO v_existing FROM public.users u WHERE u.id = v_user;
  END IF;

  IF v_existing::text <> p_role THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'profile_exists';
  END IF;
END
$$;

ALTER FUNCTION app_private.create_own_profile(text) OWNER TO postgres;

REVOKE ALL ON FUNCTION app_private.create_own_profile(text)
  FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION app_private.create_own_profile(text) TO app_backend;

COMMIT;
