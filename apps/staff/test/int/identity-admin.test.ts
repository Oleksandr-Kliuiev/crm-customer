import {
  authenticate,
  displayNamesByIds,
  listUsersForAdmin,
  revokeUserSessions,
  type SessionUser,
  setUserLocale,
} from "@crm/core/identity";
import { devPersona } from "@crm/integrations/graph/dev-directory";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type AuthHarness, headersOf, signIn, startAuthHarness } from "./support/auth-harness.ts";

// Data behind /admin/users and /admin/audit, and the stored UI language (design-system §10.1), as app_staff.

let harness: AuthHarness;

beforeAll(async () => {
  harness = await startAuthHarness();
});

afterAll(async () => {
  await harness.stop();
});

async function signedIn(persona: string): Promise<SessionUser> {
  const { jar } = await signIn(harness, persona);
  const user = await authenticate({ auth: harness.auth, db: harness.staff.db }, headersOf(jar));
  if (user === null) throw new Error("expected a signed-in user");
  return user;
}

describe("admin user list", () => {
  it("lists users with roles, guest flag, last sign-in and live sessions; admins only", async () => {
    const admin = await signedIn("admin");
    const jury = await signedIn("jury");
    await signedIn("jury");
    const rows = await listUsersForAdmin(harness.staff.db, admin);
    const juryRow = rows.find((row) => row.id === jury.id);
    expect(juryRow).toMatchObject({
      displayName: devPersona("jury").name,
      roles: ["Jury"],
      isGuest: true,
      active: true,
      activeSessions: 2,
    });
    expect(juryRow?.lastLoginAt).toBeInstanceOf(Date);
    await expect(listUsersForAdmin(harness.staff.db, jury)).rejects.toMatchObject({ code: "forbidden" });

    await revokeUserSessions(harness.staff.db, admin, jury.id);
    const after = await listUsersForAdmin(harness.staff.db, admin);
    expect(after.find((row) => row.id === jury.id)?.activeSessions).toBe(0);
  });

  it("resolves display names for audit rows and refuses non-admins", async () => {
    const admin = await signedIn("admin");
    const viewer = await signedIn("viewer");
    const names = await displayNamesByIds(harness.staff.db, admin, [viewer.id, viewer.id, crypto.randomUUID()]);
    expect([...names]).toEqual([[viewer.id, devPersona("viewer").name]]);
    await expect(displayNamesByIds(harness.staff.db, viewer, [admin.id])).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("stored UI language", () => {
  it("is written to the signed-in user's own row and read back on the next request", async () => {
    const { jar } = await signIn(harness, "advisor");
    const deps = { auth: harness.auth, db: harness.staff.db };
    const user = await authenticate(deps, headersOf(jar));
    if (user === null) throw new Error("expected a signed-in user");
    await setUserLocale(harness.staff.db, user, "en");
    expect((await authenticate(deps, headersOf(jar)))?.locale).toBe("en");
    await setUserLocale(harness.staff.db, user, null);
    expect((await authenticate(deps, headersOf(jar)))?.locale).toBeNull();
  });
});
