import { describe, expect, it } from "vitest";
import { FakeGraphDirectory } from "./fake.ts";
import { DEV_TENANT_ID, devPersona } from "./fixtures/dev-directory.ts";
import { GraphError } from "./port.ts";

describe("FakeGraphDirectory", () => {
  it("lists the dev personas' assignments for the dev tenant", async () => {
    const snapshot = await new FakeGraphDirectory().listAppRoleAssignments();
    expect(snapshot.tenantId).toBe(DEV_TENANT_ID);
    expect(snapshot.assignments).toContainEqual({
      principalId: devPersona("admin").oid,
      principalType: "User",
      appRoleValue: "Admin",
    });
    expect(snapshot.assignments.some((item) => item.principalId === devPersona("no-role").oid)).toBe(false);
  });

  it("changes assignments and fails on request", async () => {
    const graph = new FakeGraphDirectory();
    graph.setUserRoles(devPersona("advisor").oid, []);
    graph.failNext("throttled");
    await expect(graph.listAppRoleAssignments()).rejects.toBeInstanceOf(GraphError);
    const snapshot = await graph.listAppRoleAssignments();
    expect(snapshot.assignments.some((item) => item.principalId === devPersona("advisor").oid)).toBe(false);
    expect(graph.calls).toBe(2);
  });
});
