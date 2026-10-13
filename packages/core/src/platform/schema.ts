import { sql } from "drizzle-orm";
import { check, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Service status rows (S1.3 step 3: `worker_heartbeat`; step 2: `entra_credentials`). No personal data: codes,
 * counts, dates and app ids only. Written by `app_worker`; read by the stack checks (`checks.sh`) through their own
 * connection. Grants: migration 0009.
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
