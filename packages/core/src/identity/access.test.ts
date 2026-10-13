import { describe, expect, it } from "vitest";
import { ROLES_MAX_AGE_MS, sessionUserFrom, toUserContext, type UserAccessRow } from "./access.ts";

const now = new Date("2026-10-13T12:00:00Z");
const row: UserAccessRow = {
  id: "0199e000-0000-7000-8000-000000000001",
  displayName: "Ada",
  email: "ada@crm-dev.test",
  roles: ["Admin", "Jury"],
  isGuest: false,
  active: true,
  locale: "en",
  rolesSyncedAt: new Date(now.getTime() - 60_000),
};
const session = { sessionId: "0199e000-0000-7000-8000-0000000000aa", expiresAt: new Date(now.getTime() + 3_600_000) };

describe("sessionUserFrom", () => {
  it("grants the stored roles of an active, freshly synced user", () => {
    const user = sessionUserFrom(row, session, now);
    expect(user).toMatchObject({ roles: ["Admin", "Jury"], restriction: null, locale: "en" });
    expect(toUserContext(user)).toEqual({ id: row.id, roles: ["admin", "jury"], isGuest: false });
  });

  it("grants nothing to an inactive user", () => {
    expect(sessionUserFrom({ ...row, active: false }, session, now)).toMatchObject({
      roles: [],
      assignedRoles: ["Admin", "Jury"],
      restriction: "inactive",
    });
  });

  it("stops trusting roles that were not confirmed for longer than the limit (fail closed)", () => {
    const stale = { ...row, rolesSyncedAt: new Date(now.getTime() - ROLES_MAX_AGE_MS - 1) };
    expect(sessionUserFrom(stale, session, now)).toMatchObject({ roles: [], restriction: "roles_stale" });
    const edge = { ...row, rolesSyncedAt: new Date(now.getTime() - ROLES_MAX_AGE_MS) };
    expect(sessionUserFrom(edge, session, now).restriction).toBeNull();
  });

  it("marks users without known roles and ignores unknown stored values", () => {
    expect(sessionUserFrom({ ...row, roles: ["Legacy"] }, session, now)).toMatchObject({
      roles: [],
      restriction: "no_roles",
    });
  });
});
