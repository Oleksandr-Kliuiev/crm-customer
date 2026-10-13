import type { Logger } from "@crm/core/platform";
import { Logger as GraphileLogger, runMigrations } from "graphile-worker";
import type pg from "pg";

/** Graphile Worker's schema; the queue functions and grants migrations reference it by this name. */
export const GRAPHILE_WORKER_SCHEMA = "graphile_worker";

function toGraphileLogger(logger: Logger): GraphileLogger {
  return new GraphileLogger(() => (level: string, message: string) => {
    const event = `graphile-worker: ${message}`;
    if (level === "error") logger.error(event);
    else if (level === "warning") logger.warn(event);
    else if (level === "info") logger.info(event);
    else logger.debug(event);
  });
}

/**
 * Installs or upgrades the Graphile Worker schema. The pool must already connect as `migrator`, so the schema and
 * its objects are owned by the group role and the worker only gets the grants from our SQL migrations.
 */
export async function migrateGraphileWorker(pool: pg.Pool, logger: Logger): Promise<void> {
  await runMigrations({ pgPool: pool, schema: GRAPHILE_WORKER_SCHEMA, logger: toGraphileLogger(logger) });
}
