import { randomUUID } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase, withClient } from "../testing/index.ts";

// audit_log and the privacy tables (S1-contracts §1.2, §1.3, §2), checked as each app's LOGIN role and as the owner.

let db: TestDatabase;
const userId = randomUUID();
const DENIED = /permission denied/;
const APPEND_ONLY = /audit_log is append-only/;

async function insertEntry(client: pg.Client): Promise<string> {
  const id = randomUUID();
  await client.query(
    `insert into audit_log (id, actor_user_id, action, target_type, target_id, correlation_id)
     values ($1, $2, 'identity.sign_in', 'user', $2, 'int-test')`,
    [id, userId],
  );
  return id;
}

/** Only the owner may choose occurred_at (migration 0007); used to seed entries older than the purge cutoff. */
async function insertDatedEntry(client: pg.Client, occurredAt: string): Promise<string> {
  const id = randomUUID();
  await client.query(
    `insert into audit_log (id, occurred_at, actor_user_id, action, target_type, target_id, correlation_id)
     values ($1, ${occurredAt}, $2, 'identity.sign_in', 'user', $2, 'int-test')`,
    [id, userId],
  );
  return id;
}

/** Runs as the owning group role, like migrations do. */
function asOwner<T>(fn: (client: pg.Client) => Promise<T>): Promise<T> {
  return withClient(db.urls.admin, async (client) => {
    await client.query("set role migrator");
    return fn(client);
  });
}

beforeAll(async () => {
  db = await startTestDatabase();
  await withClient(db.urls.staff, (staff) =>
    staff.query(
      `insert into users (id, entra_oid, tenant_id, email, display_name, roles, is_guest, roles_synced_at,
         created_at, updated_at)
       values ($1, $2, $3, 'ada@crm-dev.test', 'Ada', '{Admin}', false, now(), now(), now())`,
      [userId, randomUUID(), randomUUID()],
    ),
  );
});

afterAll(async () => {
  await db.stop();
});

describe("app_public", () => {
  it.each(["audit_log", "retention_rules", "erasure_log"])("cannot read %s", async (table) => {
    await withClient(db.urls.public, async (client) => {
      await expect(client.query(`select 1 from public.${table} limit 1`)).rejects.toThrow(DENIED);
    });
  });

  it("cannot call the audit and privacy functions", async () => {
    await withClient(db.urls.public, async (client) => {
      await expect(client.query("select audit.purge_before(now() - interval '30 months')")).rejects.toThrow(DENIED);
      await expect(client.query("select privacy.anonymize_user($1)", [userId])).rejects.toThrow(DENIED);
    });
  });
});

describe("audit_log for application roles", () => {
  it.each(["staff", "worker"] as const)("app_%s inserts and reads but never updates or deletes", async (app) => {
    await withClient(db.urls[app], async (client) => {
      const id = await insertEntry(client);
      const read = await client.query("select action from audit_log where id = $1", [id]);
      expect(read.rows).toEqual([{ action: "identity.sign_in" }]);
      await expect(client.query("update audit_log set action = 'identity.sign_out' where id = $1", [id])).rejects.toThrow(
        DENIED,
      );
      await expect(client.query("delete from audit_log where id = $1", [id])).rejects.toThrow(DENIED);
      await expect(client.query("truncate audit_log")).rejects.toThrow(DENIED);
      // The purge setting is no key: without DELETE privilege it changes nothing.
      await client.query("begin");
      await client.query("select set_config('audit.purge', 'on', true)");
      await expect(client.query("delete from audit_log where id = $1", [id])).rejects.toThrow(DENIED);
      await client.query("rollback");
      // occurred_at is always the column default: no back-dated or forward-dated entries.
      for (const occurredAt of ["now() - interval '30 months'", "now() + interval '1 day'"]) {
        await expect(insertDatedEntry(client, occurredAt)).rejects.toThrow(DENIED);
      }
    });
  });

  it("rejects an unknown actor, a malformed action and a target without type", async () => {
    await withClient(db.urls.staff, async (client) => {
      const insert = (actor: string, action: string, targetType: string | null) =>
        client.query(
          `insert into audit_log (id, actor_user_id, action, target_type, target_id, correlation_id)
           values ($1, $2, $3, $4, $2, 'int-test')`,
          [randomUUID(), actor, action, targetType],
        );
      await expect(insert(randomUUID(), "identity.sign_in", "user")).rejects.toThrow(/audit_log_actor_user_id_users_id_fk/);
      await expect(insert(userId, "Drop Table", "user")).rejects.toThrow(/audit_log_action_format/);
      await expect(insert(userId, "identity.sign_in", null)).rejects.toThrow(/audit_log_target_pair/);
    });
  });

  it("only app_worker may call audit.purge_before", async () => {
    await withClient(db.urls.staff, async (client) => {
      await expect(client.query("select audit.purge_before(now() - interval '30 months')")).rejects.toThrow(DENIED);
    });
  });
});

describe("audit_log for the owner", () => {
  it("refuses UPDATE, DELETE and TRUNCATE even to migrator", async () => {
    const id = await withClient(db.urls.staff, (client) => insertEntry(client));
    await asOwner(async (client) => {
      await expect(client.query("update audit_log set action = 'identity.sign_out' where id = $1", [id])).rejects.toThrow(
        APPEND_ONLY,
      );
      await expect(client.query("delete from audit_log where id = $1", [id])).rejects.toThrow(APPEND_ONLY);
      await expect(client.query("truncate audit_log")).rejects.toThrow(APPEND_ONLY);
      // The purge setting admits DELETE only, never UPDATE.
      await client.query("begin");
      await client.query("select set_config('audit.purge', 'on', true)");
      await expect(client.query("update audit_log set action = 'identity.sign_out' where id = $1", [id])).rejects.toThrow(
        APPEND_ONLY,
      );
      await client.query("rollback");
    });
  });
});

describe("audit.purge_before", () => {
  it("refuses cutoffs younger than 24 months", async () => {
    await withClient(db.urls.worker, async (client) => {
      await expect(client.query("select audit.purge_before(now() - interval '23 months')")).rejects.toThrow(
        /at least 24 months/,
      );
      await expect(client.query("select audit.purge_before(null)")).rejects.toThrow(/at least 24 months/);
    });
  });

  it("deletes only older entries and records the purge", async () => {
    const old = await asOwner((client) => insertDatedEntry(client, "now() - interval '30 months'"));
    const recent = await asOwner((client) => insertDatedEntry(client, "now() - interval '20 months'"));
    await withClient(db.urls.worker, async (client) => {
      const purge = await client.query<{ deleted: string }>(
        "select audit.purge_before(now() - interval '25 months', 'int-purge') as deleted",
      );
      expect(Number(purge.rows[0]?.deleted)).toBe(1);
      const left = await client.query("select id from audit_log where id = any($1::uuid[])", [[old, recent]]);
      expect(left.rows).toEqual([{ id: recent }]);
      const record = await client.query<{ id: string; actor_user_id: string | null; deleted: string }>(
        "select id, actor_user_id, details->>'deleted' as deleted from audit_log where action = 'audit.purged' and correlation_id = 'int-purge'",
      );
      // PostgreSQL 18: the function generates UUIDv7 ids like the application (migration 0008, backlog 33).
      expect(record.rows.map((row) => [row.actor_user_id, row.deleted])).toEqual([[null, "1"]]);
      expect(record.rows[0]?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/);
    });
  });

  it("does not leave the purge setting on: a later DELETE in the same transaction is still refused", async () => {
    const id = await withClient(db.urls.staff, (client) => insertEntry(client));
    await asOwner(async (client) => {
      await client.query("begin");
      try {
        await client.query("select audit.purge_before(now() - interval '25 months', 'int-purge-scope')");
        const setting = await client.query<{ value: string | null }>(
          "select current_setting('audit.purge', true) as value",
        );
        expect(setting.rows[0]?.value ?? "").not.toBe("on");
        await expect(client.query("delete from audit_log where id = $1", [id])).rejects.toThrow(APPEND_ONLY);
      } finally {
        await client.query("rollback");
      }
    });
  });
});

describe("retention_rules and erasure_log", () => {
  it("are seeded with the 24-month audit rule, which cannot be shortened", async () => {
    await withClient(db.urls.staff, async (client) => {
      const rule = await client.query("select keep_for::text, action from retention_rules where category = 'audit.log'");
      expect(rule.rows).toEqual([{ keep_for: "2 years", action: "delete" }]);
      await expect(
        client.query("update retention_rules set keep_for = interval '12 months' where category = 'audit.log'"),
      ).rejects.toThrow(/retention_rules_audit_minimum/);
    });
  });

  it("app_staff edits rules but never deletes them and only reads erasure_log", async () => {
    await withClient(db.urls.staff, async (client) => {
      await client.query(
        `insert into retention_rules (id, category, keep_for, action, legal_basis, updated_by, updated_at)
         values ($1, 'test.staff', interval '1 year', 'delete', 'test', $2, now())`,
        [randomUUID(), userId],
      );
      await client.query("update retention_rules set keep_for = interval '2 years' where category = 'test.staff'");
      await expect(client.query("delete from retention_rules where category = 'test.staff'")).rejects.toThrow(DENIED);
      await expect(
        client.query(
          "insert into erasure_log (id, subject_type, subject_id, categories) values ($1, 'user', $1, '{test}')",
          [randomUUID()],
        ),
      ).rejects.toThrow(DENIED);
      await client.query("select 1 from erasure_log");
    });
  });

  it("app_worker reads rules and appends to erasure_log only", async () => {
    await withClient(db.urls.worker, async (client) => {
      await client.query("select 1 from retention_rules");
      await expect(client.query("update retention_rules set legal_basis = 'x'")).rejects.toThrow(DENIED);
      const id = randomUUID();
      await client.query(
        "insert into erasure_log (id, subject_type, subject_id, categories) values ($1, 'user', $1, '{test}')",
        [id],
      );
      await expect(client.query("delete from erasure_log where id = $1", [id])).rejects.toThrow(DENIED);
      await expect(client.query("update erasure_log set categories = '{}' where id = $1", [id])).rejects.toThrow(DENIED);
    });
  });

  it("app_worker stamps deactivated_at, and only for inactive users", async () => {
    await withClient(db.urls.worker, async (client) => {
      await expect(client.query("update users set deactivated_at = now() where id = $1", [userId])).rejects.toThrow(
        /users_deactivated_inactive/,
      );
      await client.query("update users set active = false, deactivated_at = now() where id = $1", [userId]);
      await client.query("update users set active = true, deactivated_at = null where id = $1", [userId]);
    });
  });
});
