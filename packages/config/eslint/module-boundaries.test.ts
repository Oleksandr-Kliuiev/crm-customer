import { RuleTester } from "eslint";
import { describe, expect, it } from "vitest";
import { checkImport, locateInCore, locatePackage, moduleBoundariesRule } from "./module-boundaries.js";

const root = "/repo";
const coreFile = (rel: string) => `${root}/packages/core/src/${rel}`;

describe("locateInCore", () => {
  it("finds the module and the path inside it", () => {
    expect(locateInCore(coreFile("identity/service/login.ts"))).toEqual({
      module: "identity",
      rest: "service/login.ts",
    });
  });

  it("returns null outside packages/core/src", () => {
    expect(locateInCore(`${root}/apps/staff/app/page.tsx`)).toBeNull();
  });
});

describe("checkImport", () => {
  const from = coreFile("audit/service.ts");

  it.each([
    ["same module", "./schema.ts"],
    ["another module index file", "../platform/index.ts"],
    ["another module directory", "../platform"],
    ["external package", "zod"],
    ["package entry of a module", "@crm/core/platform"],
  ])("allows %s", (_label, specifier) => {
    expect(checkImport(from, specifier)).toBeNull();
  });

  it("rejects another module's internal file", () => {
    expect(checkImport(from, "../identity/schema.ts")).toBe("crossModuleInternal");
  });

  it("rejects relative imports into core from an app", () => {
    expect(checkImport(`${root}/apps/staff/lib/x.ts`, "../../../packages/core/src/platform/index.ts")).toBe(
      "outsideIntoCore",
    );
  });

  it("rejects relative imports into another workspace package", () => {
    expect(checkImport(`${root}/apps/staff/src/server/db.ts`, "../../../../packages/db/src/client.ts")).toBe(
      "crossPackageRelative",
    );
    expect(checkImport(`${root}/packages/web/src/x.ts`, "../../ui/src/theme/script.ts")).toBe("crossPackageRelative");
    expect(checkImport(`${root}/apps/staff/test/int/x.test.ts`, "../../messages/en.json")).toBeNull();
  });

  it("finds the workspace package of a path", () => {
    expect(locatePackage(`${root}/apps/staff/src/a.ts`)).toBe("apps/staff");
    expect(locatePackage(`${root}/packages/db/src/client.ts`)).toBe("packages/db");
    expect(locatePackage(`${root}/tools/context-budget.ts`)).toBeNull();
  });

  it("rejects deep package imports", () => {
    expect(checkImport(`${root}/apps/staff/lib/x.ts`, "@crm/core/identity/schema")).toBe("deepPackageImport");
  });
});

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

new RuleTester().run("crm/module-boundaries", moduleBoundariesRule, {
  valid: [
    { filename: coreFile("audit/service.ts"), code: 'import { logger } from "../platform/index.ts";' },
    { filename: coreFile("audit/service.ts"), code: 'export { x } from "./schema.ts";' },
  ],
  invalid: [
    {
      filename: coreFile("audit/service.ts"),
      code: 'import { users } from "../identity/schema.ts";',
      errors: [{ messageId: "crossModuleInternal" }],
    },
    {
      filename: coreFile("audit/service.ts"),
      code: 'export * from "../identity/internal/a.ts";',
      errors: [{ messageId: "crossModuleInternal" }],
    },
    {
      filename: coreFile("audit/service.ts"),
      code: 'const m = await import("../identity/schema.ts");',
      errors: [{ messageId: "crossModuleInternal" }],
    },
  ],
});
