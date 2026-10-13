import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Builds must not depend on leftover local artefacts or on extra downloads:
// - Next.js route types (next-env.d.ts, .next/types) are gitignored, so `pnpm typegen` runs before lint/typecheck;
// - images use the base image's Node and never download the devEngines runtime (pnpm `--no-runtime`).

const ROOT = path.resolve(import.meta.dirname, "..");
const APPS = ["staff", "public", "worker"] as const;

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

/** RUN instructions with line continuations joined. */
function runInstructions(dockerfile: string): string[] {
  return dockerfile
    .replace(/\\\n/g, " ")
    .split("\n")
    .filter((line) => line.startsWith("RUN "));
}

describe("generated Next.js types", () => {
  it("pnpm check generates route types before lint and typecheck", () => {
    const scripts = (JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts;
    expect(scripts["check"]).toMatch(/^pnpm typegen && pnpm lint && pnpm typecheck\b/);
    for (const app of ["staff", "public"]) {
      const appScripts = (JSON.parse(read(`apps/${app}/package.json`)) as { scripts: Record<string, string> }).scripts;
      expect(appScripts["typegen"], app).toBe("next typegen");
    }
  });

  it("the CI check job runs pnpm typegen before pnpm lint", () => {
    const steps = read(".github/workflows/ci.yml")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith("- run: pnpm "));
    const typegen = steps.indexOf("- run: pnpm typegen");
    expect(typegen).toBeGreaterThanOrEqual(0);
    expect(typegen).toBeLessThan(steps.indexOf("- run: pnpm lint"));
  });
});

describe("Docker images", () => {
  const lockedRuntime = /^ {2}node@runtime:(\d+\.\d+\.\d+):$/m.exec(read("pnpm-lock.yaml"))?.[1];

  it.each(APPS)("%s: pnpm never downloads the devEngines Node runtime", (app) => {
    for (const run of runInstructions(read(`apps/${app}/Dockerfile`))) {
      // `pnpm fetch` reads only the lockfile and ignores --no-runtime; without --prod it fetches the runtime.
      if (/\bpnpm fetch\b/.test(run)) expect(run, run).toMatch(/--prod\b/);
      if (/\bpnpm install\b/.test(run)) expect(run, run).toMatch(/--no-runtime\b/);
    }
  });

  it.each(APPS)("%s: the base image is the Node version pinned in the lockfile", (app) => {
    expect(lockedRuntime).toBeDefined();
    const image = /^ARG NODE_IMAGE=node:(\d+\.\d+\.\d+)-/m.exec(read(`apps/${app}/Dockerfile`))?.[1];
    expect(image).toBe(lockedRuntime);
  });
});
