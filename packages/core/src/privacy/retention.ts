import { purgeAuditBefore } from "../audit/index.ts";
import { identityPii, listDeactivatedUserIds } from "../identity/index.ts";
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { StoragePort } from "@crm/integrations/storage";
import {
  DomainError,
  type Logger,
  purgeExports,
  purgeFailedJobs,
  purgeRejectedDocuments,
  serializeError,
  type SqlExecutor,
} from "../platform/index.ts";
import type { RetentionCategory } from "./categories.ts";

export interface RetentionResult {
  readonly auditPurged: number | null;
  readonly usersAnonymized: number | null;
  /** Permanently failed queue jobs older than FAILED_JOB_KEEP_DAYS (14 days), deleted; null if that step failed. */
  readonly failedJobsPurged: number | null;
  /** Infected and failed uploads deleted (file and row); null if skipped or failed. */
  readonly rejectedFilesPurged: number | null;
  /** Expired files in `files/exports/` deleted; null if skipped or failed. */
  readonly exportsPurged: number | null;
  /** Categories skipped because no rule exists yet (nothing is deleted without a rule). */
  readonly skipped: readonly RetentionCategory[];
}

interface Rule {
  readonly cutoff: Date;
  readonly action: string;
}

/**
 * `now - keep_for` computed by PostgreSQL (calendar-aware interval arithmetic). Without an explicit `now` the
 * database clock is used: `audit.purge_before` checks the cutoff against its own `now()`, and an app clock a few
 * milliseconds ahead of the database would make a 24-month cutoff look too young and be refused.
 */
async function ruleFor(db: SqlExecutor, category: RetentionCategory, now: Date | null): Promise<Rule | null> {
  const result = await db.execute<{ cutoff: Date; action: string }>(sql`
    select (coalesce(${now?.toISOString() ?? null}::timestamptz, now()) - keep_for) as cutoff, action
    from retention_rules where category = ${category}`);
  const row = result.rows[0];
  return row === undefined ? null : { cutoff: new Date(row.cutoff), action: row.action };
}

/** Already anonymized users are skipped by the function itself (returns false), so reruns are harmless. */
async function anonymizeDepartedStaff(db: NodePgDatabase, cutoff: Date, correlationId: string): Promise<number> {
  let anonymized = 0;
  for (const userId of await listDeactivatedUserIds(db, cutoff)) {
    const report = await db.transaction((tx) => identityPii.eraseSubject(tx, userId, { correlationId }));
    if (report.erased) anonymized += 1;
  }
  return anonymized;
}

/**
 * Applies the retention rules (daily job `privacy.retention`): purges audit_log older than `audit.log.keep_for`
 * and anonymizes staff deactivated longer than `staff.departed.keep_for`; deletes rejected uploads
 * (`files.quarantine`) and expired exports (`files.exports`). A category without a rule (or, for files, without the
 * storage port) is skipped.
 * Permanently failed queue jobs are deleted after a fixed 14 days (an operational limit, not a client rule).
 * Categories run independently; if any fails, the others still run and the job fails afterwards (and retries).
 */
export interface RetentionRun {
  readonly correlationId: string;
  readonly logger: Logger;
  /** The worker's storage; without it the file categories are skipped. */
  readonly storage?: StoragePort | null;
  readonly now?: Date;
}

export async function applyRetention(db: NodePgDatabase, run: RetentionRun): Promise<RetentionResult> {
  const { correlationId, logger } = run;
  const now = run.now ?? null;
  const skipped: RetentionCategory[] = [];
  const failed: string[] = [];
  let auditPurged: number | null = null;
  let usersAnonymized: number | null = null;
  let failedJobsPurged: number | null = null;
  let rejectedFilesPurged: number | null = null;
  let exportsPurged: number | null = null;
  const storage = run.storage ?? null;

  try {
    const rule = await ruleFor(db, "audit.log", now);
    if (rule === null || rule.action !== "delete") skipped.push("audit.log");
    else auditPurged = await purgeAuditBefore(db, rule.cutoff, correlationId);
  } catch (error) {
    logger.error("privacy.retention.failed", { category: "audit.log", error: serializeError(error) });
    failed.push("audit.log");
  }
  try {
    const rule = await ruleFor(db, "staff.departed", now);
    if (rule === null || rule.action !== "anonymize") skipped.push("staff.departed");
    else usersAnonymized = await anonymizeDepartedStaff(db, rule.cutoff, correlationId);
  } catch (error) {
    logger.error("privacy.retention.failed", { category: "staff.departed", error: serializeError(error) });
    failed.push("staff.departed");
  }
  try {
    failedJobsPurged = await purgeFailedJobs(db);
  } catch (error) {
    logger.error("privacy.retention.failed", { category: "jobs.failed", error: serializeError(error) });
    failed.push("jobs.failed");
  }
  try {
    const rule = await ruleFor(db, "files.quarantine", now);
    if (rule === null || rule.action !== "delete" || storage === null) skipped.push("files.quarantine");
    else rejectedFilesPurged = await purgeRejectedDocuments(db, storage, rule.cutoff);
  } catch (error) {
    logger.error("privacy.retention.failed", { category: "files.quarantine", error: serializeError(error) });
    failed.push("files.quarantine");
  }
  try {
    const rule = await ruleFor(db, "files.exports", now);
    if (rule === null || rule.action !== "delete" || storage === null) skipped.push("files.exports");
    else exportsPurged = await purgeExports(storage, rule.cutoff);
  } catch (error) {
    logger.error("privacy.retention.failed", { category: "files.exports", error: serializeError(error) });
    failed.push("files.exports");
  }
  if (failed.length > 0) {
    throw new DomainError("precondition_failed", "retention failed", { details: { categories: failed.join(",") } });
  }
  return { auditPurged, usersAnonymized, failedJobsPurged, rejectedFilesPurged, exportsPurged, skipped };
}
