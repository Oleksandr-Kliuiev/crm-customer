import { describe, expect, it } from "vitest";
import { type TransactionQuery, USER_CONTEXT_SETTINGS, type UserContext, withUserContext } from "./user-context.ts";

function recorder() {
  const calls: { text: string; values: readonly unknown[] }[] = [];
  const tx: TransactionQuery = {
    query: (text, values) => {
      calls.push({ text, values });
      return Promise.resolve();
    },
  };
  return { tx, calls };
}

const user: UserContext = {
  id: "0199f0a0-abcd-7000-8000-000000000001",
  roles: ["viewer", "admin", "viewer"],
  isGuest: false,
};

describe("withUserContext", () => {
  it("sets transaction-local settings in a single parameterized statement", async () => {
    const { tx, calls } = recorder();
    await withUserContext(tx, user);
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.values).toEqual([user.id, "admin,viewer", "false"]);
    for (const setting of Object.values(USER_CONTEXT_SETTINGS)) {
      expect(call?.text).toContain(`set_config('${setting}', $`);
    }
    expect(call?.text.match(/, true\)/g)).toHaveLength(3);
  });

  it("marks guests", async () => {
    const { tx, calls } = recorder();
    await withUserContext(tx, { ...user, roles: [], isGuest: true });
    expect(calls[0]?.values).toEqual([user.id, "", "true"]);
  });

  it.each([
    ["a non-UUID id", { ...user, id: "42" }],
    ["a role with a comma", { ...user, roles: ["admin,viewer"] }],
    ["an uppercase role", { ...user, roles: ["Admin"] }],
  ])("rejects %s without touching the database", async (_label, ctx) => {
    const { tx, calls } = recorder();
    await expect(withUserContext(tx, ctx)).rejects.toThrow(TypeError);
    expect(calls).toEqual([]);
  });
});
