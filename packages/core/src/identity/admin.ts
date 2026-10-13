import { and, asc, count, eq, gt, inArray, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { SessionUser } from "./access.ts";
import { assertCan } from "./policy.ts";
import { type AppRole, rolesFromClaim } from "./roles.ts";
import { sessions, users } from "./schema.ts";

/** One row of /admin/users: roles come from Entra (read-only here), sessions can be revoked. */
export interface AdminUserRow {
  readonly id: string;
  readonly displayName: string;
  readonly email: string;
  readonly roles: readonly AppRole[];
  readonly isGuest: boolean;
  readonly active: boolean;
  readonly lastLoginAt: Date | null;
  /** Unexpired sessions right now. */
  readonly activeSessions: number;
}

/**
 * Every CRM user for the admin list, sorted by name with the Norwegian collation rules of the database's ICU
 * (design-system §8), falling back to the default collation. Requires `admin.users.view`.
 */
export async function listUsersForAdmin(
  db: NodePgDatabase,
  actor: SessionUser,
  now = new Date(),
): Promise<readonly AdminUserRow[]> {
  assertCan(actor, "admin.users.view");
  const live = db
    .select({ userId: sessions.userId, total: count().as("total") })
    .from(sessions)
    .where(gt(sessions.expiresAt, now))
    .groupBy(sessions.userId)
    .as("live");
  const rows = await db
    .select({
      id: users.id,
      displayName: users.displayName,
      email: users.email,
      roles: users.roles,
      isGuest: users.isGuest,
      active: users.active,
      lastLoginAt: users.lastLoginAt,
      activeSessions: sql<number>`coalesce(${live.total}, 0)::int`,
    })
    .from(users)
    .leftJoin(live, eq(live.userId, users.id))
    .orderBy(asc(sql`lower(${users.displayName})`), asc(users.id));
  return rows.map((row) => ({ ...row, roles: rolesFromClaim(row.roles) }));
}

/** Display names for audit rows (actor and user targets); unknown ids are simply absent. */
export async function displayNamesByIds(
  db: NodePgDatabase,
  actor: SessionUser,
  ids: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  assertCan(actor, "admin.audit.view");
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await db
    .select({ id: users.id, displayName: users.displayName })
    .from(users)
    .where(inArray(users.id, unique));
  return new Map(rows.map((row) => [row.id, row.displayName]));
}

/** Stores the signed-in user's UI language (design-system §10.1); `null` means automatic. Own row only. */
export async function setUserLocale(db: NodePgDatabase, user: SessionUser, locale: "nb" | "en" | null): Promise<void> {
  await db
    .update(users)
    .set({ locale, updatedAt: new Date() })
    .where(and(eq(users.id, user.id), eq(users.active, true)));
}
