import type { GraphDirectoryPort } from "@crm/integrations/graph";
import { z } from "zod";
import { defineJob, DomainError, type JobMap } from "../platform/index.ts";
import { syncRoles } from "./roles-sync.ts";

/** Every 15 minutes (contracts §4: at most 15 min until a removed role stops working). */
export const ROLES_SYNC_CRONTAB = "*/15 * * * *";

export interface IdentityJobDeps {
  /** Null until the real Graph adapter exists in the environment (S1.3): the job then fails and roles go stale. */
  readonly graph: GraphDirectoryPort | null;
}

export function createIdentityJobs(deps: IdentityJobDeps): JobMap {
  return {
    "roles.sync": defineJob(
      z.strictObject({}),
      async (_payload, context) => {
        if (deps.graph === null) {
          throw new DomainError("precondition_failed", "graph adapter is not configured", {
            details: { port: "graph" },
          });
        }
        const result = await syncRoles(context.db, deps.graph);
        context.logger.info("roles.sync.done", { ...result });
      },
      { schedule: { crontab: ROLES_SYNC_CRONTAB } },
    ),
  };
}
