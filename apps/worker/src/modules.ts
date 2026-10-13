import { createIdentityJobs } from "@crm/core/identity";
import { type JobMap, platformJobs, type WorkerConfig } from "@crm/core/platform";
import { privacyJobs } from "@crm/core/privacy";
import { FakeGraphDirectory, type GraphDirectoryPort } from "@crm/integrations/graph";

/** Integration ports handed to module jobs (conventions §8). The real Graph adapter arrives with S1.3. */
export interface WorkerPorts {
  readonly graph: GraphDirectoryPort | null;
}

export function createPorts(config: Pick<WorkerConfig, "graphAdapter">): WorkerPorts {
  // `fake` is accepted by the config only with APP_ENV=local (dev tenant fixture shared with the mock sign-in).
  return { graph: config.graphAdapter === "fake" ? new FakeGraphDirectory() : null };
}

/**
 * Job maps of all modules (`packages/core/src/<module>/jobs.ts`, exported through the module's index).
 * A new module with background tasks adds one line here.
 */
export function moduleJobs(ports: WorkerPorts): readonly JobMap[] {
  return [platformJobs, createIdentityJobs({ graph: ports.graph }), privacyJobs];
}
