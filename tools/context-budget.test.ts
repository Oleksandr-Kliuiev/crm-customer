import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { countLines, findViolations, formatViolations, isBudgeted, LINE_LIMIT } from "./context-budget.ts";

const repoRoot = path.resolve(import.meta.dirname, "..");

describe("context budget", () => {
  it(`keeps every source, test and css file within ${LINE_LIMIT} lines`, () => {
    const violations = findViolations(repoRoot);
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});

describe("context budget checker", () => {
  const tempDirs: string[] = [];
  const makeRepo = (files: Record<string, string>): string => {
    const dir = mkdtempSync(path.join(tmpdir(), "context-budget-"));
    tempDirs.push(dir);
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      writeFileSync(path.join(dir, file), content);
    }
    return dir;
  };
  const lines = (count: number) => "x\n".repeat(count);

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it("fails on a synthetic 701-line file", () => {
    const root = makeRepo({ "src/big.ts": lines(701), "src/ok.ts": lines(700) });
    expect(findViolations(root)).toEqual([{ file: "src/big.ts", lines: 701 }]);
  });

  it("checks stylesheets and tests too", () => {
    const root = makeRepo({ "a.css": lines(701), "b.test.ts": lines(701) });
    expect(findViolations(root).map((violation) => violation.file)).toEqual(["a.css", "b.test.ts"]);
  });

  it("ignores generated and non-source files", () => {
    const root = makeRepo({
      "node_modules/pkg/index.js": lines(900),
      "docs/notes.md": lines(900),
      "packages/db/migrations/meta/_journal.js": lines(900),
    });
    expect(findViolations(root)).toEqual([]);
  });

  it("counts lines with and without a trailing newline", () => {
    expect(countLines("")).toBe(0);
    expect(countLines("a")).toBe(1);
    expect(countLines("a\nb\n")).toBe(2);
    expect(countLines("a\nb")).toBe(2);
  });

  it("recognizes budgeted extensions", () => {
    expect(isBudgeted("apps/staff/app/page.tsx")).toBe(true);
    expect(isBudgeted("apps/staff/next-env.d.ts")).toBe(false);
    expect(isBudgeted("pnpm-lock.yaml")).toBe(false);
  });
});
