-- =============================================================================
-- CSE327 Smart Food Waste Exchange — recipient membership requests
-- =============================================================================
-- Authorized by the Project Lead on 19 December 2026 ("Authorize as written",
-- Approval session 1, R1-R4). Test project only.
--
-- Adds four SECURITY DEFINER functions in app_private (owner postgres,
-- search_path ''). EXECUTE: app_backend only.
--   joinable_organisations  verified organisations a recipient may ask to join
--   request_membership      the caller's own request: staff, pending
--   pending_memberships     the admin's list of open requests
--   decide_membership       an administrator approves or rejects one request
--
-- Rules:
--   * the person is always the caller (app.user_id), never a parameter;
--   * only active recipients ask, and only for a verified, active organisation;
--   * one open request or active membership at a time;
--   * after a rejection, or after leaving, the person may ask again;
--   * a suspended member cannot ask again;
--   * only an active administrator decides, and a request is decided once.
-- Requests and decisions are written to activity_logs.
--
-- Older pending owners of organisations that are not verified yet are not
-- listed here and cannot be approved here: verifying organisations is later work.
--
-- Errors: SQLSTATE P0001 with a fixed MESSAGE key.
-- Does NOT do: no table grant, no policy, no change to existing objects or
-- data. Re-runnable (CREATE OR REPLACE).
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION app_private.joinable_organisations()
RETURNS TABLE (id uuid, name text)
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
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_not_recipient';
  END IF;

  RETURN QUERY
    SELECT o.id, o.name FROM public.organisations o
     WHERE o.verification_status = 'verified' AND o.deactivated_at IS NULL
     ORDER BY lower(o.name), o.id
     LIMIT 200;
END
$$;

CREATE OR REPLACE FUNCTION app_private.request_membership(p_organisation uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_id   uuid;
BEGIN
  -- The row lock makes two requests by the same person wait for each other.
  PERFORM 1 FROM public.users u
    WHERE u.id = v_user AND u.role = 'recipient' AND u.account_status = 'active'
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_not_recipient';
  END IF;

  IF NOT EXISTS (
       SELECT 1 FROM public.organisations o
        WHERE o.id = p_organisation
          AND o.verification_status = 'verified' AND o.deactivated_at IS NULL) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_no_organisation';
  END IF;

  IF EXISTS (
       SELECT 1 FROM public.organisation_members m
        WHERE m.user_id = v_user
          AND (m.status IN ('active', 'pending')
               OR (m.status = 'suspended' AND m.organisation_id = p_organisation))) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_exists';
  END IF;

  INSERT INTO public.organisation_members (user_id, organisation_id, member_role, status)
  VALUES (v_user, p_organisation, 'staff', 'pending')
  ON CONFLICT (user_id, organisation_id) DO UPDATE
    SET member_role = 'staff', status = 'pending', requested_at = now(),
        decided_by_user_id = NULL, decided_at = NULL, joined_at = NULL,
        left_at = NULL, decision_note = NULL
  RETURNING id INTO v_id;

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'recipient', 'membership_requested', 'member', v_id,
          jsonb_build_object('organisation_id', p_organisation));
END
$$;

CREATE OR REPLACE FUNCTION app_private.pending_memberships()
RETURNS TABLE (id uuid, full_name text, organisation_name text, requested_at timestamptz)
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
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_not_admin';
  END IF;

  RETURN QUERY
    SELECT m.id, u.full_name, o.name, m.requested_at
      FROM public.organisation_members m
      JOIN public.users u ON u.id = m.user_id
      JOIN public.organisations o ON o.id = m.organisation_id
     WHERE m.status = 'pending'
       AND o.verification_status = 'verified' AND o.deactivated_at IS NULL
     ORDER BY m.requested_at, m.id
     LIMIT 200;
END
$$;

CREATE OR REPLACE FUNCTION app_private.decide_membership(p_membership uuid, p_approve boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  v_row  public.organisation_members%ROWTYPE;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.users u
        WHERE u.id = v_user AND u.role = 'admin' AND u.account_status = 'active') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_not_admin';
  END IF;
  IF p_approve IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_not_found';
  END IF;

  SELECT * INTO v_row FROM public.organisation_members m WHERE m.id = p_membership FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_not_found';
  END IF;
  IF v_row.status <> 'pending' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_not_pending';
  END IF;
  IF NOT EXISTS (
       SELECT 1 FROM public.organisations o
        WHERE o.id = v_row.organisation_id
          AND o.verification_status = 'verified' AND o.deactivated_at IS NULL) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_no_organisation';
  END IF;

  UPDATE public.organisation_members m
     SET status = CASE WHEN p_approve THEN 'active' ELSE 'rejected' END::public.membership_status,
         decided_by_user_id = v_user,
         decided_at = now(),
         joined_at = CASE WHEN p_approve THEN now() END
   WHERE m.id = p_membership;

  INSERT INTO public.activity_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_user, 'admin',
          CASE WHEN p_approve THEN 'membership_approved' ELSE 'membership_rejected' END,
          'member', p_membership,
          jsonb_build_object('organisation_id', v_row.organisation_id, 'user_id', v_row.user_id));
END
$$;

ALTER FUNCTION app_private.joinable_organisations() OWNER TO postgres;
ALTER FUNCTION app_private.request_membership(uuid) OWNER TO postgres;
ALTER FUNCTION app_private.pending_memberships() OWNER TO postgres;
ALTER FUNCTION app_private.decide_membership(uuid, boolean) OWNER TO postgres;

REVOKE ALL ON FUNCTION
    app_private.joinable_organisations(), app_private.request_membership(uuid),
    app_private.pending_memberships(), app_private.decide_membership(uuid, boolean)
  FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
    app_private.joinable_organisations(), app_private.request_membership(uuid),
    app_private.pending_memberships(), app_private.decide_membership(uuid, boolean)
  TO app_backend;

COMMIT;
