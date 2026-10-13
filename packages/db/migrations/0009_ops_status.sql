-- S1.3 step 2: service status rows (module platform). The worker writes them (`entra.credentials.check`; step 3 adds
-- `worker_heartbeat`); the stack checks read them over their own connection (S1.3 step 4). No personal data.
CREATE TABLE "ops_status" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ops_status_key_format" CHECK ("ops_status"."key" ~ '^[a-z][a-z0-9_]*$')
);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE ops_status TO app_worker;
