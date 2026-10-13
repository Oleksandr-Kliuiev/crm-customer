import { createIdentityJobs, type EntraRegistration } from "@crm/core/identity";
import { createPlatformJobs, type IntegrationPorts, type JobMap, type WorkerConfig } from "@crm/core/platform";
import { privacyJobs } from "@crm/core/privacy";
import { ClientCredentialsTokenSource, createClientAssertionSigner } from "@crm/integrations/entra";
import { EntraGraphDirectory, FakeGraphDirectory } from "@crm/integrations/graph";
import { DEV_CLIENT_ID, DEV_WORKER_CLIENT_ID } from "@crm/integrations/graph/dev-directory";
import { ClamdScanner, FakeScanner, type ScannerPort } from "@crm/integrations/scanner";
import { LocalVolumeStorage, type StoragePort } from "@crm/integrations/storage";

type PortsConfig = Pick<WorkerConfig, "graph"> & Partial<Pick<WorkerConfig, "storage" | "scanner">>;

/** All four zones the worker mounts (D20): it moves files inbox → quarantine → files. */
export function createStorage(storage: WorkerConfig["storage"] | undefined): StoragePort | null {
  if (storage === null || storage === undefined) return null;
  return new LocalVolumeStorage({
    roots: {
      "inbox-public": storage.inboxPublicDir,
      "inbox-staff": storage.inboxStaffDir,
      quarantine: storage.quarantineDir,
      files: storage.filesDir,
    },
  });
}

export function createScanner(scanner: WorkerConfig["scanner"] | undefined): ScannerPort | null {
  if (scanner === null || scanner === undefined) return null;
  if (scanner.adapter === "fake") return new FakeScanner();
  return new ClamdScanner({ host: scanner.host, port: scanner.port });
}

/**
 * Integration ports handed to every job through JobContext (conventions §8, backlog 25). Graph: the `entra` adapter
 * authenticated as `crm-worker` with its certificate (D24), the fixture directory (`fake`, APP_ENV=local only), or
 * null when Entra is not configured locally. Storage and scanner: the worker's volumes and clamd (or the local fake).
 */
export function createPorts(config: PortsConfig): IntegrationPorts {
  const files = { storage: createStorage(config.storage), scanner: createScanner(config.scanner) };
  return { graph: createGraph(config), ...files };
}

function createGraph(config: Pick<WorkerConfig, "graph">): IntegrationPorts["graph"] {
  const { graph } = config;
  if (graph === null) return null;
  if (graph.adapter === "fake") return new FakeGraphDirectory();
  const tokens = new ClientCredentialsTokenSource({
    authority: graph.authority,
    tenantId: graph.tenantId,
    clientId: graph.workerClientId,
    sign: createClientAssertionSigner(graph.certificate),
  });
  return new EntraGraphDirectory({
    tenantId: graph.tenantId,
    staffAppId: graph.staffClientId,
    baseUrl: graph.graphBaseUrl,
    tokens,
  });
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
export function moduleJobs(config: PortsConfig = { graph: null }): readonly JobMap[] {
  const platform = createPlatformJobs(
    config.scanner === null || config.scanner === undefined ? {} : { maxSignatureAgeHours: config.scanner.maxSignatureAgeHours },
  );
  return [platform, createIdentityJobs({ registrations: entraRegistrations(config) }), privacyJobs];
}
