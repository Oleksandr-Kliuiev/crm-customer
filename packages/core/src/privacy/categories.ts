/**
 * Retention categories (S1-contracts §1.3; storages of architecture §10.9). `retention_rules.category` holds one of
 * these codes; later stages add theirs (e.g. `submission.payload` in S2) together with their tables.
 */
export const RETENTION_CATEGORIES = [
  /** audit_log entries; deleted by `audit.purge_before`, never younger than 24 months (seeded by migration 0007). */
  "audit.log",
  /** Departed staff (`users` deactivated by roles.sync): anonymized; keep_for is a client decision (backlog 31). */
  "staff.departed",
  /** `infected` and `failed` uploads (file in quarantine and row); 30 days, seeded by migration 0010. */
  "files.quarantine",
  /** Files in `files/exports/` (data-subject exports); 7 days, seeded by migration 0010. */
  "files.exports",
] as const;
export type RetentionCategory = (typeof RETENTION_CATEGORIES)[number];

export const RETENTION_ACTIONS = ["delete", "anonymize"] as const;
export type RetentionAction = (typeof RETENTION_ACTIONS)[number];
