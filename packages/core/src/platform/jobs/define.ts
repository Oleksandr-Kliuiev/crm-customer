import type { GraphDirectoryPort } from "@crm/integrations/graph";
import type { ScannerPort } from "@crm/integrations/scanner";
import type { StoragePort } from "@crm/integrations/storage";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { z } from "zod";
import { DomainError } from "../errors.ts";
import type { Logger } from "../logger/logger.ts";

/**
 * Integration ports (`packages/integrations/*`) the worker hands to every job (backlog 25). A port is null when the
 * environment does not configure it (locally); a job that needs it fails with a precondition error.
 */
export interface IntegrationPorts {
  readonly graph: GraphDirectoryPort | null;
  /** The worker's storage zones (inboxes, quarantine, files; D20). */
  readonly storage: StoragePort | null;
  /** clamd or the local fake (D21). */
  readonly scanner: ScannerPort | null;
}

/**
 * Job handler contract shared by all modules (conventions §7). Modules export a `jobs` map from their
 * `jobs.ts`; apps/worker adapts it to Graphile Worker, so modules never import the queue library.
 */
export interface JobContext {
  /** Already bound to the task name and job id. */
  readonly logger: Logger;
  /**
   * Drizzle over the worker's own pool (S1-contracts §6 budget), connected as app_worker. Handlers never open
   * pools of their own.
   */
  readonly db: NodePgDatabase;
  /** External systems are reached only through these (AGENTS invariant 3). */
  readonly ports: IntegrationPorts;
  readonly jobId: string;
  readonly attempt: number;
  readonly maxAttempts: number;
}

/**
 * Recurring schedule in Graphile Worker crontab syntax, e.g. `0 3 * * *` (03:00 daily), evaluated in the worker
 * process time zone (UTC in the containers). The task name is the cron identifier.
 */
export interface JobSchedule {
  readonly crontab: string;
}

export interface JobDefinition {
  run(payload: unknown, context: JobContext): Promise<void>;
  readonly schedule?: JobSchedule;
}

export type JobMap = Readonly<Record<string, JobDefinition>>;

/** Task names: `<module>.<action>`, lowercase, as in the queue allowlists (S1-contracts §3). */
export const TASK_NAME = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_.]*$/;

/** Wraps a thin handler with payload validation; an invalid payload fails the attempt with a typed error. */
export function defineJob<Schema extends z.ZodType>(
  schema: Schema,
  handle: (payload: z.output<Schema>, context: JobContext) => Promise<void>,
  options: { readonly schedule?: JobSchedule } = {},
): JobDefinition {
  return {
    ...(options.schedule === undefined ? {} : { schedule: options.schedule }),
    async run(payload, context) {
      const parsed = schema.safeParse(payload);
      if (!parsed.success) {
        // Issue paths only: payload values could contain personal data.
        const fields = parsed.error.issues.map((issue) => issue.path.join(".") || "(root)").join(",");
        throw new DomainError("validation_failed", "invalid job payload", { details: { fields } });
      }
      await handle(parsed.data, context);
    },
  };
}
