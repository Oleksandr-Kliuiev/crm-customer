-- S1.3 (PostgreSQL 18, backlog 33): the SECURITY DEFINER functions of audit and privacy generate ids with uuidv7(),
-- like the application (UUIDv7, time-ordered), instead of gen_random_uuid() (v4). Bodies are otherwise unchanged from
-- 0006; CREATE OR REPLACE keeps the owner (migrator), SECURITY DEFINER settings and the EXECUTE grants.
-- Correlation ids that the functions generate when none is passed are UUIDv7 text as well.
CREATE OR REPLACE FUNCTION audit.purge_before(p_cutoff timestamptz, p_correlation_id text DEFAULT NULL) RETURNS bigint
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_deleted bigint;
BEGIN
  IF p_cutoff IS NULL OR p_cutoff > now() - interval '24 months' THEN
    RAISE EXCEPTION 'audit.purge_before: cutoff must be at least 24 months ago' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  PERFORM set_config('audit.purge', 'on', true);
  DELETE FROM public.audit_log WHERE occurred_at < p_cutoff;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  PERFORM set_config('audit.purge', 'off', true);
  INSERT INTO public.audit_log (id, actor_user_id, action, correlation_id, details)
  VALUES (uuidv7(), NULL, 'audit.purged', coalesce(p_correlation_id, uuidv7()::text),
    jsonb_build_object('cutoff', p_cutoff, 'deleted', v_deleted));
  RETURN v_deleted;
END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION privacy.anonymize_user(p_user_id uuid, p_correlation_id text DEFAULT NULL) RETURNS boolean
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_keep_for interval;
  v_sessions bigint;
  v_marker text := 'anonymized-' || p_user_id::text || '@anonymized.invalid';
BEGIN
  SELECT * INTO v_user FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'privacy.anonymize_user: unknown user' USING ERRCODE = 'no_data_found';
  END IF;
  IF v_user.email = v_marker THEN
    RETURN false;
  END IF;
  SELECT keep_for INTO v_keep_for FROM public.retention_rules
  WHERE category = 'staff.departed' AND action = 'anonymize';
  IF v_keep_for IS NULL THEN
    RAISE EXCEPTION 'privacy.anonymize_user: no anonymize rule for staff.departed'
      USING ERRCODE = 'object_not_in_prerequisite_state';
  END IF;
  IF v_user.active OR v_user.deactivated_at IS NULL OR v_user.deactivated_at > now() - v_keep_for THEN
    RAISE EXCEPTION 'privacy.anonymize_user: user is not departed for longer than staff.departed.keep_for'
      USING ERRCODE = 'object_not_in_prerequisite_state';
  END IF;
  UPDATE public.users
  SET email = v_marker, display_name = 'anonymized', locale = NULL, updated_at = now()
  WHERE id = p_user_id;
  DELETE FROM public.sessions WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_sessions = ROW_COUNT;
  INSERT INTO public.erasure_log (id, subject_type, subject_id, executed_at, categories)
  VALUES (uuidv7(), 'user', p_user_id, now(), ARRAY['staff.departed']);
  INSERT INTO public.audit_log (id, actor_user_id, action, target_type, target_id, correlation_id, details)
  VALUES (uuidv7(), NULL, 'privacy.user_anonymized', 'user', p_user_id,
    coalesce(p_correlation_id, uuidv7()::text),
    jsonb_build_object('category', 'staff.departed', 'sessions', v_sessions));
  RETURN true;
END
$$;
