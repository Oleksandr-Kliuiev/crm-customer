-- S1.1 platform: app group roles, default-privilege hardening, task queue entry points (S1-contracts §2, §3).
-- Runs as `migrator` (pnpm db:migrate connects with role=migrator), so every object is owned by the group role.
DO $$
BEGIN
  IF current_user <> 'migrator' THEN
    RAISE EXCEPTION 'migrations must run under SET ROLE migrator (current_user is %)', current_user;
  END IF;
END
$$;
--> statement-breakpoint
-- App group roles (NOLOGIN). LOGIN principals are created and granted these groups by the environment bootstrap.
DO $$
DECLARE
  v_role text;
BEGIN
  FOREACH v_role IN ARRAY ARRAY['app_public', 'app_staff', 'app_worker'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = v_role) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', v_role);
    END IF;
  END LOOP;
END
$$;
--> statement-breakpoint
-- Functions created by migrator are not executable by PUBLIC unless granted explicitly.
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
--> statement-breakpoint
-- Schema public (owned by migrator after the bootstrap) is closed to PUBLIC; grants are explicit per role.
REVOKE ALL ON SCHEMA public FROM PUBLIC;
--> statement-breakpoint
CREATE SCHEMA queue;
--> statement-breakpoint
-- Idempotency log for enqueue_public/enqueue_staff. job_id is filled in the same call that claims the key.
CREATE TABLE queue.enqueue_log (
  task text NOT NULL,
  idempotency_key text NOT NULL,
  job_id bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT enqueue_log_pkey PRIMARY KEY (task, idempotency_key),
  CONSTRAINT enqueue_log_key_length CHECK (char_length(idempotency_key) BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE INDEX enqueue_log_created_at_idx ON queue.enqueue_log (created_at);
--> statement-breakpoint
-- Shared implementation. Not callable by app roles; runs as migrator inside the SECURITY DEFINER wrappers.
-- A repeated (task, idempotency_key) is a silent no-op that returns the existing job id. A concurrent call with
-- the same key waits on the primary key until the first transaction ends.
CREATE FUNCTION queue._enqueue(p_task text, p_payload jsonb, p_idempotency_key text, p_max_attempts integer)
RETURNS bigint
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_job_id bigint;
  v_claimed integer;
BEGIN
  IF p_idempotency_key IS NULL OR char_length(p_idempotency_key) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'queue: idempotency_key must be 1 to 200 characters';
  END IF;

  INSERT INTO queue.enqueue_log (task, idempotency_key)
  VALUES (p_task, p_idempotency_key)
  ON CONFLICT (task, idempotency_key) DO NOTHING;
  GET DIAGNOSTICS v_claimed = ROW_COUNT;

  IF v_claimed = 0 THEN
    SELECT l.job_id INTO v_job_id
    FROM queue.enqueue_log AS l
    WHERE l.task = p_task AND l.idempotency_key = p_idempotency_key;
    RETURN v_job_id;
  END IF;

  v_job_id := (graphile_worker.add_job(
    identifier => p_task,
    payload => p_payload::json,
    max_attempts => p_max_attempts
  )).id;

  UPDATE queue.enqueue_log AS l
  SET job_id = v_job_id
  WHERE l.task = p_task AND l.idempotency_key = p_idempotency_key;

  RETURN v_job_id;
END
$$;
--> statement-breakpoint
-- Entry point for apps/public. Allowlist: task → exact payload shape → max_attempts. job_key, run_at, priority and
-- max_attempts are never taken from the caller. New tasks are added by the migration that adds their tables.
CREATE FUNCTION queue.enqueue_public(task text, payload jsonb, idempotency_key text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_max_attempts integer;
BEGIN
  CASE task
    WHEN 'platform.ping' THEN
      IF payload IS DISTINCT FROM '{}'::jsonb THEN
        RAISE EXCEPTION USING ERRCODE = '22023',
          MESSAGE = 'queue.enqueue_public: payload for task platform.ping must be an empty object {}';
      END IF;
      v_max_attempts := 3;
    ELSE
      RAISE EXCEPTION USING ERRCODE = '42501',
        MESSAGE = format('queue.enqueue_public: task %L is not in the allowlist', left(task, 64));
  END CASE;
  RETURN queue._enqueue(task, payload, idempotency_key, v_max_attempts);
END
$$;
--> statement-breakpoint
-- Entry point for apps/staff; same rules, its own allowlist.
CREATE FUNCTION queue.enqueue_staff(task text, payload jsonb, idempotency_key text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_max_attempts integer;
BEGIN
  CASE task
    WHEN 'platform.ping' THEN
      IF payload IS DISTINCT FROM '{}'::jsonb THEN
        RAISE EXCEPTION USING ERRCODE = '22023',
          MESSAGE = 'queue.enqueue_staff: payload for task platform.ping must be an empty object {}';
      END IF;
      v_max_attempts := 3;
    ELSE
      RAISE EXCEPTION USING ERRCODE = '42501',
        MESSAGE = format('queue.enqueue_staff: task %L is not in the allowlist', left(task, 64));
  END CASE;
  RETURN queue._enqueue(task, payload, idempotency_key, v_max_attempts);
END
$$;
--> statement-breakpoint
-- Grants (S1-contracts §2): only platform objects in S1.1.
REVOKE ALL ON SCHEMA queue FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION queue._enqueue(text, jsonb, text, integer) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION queue.enqueue_public(text, jsonb, text) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION queue.enqueue_staff(text, jsonb, text) FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA queue TO app_public, app_staff, app_worker;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION queue.enqueue_public(text, jsonb, text) TO app_public;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION queue.enqueue_staff(text, jsonb, text) TO app_staff;
--> statement-breakpoint
-- The worker purges log rows older than 30 days (S1-contracts §3).
GRANT SELECT, DELETE ON queue.enqueue_log TO app_worker;
