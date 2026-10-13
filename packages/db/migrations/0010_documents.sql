-- S1.3 step 3: uploaded files (module platform; D20, D21). The row follows its file inbox → quarantine → files;
-- only the worker writes it, staff reads it for downloads (S1-contracts §2; public and staff INSERT come with the
-- upload forms of S2). Retention of quarantined infected/failed files and of exports/ (privacy.retention).
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"storage_path" text NOT NULL,
	"source" text NOT NULL,
	"sha256" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"content_type" text,
	"original_name" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"failure_reason" text,
	"scan_signature" text,
	"scanned_sha256" text,
	"scanned_at" timestamp with time zone,
	"scan_attempts" integer DEFAULT 0 NOT NULL,
	"next_scan_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documents_status_known" CHECK ("documents"."status" IN ('pending', 'clean', 'infected', 'failed')),
	CONSTRAINT "documents_source_known" CHECK ("documents"."source" IN ('inbox-public', 'inbox-staff')),
	CONSTRAINT "documents_sha256_format" CHECK ("documents"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "documents_scanned_sha256_format" CHECK ("documents"."scanned_sha256" IS NULL OR "documents"."scanned_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "documents_size_nonnegative" CHECK ("documents"."size_bytes" >= 0),
	CONSTRAINT "documents_clean_scanned" CHECK ("documents"."status" <> 'clean' OR ("documents"."scanned_sha256" IS NOT NULL AND "documents"."scanned_sha256" = "documents"."sha256" AND "documents"."scanned_at" IS NOT NULL)),
	CONSTRAINT "documents_failed_reason" CHECK ("documents"."status" <> 'failed' OR "documents"."failure_reason" IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX "documents_pending_idx" ON "documents" USING btree ("next_scan_at") WHERE "documents"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "documents_status_updated_idx" ON "documents" USING btree ("status","updated_at");
--> statement-breakpoint
REVOKE ALL ON TABLE documents FROM PUBLIC;
--> statement-breakpoint
GRANT SELECT ON TABLE documents TO app_staff;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE documents TO app_worker;
--> statement-breakpoint
-- Infected and failed files stay in quarantine for manual review, then go (with their rows); exports/ holds
-- data-subject exports for download and is emptied after 7 days (S1.3 step 3). Admins may change both.
INSERT INTO retention_rules (id, category, keep_for, action, legal_basis, updated_by, updated_at)
VALUES
  (uuidv7(), 'files.quarantine', interval '30 days', 'delete',
    'GDPR art. 5(1)(c), 5(1)(e), 32: rejected uploads kept only for security review (S1.3 step 3)', NULL, now()),
  (uuidv7(), 'files.exports', interval '7 days', 'delete',
    'GDPR art. 5(1)(e), 15, 20: data-subject exports kept only until downloaded (S1.3 step 3)', NULL, now())
ON CONFLICT (category) DO NOTHING;
