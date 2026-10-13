import { recordAudit } from "../../audit/index.ts";
import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { SqlExecutor } from "../../platform/index.ts";
import type { EntraIdentity } from "../claims.ts";
import { rolesFromClaim } from "../roles.ts";
import { users } from "../schema.ts";

/** Audit events written by the sign-in flow (S1-foundation S1.2: sign-in, sign-out, role changes). */

/** Roles stored for the signing-in user before the sign-in overwrites them; null for a first sign-in. */
export async function storedRoles(db: NodePgDatabase, identity: EntraIdentity): Promise<readonly string[] | null> {
  const rows = await db
    .select({ roles: users.roles })
    .from(users)
    .where(and(eq(users.tenantId, identity.tenantId), eq(users.entraOid, identity.oid)))
    .limit(1);
  return rows[0]?.roles ?? null;
}

/** Writes `identity.roles_changed` when the normalised role sets differ. */
export async function recordRolesChange(
  db: SqlExecutor,
  userId: string,
  before: readonly string[],
  after: readonly string[],
  source: "sign_in" | "roles_sync",
): Promise<void> {
  const from = rolesFromClaim(before);
  const to = rolesFromClaim(after);
  if (from.join(",") === to.join(",")) return;
  await recordAudit(db, {
    action: "identity.roles_changed",
    actorUserId: source === "sign_in" ? userId : null,
    target: { type: "user", id: userId },
    details: { before: from, after: to, source },
  });
}

export async function recordSignIn(db: NodePgDatabase, userId: string, sessionId: string, guest: boolean): Promise<void> {
  await recordAudit(db, {
    action: "identity.sign_in",
    actorUserId: userId,
    target: { type: "session", id: sessionId },
    details: { guest },
  });
}

export async function recordSignOut(db: NodePgDatabase, userId: string, sessionId: string): Promise<void> {
  await recordAudit(db, {
    action: "identity.sign_out",
    actorUserId: userId,
    target: { type: "session", id: sessionId },
  });
}
