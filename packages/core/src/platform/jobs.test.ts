import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { describe, expect, it } from "vitest";
import { isDomainError } from "./errors.ts";
import { createPlatformJobs } from "./jobs.ts";
import { type JobContext, TASK_NAME } from "./jobs/define.ts";
import { createLogger } from "./logger/logger.ts";

function context(lines: string[]): JobContext {
  const logger = createLogger({ level: "info", service: "test", sink: (line) => lines.push(line) });
  // platform.ping never touches the database.
  return { logger, db: {} as NodePgDatabase, ports: { graph: null, storage: null, scanner: null }, jobId: "1", attempt: 1, maxAttempts: 3 };
}

const jobs = createPlatformJobs();

describe("platform jobs", () => {
  it("names follow the <module>.<action> pattern", () => {
    for (const name of Object.keys(jobs)) expect(name).toMatch(TASK_NAME);
  });

  it("platform.ping logs and completes for an empty payload", async () => {
    const lines: string[] = [];
    const ping = jobs["platform.ping"];
    await ping?.run({}, context(lines));
    expect(lines.some((line) => line.includes("platform.ping.done"))).toBe(true);
  });

  it("platform.ping rejects extra fields without echoing their values", async () => {
    const ping = jobs["platform.ping"];
    const error: unknown = await ping?.run({ email: "a@b.no" }, context([])).catch((caught: unknown) => caught);
    expect(isDomainError(error)).toBe(true);
    expect(JSON.stringify(error)).not.toContain("a@b.no");
    expect(String(error)).not.toContain("a@b.no");
  });

  it("schedules the heartbeat every minute and the scan sweep every 5 minutes", () => {
    expect(jobs["platform.heartbeat"]?.schedule).toEqual({ crontab: "* * * * *" });
    expect(jobs["files.scan"]?.schedule).toEqual({ crontab: "*/5 * * * *" });
  });

  it("files.scan validates the document id and is a no-op without storage or scanner", async () => {
    const scan = jobs["files.scan"];
    const error: unknown = await scan?.run({ documentId: "../x" }, context([])).catch((caught: unknown) => caught);
    expect(isDomainError(error)).toBe(true);
    const lines: string[] = [];
    await scan?.run({}, context(lines));
    expect(lines.some((line) => line.includes("files.scan.not_configured"))).toBe(true);
  });

  it("files.delete validates its payload and fails (to be retried) without storage", async () => {
    const remove = jobs["files.delete"];
    const invalid: unknown = await remove?.run({ documentId: "../x", storagePath: "files/files/x" }, context([])).catch((caught: unknown) => caught);
    expect(isDomainError(invalid)).toBe(true);
    const payload = { documentId: "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b", storagePath: "quarantine/0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b" };
    const error: unknown = await remove?.run(payload, context([])).catch((caught: unknown) => caught);
    expect(isDomainError(error) && error.code === "precondition_failed").toBe(true);
  });
});
