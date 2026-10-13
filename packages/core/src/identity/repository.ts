import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { UserAccessRow } from "./access.ts";
import { users } from "./schema.ts";

/** Fresh access data of one user; no caching beyond the request (contracts §4). */
export async function findUserAccess(db: NodePgDatabase, userId: string): Promise<UserAccessRow | null> {
  const rows = await db
    .select({
      id: users.id,
      displayName: users.displayName,
      email: users.email,
      roles: users.roles,
      isGuest: users.isGuest,
      active: users.active,
      locale: users.locale,
      rolesSyncedAt: users.rolesSyncedAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows[0] ?? null;
}
