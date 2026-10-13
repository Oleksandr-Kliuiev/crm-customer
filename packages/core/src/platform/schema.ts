import { sql } from "drizzle-orm";
import { bigint, check, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { pii } from "./pii.ts";

/**
 * Service status rows: `entra_credentials` (S1.3 step 2), `worker_heartbeat` and `scanner` (step 3). No personal
 * data: codes, counts, dates and app ids only. Written by `app_worker`; read by the stack checks (`checks.sh`)
 * through their own connection. Grants: migration 0009.
 */
export const opsStatus = pgTable(
  "ops_status",
  {
    key: text("key").primaryKey(),
    value: jsonb("value").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [check("ops_status_key_format", sql`${table.key} ~ '^[a-z][a-z0-9_]*$'`)],
);

/**
 * Uploaded files (D20, D21; architecture §9, §12). The row follows its file through the zones
 * (inbox → quarantine → files); only the worker changes it. A file is served only when `status = 'clean'` and
 * `scanned_sha256 = sha256` (the hash computed in the same pass that streamed the bytes to clamd). Links to data
 * subjects arrive with the modules of S2. Grants: migration 0010 (staff SELECT, worker SELECT/INSERT/UPDATE/DELETE).
 */
export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey(),
    /** Current location, `formatStorageRef` of @crm/integrations/storage (server-generated, never user input). */
    storagePath: text("storage_path").notNull(),
    /** Inbox the file arrived in: `inbox-public` or `inbox-staff`. */
    source: text("source").notNull(),
    /** SHA-256 (hex) computed when the file was written to the inbox; every later move is checked against it. */
    sha256: text("sha256").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    /** Detected from magic bytes during the scan (null until then). */
    contentType: text("content_type"),
    /** File name as uploaded: personal data (it often names the applicant); shown and used only for downloads. */
    originalName: pii(text("original_name").notNull()),
    status: text("status").notNull().default("pending"),
    /** Code of the reason for `failed` (e.g. `type_mismatch`, `encrypted`, `hash_mismatch`). */
    failureReason: text("failure_reason"),
    /** Signature name for `infected` (and for heuristic findings that made the file `failed`). */
    scanSignature: text("scan_signature"),
    scannedSha256: text("scanned_sha256"),
    scannedAt: timestamp("scanned_at", { withTimezone: true }),
    /** Transient scanner failures so far (clamd unavailable or ERROR); the file is `failed` after the limit. */
    scanAttempts: integer("scan_attempts").notNull().default(0),
    /** Earliest next scan attempt: backoff after failures, and a lease while a worker is scanning it. */
    nextScanAt: timestamp("next_scan_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("documents_pending_idx").on(table.nextScanAt).where(sql`${table.status} = 'pending'`),
    index("documents_status_updated_idx").on(table.status, table.updatedAt),
    check("documents_status_known", sql`${table.status} IN ('pending', 'clean', 'infected', 'failed')`),
    check("documents_source_known", sql`${table.source} IN ('inbox-public', 'inbox-staff')`),
    check("documents_sha256_format", sql`${table.sha256} ~ '^[0-9a-f]{64}$'`),
    check(
      "documents_scanned_sha256_format",
      sql`${table.scannedSha256} IS NULL OR ${table.scannedSha256} ~ '^[0-9a-f]{64}$'`,
    ),
    check("documents_size_nonnegative", sql`${table.sizeBytes} >= 0`),
    check(
      "documents_clean_scanned",
      sql`${table.status} <> 'clean' OR (${table.scannedSha256} IS NOT NULL AND ${table.scannedSha256} = ${table.sha256} AND ${table.scannedAt} IS NOT NULL)`,
    ),
    check("documents_failed_reason", sql`${table.status} <> 'failed' OR ${table.failureReason} IS NOT NULL`),
  ],
);
