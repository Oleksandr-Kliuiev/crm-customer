import { sql } from "drizzle-orm";
import { check, index, interval, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "../identity/index.ts";

/**
 * Privacy tables (S1-contracts §1.3). Only identifiers and codes, no personal data. Grants: migration 0007.
 */
export const retentionRules = pgTable(
  "retention_rules",
  {
    id: uuid("id").primaryKey(),
    /** Code from RETENTION_CATEGORIES. */
    category: text("category").notNull(),
    keepFor: interval("keep_for").notNull(),
    action: text("action").notNull(),
    legalBasis: text("legal_basis").notNull(),
    /** NULL for rules seeded by a migration. */
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "restrict" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("retention_rules_category_key").on(table.category),
    check("retention_rules_action_known", sql`${table.action} IN ('delete', 'anonymize')`),
    check("retention_rules_keep_for_positive", sql`${table.keepFor} > interval '0'`),
    check("retention_rules_category_format", sql`${table.category} ~ '^[a-z][a-z0-9_]*\\.[a-z][a-z0-9_]*$'`),
  ],
);

/**
 * One row per executed erasure; replayed after a restore from backup so that erasures are not undone
 * (architecture §10.9; backlog 11 moves it out of the main database before prod).
 */
export const erasureLog = pgTable(
  "erasure_log",
  {
    id: uuid("id").primaryKey(),
    /** Kind of subject, e.g. `user`. */
    subjectType: text("subject_type").notNull(),
    subjectId: uuid("subject_id").notNull(),
    executedAt: timestamp("executed_at", { withTimezone: true }).notNull().defaultNow(),
    /** Retention categories or request codes that caused the erasure. */
    categories: text("categories").array().notNull(),
  },
  (table) => [index("erasure_log_subject_idx").on(table.subjectType, table.subjectId)],
);
