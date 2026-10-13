import { randomUUID } from "node:crypto";
import { type AuditQuery, listAuditEntries } from "@crm/core/audit";
import { createLogger } from "@crm/core/platform";
import { createDb, type DatabaseHandle } from "@crm/db";
import { startTestDatabase, type TestDatabase, withClient } from "@crm/db/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditQueryFromUrl } from "../../src/app/(staff)/admin/audit/_components/audit-url.ts";

// Server-side paging and filtering of /admin/audit (listAuditEntries) over the staff pool (role app_staff).

let db: TestDatabase;
let staff: DatabaseHandle;
const ada = randomUUID();
const bob = randomUUID();
const target = randomUUID();
/** 60 entries, one per hour back from 2026-10-13 12:00 UTC: odd hours by Ada (sign-in), even by Bob (revoke). */
const BASE = Date.parse("2026-10-13T12:00:00.000Z");
const HOUR = 3_600_000;
const ids: string[] = [];

beforeAll(async () => {
  db = await startTestDatabase();
  staff = createDb(
    { kind: "url", url: db.urls.staff, poolMax: 2 },
    { applicationName: "crm-int-audit", logger: createLogger({ level: "silent", service: "staff" }) },
  );
  await withClient(db.urls.admin, async (client) => {
    for (const [id, name] of [
      [ada, "Ada"],
      [bob, "Bob"],
      [target, "Target"],
    ] as const) {
      await client.query(
        `insert into users (id, entra_oid, tenant_id, email, display_name, roles, is_guest, roles_synced_at,
           created_at, updated_at)
         values ($1, $2, $3, $4, $5, '{Admin}', false, now(), now(), now())`,
        [id, randomUUID(), randomUUID(), `${name.toLowerCase()}@crm-dev.test`, name],
      );
    }
    // Only the owner may choose occurred_at (migration 0007).
    await client.query("set role migrator");
    for (let index = 0; index < 60; index += 1) {
      const id = randomUUID();
      ids.push(id);
      const byAda = index % 2 === 1;
      await client.query(
        `insert into audit_log (id, occurred_at, actor_user_id, action, target_type, target_id, correlation_id)
         values ($1, $2, $3, $4, $5, $6, 'int-list')`,
        [
          id,
          new Date(BASE - index * HOUR),
          byAda ? ada : bob,
          byAda ? "identity.sign_in" : "identity.sessions_revoked",
          byAda ? null : "user",
          byAda ? null : target,
        ],
      );
    }
  });
});

afterAll(async () => {
  await staff.close();
  await db.stop();
});

function list(overrides: Partial<AuditQuery>) {
  return listAuditEntries(staff.db, { page: 1, pageSize: 25, ...overrides });
}

describe("listAuditEntries", () => {
  it("pages newest first with the full total", async () => {
    const first = await list({});
    const second = await list({ page: 2 });
    const third = await list({ page: 3 });
    expect(first.total).toBe(60);
    expect(first.entries.map((entry) => entry.id)).toEqual(ids.slice(0, 25));
    expect(second.entries.map((entry) => entry.id)).toEqual(ids.slice(25, 50));
    expect(third.entries.map((entry) => entry.id)).toEqual(ids.slice(50, 60));
    expect((await list({ pageSize: 50, page: 2 })).entries).toHaveLength(10);
    expect((await list({ page: 4 })).entries).toEqual([]);
  });

  it("filters by action, actor and target, alone and combined", async () => {
    expect((await list({ action: "identity.sign_in" })).total).toBe(30);
    expect((await list({ actorUserId: bob })).total).toBe(30);
    expect((await list({ targetType: "user", targetId: target })).total).toBe(30);
    expect((await list({ actorUserId: ada, action: "identity.sessions_revoked" })).total).toBe(0);
    const combined = await list({ actorUserId: bob, action: "identity.sessions_revoked", pageSize: 50 });
    expect(combined.entries.every((entry) => entry.actorUserId === bob && entry.targetId === target)).toBe(true);
  });

  it("applies from (inclusive) and to (exclusive) as instants", async () => {
    const window = await list({ from: new Date(BASE - 9 * HOUR), to: new Date(BASE - 4 * HOUR), pageSize: 50 });
    expect(window.entries.map((entry) => entry.id)).toEqual(ids.slice(5, 10));
  });

  it("takes date fields from the URL as whole Oslo days", async () => {
    // 13.10.2026 in Oslo is 12.10 22:00Z – 13.10 22:00Z: entries 0..14 (12:00Z back to 22:00Z the day before).
    const day = await list({ ...auditQueryFromUrl({ from: "2026-10-13", to: "2026-10-13" }), pageSize: 50 });
    expect(day.entries.map((entry) => entry.id)).toEqual(ids.slice(0, 15));
  });
});
