import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

// Fail fast: with incomplete configuration the worker exits non-zero and logs config.invalid, so the platform
// shows a failed revision instead of a process that never processes jobs.

const execFileAsync = promisify(execFile);
const main = path.resolve(import.meta.dirname, "../../src/main.ts");

describe("worker startup", () => {
  it("exits non-zero with config.invalid when configuration is incomplete", async () => {
    const failure = await execFileAsync(process.execPath, [main], {
      env: { PATH: process.env["PATH"] ?? "", APP_ENV: "prod" },
      timeout: 30_000,
    }).then(
      () => null,
      (error: unknown) => error as { code?: number; stdout?: string; stderr?: string },
    );
    expect(failure).not.toBeNull();
    expect(failure?.code).not.toBe(0);
    expect(`${failure?.stdout ?? ""}${failure?.stderr ?? ""}`).toContain("config.invalid");
  });
});
