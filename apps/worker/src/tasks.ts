import { type IntegrationPorts, isDomainError, type JobMap, type Logger, TASK_NAME } from "@crm/core/platform";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { type CronItem, parseCronItems, type ParsedCronItem, type Task, type TaskList } from "graphile-worker";

export interface TaskDeps {
  readonly logger: Logger;
  readonly db: NodePgDatabase;
  readonly ports: IntegrationPorts;
}

/** Key Graphile Worker adds to the payload of jobs scheduled by cron. */
const CRON_PAYLOAD_KEY = "_cron";

/**
 * Error that reaches Graphile Worker: it is logged by Graphile and stored in `_private_jobs.last_error`,
 * so it carries only a code (DomainError) or the error class name, never a message that may embed user data.
 */
export class SanitizedJobError extends Error {
  override readonly name = "SanitizedJobError";
}

export function sanitizeJobError(error: unknown): SanitizedJobError {
  if (isDomainError(error)) return new SanitizedJobError(`domain_error:${error.code}`);
  if (error instanceof Error) return new SanitizedJobError(error.name);
  return new SanitizedJobError(typeof error);
}

function withoutCronKey(payload: unknown): unknown {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) return payload;
  if (!Object.hasOwn(payload, CRON_PAYLOAD_KEY)) return payload;
  const rest: Record<string, unknown> = { ...payload };
  Reflect.deleteProperty(rest, CRON_PAYLOAD_KEY);
  return rest;
}

/** Merges module job maps into a Graphile Worker task list; duplicate or malformed names fail at startup. */
export function buildTaskList(maps: readonly JobMap[], deps: TaskDeps): TaskList {
  const taskList: TaskList = {};
  for (const map of maps) {
    for (const [name, definition] of Object.entries(map)) {
      if (!TASK_NAME.test(name)) throw new Error(`worker: invalid task name "${name}"`);
      if (Object.hasOwn(taskList, name)) throw new Error(`worker: task "${name}" is registered twice`);
      const scheduled = definition.schedule !== undefined;
      const task: Task = async (payload, helpers) => {
        const { job } = helpers;
        const logger = deps.logger.child({ task: name, jobId: job.id });
        try {
          await definition.run(scheduled ? withoutCronKey(payload) : payload, {
            logger,
            db: deps.db,
            ports: deps.ports,
            jobId: job.id,
            attempt: job.attempts,
            maxAttempts: job.max_attempts,
          });
        } catch (error) {
          // serializeError keeps only stack frames and codes; the rethrown error carries no free text.
          logger.error("job.failed", { error, attempt: job.attempts, maxAttempts: job.max_attempts });
          throw sanitizeJobError(error);
        }
      };
      taskList[name] = task;
    }
  }
  return taskList;
}

/** Cron items for scheduled module jobs; an invalid crontab fails at startup. */
export function buildCronItems(maps: readonly JobMap[]): ParsedCronItem[] {
  const items: CronItem[] = [];
  for (const map of maps) {
    for (const [name, definition] of Object.entries(map)) {
      if (definition.schedule === undefined) continue;
      items.push({ task: name, identifier: name, match: definition.schedule.crontab });
    }
  }
  return parseCronItems(items);
}
