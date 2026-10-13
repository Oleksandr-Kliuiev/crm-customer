import { z } from "zod";
import { defineJob, DomainError, type JobMap } from "../platform/index.ts";
import { checkEntraCredentials, type EntraRegistration } from "./credentials-check.ts";
import { syncRoles } from "./roles-sync.ts";

/** Every 15 minutes (contracts §4: at most 15 min until a removed role stops working). */
export const ROLES_SYNC_CRONTAB = "*/15 * * * *";
/** Daily at 06:00 UTC: certificate expiry of both Entra registrations (D24). */
export const CREDENTIALS_CHECK_CRONTAB = "0 6 * * *";

export interface IdentityJobDeps {
  /** Registrations whose credential expiry `entra.credentials.check` watches (empty when Entra is not configured). */
  readonly registrations: readonly EntraRegistration[];
}

export function createIdentityJobs(deps: IdentityJobDeps): JobMap {
  return {
    "roles.sync": defineJob(
      z.strictObject({}),
      async (_payload, context) => {
        const { graph } = context.ports;
        if (graph === null) {
          throw new DomainError("precondition_failed", "graph adapter is not configured", {
            details: { port: "graph" },
          });
        }
        const result = await syncRoles(context.db, graph);
        context.logger.info("roles.sync.done", { ...result });
      },
      { schedule: { crontab: ROLES_SYNC_CRONTAB } },
    ),
    "entra.credentials.check": defineJob(
      z.strictObject({}),
      async (_payload, context) => {
        const result = await checkEntraCredentials(context.db, context.ports.graph, deps.registrations);
        const days = Object.fromEntries(result.registrations.map((item) => [item.name, item.daysLeft]));
        context.logger.info("entra.credentials.checked", { status: result.status, error: result.error, ...days });
      },
      { schedule: { crontab: CREDENTIALS_CHECK_CRONTAB } },
    ),
  };
}
