import { AUTH_ENDPOINTS, authenticate, buildAuthOptions, runInAuthScope } from "@crm/core/identity";
import { withClient } from "@crm/db/testing";
import { devPersona } from "@crm/integrations/graph/dev-directory";
import { betterAuth } from "better-auth";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AuthHarness,
  BASE_URL,
  CLIENT_HEADERS,
  headersOf,
  mintIdToken,
  signIn,
  startAuthHarness,
} from "./support/auth-harness.ts";

// Sign-in through Better Auth's Microsoft provider against the mock Entra ID (S1-contracts §1.1, backlog items 1, 6).

let harness: AuthHarness;

beforeAll(async () => {
  harness = await startAuthHarness();
});

afterAll(async () => {
  await harness.stop();
});

interface UserRow {
  id: string;
  entra_oid: string;
  tenant_id: string;
  email: string;
  display_name: string;
  roles: string[];
  is_guest: boolean;
  active: boolean;
  image: string | null;
  roles_synced_at: Date;
  last_login_at: Date | null;
}

function userByOid(oid: string): Promise<UserRow | undefined> {
  return withClient(harness.db.urls.admin, async (client) => {
    const result = await client.query<UserRow>("select * from users where entra_oid = $1", [oid]);
    return result.rows[0];
  });
}

function admin<T>(sql: string, values: unknown[] = []): Promise<T[]> {
  return withClient(harness.db.urls.admin, async (client) => (await client.query(sql, values)).rows as T[]);
}

describe("sign-in with the Microsoft provider", () => {
  it("creates the user from oid + tid and the roles claim, then lands on the app", async () => {
    const persona = devPersona("advisor-jury");
    const { jar, location } = await signIn(harness, persona.key);
    expect(location).toBe("/");
    const user = await userByOid(persona.oid);
    expect(user).toMatchObject({
      tenant_id: harness.mock.tenantId,
      email: persona.email,
      display_name: persona.name,
      roles: ["Advisor", "Jury"],
      is_guest: false,
      active: true,
      image: null,
    });
    expect(user?.last_login_at).toBeInstanceOf(Date);
    const current = await authenticate({ auth: harness.auth, db: harness.staff.db }, headersOf(jar));
    expect(current).toMatchObject({ id: user?.id, roles: ["Advisor", "Jury"], restriction: null });
  });

  it("recognises a guest and takes the e-mail from preferred_username when the email claim is missing", async () => {
    const persona = devPersona("jury");
    await signIn(harness, persona.key);
    expect(await userByOid(persona.oid)).toMatchObject({ email: persona.username, is_guest: true, roles: ["Jury"] });
  });

  it("stores no provider tokens and only keyed hashes of IP and User-Agent", async () => {
    const persona = devPersona("viewer");
    await signIn(harness, persona.key);
    const user = await userByOid(persona.oid);
    const [account] = await admin<Record<string, unknown>>("select * from accounts where user_id = $1", [user?.id]);
    expect(account).toMatchObject({
      provider_id: "microsoft",
      account_id: persona.oid,
      access_token: null,
      refresh_token: null,
      id_token: null,
      password: null,
    });
    const sessions = await admin<{ ip_hash: string; user_agent_hash: string }>(
      "select ip_hash, user_agent_hash from sessions where user_id = $1",
      [user?.id],
    );
    expect(sessions.length).toBeGreaterThan(0);
    for (const session of sessions) {
      expect(session.ip_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(session.user_agent_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.stringify(session)).not.toContain(CLIENT_HEADERS["x-forwarded-for"]);
    }
  });

  it("refreshes roles from the claim on every sign-in but never reactivates a deactivated user", async () => {
    const persona = devPersona("admin");
    await signIn(harness, persona.key);
    await admin("update users set active = false where entra_oid = $1", [persona.oid]);
    harness.mock.setClaims(persona.key, { roles: ["Viewer", "Unknown"] });
    const { jar } = await signIn(harness, persona.key);
    harness.mock.setClaims(persona.key, {});
    expect(await userByOid(persona.oid)).toMatchObject({ roles: ["Viewer"], active: false });
    const current = await authenticate({ auth: harness.auth, db: harness.staff.db }, headersOf(jar));
    expect(current).toMatchObject({ roles: [], restriction: "inactive" });
  });

  it("signs in a user without app roles, who then has no access", async () => {
    const persona = devPersona("no-role");
    const { jar } = await signIn(harness, persona.key);
    const current = await authenticate({ auth: harness.auth, db: harness.staff.db }, headersOf(jar));
    expect(current).toMatchObject({ roles: [], restriction: "no_roles" });
  });

  it.each([
    ["another tenant", { tid: "00000000-0000-4000-8000-0000000000ff" }],
    ["a foreign issuer", { iss: "https://login.microsoftonline.com/00000000-0000-4000-8000-0000000000ff/v2.0" }],
    ["another audience", { aud: "00000000-0000-4000-8000-0000000000aa" }],
    ["no e-mail claims", { email: undefined, preferred_username: undefined }],
  ])("rejects a token from %s without creating a user", async (_label, overrides) => {
    const persona = { ...devPersona("viewer"), key: `bad-${String(Math.random()).slice(2)}`, oid: crypto.randomUUID() };
    harness.mock.addPersona(persona);
    harness.mock.setClaims(persona.key, overrides);
    const { jar, location } = await signIn(harness, persona.key);
    expect(location).toMatch(/^\/sign-in\?error=/);
    expect(jar.get("crm.session_token")).toBeUndefined();
    expect(await userByOid(persona.oid)).toBeUndefined();
  });
});

describe("server-owned identity fields (backlog item 1)", () => {
  it("exposes exactly the code-flow endpoints", () => {
    expect(AUTH_ENDPOINTS).toEqual(["POST /sign-in/social", "GET /callback/microsoft", "POST /sign-out"]);
  });

  it.each([
    ["POST", "/update-user"],
    ["POST", "/sign-up/email"],
    ["POST", "/sign-in/email"],
    ["POST", "/change-email"],
    ["POST", "/delete-user"],
    ["POST", "/link-social"],
    ["POST", "/revoke-sessions"],
    ["GET", "/list-sessions"],
    ["GET", "/get-session"],
    ["GET", "/list-accounts"],
    ["POST", "/get-access-token"],
    ["POST", "/refresh-token"],
    ["POST", "/update-session"],
    ["POST", "/revoke-session"],
    ["POST", "/revoke-other-sessions"],
    ["POST", "/unlink-account"],
    ["GET", "/account-info"],
  ])("%s %s is not reachable over HTTP", async (method, path) => {
    const response = await harness.auth.handler(
      new Request(`${BASE_URL}/api/auth${path}`, {
        method,
        headers: { "content-type": "application/json", origin: BASE_URL },
        ...(method === "POST" ? { body: JSON.stringify({ roles: ["Admin"], active: true }) } : {}),
      }),
    );
    expect(response.status).toBe(404);
  });

  it("rejects roles, active and Entra ids in Better Auth's update-user even when called directly", async () => {
    const persona = devPersona("advisor");
    const { jar } = await signIn(harness, persona.key);
    const library = betterAuth(buildAuthOptions(harness.settings));
    const before = await userByOid(persona.oid);
    for (const body of [
      { roles: ["Admin"] },
      { active: true },
      { entraOid: devPersona("admin").oid },
      { tenantId: harness.mock.tenantId },
      { isGuest: false },
      { rolesSyncedAt: new Date(0) },
    ]) {
      await expect(
        runInAuthScope(() => library.api.updateUser({ headers: headersOf(jar), body })),
      ).rejects.toThrow(/not allowed to be set|No fields to update/);
    }
    expect(await userByOid(persona.oid)).toEqual(before);
  });
});

describe("sign-in only through the authorization-code flow (backlog item 1)", () => {
  it.each([
    ["without a nonce", undefined],
    ["with a nonce", "int-nonce"],
  ])("refuses a valid Entra ID token posted to /sign-in/social %s", async (_label, nonce) => {
    // A fresh oid and e-mail: Better Auth must not get the chance to refuse the token only as an unlinked account.
    const key = `id-token-${String(nonce)}`;
    const persona = {
      ...devPersona("viewer"),
      key,
      oid: crypto.randomUUID(),
      email: `${key}@crm-dev.test`,
      username: `${key}@crm-dev.test`,
    };
    harness.mock.addPersona(persona);
    const token = await mintIdToken(harness, persona.key, nonce);
    const response = await harness.auth.handler(
      new Request(`${BASE_URL}/api/auth/sign-in/social`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE_URL, ...CLIENT_HEADERS },
        body: JSON.stringify({ provider: "microsoft", idToken: { token, ...(nonce === undefined ? {} : { nonce }) } }),
      }),
    );
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect(response.headers.getSetCookie().join(";")).not.toContain("crm.session_token");
    expect(await userByOid(persona.oid)).toBeUndefined();
  });

  it("does not issue a cookie cache next to the session cookie", async () => {
    const { jar } = await signIn(harness, devPersona("advisor").key);
    expect(jar.get("crm.session_token")).toBeDefined();
    expect(jar.get("crm.session_data")).toBeUndefined();
  });
});

describe("database hooks refuse authorization writes outside a verified sign-in (backlog item 1)", () => {
  it("leaves the row unchanged when Better Auth's internal adapter tries to promote or reactivate a user", async () => {
    const persona = devPersona("viewer");
    await signIn(harness, persona.key);
    const before = await userByOid(persona.oid);
    if (before === undefined) throw new Error("user missing");
    await admin("update users set active = false where id = $1", [before.id]);
    const context = await betterAuth(buildAuthOptions(harness.settings)).$context;
    for (const data of [
      { roles: ["Admin"], active: true },
      { active: true },
      { entraOid: devPersona("admin").oid },
      { name: "Renamed", deactivatedAt: null, lastLoginAt: new Date() },
    ]) {
      await expect(context.internalAdapter.updateUser(before.id, data)).resolves.toBeNull();
    }
    expect(await userByOid(persona.oid)).toEqual({ ...before, active: false });
    await admin("update users set active = true where id = $1", [before.id]);
  });
});
