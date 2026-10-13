import { ClientCredentialsTokenSource, createClientAssertionSigner, loadClientCertificate } from "@crm/integrations/entra";
import { createTestCertificate } from "@crm/integrations/entra/testing";
import { devAssignments, EntraGraphDirectory } from "@crm/integrations/graph";
import { DEV_WORKER_CLIENT_ID, devPersona } from "@crm/integrations/graph/dev-directory";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type MockOidc, startMockOidc } from "./server.ts";

let mock: MockOidc;
let graph: EntraGraphDirectory;
let sleeps: number[];
let notAfter: Date;

beforeAll(async () => {
  const worker = createTestCertificate({ days: 90 });
  notAfter = loadClientCertificate(worker).notAfter;
  mock = await startMockOidc({
    clientSecret: "local-secret",
    clients: [{ clientId: DEV_WORKER_CLIENT_ID, certificatePem: worker.certificatePem, grants: ["client_credentials"] }],
    redirectUris: [],
  });
  sleeps = [];
  graph = new EntraGraphDirectory({
    tenantId: mock.tenantId,
    staffAppId: mock.clientId,
    baseUrl: mock.graphBaseUrl,
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
    tokens: new ClientCredentialsTokenSource({
      authority: mock.authority,
      tenantId: mock.tenantId,
      clientId: DEV_WORKER_CLIENT_ID,
      sign: createClientAssertionSigner(loadClientCertificate(worker)),
    }),
  });
});
afterAll(async () => {
  await mock.stop();
});

const sorted = <T extends { principalId: string; appRoleValue: string | null }>(items: readonly T[]) =>
  [...items].sort((a, b) => `${a.principalId}${String(a.appRoleValue)}`.localeCompare(`${b.principalId}${String(b.appRoleValue)}`));

describe("Graph stub of the mock through the real adapter", () => {
  it("serves the dev assignments across pages", async () => {
    const snapshot = await graph.listAppRoleAssignments();
    expect(snapshot.tenantId).toBe(mock.tenantId);
    expect(sorted(snapshot.assignments)).toEqual(sorted(devAssignments()));
  });

  it("reflects role changes made through the control endpoint", async () => {
    const oid = devPersona("viewer").oid;
    const control = await fetch(`${mock.authority}/_mock/roles`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ oid, roles: [] }),
    });
    expect(control.status).toBe(200);
    const snapshot = await graph.listAppRoleAssignments();
    expect(snapshot.assignments.some((item) => item.principalId === oid)).toBe(false);
    mock.setUserRoles(oid, ["Viewer"]);
  });

  it("reports certificate and secret expiry, with an override for checks", async () => {
    const worker = await graph.getApplicationCredentials(DEV_WORKER_CLIENT_ID);
    expect(worker.credentials).toEqual([{ kind: "certificate", keyId: expect.any(String) as string, endDateTime: notAfter }]);
    const staff = await graph.getApplicationCredentials(mock.clientId);
    expect(staff.credentials.map((item) => item.kind)).toEqual(["secret"]);
    const soon = new Date(Date.now() + 10 * 86_400_000);
    soon.setMilliseconds(0);
    mock.setCredentialEndDate(DEV_WORKER_CLIENT_ID, soon);
    expect((await graph.getApplicationCredentials(DEV_WORKER_CLIENT_ID)).credentials[0]?.endDateTime).toEqual(soon);
  });

  it("retries injected 429 after Retry-After and fails the whole call when a later page fails", async () => {
    sleeps.length = 0;
    mock.failGraphRequests({ status: 429, retryAfter: "1" });
    await expect(graph.listAppRoleAssignments()).resolves.toBeDefined();
    expect(sleeps).toEqual([1000]);
    mock.failGraphRequests({ status: 500, match: "skiptoken" });
    await expect(graph.listAppRoleAssignments()).rejects.toMatchObject({ code: "unavailable" });
  });

  it("refuses requests without a valid app token", async () => {
    const response = await fetch(`${mock.graphBaseUrl}/v1.0/applications(appId='${DEV_WORKER_CLIENT_ID}')`, {
      headers: { authorization: "Bearer not-a-token" },
    });
    expect(response.status).toBe(401);
  });
});
