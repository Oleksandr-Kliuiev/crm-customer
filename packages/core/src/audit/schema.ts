import { sql } from "drizzle-orm";
import { check, index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * `audit_log` (S1-contracts §1.2): append-only. Application roles may only INSERT and SELECT; a trigger rejects
 * UPDATE, DELETE and TRUNCATE for everyone, except DELETE inside `audit.purge_before` (transaction setting
 * `audit.purge = on`). Migrations 0005–0006.
 *
 * `actor_user_id` references `users(id) ON DELETE RESTRICT`; the foreign key is declared in SQL (migration 0006)
 * rather than here so that `audit` does not import `identity` (identity writes audit events, so the reverse
 * dependency would be a cycle). No column holds personal data: only identifiers and codes.
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    /** NULL = the system (worker jobs, database functions). */
    actorUserId: uuid("actor_user_id"),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: uuid("target_id"),
    correlationId: text("correlation_id").notNull(),
    details: jsonb("details").notNull().default(sql`'{}'::jsonb`),
  },
  (table) => [
    index("audit_log_occurred_at_idx").on(table.occurredAt.desc(), table.id.desc()),
    index("audit_log_action_idx").on(table.action, table.occurredAt.desc()),
    index("audit_log_actor_idx").on(table.actorUserId, table.occurredAt.desc()),
    index("audit_log_target_idx").on(table.targetType, table.targetId),
    check("audit_log_action_format", sql`${table.action} ~ '^[a-z][a-z0-9_]*\\.[a-z][a-z0-9_]*$'`),
    check("audit_log_target_pair", sql`(${table.targetType} IS NULL) = (${table.targetId} IS NULL)`),
    check("audit_log_details_object", sql`jsonb_typeof(${table.details}) = 'object'`),
  ],
);
