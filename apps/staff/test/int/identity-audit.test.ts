import { isAuditAction } from "@crm/core/audit";
import { authenticate, recordAccessDenied, revokeUserSessions, type SessionUser, syncRoles } from "@crm/core/identity";
import { createLogger, runWithCorrelationId } from "@crm/core/platform";
import { createDb, type DatabaseHandle } from "@crm/db";
import { withClient } from "@crm/db/testing";
import { FakeGraphDirectory } from "@crm/integrations/graph";
import { devPersona } from "@crm/integrations/graph/dev-directory";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type AuthHarness, BASE_URL, type CookieJar, headersOf, signIn, startAuthHarness } from "./support/auth-harness.ts";

// Audit events of S1-foundation S1.2: sign-in, sign-out, access denied, role changes, session revoke.

let harness: AuthHarness;
let worker: DatabaseHandle;

interface AuditRow extends Record<string, unknown> {
  action: string;
  actor_user_id: string | null;
  target_type: string | null;
  target_id: string | null;
  correlation_id: string;
  details: Record<string, unknown>;
}

beforeAll(async () => {
  harness = await startAuthHarness();
  const logger = createLogger({ level: "silent", service: "worker" });
  worker = createDb({ kind: "url", url: harness.db.urls.worker, poolMax: 2 }, { applicationName: "crm-int-worker", logger });
});

afterAll(async () => {
  await worker.close();
  await harness.stop();
});

function admin<T extends Record<string, unknown>>(sql: string, values: unknown[] = []): Promise<T[]> {
  return withClient(harness.db.urls.admin, async (client) => (await client.query<T>(sql, values)).rows);
}

/** Entries about a user: as actor or as target (directly or through one of their sessions). */
function auditOf(userId: string, action?: string): Promise<AuditRow[]> {
  return admin<AuditRow>(
    `select action, actor_user_id, target_type, target_id, correlation_id, details from audit_log
     where (actor_user_id = $1 or target_id = $1) and ($2::text is null or action = $2)
     order by occurred_at, id`,
    [userId, action ?? null],
  );
}

async function signedIn(persona: string): Promise<{ jar: CookieJar; user: SessionUser }> {
  const { jar } = await signIn(harness, persona);
  const user = await authenticate({ auth: harness.auth, db: harness.staff.db }, headersOf(jar));
  if (user === null) throw new Error("expected a signed-in user");
  return { jar, user };
}

describe("sign-in and sign-out", () => {
  it("records the sign-in against the new session and the initial roles", async () => {
    const { user } = await signedIn("advisor");
    expect(await auditOf(user.id, "identity.sign_in")).toEqual([
      expect.objectContaining({
        actor_user_id: user.id,
        target_type: "session",
        target_id: user.sessionId,
        details: { guest: false },
      }),
    ]);
    expect(await auditOf(user.id, "identity.roles_changed")).toEqual([
      expect.objectContaining({ details: { before: [], after: ["Advisor"], source: "sign_in" } }),
    ]);
  });

  it("records a role change from the claim on a later sign-in, and none when roles are unchanged", async () => {
    const persona = devPersona("advisor-jury");
    const { user } = await signedIn(persona.key);
    await signedIn(persona.key);
    harness.mock.setClaims(persona.key, { roles: ["Jury"] });
    await signedIn(persona.key);
    harness.mock.setClaims(persona.key, {});
    const changes = await auditOf(user.id, "identity.roles_changed");
    expect(changes.map((row) => row.details)).toEqual([
      { before: [], after: ["Advisor", "Jury"], source: "sign_in" },
      { before: ["Advisor", "Jury"], after: ["Jury"], source: "sign_in" },
    ]);
    expect(await auditOf(user.id, "identity.sign_in")).toHaveLength(3);
  });

  it("records the sign-out of the session that ended", async () => {
    const { jar, user } = await signedIn("viewer");
    const response = await harness.auth.handler(
      new Request(`${BASE_URL}/api/auth/sign-out`, {
        method: "POST",
        headers: { cookie: jar.header(), origin: BASE_URL, "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(response.status).toBe(200);
    expect(await auditOf(user.id, "identity.sign_out")).toEqual([
      expect.objectContaining({ actor_user_id: user.id, target_type: "session", target_id: user.sessionId }),
    ]);
  });
});

describe("administration and access", () => {
  it("records a session revoke with the admin as actor and the request's correlation id", async () => {
    const { user: actor } = await signedIn("admin");
    const { user: target } = await signedIn("viewer");
    const revoked = await runWithCorrelationId("int-revoke-0001", () =>
      revokeUserSessions(harness.staff.db, actor, target.id),
    );
    expect(revoked).toBeGreaterThan(0);
    expect(await auditOf(target.id, "identity.sessions_revoked")).toEqual([
      {
        action: "identity.sessions_revoked",
        actor_user_id: actor.id,
        target_type: "user",
        target_id: target.id,
        correlation_id: "int-revoke-0001",
        details: { sessions: revoked },
      },
    ]);
  });

  it("records an access denial with the action and the restriction", async () => {
    const { user } = await signedIn("no-role");
    await recordAccessDenied(harness.staff.db, user, "dashboard.view");
    expect(await auditOf(user.id, "identity.access_denied")).toEqual([
      expect.objectContaining({ actor_user_id: user.id, details: { action: "dashboard.view", restriction: "no_roles" } }),
    ]);
  });
});

describe("roles.sync", () => {
  it("records role changes, deactivation and reactivation with the system as actor", async () => {
    const persona = devPersona("advisor-jury");
    const { user } = await signedIn(persona.key);
    const graph = new FakeGraphDirectory({ tenantId: harness.mock.tenantId });

    graph.setUserRoles(persona.oid, ["Viewer"]);
    await syncRoles(worker.db, graph);
    graph.setUserRoles(persona.oid, []);
    await syncRoles(worker.db, graph);
    const [deactivated] = await admin<{ deactivated_at: Date | null }>("select deactivated_at from users where id = $1", [
      user.id,
    ]);
    expect(deactivated?.deactivated_at).toBeInstanceOf(Date);
    graph.setUserRoles(persona.oid, ["Advisor"]);
    await syncRoles(worker.db, graph);

    const system = (await auditOf(user.id)).filter((row) => row.actor_user_id === null);
    expect(system.map((row) => [row.action, row.details])).toEqual([
      ["identity.roles_changed", { before: ["Advisor", "Jury"], after: ["Viewer"], source: "roles_sync" }],
      ["identity.roles_changed", { before: ["Viewer"], after: [], source: "roles_sync" }],
      ["identity.user_deactivated", { sessionsRevoked: expect.any(Number) as number }],
      ["identity.roles_changed", { before: [], after: ["Advisor"], source: "roles_sync" }],
      ["identity.user_reactivated", {}],
    ]);
    const [reactivated] = await admin<{ active: boolean; deactivated_at: Date | null }>(
      "select active, deactivated_at from users where id = $1",
      [user.id],
    );
    expect(reactivated).toEqual({ active: true, deactivated_at: null });
  });

  it("stores only actions from the code list", async () => {
    const rows = await admin<{ action: string }>("select distinct action from audit_log");
    for (const { action } of rows) expect(isAuditAction(action)).toBe(true);
  });
});
