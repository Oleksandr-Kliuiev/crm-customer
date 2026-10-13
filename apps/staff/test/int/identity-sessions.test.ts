import { accessStatus, authenticate, revokeUserSessions, syncRoles } from "@crm/core/identity";
import { createLogger, isDomainError } from "@crm/core/platform";
import { createDb, type DatabaseHandle } from "@crm/db";
import { withClient } from "@crm/db/testing";
import { FakeGraphDirectory } from "@crm/integrations/graph";
import { devPersona } from "@crm/integrations/graph/dev-directory";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type AuthHarness, headersOf, signIn, startAuthHarness } from "./support/auth-harness.ts";

// Sessions and role freshness (S1-contracts §4): revoke → 401, 8 h absolute → 401, role removed by roles.sync → 403.

/** The contract value, written out here rather than imported, so loosening the implementation fails these tests. */
const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;

let harness: AuthHarness;
let worker: DatabaseHandle;

beforeAll(async () => {
  harness = await startAuthHarness();
  const logger = createLogger({ level: "silent", service: "worker" });
  worker = createDb({ kind: "url", url: harness.db.urls.worker, poolMax: 2 }, { applicationName: "crm-int-worker", logger });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await worker.close();
  await harness.stop();
});

function current(headers: Headers) {
  return authenticate({ auth: harness.auth, db: harness.staff.db }, headers);
}

function admin<T>(sql: string, values: unknown[] = []): Promise<T[]> {
  return withClient(harness.db.urls.admin, async (client) => (await client.query(sql, values)).rows as T[]);
}

describe("sessions", () => {
  it("last exactly 8 hours from sign-in and are not extended by activity", async () => {
    const { jar } = await signIn(harness, "viewer");
    const user = await current(headersOf(jar));
    const [row] = await admin<{ created_at: Date; expires_at: Date }>(
      "select created_at, expires_at from sessions where id = $1",
      [user?.sessionId],
    );
    const lifetime = (row?.expires_at.getTime() ?? 0) - (row?.created_at.getTime() ?? 0);
    // Better Auth takes `now` twice while creating the row, so the two stamps may differ by a millisecond or so.
    expect(Math.abs(lifetime - EIGHT_HOURS_MS)).toBeLessThan(1_000);
    for (let request = 0; request < 3; request += 1) await current(headersOf(jar));
    const [after] = await admin<{ expires_at: Date }>("select expires_at from sessions where id = $1", [user?.sessionId]);
    expect(after?.expires_at).toEqual(row?.expires_at);
  });

  it("answer 401 after 8 hours even with continuous activity", async () => {
    const { jar } = await signIn(harness, "advisor");
    const graph = new FakeGraphDirectory({ tenantId: harness.mock.tenantId });
    const start = Date.now();
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    for (const at of [2 * 3_600_000, 4 * 3_600_000, 6 * 3_600_000, EIGHT_HOURS_MS - 1_000]) {
      vi.setSystemTime(start + at);
      // The worker keeps roles fresh meanwhile (roles.sync every 15 min).
      await syncRoles(worker.db, graph);
      expect(accessStatus(await current(headersOf(jar)), "dashboard.view")).toBe(200);
    }
    vi.setSystemTime(start + EIGHT_HOURS_MS + 1_000);
    expect(accessStatus(await current(headersOf(jar)), "dashboard.view")).toBe(401);
  });

  it("answer 401 when the same cookie is replayed after an admin revoked the sessions", async () => {
    const adminSession = await signIn(harness, "admin");
    const actor = await current(headersOf(adminSession.jar));
    const target = await signIn(harness, "viewer");
    const victim = await current(headersOf(target.jar));
    expect(accessStatus(victim, "dashboard.view")).toBe(200);
    expect(await revokeUserSessions(harness.staff.db, actor ?? never(), victim?.id ?? "")).toBeGreaterThan(0);
    expect(accessStatus(await current(headersOf(target.jar)), "dashboard.view")).toBe(401);
  });

  it("let only Admin revoke sessions", async () => {
    const { jar } = await signIn(harness, "advisor");
    const advisor = await current(headersOf(jar));
    await expect(revokeUserSessions(harness.staff.db, advisor ?? never(), advisor?.id ?? "")).rejects.toSatisfy(
      (error) => isDomainError(error) && error.code === "forbidden",
    );
  });

  it("end on sign-out", async () => {
    const { jar } = await signIn(harness, "viewer");
    const response = await harness.auth.handler(
      new Request("http://localhost:3999/api/auth/sign-out", {
        method: "POST",
        headers: { cookie: jar.header(), origin: "http://localhost:3999", "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(response.status).toBe(200);
    expect(await current(headersOf(jar))).toBeNull();
  });
});

describe("roles.sync", () => {
  it("removes a role within one run: the next request gets 403", async () => {
    const persona = devPersona("advisor-jury");
    const { jar } = await signIn(harness, persona.key);
    expect(accessStatus(await current(headersOf(jar)), "dashboard.view")).toBe(200);
    const graph = new FakeGraphDirectory({ tenantId: harness.mock.tenantId });
    graph.setUserRoles(persona.oid, ["Jury"]);
    const result = await syncRoles(worker.db, graph);
    expect(result.rolesChanged).toBeGreaterThanOrEqual(1);
    const user = await current(headersOf(jar));
    expect(user?.roles).toEqual(["Jury"]);
    expect(accessStatus(user, "dashboard.view")).toBe(403);
    expect(accessStatus(user, "jury.assignments.view")).toBe(200);
  });

  it("deactivates users without any assignment and ends their sessions (401)", async () => {
    const persona = devPersona("viewer");
    const { jar } = await signIn(harness, persona.key);
    const graph = new FakeGraphDirectory({ tenantId: harness.mock.tenantId });
    graph.setUserRoles(persona.oid, []);
    const result = await syncRoles(worker.db, graph);
    expect(result.deactivated).toBeGreaterThanOrEqual(1);
    expect(result.sessionsRevoked).toBeGreaterThanOrEqual(1);
    expect(await current(headersOf(jar))).toBeNull();
    const [row] = await admin<{ active: boolean; roles: string[] }>(
      "select active, roles from users where entra_oid = $1",
      [persona.oid],
    );
    expect(row).toEqual({ active: false, roles: [] });
  });

  it("writes nothing when Graph fails, so roles age until they stop counting", async () => {
    const persona = devPersona("admin");
    const { jar } = await signIn(harness, persona.key);
    const [before] = await admin<{ roles_synced_at: Date }>("select roles_synced_at from users where entra_oid = $1", [
      persona.oid,
    ]);
    const graph = new FakeGraphDirectory({ tenantId: harness.mock.tenantId });
    graph.failNext("unavailable");
    await expect(syncRoles(worker.db, graph)).rejects.toMatchObject({ code: "unavailable" });
    const [after] = await admin<{ roles_synced_at: Date }>("select roles_synced_at from users where entra_oid = $1", [
      persona.oid,
    ]);
    expect(after?.roles_synced_at).toEqual(before?.roles_synced_at);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61 * 60_000 });
    const stale = await current(headersOf(jar));
    expect(stale).toMatchObject({ roles: [], restriction: "roles_stale" });
    expect(accessStatus(stale, "admin.audit.view")).toBe(403);
  });

  it("only touches users of the directory's tenant", async () => {
    const graph = new FakeGraphDirectory({ tenantId: "00000000-0000-4000-8000-0000000000ff", assignments: [] });
    expect(await syncRoles(worker.db, graph)).toMatchObject({ users: 0, deactivated: 0 });
  });
});

function never(): never {
  throw new Error("expected a signed-in user");
}
