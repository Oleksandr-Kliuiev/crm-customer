import path from "node:path";
import { commonExclude, integrationInclude, toolsInclude, unitExclude, unitInclude } from "@crm/config/vitest";
import { describe, expect, it } from "vitest";
import { listRepoFiles } from "./context-budget.ts";

// Every test file must be collected by exactly one Vitest project (vitest.config.ts); otherwise it silently
// never runs in `pnpm check`, `pnpm test:int` or CI.

const ROOT = path.resolve(import.meta.dirname, "..");
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;

const projects = [
  { name: "unit", include: unitInclude, exclude: unitExclude },
  { name: "integration", include: integrationInclude, exclude: commonExclude },
  { name: "context-budget", include: toolsInclude, exclude: commonExclude },
];

function matches(file: string, globs: readonly string[]): boolean {
  return globs.some((glob) => path.matchesGlob(file, glob));
}

describe("test collection", () => {
  it("assigns every test file to exactly one Vitest project", () => {
    const tests = listRepoFiles(ROOT)
      .map((file) => file.split(path.sep).join("/"))
      .filter((file) => TEST_FILE.test(file) && !matches(file, commonExclude));
    expect(tests.length).toBeGreaterThan(10);
    const misassigned = tests
      .map((file) => ({
        file,
        projects: projects
          .filter((project) => matches(file, project.include) && !matches(file, project.exclude))
          .map((project) => project.name),
      }))
      .filter((entry) => entry.projects.length !== 1);
    expect(misassigned).toEqual([]);
  });
});
