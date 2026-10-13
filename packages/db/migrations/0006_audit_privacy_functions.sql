-- S1.2 audit and privacy: grants (S1-contracts §2), append-only audit_log with audit.purge_before (§1.2),
-- privacy.anonymize_user for departed staff (§1.3, backlog 5), seeded audit retention rule.
-- Tables come from 0005_audit_privacy; everything here is owned by migrator.
REVOKE ALL ON TABLE audit_log, retention_rules, erasure_log FROM PUBLIC;
--> statement-breakpoint
-- Declared here, not in the Drizzle schema: audit must not import identity (identity writes audit events).
ALTER TABLE audit_log ADD CONSTRAINT audit_log_actor_user_id_users_id_fk
  FOREIGN KEY (actor_user_id) REFERENCES public.users (id) ON DELETE RESTRICT;
--> statement-breakpoint
-- The audit trail is never kept for less than the 24 months of S1-contracts §1.2 (audit.purge_before enforces it too).
ALTER TABLE retention_rules ADD CONSTRAINT retention_rules_audit_minimum
  CHECK (category <> 'audit.log' OR keep_for >= interval '24 months');
--> statement-breakpoint
-- audit_log: append-only for the applications.
GRANT SELECT, INSERT ON TABLE audit_log TO app_staff, app_worker;
--> statement-breakpoint
-- retention_rules: staff edits them (policy: Admin only, enforced by the application); the worker applies them.
GRANT SELECT, INSERT, UPDATE ON TABLE retention_rules TO app_staff;
--> statement-breakpoint
GRANT SELECT ON TABLE retention_rules TO app_worker;
--> statement-breakpoint
GRANT SELECT ON TABLE erasure_log TO app_staff;
--> statement-breakpoint
GRANT SELECT, INSERT ON TABLE erasure_log TO app_worker;
--> statement-breakpoint
-- roles.sync stamps when a user lost every app assignment (staff.departed retention starts there).
GRANT UPDATE (deactivated_at) ON TABLE users TO app_worker;
--> statement-breakpoint
CREATE SCHEMA audit;
--> statement-breakpoint
REVOKE ALL ON SCHEMA audit FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA audit TO app_worker;
--> statement-breakpoint
-- Rejects UPDATE, DELETE and TRUNCATE for every role including the owner. Single exception: DELETE while the
-- transaction-local setting audit.purge = 'on', which only audit.purge_before sets (application roles have no
-- DELETE privilege, so setting it themselves gains nothing).
CREATE FUNCTION audit.guard_append_only() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND TG_LEVEL = 'ROW' AND current_setting('audit.purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'audit_log is append-only: % refused', TG_OP USING ERRCODE = 'insufficient_privilege';
END
$$;
--> statement-breakpoint
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION audit.guard_append_only();
--> statement-breakpoint
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON public.audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION audit.guard_append_only();
--> statement-breakpoint
-- Deletes entries older than p_cutoff (never younger than 24 months) and records the purge itself.
CREATE FUNCTION audit.purge_before(p_cutoff timestamptz, p_correlation_id text DEFAULT NULL) RETURNS bigint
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
  VALUES (gen_random_uuid(), NULL, 'audit.purged', coalesce(p_correlation_id, gen_random_uuid()::text),
    jsonb_build_object('cutoff', p_cutoff, 'deleted', v_deleted));
  RETURN v_deleted;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION audit.purge_before(timestamptz, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION audit.purge_before(timestamptz, text) TO app_worker;
--> statement-breakpoint
CREATE SCHEMA privacy;
--> statement-breakpoint
REVOKE ALL ON SCHEMA privacy FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA privacy TO app_worker;
--> statement-breakpoint
-- Anonymizes a departed staff member (backlog 5): inactive, deactivated longer ago than staff.departed.keep_for.
-- The users row stays (audit_log references it); e-mail and name are overwritten, sessions deleted, and the
-- erasure is written to erasure_log and audit_log. Returns false when the user is already anonymized.
CREATE FUNCTION privacy.anonymize_user(p_user_id uuid, p_correlation_id text DEFAULT NULL) RETURNS boolean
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
  VALUES (gen_random_uuid(), 'user', p_user_id, now(), ARRAY['staff.departed']);
  INSERT INTO public.audit_log (id, actor_user_id, action, target_type, target_id, correlation_id, details)
  VALUES (gen_random_uuid(), NULL, 'privacy.user_anonymized', 'user', p_user_id,
    coalesce(p_correlation_id, gen_random_uuid()::text),
    jsonb_build_object('category', 'staff.departed', 'sessions', v_sessions));
  RETURN true;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION privacy.anonymize_user(uuid, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION privacy.anonymize_user(uuid, text) TO app_worker;
--> statement-breakpoint
-- Audit retention from S1-contracts §1.2. staff.departed is not seeded: its keep_for is a client decision
-- (backlog 31); until an Admin sets it, departed staff are not anonymized.
INSERT INTO retention_rules (id, category, keep_for, action, legal_basis, updated_by, updated_at)
VALUES (gen_random_uuid(), 'audit.log', interval '24 months', 'delete',
  'GDPR art. 5(1)(e), 6(1)(f), 32: security audit trail of staff access (S1-contracts §1.2)', NULL, now());
