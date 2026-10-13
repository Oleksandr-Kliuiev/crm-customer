import { describe, expect, it } from "vitest";
import { safeReturnPath, signInUrl } from "./return-path.ts";

describe("return path after sign-in", () => {
  it.each(["/admin/audit?page=2&action=identity.sign_in", "/jury", "/no-access?action=admin.users.view"])(
    "keeps the same-origin path %s",
    (path) => {
      expect(safeReturnPath(path)).toBe(path);
    },
  );

  it.each([
    "https://evil.test/x",
    "//evil.test/x",
    "/\\evil.test",
    "javascript:alert(1)",
    "admin",
    "/sign-in?next=/admin",
    "/api/auth/sign-out",
    "/",
    "/a\nb",
    "",
    42,
    undefined,
    `/${"a".repeat(600)}`,
  ])("rejects %s", (value) => {
    expect(safeReturnPath(value)).toBeNull();
  });

  it("builds the sign-in URL", () => {
    expect(signInUrl("/admin/users")).toBe("/sign-in?next=%2Fadmin%2Fusers");
    expect(signInUrl("//evil.test")).toBe("/sign-in");
    expect(signInUrl(null)).toBe("/sign-in");
  });
});
