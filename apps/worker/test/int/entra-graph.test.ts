import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createLogger, loadConfig, readOpsStatus, uuidv7 } from "@crm/core/platform";
import { createDb, type DatabaseHandle } from "@crm/db";
import { startTestDatabase, type TestDatabase, withClient } from "@crm/db/testing";
import { createTestCertificate } from "@crm/integrations/entra/testing";
import { DEV_WORKER_CLIENT_ID, devPersona } from "@crm/integrations/graph/dev-directory";
import { type MockOidc, startMockOidc } from "@crm/oidc-mock";
import type { JobHelpers, TaskList } from "graphile-worker";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPorts, moduleJobs } from "../../src/modules.ts";
import { buildTaskList } from "../../src/tasks.ts";

// S1.3 step 2 on the worker: GRAPH_ADAPTER=entra with the crm-worker certificate (private_key_jwt) against the mock
// Entra ID and its Graph stub; roles.sync over several pages, a failing page writes nothing; entra.credentials.check
// writes ops_status (S1.3 §6 checks 6, 7; stack checks 14–15 repeat this through Caddy).

let db: TestDatabase;
let mock: MockOidc;
let worker: DatabaseHandle;
let tasks: TaskList;
const certDir = mkdtempSync(path.join(tmpdir(), "crm-worker-entra-"));
const logger = createLogger({ level: "silent", service: "worker" });
const helpers = { job: { id: "1", attempts: 1, max_attempts: 5 } } as unknown as JobHelpers;
const ids = { admin: uuidv7(), viewer: uuidv7() };

async function run(task: string): Promise<void> {
  const handler = tasks[task];
  if (handler === undefined) throw new Error(`${task} is not registered`);
  await handler({}, helpers);
}

async function rolesOf(id: string): Promise<{ roles: string[]; active: boolean; roles_synced_at: Date }> {
  return withClient(db.urls.admin, async (client) => {
    const result = await client.query<{ roles: string[]; active: boolean; roles_synced_at: Date }>(
      "select roles, active, roles_synced_at from users where id = $1",
      [id],
    );
    const [row] = result.rows;
    if (row === undefined) throw new Error("user missing");
    return row;
  });
}

beforeAll(async () => {
  const workerCert = createTestCertificate({ days: 120 });
  const files = workerCert.writeTo(certDir, "crm-worker");
  [db, mock] = await Promise.all([
    startTestDatabase(),
    startMockOidc({
      clientSecret: "int-local-secret",
      clients: [{ clientId: DEV_WORKER_CLIENT_ID, certificatePem: workerCert.certificatePem, grants: ["client_credentials"] }],
      redirectUris: [],
    }),
  ]);
  const config = loadConfig("worker", {
    ...db.env,
    GRAPH_ADAPTER: "entra",
    ENTRA_TENANT_ID: mock.tenantId,
    ENTRA_STAFF_CLIENT_ID: mock.clientId,
    ENTRA_WORKER_CLIENT_ID: DEV_WORKER_CLIENT_ID,
    ENTRA_WORKER_CERT_FILE: files.certFile,
    ENTRA_WORKER_KEY_FILE: files.keyFile,
    ENTRA_AUTHORITY: mock.authority,
    GRAPH_BASE_URL: mock.graphBaseUrl,
  });
  expect(config.graph?.adapter).toBe("entra");
  worker = createDb({ url: db.urls.worker, poolMax: 2 }, { applicationName: "crm-int-worker", logger });
  tasks = buildTaskList(moduleJobs(config), { logger, db: worker.db, ports: createPorts(config) });
  await withClient(db.urls.staff, async (client) => {
    for (const [key, id] of Object.entries(ids)) {
      const persona = devPersona(key);
      await client.query(
        `insert into users (id, entra_oid, tenant_id, email, display_name, roles, is_guest, active, roles_synced_at,
           created_at, updated_at)
         values ($1, $2, $3, $4, $5, '{}', false, true, now() - interval '1 hour', now(), now())`,
        [id, persona.oid, mock.tenantId, persona.email, persona.name],
      );
    }
  });
});

afterAll(async () => {
  await worker.close();
  await mock.stop();
  await db.stop();
  rmSync(certDir, { recursive: true, force: true });
});

describe("worker with GRAPH_ADAPTER=entra", () => {
  it("roles.sync reads all pages through the certificate-authenticated adapter", async () => {
    await run("roles.sync");
    expect((await rolesOf(ids.admin)).roles).toEqual(["Admin"]);
    expect((await rolesOf(ids.viewer)).roles).toEqual(["Viewer"]);
  });

  it("writes nothing when a later page fails, then applies the change once Graph answers again", async () => {
    mock.setUserRoles(devPersona("viewer").oid, []);
    const before = await rolesOf(ids.viewer);
    mock.failGraphRequests({ status: 500, match: "skiptoken" });
    await expect(run("roles.sync")).rejects.toThrow("GraphError");
    expect(await rolesOf(ids.viewer)).toEqual(before);
    mock.failGraphRequests({ status: 429, retryAfter: "0", match: "appRoleAssignedTo" });
    await run("roles.sync");
    expect(await rolesOf(ids.viewer)).toMatchObject({ roles: [], active: false });
  });

  it("entra.credentials.check records the expiry of both registrations in ops_status", async () => {
    await run("entra.credentials.check");
    const ok = await readOpsStatus(worker.db, "entra_credentials");
    expect(ok?.value).toMatchObject({
      status: "ok",
      registrations: [
        { name: "crm-staff", appId: mock.clientId, certificates: 0, secrets: 1, status: "ok" },
        { name: "crm-worker", appId: DEV_WORKER_CLIENT_ID, certificates: 1, secrets: 0, status: "ok" },
      ],
    });
    mock.setCredentialEndDate(DEV_WORKER_CLIENT_ID, new Date(Date.now() + (10 * 24 + 1) * 60 * 60 * 1000));
    await run("entra.credentials.check");
    const soon = await readOpsStatus(worker.db, "entra_credentials");
    expect(soon?.value).toMatchObject({ status: "lt_14_days", registrations: [{ status: "ok" }, { daysLeft: 10 }] });
  });

  it("records an error status and fails the job when Graph refuses", async () => {
    mock.failGraphRequests({ status: 403 }, { status: 403 });
    await expect(run("entra.credentials.check")).rejects.toThrow("GraphError");
    const row = await readOpsStatus(worker.db, "entra_credentials");
    expect(row?.value).toMatchObject({ status: "error", registrations: [{ error: "forbidden" }, { error: "forbidden" }] });
  });
});
