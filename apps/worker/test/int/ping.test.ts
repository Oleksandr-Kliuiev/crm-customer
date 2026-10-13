import { createLogger, loadConfig } from "@crm/core/platform";
import { startTestDatabase, type TestDatabase, withClient } from "@crm/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { moduleJobs } from "../../src/modules.ts";
import { type RunningWorker, startWorker } from "../../src/runner.ts";

// S1.1 acceptance: platform.ping enqueued through queue.enqueue_public by app_public inside a transaction is
// executed by the Graphile Worker runner, which connects as crm_worker (app_worker, no DDL rights).

let db: TestDatabase;
let worker: RunningWorker | undefined;
const lines: Record<string, unknown>[] = [];

beforeAll(async () => {
  db = await startTestDatabase();
  const logger = createLogger({
    level: "info",
    service: "worker",
    sink: (line) => lines.push(JSON.parse(line) as Record<string, unknown>),
  });
  worker = await startWorker(loadConfig("worker", db.env), logger);
});

afterAll(async () => {
  await worker?.stop("test finished");
  await db.stop();
});

async function enqueueIn(url: string, fn: "enqueue_public" | "enqueue_staff", key: string): Promise<string> {
  return withClient(url, async (client) => {
    await client.query("begin");
    const result = await client.query<{ job_id: string }>(
      `select queue.${fn}('platform.ping', '{}'::jsonb, $1) as job_id`,
      [key],
    );
    await client.query("commit");
    const jobId = result.rows[0]?.job_id;
    if (jobId === undefined) throw new Error("enqueue returned no job id");
    return jobId;
  });
}

async function waitFor(condition: () => boolean | Promise<boolean>, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error("condition not met in time");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

function pingDone(jobId: string): boolean {
  return lines.some((line) => line["event"] === "platform.ping.done" && String(line["jobId"]) === jobId);
}

async function jobRowCount(jobId: string): Promise<number> {
  return withClient(db.urls.admin, async (admin) => {
    const result = await admin.query("select 1 from graphile_worker._private_jobs where id = $1", [jobId]);
    return result.rowCount ?? 0;
  });
}

describe("worker runs platform.ping", () => {
  it("connects as crm_worker", async () => {
    const users = await withClient(db.urls.admin, async (admin) => {
      const result = await admin.query<{ usename: string }>(
        "select distinct usename from pg_stat_activity where application_name = 'crm-worker'",
      );
      return result.rows.map((row) => row.usename);
    });
    expect(users).toEqual(["crm_worker"]);
  });

  it("executes a job enqueued by app_public in a committed transaction and removes it", async () => {
    const jobId = await enqueueIn(db.urls.public, "enqueue_public", "int-worker-public");
    await waitFor(() => pingDone(jobId));
    await waitFor(async () => (await jobRowCount(jobId)) === 0);
    expect(lines.filter((line) => line["level"] === "error")).toEqual([]);
  });

  it("executes a job enqueued by app_staff", async () => {
    const jobId = await enqueueIn(db.urls.staff, "enqueue_staff", "int-worker-staff");
    await waitFor(() => pingDone(jobId));
  });

  it("never sees a job whose transaction rolled back", async () => {
    const jobId = await withClient(db.urls.public, async (client) => {
      await client.query("begin");
      const result = await client.query<{ job_id: string }>(
        "select queue.enqueue_public('platform.ping', '{}'::jsonb, 'int-worker-rollback') as job_id",
      );
      await client.query("rollback");
      return result.rows[0]?.job_id ?? "";
    });
    // A later committed job is processed, so the runner has had the chance to pick up the rolled-back one.
    const marker = await enqueueIn(db.urls.public, "enqueue_public", "int-worker-after-rollback");
    await waitFor(() => pingDone(marker));
    expect(jobId).not.toBe("");
    expect(pingDone(jobId)).toBe(false);
    expect(await jobRowCount(jobId)).toBe(0);
  });

  it("has a registered handler for every task in the enqueue allowlists", async () => {
    const allowlisted = await withClient(db.urls.admin, async (admin) => {
      const result = await admin.query<{ src: string }>(
        `select prosrc as src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'queue' and p.proname in ('enqueue_public', 'enqueue_staff')`,
      );
      return result.rows.flatMap((row) => [...row.src.matchAll(/WHEN '([^']+)' THEN/g)].map((match) => match[1]));
    });
    expect(allowlisted.length).toBeGreaterThan(0);
    const registered = new Set(moduleJobs({ graph: null }).flatMap((map) => Object.keys(map)));
    expect(allowlisted.filter((task) => task === undefined || !registered.has(task))).toEqual([]);
  });
});
