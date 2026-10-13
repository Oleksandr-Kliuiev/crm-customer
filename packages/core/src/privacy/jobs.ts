import { z } from "zod";
import { defineJob, type JobMap } from "../platform/index.ts";
import { applyRetention } from "./retention.ts";

/** Daily at 03:30 UTC. */
export const RETENTION_CRONTAB = "30 3 * * *";

export const jobs: JobMap = {
  "privacy.retention": defineJob(
    z.strictObject({}),
    async (_payload, context) => {
      const result = await applyRetention(context.db, {
        correlationId: `job:${context.jobId}`,
        logger: context.logger,
        storage: context.ports.storage,
      });
      context.logger.info("privacy.retention.done", {
        auditPurged: result.auditPurged,
        usersAnonymized: result.usersAnonymized,
        failedJobsPurged: result.failedJobsPurged,
        rejectedFilesPurged: result.rejectedFilesPurged,
        exportsPurged: result.exportsPurged,
        skipped: result.skipped.join(","),
      });
    },
    { schedule: { crontab: RETENTION_CRONTAB } },
  ),
};
