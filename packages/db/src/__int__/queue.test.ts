import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { startTestDatabase, type TestDatabase, withClient } from "../testing/index.ts";

// S1-contracts §3: queue.enqueue_public/enqueue_staff as the only way for public and staff to create jobs.

let db: TestDatabase;

beforeAll(async () => {
  db = await startTestDatabase();
});

afterAll(async () => {
  await db.stop();
});

const ENQUEUE_PUBLIC = "select queue.enqueue_public($1, $2::jsonb, $3) as job_id";
const ENQUEUE_STAFF = "select queue.enqueue_staff($1, $2::jsonb, $3) as job_id";

async function enqueue(client: pg.Client, sql: string, task: string, payload: string, key: string): Promise<string> {
  const result = await client.query<{ job_id: string }>(sql, [task, payload, key]);
  const jobId = result.rows[0]?.job_id;
  if (jobId === undefined) throw new Error("enqueue returned no row");
  return jobId;
}

/** Graphile Worker's job table, read as the superuser. */
async function jobExists(jobId: string): Promise<boolean> {
  return withClient(db.urls.admin, async (admin) => {
    const result = await admin.query("select 1 from graphile_worker._private_jobs where id = $1", [jobId]);
    return result.rowCount === 1;
  });
}

async function logRow(task: string, key: string): Promise<{ job_id: string | null } | undefined> {
  return withClient(db.urls.admin, async (admin) => {
    const result = await admin.query<{ job_id: string | null }>(
      "select job_id from queue.enqueue_log where task = $1 and idempotency_key = $2",
      [task, key],
    );
    return result.rows[0];
  });
}

/** Runs `sql` and returns the SQLSTATE it fails with (or "ok"). */
async function sqlState(client: pg.Client, sql: string, values: unknown[] = []): Promise<string> {
  await client.query("savepoint probe");
  try {
    await client.query(sql, values);
    await client.query("release savepoint probe");
    return "ok";
  } catch (error) {
    await client.query("rollback to savepoint probe");
    if (error instanceof pg.DatabaseError && error.code !== undefined) return error.code;
    throw error;
  }
}

describe("queue.enqueue_public as app_public (crm_public)", () => {
  it("runs as a LOGIN role that inherits app_public", async () => {
    await withClient(db.urls.public, async (client) => {
      const result = await client.query<{ member: boolean }>(
        "select pg_has_role(current_user, 'app_public', 'USAGE') as member",
      );
      expect(result.rows[0]?.member).toBe(true);
    });
  });

  it("creates a job inside the caller's transaction and returns the same job_id for a repeated key", async () => {
    await withClient(db.urls.public, async (client) => {
      await client.query("begin");
      const first = await enqueue(client, ENQUEUE_PUBLIC, "platform.ping", "{}", "int-repeat");
      const second = await enqueue(client, ENQUEUE_PUBLIC, "platform.ping", "{}", "int-repeat");
      await client.query("commit");
      expect(second).toBe(first);
      const third = await enqueue(client, ENQUEUE_PUBLIC, "platform.ping", "{}", "int-repeat");
      expect(third).toBe(first);
    });
    const row = await logRow("platform.ping", "int-repeat");
    expect(row?.job_id).not.toBeNull();
    expect(await jobExists(row?.job_id ?? "0")).toBe(true);
  });

  it("leaves no job and no log row when the transaction rolls back", async () => {
    let jobId = "";
    await withClient(db.urls.public, async (client) => {
      await client.query("begin");
      jobId = await enqueue(client, ENQUEUE_PUBLIC, "platform.ping", "{}", "int-rollback");
      await client.query("rollback");
    });
    expect(jobId).not.toBe("");
    expect(await jobExists(jobId)).toBe(false);
    expect(await logRow("platform.ping", "int-rollback")).toBeUndefined();
  });

  it("rejects tasks outside the allowlist, extra payload fields, bad keys and direct add_job", async () => {
    await withClient(db.urls.public, async (client) => {
      await client.query("begin");
      expect(await sqlState(client, ENQUEUE_PUBLIC, ["mail.send", "{}", "int-k1"])).toBe("42501");
      expect(await sqlState(client, ENQUEUE_PUBLIC, ["platform.ping", '{"extra":1}', "int-k2"])).toBe("22023");
      expect(await sqlState(client, ENQUEUE_PUBLIC, ["platform.ping", "[]", "int-k3"])).toBe("22023");
      expect(await sqlState(client, ENQUEUE_PUBLIC, ["platform.ping", "{}", ""])).toBe("22023");
      expect(await sqlState(client, "select graphile_worker.add_job('platform.ping', '{}'::json)")).toBe("42501");
      expect(await sqlState(client, "select * from graphile_worker._private_jobs")).toBe("42501");
      expect(await sqlState(client, "select * from queue.enqueue_log")).toBe("42501");
      expect(await sqlState(client, ENQUEUE_STAFF, ["platform.ping", "{}", "int-k4"])).toBe("42501");
      expect(await sqlState(client, "select queue._enqueue('platform.ping', '{}'::jsonb, 'int-k5', 3)")).toBe("42501");
      expect(await sqlState(client, "create table public.probe (id int)")).toBe("42501");
      expect(await sqlState(client, "create table queue.probe (id int)")).toBe("42501");
      await client.query("rollback");
    });
  });
});

describe("queue.enqueue_staff as app_staff (crm_staff)", () => {
  it("enqueues platform.ping but cannot use the public entry point or add_job", async () => {
    await withClient(db.urls.staff, async (client) => {
      const jobId = await enqueue(client, ENQUEUE_STAFF, "platform.ping", "{}", "int-staff");
      expect(await jobExists(jobId)).toBe(true);
      await client.query("begin");
      expect(await sqlState(client, ENQUEUE_PUBLIC, ["platform.ping", "{}", "int-staff-2"])).toBe("42501");
      expect(await sqlState(client, "select graphile_worker.add_job('platform.ping', '{}'::json)")).toBe("42501");
      expect(await sqlState(client, ENQUEUE_STAFF, ["platform.ping", '{"x":true}', "int-staff-3"])).toBe("22023");
      await client.query("rollback");
    });
  });
});

describe("app_worker (crm_worker)", () => {
  it("reads and deletes the enqueue log but cannot enqueue or change Graphile Worker's migrations", async () => {
    await withClient(db.urls.worker, async (client) => {
      await client.query("begin");
      expect(await sqlState(client, "select count(*) from queue.enqueue_log")).toBe("ok");
      expect(await sqlState(client, "delete from queue.enqueue_log where created_at < now() - interval '30 days'")).toBe(
        "ok",
      );
      expect(await sqlState(client, ENQUEUE_PUBLIC, ["platform.ping", "{}", "int-worker"])).toBe("42501");
      expect(await sqlState(client, "insert into queue.enqueue_log (task, idempotency_key) values ('x', 'y')")).toBe(
        "42501",
      );
      expect(await sqlState(client, "delete from graphile_worker.migrations")).toBe("42501");
      expect(await sqlState(client, "create table graphile_worker.probe (id int)")).toBe("42501");
      await client.query("rollback");
    });
  });
});
