import { type JobMap, platformJobs } from "@crm/core/platform";

/**
 * Job maps of all modules (`packages/core/src/<module>/jobs.ts`, exported through the module's index).
 * A new module with background tasks adds one line here.
 */
export const moduleJobs: readonly JobMap[] = [platformJobs];
