-- S1.1: Graphile Worker enables row level security on its private tables without policies, so only the table
-- owner (migrator) can see rows. app_worker runs the queue and needs full row access; app_public/app_staff get
-- no table privileges at all, so this policy grants them nothing. Found when running the worker as crm_worker:
-- "new row violates row-level security policy for table _private_tasks".
-- A Graphile Worker upgrade that adds an RLS table needs a new migration repeating this block.
DO $$
DECLARE
  target regclass;
BEGIN
  FOR target IN
    SELECT c.oid::regclass
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'graphile_worker' AND c.relkind = 'r' AND c.relrowsecurity
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policy p WHERE p.polrelid = target AND p.polname = 'app_worker_all'
    ) THEN
      EXECUTE format('CREATE POLICY app_worker_all ON %s FOR ALL TO app_worker USING (true) WITH CHECK (true)', target);
    END IF;
  END LOOP;
END
$$;
