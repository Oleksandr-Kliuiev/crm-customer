import { describe, expect, it } from "vitest";
import { isDomainError } from "../platform/index.ts";
import { type Action, ACTIONS, assertCan, can, startPath } from "./policy.ts";
import { APP_ROLES, type AppRole } from "./roles.ts";

/** The S1 matrix from S1-foundation §3 (S1.2), written out independently of policy.ts. */
const EXPECTED: Readonly<Record<AppRole, readonly Action[]>> = {
  Admin: [
    "staff.enter",
    "workspace.enter",
    "dashboard.view",
    "admin.users.view",
    "admin.sessions.revoke",
    "admin.audit.view",
    "documents.read",
  ],
  Advisor: ["staff.enter", "workspace.enter", "dashboard.view"],
  Viewer: ["staff.enter", "workspace.enter", "dashboard.view"],
  Jury: ["staff.enter", "jury.assignments.view"],
};

describe("S1 access policy", () => {
  const cases = APP_ROLES.flatMap((role) => ACTIONS.map((action) => [role, action] as const));

  it.each(cases)("%s × %s", (role, action) => {
    const expected = EXPECTED[role].includes(action);
    expect(can({ roles: [role] }, action)).toBe(expected);
    const check = () => {
      assertCan({ roles: [role] }, action);
    };
    if (expected) expect(check).not.toThrow();
    else expect(check).toThrow();
  });

  it.each(ACTIONS)("denies %s without roles", (action) => {
    expect(can({ roles: [] }, action)).toBe(false);
  });

  it("combines several roles", () => {
    const user = { roles: ["Advisor", "Jury"] as const };
    expect(can(user, "dashboard.view")).toBe(true);
    expect(can(user, "jury.assignments.view")).toBe(true);
    expect(can(user, "admin.audit.view")).toBe(false);
  });

  it("throws a forbidden DomainError naming only the action", () => {
    try {
      assertCan({ roles: ["Viewer"] }, "admin.users.view");
      expect.unreachable();
    } catch (error) {
      expect(isDomainError(error) && error.code).toBe("forbidden");
      expect(isDomainError(error) && error.details).toEqual({ action: "admin.users.view" });
    }
  });

  it("starts staff at I dag, jury-only users at their page, others at no access", () => {
    expect(startPath({ roles: ["Viewer"] })).toBe("/");
    expect(startPath({ roles: ["Advisor", "Jury"] })).toBe("/");
    expect(startPath({ roles: ["Jury"] })).toBe("/jury");
    expect(startPath({ roles: [] })).toBe("/no-access");
  });
});
