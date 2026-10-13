import { createLogger, loadConfig, type WorkerConfig } from "@crm/core/platform";

/**
 * Worker process: Graphile Worker running module tasks as the `app_worker` group (DATABASE_URL_WORKER, or
 * DATABASE_URL_WORKER_FILE). SIGTERM/SIGINT stop it gracefully: running jobs finish, then the pool closes.
 */
const SHUTDOWN_GRACE_MS = 25_000;

let config: WorkerConfig;
try {
  config = loadConfig("worker");
} catch (error) {
  // Same fail-fast contract as staff/public: a structured fatal line, then a non-zero exit.
  createLogger({ level: "info", service: "worker" }).fatal("config.invalid", { error });
  process.exit(1);
}
const logger = createLogger({ level: config.logLevel, service: "worker" });

const { startWorker } = await import("./runner.ts");
const worker = await startWorker(config, logger);
logger.info("worker.started", { appEnv: config.appEnv });

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("worker.stopping", { signal });
  const forceExit = setTimeout(() => {
    logger.error("worker.stop_timeout", { graceMs: SHUTDOWN_GRACE_MS });
    process.exit(1);
  }, SHUTDOWN_GRACE_MS);
  forceExit.unref();
  try {
    await worker.stop(signal);
    logger.info("worker.stopped");
  } catch (error) {
    logger.error("worker.stop_failed", { error });
    process.exitCode = 1;
  }
}

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    void shutdown(signal);
  });
}

worker.done.then(
  () => {
    if (!shuttingDown) {
      logger.error("worker.exited_unexpectedly");
      process.exitCode = 1;
    }
  },
  (error: unknown) => {
    logger.fatal("worker.crashed", { error });
    process.exitCode = 1;
  },
);
