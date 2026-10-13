import type { Logger, WorkerConfig } from "@crm/core/platform";
import { createPool } from "@crm/db";
import { drizzle } from "drizzle-orm/node-postgres";
import { Logger as GraphileLogger, run } from "graphile-worker";
import { createPorts, moduleJobs } from "./modules.ts";
import { buildCronItems, buildTaskList } from "./tasks.ts";

const GRAPHILE_WORKER_SCHEMA = "graphile_worker";

function toGraphileLogger(logger: Logger): GraphileLogger {
  return new GraphileLogger(() => (level: string, message: string) => {
    // Graphile messages carry task names, job ids and error messages. Errors thrown by task handlers are
    // replaced by SanitizedJobError (tasks.ts) first; other messages pass the logger's string sanitizer.
    const event = `graphile-worker: ${message}`;
    if (level === "error") logger.error(event);
    else if (level === "warning") logger.warn(event);
    else if (level === "info") logger.info(event);
    else logger.debug(event);
  });
}

export interface RunningWorker {
  /** Stops taking jobs, waits for running ones, then closes the pool. */
  stop(reason: string): Promise<void>;
  /** Settles when the runner exits (after stop, or on a fatal error). */
  readonly done: Promise<void>;
}

export async function startWorker(config: WorkerConfig, logger: Logger): Promise<RunningWorker> {
  // Pool budget (S1-contracts §6): `poolMax` connections for jobs plus one held by LISTEN.
  const concurrency = config.database.poolMax;
  const pool = createPool(
    { ...config.database, poolMax: concurrency + 1 },
    { applicationName: "crm-worker", logger },
  );
  const jobs = moduleJobs(config);
  const runner = await run({
    pgPool: pool,
    schema: GRAPHILE_WORKER_SCHEMA,
    concurrency,
    noHandleSignals: true,
    pollInterval: 2_000,
    // Schedules come from module job definitions; an explicit list stops Graphile from looking for a crontab file.
    parsedCronItems: buildCronItems(jobs),
    logger: toGraphileLogger(logger),
    // Handlers share this pool (S1-contracts §6), so their queries count towards `concurrency`.
    taskList: buildTaskList(jobs, { logger, db: drizzle({ client: pool }), ports: createPorts(config) }),
  });
  let closing: Promise<void> | undefined;
  const closePool = () => (closing ??= pool.end());
  return {
    async stop(reason) {
      await runner.stop(reason);
      await closePool();
    },
    done: runner.promise.finally(closePool),
  };
}
