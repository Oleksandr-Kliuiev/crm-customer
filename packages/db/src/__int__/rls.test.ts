import { randomUUID } from "node:crypto";
import { type UserContext, withUserContext } from "@crm/core/platform";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase, withClient } from "../testing/index.ts";

// RLS default-deny pattern (S1-contracts §2, backlog 3) on a sample table this test creates (not a migration), and
// withUserContext not leaking between transactions on a pool of one connection (S1-foundation S1.2).
//
// The pattern for module tables: ENABLE ROW LEVEL SECURITY; policies `TO app_staff` read the user from
// `nullif(current_setting('app.user_id', true), '')` — once a transaction-local setting was used on a connection,
// it reads back as '' (not NULL) afterwards, hence nullif; no context → no rows. app_worker gets an explicit
// `USING (true)` policy; app_public gets no grant at all.

const SAMPLE_DDL = `
  create table public.rls_sample (id uuid primary key, owner_id uuid not null, note text not null);
  alter table public.rls_sample enable row level security;
  grant select, insert, update, delete on public.rls_sample to app_staff, app_worker;
  create policy rls_sample_staff on public.rls_sample to app_staff
    using (
      owner_id = nullif(current_setting('app.user_id', true), '')::uuid
      or 'admin' = any(string_to_array(nullif(current_setting('app.user_roles', true), ''), ','))
    )
    with check (owner_id = nullif(current_setting('app.user_id', true), '')::uuid);
  create policy rls_sample_worker on public.rls_sample to app_worker using (true) with check (true);
`;

let db: TestDatabase;
let staffPool: pg.Pool;
const alice: UserContext = { id: randomUUID(), roles: ["advisor"], isGuest: false };
const bob: UserContext = { id: randomUUID(), roles: ["viewer"], isGuest: false };
const admin: UserContext = { id: randomUUID(), roles: ["admin"], isGuest: false };

beforeAll(async () => {
  db = await startTestDatabase();
  await withClient(db.urls.admin, async (client) => {
    await client.query("set role migrator");
    await client.query(SAMPLE_DDL);
    await client.query("insert into public.rls_sample values ($1, $2, 'alice'), ($3, $4, 'bob')", [
      randomUUID(),
      alice.id,
      randomUUID(),
      bob.id,
    ]);
  });
  staffPool = new pg.Pool({ connectionString: db.urls.staff, max: 1 });
});

afterAll(async () => {
  await staffPool.end();
  await db.stop();
});

/** One transaction on the single pooled connection; returns the backend pid with the result. */
async function inTransaction<T>(
  ctx: UserContext | null,
  fn: (client: pg.PoolClient) => Promise<T>,
  end: "commit" | "rollback" = "commit",
): Promise<{ pid: number; result: T }> {
  const client = await staffPool.connect();
  try {
    await client.query("begin");
    if (ctx !== null) await withUserContext(client, ctx);
    const result = await fn(client);
    const pid = (await client.query<{ pid: number }>("select pg_backend_pid() as pid")).rows[0]?.pid ?? -1;
    await client.query(end);
    return { pid, result };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function notes(client: pg.PoolClient): Promise<string[]> {
  const result = await client.query<{ note: string }>("select note from public.rls_sample order by note");
  return result.rows.map((row) => row.note);
}

describe("RLS sample table", () => {
  it("shows app_staff nothing without a user context and refuses writes", async () => {
    const { result } = await inTransaction(null, notes);
    expect(result).toEqual([]);
    await expect(
      inTransaction(null, (client) =>
        client.query("insert into public.rls_sample values ($1, $2, 'x')", [randomUUID(), alice.id]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("shows a user only their rows and refuses rows of others", async () => {
    expect((await inTransaction(alice, notes)).result).toEqual(["alice"]);
    expect((await inTransaction(bob, notes)).result).toEqual(["bob"]);
    await expect(
      inTransaction(alice, (client) =>
        client.query("insert into public.rls_sample values ($1, $2, 'forged')", [randomUUID(), bob.id]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("lets a role-based policy widen access", async () => {
    expect((await inTransaction(admin, notes)).result).toEqual(["alice", "bob"]);
  });

  it("gives app_worker its explicit exception and app_public nothing", async () => {
    await withClient(db.urls.worker, async (client) => {
      const rows = await client.query("select note from public.rls_sample order by note");
      expect(rows.rows.map((row: { note: string }) => row.note)).toEqual(["alice", "bob"]);
    });
    await withClient(db.urls.public, async (client) => {
      await expect(client.query("select 1 from public.rls_sample")).rejects.toThrow(/permission denied/);
    });
  });
});

describe("withUserContext on a pool of one connection", () => {
  it("does not leak into the next transaction after COMMIT or ROLLBACK", async () => {
    const first = await inTransaction(alice, notes);
    const afterCommit = await inTransaction(null, async (client) => ({
      rows: await notes(client),
      setting: (await client.query<{ v: string | null }>("select current_setting('app.user_id', true) as v")).rows[0]?.v,
    }));
    expect(afterCommit.pid).toBe(first.pid);
    expect(afterCommit.result).toEqual({ rows: [], setting: "" });

    const rolledBack = await inTransaction(bob, notes, "rollback");
    expect(rolledBack.result).toEqual(["bob"]);
    const afterRollback = await inTransaction(null, notes);
    expect(afterRollback.pid).toBe(first.pid);
    expect(afterRollback.result).toEqual([]);
  });

  it("does not outlive a single statement when called outside a transaction", async () => {
    const client = await staffPool.connect();
    try {
      await withUserContext(client, alice);
      expect(await notes(client)).toEqual([]);
    } finally {
      client.release();
    }
  });

  it("rejects malformed contexts before touching the database", async () => {
    await expect(inTransaction({ id: "not-a-uuid", roles: [], isGuest: false }, notes)).rejects.toThrow(TypeError);
    await expect(inTransaction({ id: alice.id, roles: ["admin','x"], isGuest: false }, notes)).rejects.toThrow(TypeError);
  });
});
