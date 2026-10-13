import { createIdentityJobs, type EntraRegistration } from "@crm/core/identity";
import { type IntegrationPorts, type JobMap, platformJobs, type WorkerConfig } from "@crm/core/platform";
import { privacyJobs } from "@crm/core/privacy";
import { ClientCredentialsTokenSource, createClientAssertionSigner } from "@crm/integrations/entra";
import { EntraGraphDirectory, FakeGraphDirectory } from "@crm/integrations/graph";
import { DEV_CLIENT_ID, DEV_WORKER_CLIENT_ID } from "@crm/integrations/graph/dev-directory";

/**
 * Integration ports handed to every job through JobContext (conventions §8, backlog 25). Graph: the `entra` adapter
 * authenticated as `crm-worker` with its certificate (D24), the fixture directory (`fake`, APP_ENV=local only), or
 * null when Entra is not configured locally.
 */
export function createPorts(config: Pick<WorkerConfig, "graph">): IntegrationPorts {
  const { graph } = config;
  if (graph === null) return { graph: null };
  if (graph.adapter === "fake") return { graph: new FakeGraphDirectory() };
  const tokens = new ClientCredentialsTokenSource({
    authority: graph.authority,
    tenantId: graph.tenantId,
    clientId: graph.workerClientId,
    sign: createClientAssertionSigner(graph.certificate),
  });
  return {
    graph: new EntraGraphDirectory({
      tenantId: graph.tenantId,
      staffAppId: graph.staffClientId,
      baseUrl: graph.graphBaseUrl,
      tokens,
    }),
  };
}

/** The registrations `entra.credentials.check` watches; with the fake adapter, the dev fixtures. */
export function entraRegistrations(config: Pick<WorkerConfig, "graph">): readonly EntraRegistration[] {
  const { graph } = config;
  if (graph === null) return [];
  const [staff, worker] =
    graph.adapter === "fake" ? [DEV_CLIENT_ID, DEV_WORKER_CLIENT_ID] : [graph.staffClientId, graph.workerClientId];
  return [
    { name: "crm-staff", appId: staff },
    { name: "crm-worker", appId: worker },
  ];
}

/**
 * Job maps of all modules (`packages/core/src/<module>/jobs.ts`, exported through the module's index).
 * A new module with background tasks adds one line here.
 */
export function moduleJobs(config: Pick<WorkerConfig, "graph"> = { graph: null }): readonly JobMap[] {
  return [platformJobs, createIdentityJobs({ registrations: entraRegistrations(config) }), privacyJobs];
}
