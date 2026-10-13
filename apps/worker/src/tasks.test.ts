import { createLogger, defineJob, DomainError, type JobMap } from "@crm/core/platform";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { JobHelpers, Task } from "graphile-worker";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { moduleJobs } from "./modules.ts";
import { buildCronItems, buildTaskList, SanitizedJobError } from "./tasks.ts";

const db = {} as NodePgDatabase;
const logger = createLogger({ level: "silent", service: "test" });
const deps = { logger, db, ports: { graph: null, storage: null, scanner: null } };

async function failureOf(task: Task | undefined): Promise<unknown> {
  if (task === undefined) throw new Error("task not registered");
  try {
    await task({}, helpers);
  } catch (error) {
    return error;
  }
  return undefined;
}
const helpers = { job: { id: "42", attempts: 1, max_attempts: 3 } } as unknown as JobHelpers;

describe("buildTaskList", () => {
  it("registers platform.ping from the module job maps", async () => {
    const tasks = buildTaskList(moduleJobs({ graph: null }), deps);
    expect(Object.keys(tasks)).toContain("platform.ping");
    await expect(tasks["platform.ping"]?.({}, helpers)).resolves.toBeUndefined();
  });

  it("schedules roles.sync every 15 minutes and refuses to run it without a Graph adapter", async () => {
    const maps = moduleJobs({ graph: null });
    const item = buildCronItems(maps).find((cron) => cron.identifier === "roles.sync");
    if (item === undefined) throw new Error("roles.sync is not scheduled");
    // S1-contracts §4: role changes take effect within 15 minutes.
    const at = (min: number, hour = 9) => item.match({ min, hour, date: 13, month: 10, dow: 2 });
    expect([0, 15, 30, 45].map((min) => at(min))).toEqual([true, true, true, true]);
    expect([5, 14, 16, 59].map((min) => at(min))).toEqual([false, false, false, false]);
    expect(at(0, 3)).toBe(true);
    const tasks = buildTaskList(maps, deps);
    await expect(tasks["roles.sync"]?.({}, helpers)).rejects.toThrow("domain_error:precondition_failed");
  });

  it("schedules privacy.retention", () => {
    const items = buildCronItems(moduleJobs({ graph: null }));
    expect(items.map((item) => item.identifier)).toContain("privacy.retention");
  });

  it("passes job metadata to the handler", async () => {
    let seen: unknown;
    const map: JobMap = {
      "demo.echo": defineJob(z.strictObject({}), (_payload, context) => {
        seen = {
          jobId: context.jobId,
          attempt: context.attempt,
          maxAttempts: context.maxAttempts,
          db: context.db,
        };
        return Promise.resolve();
      }),
    };
    await buildTaskList([map], deps)["demo.echo"]?.({}, helpers);
    expect(seen).toEqual({ jobId: "42", attempt: 1, maxAttempts: 3, db });
  });

  it("rejects duplicate and malformed task names", () => {
    const job = defineJob(z.strictObject({}), () => Promise.resolve());
    expect(() => buildTaskList([{ "a.b": job }, { "a.b": job }], deps)).toThrow(/registered twice/);
    expect(() => buildTaskList([{ Ping: job }], deps)).toThrow(/invalid task name/);
  });

  it("logs a failed job without its message and rethrows an error without user text", async () => {
    const lines: string[] = [];
    const sinkLogger = createLogger({ level: "info", service: "test", sink: (line) => lines.push(line) });
    const secret = "Ola Nordmann 99887766";
    const map: JobMap = {
      "demo.fail": defineJob(z.strictObject({}), () => Promise.reject(new Error(secret))),
      "demo.domain": defineJob(z.strictObject({}), () =>
        Promise.reject(new DomainError("conflict", "duplicate registration")),
      ),
    };
    const tasks = buildTaskList([map], { logger: sinkLogger, db, ports: { graph: null, storage: null, scanner: null } });
    const failure = await failureOf(tasks["demo.fail"]);
    expect(failure).toBeInstanceOf(SanitizedJobError);
    expect((failure as Error).message).toBe("Error");
    expect((failure as Error).cause).toBeUndefined();
    const domain = await failureOf(tasks["demo.domain"]);
    expect((domain as Error).message).toBe("domain_error:conflict");
    expect(lines.join("\n")).not.toContain("Ola Nordmann");
    expect(lines.join("\n")).not.toContain("99887766");
    expect(lines.some((line) => line.includes('"job.failed"'))).toBe(true);
  });

  it("builds cron items for scheduled jobs and strips the cron key from their payload", async () => {
    let seen: unknown;
    const map: JobMap = {
      "demo.nightly": defineJob(
        z.strictObject({}),
        (payload) => {
          seen = payload;
          return Promise.resolve();
        },
        { schedule: { crontab: "0 3 * * *" } },
      ),
      "demo.adhoc": defineJob(z.strictObject({}), () => Promise.resolve()),
    };
    const items = buildCronItems([map]);
    expect(items.map((item) => [item.task, item.identifier])).toEqual([["demo.nightly", "demo.nightly"]]);
    await buildTaskList([map], deps)["demo.nightly"]?.({ _cron: { ts: "x", backfilled: false } }, helpers);
    expect(seen).toEqual({});
    const bad = defineJob(z.strictObject({}), () => Promise.resolve(), { schedule: { crontab: "nope" } });
    expect(() => buildCronItems([{ "demo.bad": bad }])).toThrow();
  });
});
