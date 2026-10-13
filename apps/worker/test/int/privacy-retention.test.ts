import { randomUUID } from "node:crypto";
import { isAuditAction } from "@crm/core/audit";
import { anonymizedEmail } from "@crm/core/identity";
import { createLogger } from "@crm/core/platform";
import { applyRetention, exportSubject } from "@crm/core/privacy";
import { createDb, type DatabaseHandle } from "@crm/db";
import { startTestDatabase, type TestDatabase, withClient } from "@crm/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// privacy.retention as app_worker (S1-contracts §1.3, backlog 5): departed staff are anonymized through
// privacy.anonymize_user (SECURITY DEFINER) only after staff.departed.keep_for; audit_log is purged after 24 months.

let db: TestDatabase;
let worker: DatabaseHandle;
const logger = createLogger({ level: "silent", service: "worker" });
const tenant = randomUUID();
const departed = randomUUID();
const recentlyDeparted = randomUUID();
const active = randomUUID();

function staff<T extends Record<string, unknown>>(sql: string, values: unknown[] = []): Promise<T[]> {
  return withClient(db.urls.staff, async (client) => (await client.query<T>(sql, values)).rows);
}

function asWorker<T extends Record<string, unknown>>(sql: string, values: unknown[] = []): Promise<T[]> {
  return withClient(db.urls.worker, async (client) => (await client.query<T>(sql, values)).rows);
}

async function insertUser(id: string, deactivatedDaysAgo: number | null): Promise<void> {
  await staff(
    `insert into users (id, entra_oid, tenant_id, email, display_name, roles, is_guest, active, deactivated_at,
       roles_synced_at, created_at, updated_at)
     values ($1, $2, $3, $4, 'Departed Person', '{}', false, $5,
       case when $6::int is null then null else now() - make_interval(days => $6::int) end, now(), now(), now())`,
    [id, randomUUID(), tenant, `${id.slice(0, 8)}@crm-dev.test`, deactivatedDaysAgo === null, deactivatedDaysAgo],
  );
  await staff(
    `insert into sessions (id, user_id, token, expires_at, ip_hash, created_at, updated_at)
     values ($1, $2, $3, now() + interval '8 hours', repeat('a', 64), now(), now())`,
    [randomUUID(), id, randomUUID()],
  );
}

beforeAll(async () => {
  db = await startTestDatabase();
  worker = createDb({ kind: "url", url: db.urls.worker, poolMax: 2 }, { applicationName: "crm-int-worker", logger });
  await insertUser(departed, 400);
  await insertUser(recentlyDeparted, 10);
  await insertUser(active, null);
});

afterAll(async () => {
  await worker.close();
  await db.stop();
});

describe("privacy.retention", () => {
  it("anonymizes nobody while staff.departed has no rule", async () => {
    const result = await applyRetention(worker.db, { correlationId: "int-retention-0", logger });
    expect(result).toEqual({ auditPurged: 0, usersAnonymized: null, skipped: ["staff.departed"] });
    const [row] = await staff<{ email: string }>("select email from users where id = $1", [departed]);
    expect(row?.email).not.toBe(anonymizedEmail(departed));
  });

  it("anonymizes staff departed longer than keep_for, once", async () => {
    await staff(
      `insert into retention_rules (id, category, keep_for, action, legal_basis, updated_at)
       values ($1, 'staff.departed', interval '1 year', 'anonymize', 'test basis', now())`,
      [randomUUID()],
    );
    const result = await applyRetention(worker.db, { correlationId: "int-retention-1", logger });
    expect(result.usersAnonymized).toBe(1);

    const users = await staff<{ id: string; email: string; display_name: string }>(
      "select id, email, display_name from users where id = any($1::uuid[]) order by email",
      [[departed, recentlyDeparted, active]],
    );
    const byId = new Map(users.map((user) => [user.id, user]));
    expect(byId.get(departed)).toMatchObject({ email: anonymizedEmail(departed), display_name: "anonymized" });
    expect(byId.get(recentlyDeparted)?.email).toContain("@crm-dev.test");
    expect(byId.get(active)?.email).toContain("@crm-dev.test");

    const sessions = await staff<{ user_id: string }>("select user_id from sessions where user_id = $1", [departed]);
    expect(sessions).toEqual([]);
    const erasures = await staff<{ categories: string[] }>("select categories from erasure_log where subject_id = $1", [
      departed,
    ]);
    expect(erasures).toEqual([{ categories: ["staff.departed"] }]);
    const audit = await staff<{ action: string; actor_user_id: string | null; correlation_id: string }>(
      "select action, actor_user_id, correlation_id from audit_log where target_id = $1",
      [departed],
    );
    expect(audit).toEqual([{ action: "privacy.user_anonymized", actor_user_id: null, correlation_id: "int-retention-1" }]);

    const again = await applyRetention(worker.db, { correlationId: "int-retention-2", logger });
    expect(again.usersAnonymized).toBe(0);
  });

  it("records only codes from the audit action list", async () => {
    const actions = await staff<{ action: string }>("select distinct action from audit_log");
    expect(actions.length).toBeGreaterThan(0);
    for (const { action } of actions) expect(isAuditAction(action)).toBe(true);
  });
});

describe("privacy.anonymize_user", () => {
  it("refuses active and recently departed users", async () => {
    await expect(asWorker("select privacy.anonymize_user($1)", [active])).rejects.toThrow(/not departed/);
    await expect(asWorker("select privacy.anonymize_user($1)", [recentlyDeparted])).rejects.toThrow(/not departed/);
    await expect(asWorker("select privacy.anonymize_user($1)", [randomUUID()])).rejects.toThrow(/unknown user/);
  });

  it("returns false for an already anonymized user", async () => {
    const rows = await asWorker<{ done: boolean }>("select privacy.anonymize_user($1) as done", [departed]);
    expect(rows).toEqual([{ done: false }]);
  });

  it("is not callable by app_staff", async () => {
    await expect(staff("select privacy.anonymize_user($1)", [departed])).rejects.toThrow(/permission denied/);
  });
});

describe("exportSubject", () => {
  it("returns the identity data of a user, without other users", async () => {
    const data = (await exportSubject(worker.db, "user", active)) as {
      identity: { users: { id: string; email: string }[]; sessions: { ip_hash: string }[] };
    };
    expect(data.identity.users).toHaveLength(1);
    expect(data.identity.users[0]?.id).toBe(active);
    expect(data.identity.sessions).toEqual([expect.objectContaining({ ip_hash: "a".repeat(64) })]);
    expect(await exportSubject(worker.db, "user", randomUUID())).toEqual({ identity: {} });
  });
});
