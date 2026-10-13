import { describe, expect, it } from "vitest";
import { TokenError } from "../entra/index.ts";
import { EntraGraphDirectory } from "./adapter.ts";
import { devPersona, DEV_TENANT_ID } from "./fixtures/dev-directory.ts";
import {
  applicationCredentialsResponse,
  assignmentPages,
  servicePrincipalResponse,
  STAFF_APP_ID,
  STAFF_SERVICE_PRINCIPAL_ID,
} from "./fixtures/graph-responses.ts";
import { GraphError } from "./port.ts";

type Reply = { status: number; body?: unknown; headers?: Record<string, string> };

/** Fake `fetch` answering by URL substring; each route replies in order and repeats its last reply. */
function graphServer(routes: Record<string, Reply[]>) {
  const requests: { url: string; authorization: string | null }[] = [];
  const fetchImpl = ((input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : input.toString();
    requests.push({ url, authorization: new Headers(init?.headers).get("authorization") });
    const key = Object.keys(routes).find((candidate) => url.includes(candidate));
    const queue = key === undefined ? undefined : routes[key];
    const reply = (queue !== undefined && queue.length > 1 ? queue.shift() : queue?.[0]) ?? { status: 404 };
    const body = reply.body === undefined ? null : JSON.stringify(reply.body);
    return Promise.resolve(new Response(body, { status: reply.status, headers: reply.headers ?? {} }));
  }) as typeof fetch;
  return { fetchImpl, requests };
}

function directory(fetchImpl: typeof fetch, extra: { sleeps?: number[]; tokenError?: TokenError } = {}) {
  let tokenCalls = 0;
  const graph = new EntraGraphDirectory({
    tenantId: DEV_TENANT_ID,
    staffAppId: STAFF_APP_ID,
    fetch: fetchImpl,
    sleep: (ms) => {
      extra.sleeps?.push(ms);
      return Promise.resolve();
    },
    tokens: {
      getToken: () => {
        tokenCalls += 1;
        return extra.tokenError === undefined ? Promise.resolve("token-1") : Promise.reject(extra.tokenError);
      },
    },
  });
  return { graph, tokenCalls: () => tokenCalls };
}

const SP = "servicePrincipals(appId=";
const PAGE1 = `servicePrincipals/${STAFF_SERVICE_PRINCIPAL_ID}/appRoleAssignedTo?$select`;
const PAGE2 = "$skiptoken=page2";

describe("EntraGraphDirectory.listAppRoleAssignments", () => {
  it("reads every page and maps app role ids to values", async () => {
    const server = graphServer({
      [SP]: [{ status: 200, body: servicePrincipalResponse }],
      [PAGE1]: [{ status: 200, body: assignmentPages[0] }],
      [PAGE2]: [{ status: 200, body: assignmentPages[1] }],
    });
    const snapshot = await directory(server.fetchImpl).graph.listAppRoleAssignments();
    expect(snapshot.tenantId).toBe(DEV_TENANT_ID);
    expect(snapshot.assignments).toEqual([
      { principalId: devPersona("admin").oid, principalType: "User", appRoleValue: "Admin" },
      { principalId: devPersona("advisor").oid, principalType: "User", appRoleValue: "Advisor" },
      { principalId: devPersona("advisor-jury").oid, principalType: "User", appRoleValue: "LegacyRole" },
      { principalId: "f0000000-0000-4000-8000-000000000001", principalType: "Group", appRoleValue: null },
      { principalId: devPersona("viewer").oid, principalType: "User", appRoleValue: null },
    ]);
    expect(server.requests.map((request) => request.url)).toEqual([
      `https://graph.microsoft.com/v1.0/servicePrincipals(appId='${STAFF_APP_ID}')?$select=id,appRoles`,
      `https://graph.microsoft.com/v1.0/servicePrincipals/${STAFF_SERVICE_PRINCIPAL_ID}/appRoleAssignedTo?$select=principalId,principalType,appRoleId&$top=999`,
      assignmentPages[0]["@odata.nextLink"],
    ]);
    expect(server.requests.every((request) => request.authorization === "Bearer token-1")).toBe(true);
  });

  it("waits for Retry-After on 429 and 503, then continues", async () => {
    const sleeps: number[] = [];
    const server = graphServer({
      [SP]: [{ status: 200, body: servicePrincipalResponse }],
      [PAGE1]: [{ status: 429, headers: { "retry-after": "2" } }, { status: 200, body: assignmentPages[0] }],
      [PAGE2]: [{ status: 503, headers: { "retry-after": "1" } }, { status: 200, body: assignmentPages[1] }],
    });
    const snapshot = await directory(server.fetchImpl, { sleeps }).graph.listAppRoleAssignments();
    expect(snapshot.assignments).toHaveLength(5);
    expect(sleeps).toEqual([2000, 1000]);
  });

  it("fails the whole call with GraphError when a later page fails (nothing partial is returned)", async () => {
    for (const [reply, code] of [
      [{ status: 500 }, "unavailable"],
      [{ status: 403 }, "forbidden"],
      [{ status: 200, body: { value: "not-a-list" } }, "invalid_response"],
      [{ status: 429, headers: { "retry-after": "0" } }, "throttled"],
    ] as const) {
      const server = graphServer({
        [SP]: [{ status: 200, body: servicePrincipalResponse }],
        [PAGE1]: [{ status: 200, body: assignmentPages[0] }],
        [PAGE2]: [reply],
      });
      const error: unknown = await directory(server.fetchImpl).graph.listAppRoleAssignments().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(GraphError);
      expect((error as GraphError).code).toBe(code);
    }
  });

  it("never follows a nextLink off the Graph origin (the bearer token stays with Graph)", async () => {
    const server = graphServer({
      [SP]: [{ status: 200, body: servicePrincipalResponse }],
      [PAGE1]: [{ status: 200, body: { value: [], "@odata.nextLink": "https://evil.test/v1.0/next" } }],
    });
    await expect(directory(server.fetchImpl).graph.listAppRoleAssignments()).rejects.toMatchObject({
      code: "invalid_response",
    });
    expect(server.requests.some((request) => request.url.startsWith("https://evil.test"))).toBe(false);
  });

  it("maps token failures: rejected credentials → unauthorized, outage → unavailable", async () => {
    const server = graphServer({});
    for (const [tokenError, code] of [
      [new TokenError("rejected", 401), "unauthorized"],
      [new TokenError("unavailable", null), "unavailable"],
    ] as const) {
      await expect(directory(server.fetchImpl, { tokenError }).graph.listAppRoleAssignments()).rejects.toMatchObject({
        code,
      });
    }
    expect(server.requests).toHaveLength(0);
  });

  it("puts no response data into the error message", async () => {
    const server = graphServer({ [SP]: [{ status: 404, body: { error: { message: "ada.admin@crm-dev.test" } } }] });
    const error = (await directory(server.fetchImpl).graph.listAppRoleAssignments().catch((e: unknown) => e)) as Error;
    expect(error.message).toBe("graph listAppRoleAssignments failed: not_found");
  });
});

describe("EntraGraphDirectory.getApplicationCredentials", () => {
  it("returns certificates and client secrets with their end dates", async () => {
    const server = graphServer({ "applications(appId=": [{ status: 200, body: applicationCredentialsResponse }] });
    const result = await directory(server.fetchImpl).graph.getApplicationCredentials(STAFF_APP_ID);
    expect(result).toEqual({
      appId: STAFF_APP_ID,
      credentials: [
        { kind: "certificate", keyId: "c0000000-0000-4000-8000-000000000001", endDateTime: new Date("2027-03-01T10:00:00Z") },
        { kind: "secret", keyId: "b0000000-0000-4000-8000-000000000001", endDateTime: new Date("2026-12-01T00:00:00Z") },
      ],
    });
    expect(server.requests[0]?.url).toBe(
      `https://graph.microsoft.com/v1.0/applications(appId='${STAFF_APP_ID}')?$select=keyCredentials,passwordCredentials`,
    );
  });

  it("refuses a malformed app id before calling Graph", async () => {
    const server = graphServer({});
    await expect(directory(server.fetchImpl).graph.getApplicationCredentials("x') or 1 eq 1")).rejects.toMatchObject({
      code: "invalid_response",
    });
    expect(server.requests).toHaveLength(0);
  });
});
