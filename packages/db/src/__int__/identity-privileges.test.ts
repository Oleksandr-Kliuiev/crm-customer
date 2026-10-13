import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase, withClient } from "../testing/index.ts";

// Behaviour of the identity grants and constraints (S1-contracts §1.1, §2), checked as each app's LOGIN role.

let db: TestDatabase;
const userId = randomUUID();

beforeAll(async () => {
  db = await startTestDatabase();
  await withClient(db.urls.staff, async (staff) => {
    await staff.query(
      `insert into users (id, entra_oid, tenant_id, email, display_name, roles, is_guest, roles_synced_at,
         created_at, updated_at)
       values ($1, $2, $3, 'ada@crm-dev.test', 'Ada', '{Advisor}', false, now(), now(), now())`,
      [userId, randomUUID(), randomUUID()],
    );
    await staff.query(
      `insert into sessions (id, user_id, token, expires_at, created_at, updated_at)
       values ($1, $2, $3, now() + interval '8 hours', now(), now())`,
      [randomUUID(), userId, randomUUID()],
    );
  });
});

afterAll(async () => {
  await db.stop();
});

const DENIED = /permission denied/;

describe("app_public", () => {
  it.each(["users", "sessions", "accounts", "verifications"])("cannot read %s", async (table) => {
    await withClient(db.urls.public, async (client) => {
      await expect(client.query(`select 1 from public.${table} limit 1`)).rejects.toThrow(DENIED);
    });
  });
});

describe("app_staff", () => {
  it("never deletes users", async () => {
    await withClient(db.urls.staff, async (client) => {
      await expect(client.query("delete from users where id = $1", [userId])).rejects.toThrow(DENIED);
    });
  });

  it("cannot store provider tokens or passwords in accounts", async () => {
    await withClient(db.urls.staff, async (client) => {
      for (const column of ["access_token", "refresh_token", "id_token", "password"]) {
        await expect(
          client.query(
            `insert into accounts (id, account_id, provider_id, user_id, ${column}, created_at, updated_at)
             values ($1, $2, 'microsoft', $3, 'secret', now(), now())`,
            [randomUUID(), randomUUID(), userId],
          ),
        ).rejects.toThrow(/accounts_no_secrets/);
      }
    });
  });

  it("cannot reactivate a user or re-key one to another Entra account", async () => {
    await withClient(db.urls.staff, async (client) => {
      for (const assignment of [
        "active = true",
        "deactivated_at = null",
        `entra_oid = '${randomUUID()}'`,
        `tenant_id = '${randomUUID()}'`,
        "created_at = now()",
      ]) {
        await expect(client.query(`update users set ${assignment} where id = $1`, [userId])).rejects.toThrow(DENIED);
      }
      await client.query("update users set locale = 'en', updated_at = now() where id = $1", [userId]);
    });
  });

  it("cannot store unknown roles, a profile photo or a raw IP address", async () => {
    await withClient(db.urls.staff, async (client) => {
      await expect(client.query("update users set roles = '{Owner}' where id = $1", [userId])).rejects.toThrow(
        /users_roles_known/,
      );
      await expect(client.query("update users set image = 'x' where id = $1", [userId])).rejects.toThrow(
        /users_image_unused/,
      );
      await expect(client.query("update sessions set ip_hash = '203.0.113.7' where user_id = $1", [userId])).rejects.toThrow(
        /sessions_ip_hash_format/,
      );
    });
  });
});

describe("app_worker", () => {
  it("updates only roles, active and roles_synced_at of users", async () => {
    await withClient(db.urls.worker, async (client) => {
      await client.query("update users set roles = '{Viewer}', active = true, roles_synced_at = now() where id = $1", [
        userId,
      ]);
      await expect(client.query("update users set email = 'x@y.test' where id = $1", [userId])).rejects.toThrow(DENIED);
      await expect(client.query("update users set is_guest = true where id = $1", [userId])).rejects.toThrow(DENIED);
      await expect(client.query("delete from users where id = $1", [userId])).rejects.toThrow(DENIED);
      await expect(
        client.query(
          `insert into users (id, entra_oid, tenant_id, email, display_name, is_guest, roles_synced_at, created_at,
             updated_at) values ($1, $1, $1, 'x', 'x', false, now(), now(), now())`,
          [randomUUID()],
        ),
      ).rejects.toThrow(DENIED);
    });
  });

  it("deletes sessions but cannot read accounts or verifications", async () => {
    await withClient(db.urls.worker, async (client) => {
      await client.query("delete from sessions where user_id = $1", [userId]);
      await expect(client.query("select 1 from accounts")).rejects.toThrow(DENIED);
      await expect(client.query("select 1 from verifications")).rejects.toThrow(DENIED);
    });
  });
});
