import { z } from "zod";
import { DEFAULT_MAX_SIGNATURE_AGE_HOURS } from "./config/files.ts";
import { DomainError } from "./errors.ts";
import { runScan } from "./files/scan.ts";
import { defineJob, type JobMap } from "./jobs/define.ts";
import { writeOpsStatus } from "./ops-status.ts";

/** Every minute: `ops_status.worker_heartbeat` (liveness for `checks.sh`, RPO measurement of the restore test). */
export const HEARTBEAT_CRONTAB = "* * * * *";
/** Every 5 minutes: pending uploads that are due (new ones are also enqueued right at ingest). */
export const FILES_SCAN_CRONTAB = "*/5 * * * *";

export interface PlatformJobOptions {
  /** SCANNER_MAX_SIGNATURE_AGE_HOURS of the worker configuration. */
  readonly maxSignatureAgeHours?: number;
}

/**
 * Platform tasks. `platform.ping` proves the path enqueue_public/enqueue_staff → worker (S1.1); `platform.heartbeat`
 * and `files.scan` arrive with S1.3 step 3.
 */
export function createPlatformJobs(options: PlatformJobOptions = {}): JobMap {
  const maxSignatureAgeHours = options.maxSignatureAgeHours ?? DEFAULT_MAX_SIGNATURE_AGE_HOURS;
  return {
    "platform.ping": defineJob(z.strictObject({}), (_payload, context) => {
      context.logger.info("platform.ping.done", { attempt: context.attempt });
      return Promise.resolve();
    }),
    "platform.heartbeat": defineJob(
      z.strictObject({}),
      async (_payload, context) => {
        const now = new Date();
        await writeOpsStatus(context.db, "worker_heartbeat", { beatAt: now.toISOString(), jobId: context.jobId }, now);
      },
      { schedule: { crontab: HEARTBEAT_CRONTAB } },
    ),
    "files.scan": defineJob(
      z.strictObject({ documentId: z.uuid().optional() }),
      async (payload, context) => {
        const { storage, scanner } = context.ports;
        if (storage === null || scanner === null) {
          // Locally without STORAGE_* or a scanner: nothing can be uploaded or nothing can become clean.
          context.logger.info("files.scan.not_configured", { storage: storage !== null, scanner: scanner !== null });
          return;
        }
        const result = await runScan(
          { db: context.db, storage, scanner, logger: context.logger, maxSignatureAgeHours },
          payload.documentId === undefined ? {} : { documentId: payload.documentId },
        );
        context.logger.info("files.scan.done", { scanner: result.scanner, errors: result.errors, ...result.outcomes });
        if (result.errors > 0) {
          throw new DomainError("precondition_failed", "some documents could not be scanned", {
            details: { errors: result.errors },
          });
        }
      },
      { schedule: { crontab: FILES_SCAN_CRONTAB } },
    ),
  };
}
