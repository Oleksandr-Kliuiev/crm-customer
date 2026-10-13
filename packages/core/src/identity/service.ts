import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { recordAudit } from "../audit/index.ts";
import { type SessionUser, sessionUserFrom } from "./access.ts";
import type { IdentityAuth } from "./auth/create.ts";
import { type Action, assertCan, can } from "./policy.ts";
import { findUserAccess } from "./repository.ts";
import { sessions } from "./schema.ts";

export interface IdentityDeps {
  readonly auth: IdentityAuth;
  readonly db: NodePgDatabase;
}

/**
 * Resolves the request's user: a valid, unexpired session (checked in the database, no cookie cache) plus the user's
 * current `active` and `roles` read now (contracts §4). Null means "not signed in" (HTTP 401 / redirect to sign-in).
 */
export async function authenticate(deps: IdentityDeps, headers: Headers, now = new Date()): Promise<SessionUser | null> {
  const session = await deps.auth.getSession(headers);
  if (session === null || session.expiresAt.getTime() <= now.getTime()) return null;
  const row = await findUserAccess(deps.db, session.userId);
  if (row === null) return null;
  return sessionUserFrom(row, session, now);
}

/** HTTP status for an API request: 401 without a session, 403 when the policy denies, else 200. */
export function accessStatus(user: SessionUser | null, action: Action): 200 | 401 | 403 {
  if (user === null) return 401;
  return can(user, action) ? 200 : 403;
}

/**
 * Admin action: ends every session of the target user immediately (contracts §4) and records
 * `identity.sessions_revoked` in the same transaction. Returns the number of sessions removed.
 */
export async function revokeUserSessions(db: NodePgDatabase, actor: SessionUser, targetUserId: string): Promise<number> {
  assertCan(actor, "admin.sessions.revoke");
  return db.transaction(async (tx) => {
    const deleted = await tx.delete(sessions).where(eq(sessions.userId, targetUserId)).returning({ id: sessions.id });
    await recordAudit(tx, {
      action: "identity.sessions_revoked",
      actorUserId: actor.id,
      target: { type: "user", id: targetUserId },
      details: { sessions: deleted.length },
    });
    return deleted.length;
  });
}

/** Records `identity.access_denied` for a signed-in user the policy refused (pages and route handlers of staff). */
export async function recordAccessDenied(db: NodePgDatabase, user: SessionUser, action: Action): Promise<void> {
  await recordAudit(db, {
    action: "identity.access_denied",
    actorUserId: user.id,
    details: { action, restriction: user.restriction },
  });
}
