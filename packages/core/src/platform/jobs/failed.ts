import { sql } from "drizzle-orm";
import type { SqlExecutor } from "../pii.ts";

/** How long permanently failed jobs stay in the queue for diagnosis (S1.3 step 1). */
export const FAILED_JOB_KEEP_DAYS = 14;

/**
 * Deletes Graphile Worker jobs that failed permanently (no attempts left) and were last touched more than `keepDays`
 * ago. Their `last_error` holds only codes (apps/worker `sanitizeJobError`), but payloads may reference subjects, so
 * they must not stay forever. Locked jobs are left alone. Runs as `app_worker` (grants: migrations 0001, 0002).
 */
export async function purgeFailedJobs(db: SqlExecutor, keepDays: number = FAILED_JOB_KEEP_DAYS): Promise<number> {
  if (!Number.isInteger(keepDays) || keepDays < 1) throw new RangeError("purgeFailedJobs: keepDays must be >= 1");
  const result = await db.execute<{ id: string }>(sql`
    delete from graphile_worker._private_jobs
    where attempts >= max_attempts and locked_at is null and updated_at < now() - make_interval(days => ${keepDays})
    returning id`);
  return result.rows.length;
}
