"use server";

import { revokeUserSessions } from "@crm/core/identity";
import { revalidatePath } from "next/cache";
import { getDatabase } from "../../../../server/db.ts";
import { requireUserFor } from "../../../../server/session.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ends every session of a user (contracts §4) and audits `identity.sessions_revoked` in the same transaction.
 * Class C in design-system §6.1 (cannot be undone): the UI asks for confirmation first. Throws on failure so the
 * caller shows the error (§6.3).
 */
export async function revokeSessionsAction(targetUserId: string): Promise<{ readonly count: number }> {
  const actor = await requireUserFor("admin.sessions.revoke");
  if (!UUID.test(targetUserId)) throw new Error("revokeSessionsAction: invalid user id");
  const count = await revokeUserSessions(getDatabase().db, actor, targetUserId);
  revalidatePath("/admin/users");
  return { count };
}
