-- S1.1: Graphile Worker privileges (S1-contracts §2). The schema itself is installed by pnpm db:migrate as
-- migrator before the Drizzle migrations run. Only app_worker uses it directly; app_public and app_staff enqueue
-- through queue.enqueue_public/enqueue_staff and get no access here.
REVOKE ALL ON SCHEMA graphile_worker FROM PUBLIC;
--> statement-breakpoint
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA graphile_worker FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA graphile_worker TO app_worker;
--> statement-breakpoint
-- Runtime needs: fetch/lock/complete/fail jobs, register tasks and crontabs, add jobs. No DDL, no TRUNCATE.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA graphile_worker TO app_worker;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA graphile_worker TO app_worker;
--> statement-breakpoint
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA graphile_worker TO app_worker;
--> statement-breakpoint
-- The worker only checks the schema revision at start-up; it must not record migrations itself.
REVOKE INSERT, UPDATE, DELETE ON graphile_worker.migrations FROM app_worker;
--> statement-breakpoint
-- Objects added by future Graphile Worker upgrades (run as migrator) get the same grants.
ALTER DEFAULT PRIVILEGES IN SCHEMA graphile_worker GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_worker;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA graphile_worker GRANT USAGE, SELECT ON SEQUENCES TO app_worker;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA graphile_worker GRANT EXECUTE ON FUNCTIONS TO app_worker;
