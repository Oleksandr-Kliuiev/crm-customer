import { describe, expect, it } from "vitest";
import { planAssignments } from "./roles-sync.ts";

describe("planAssignments", () => {
  it("collects direct user assignments, ignores groups and unknown values", () => {
    const plan = planAssignments({
      tenantId: "t",
      assignments: [
        { principalId: "AAA", principalType: "User", appRoleValue: "Advisor" },
        { principalId: "aaa", principalType: "User", appRoleValue: "Jury" },
        { principalId: "bbb", principalType: "User", appRoleValue: null },
        { principalId: "ccc", principalType: "User", appRoleValue: "Legacy" },
        { principalId: "grp", principalType: "Group", appRoleValue: "Admin" },
        { principalId: "app", principalType: "ServicePrincipal", appRoleValue: "Admin" },
      ],
    });
    expect(Object.fromEntries(plan.byOid)).toEqual({
      aaa: { roles: ["Advisor", "Jury"], assigned: true },
      bbb: { roles: [], assigned: true },
      ccc: { roles: [], assigned: true },
    });
    expect(plan.ignoredGroupAssignments).toBe(1);
    expect(plan.unknownRoleValues).toBe(1);
  });
});
