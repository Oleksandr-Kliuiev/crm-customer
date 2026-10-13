import type { AppRoleAssignmentSnapshot, GraphDirectoryPort } from "@crm/integrations/graph";
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { recordAudit } from "../audit/index.ts";
import { recordRolesChange } from "./auth/audit-events.ts";
import { isAppRole, rolesFromClaim } from "./roles.ts";

export interface RolesSyncResult {
  readonly users: number;
  readonly rolesChanged: number;
  readonly deactivated: number;
  readonly sessionsRevoked: number;
  /** Group assignments are not expanded in S1 (no GroupMember.Read.All); users must be assigned directly. */
  readonly ignoredGroupAssignments: number;
  readonly unknownRoleValues: number;
}

interface Planned {
  readonly roles: string[];
  readonly assigned: boolean;
}

/** Direct user assignments per object id; unknown role values are counted and ignored. */
export function planAssignments(snapshot: AppRoleAssignmentSnapshot): {
  readonly byOid: ReadonlyMap<string, Planned>;
  readonly ignoredGroupAssignments: number;
  readonly unknownRoleValues: number;
} {
  const values = new Map<string, string[]>();
  let ignoredGroupAssignments = 0;
  let unknownRoleValues = 0;
  for (const assignment of snapshot.assignments) {
    if (assignment.principalType !== "User") {
      if (assignment.principalType === "Group") ignoredGroupAssignments += 1;
      continue;
    }
    const oid = assignment.principalId.toLowerCase();
    const list = values.get(oid) ?? [];
    if (assignment.appRoleValue !== null) {
      if (isAppRole(assignment.appRoleValue)) list.push(assignment.appRoleValue);
      else unknownRoleValues += 1;
    }
    values.set(oid, list);
  }
  const byOid = new Map<string, Planned>();
  for (const [oid, list] of values) byOid.set(oid, { roles: rolesFromClaim(list), assigned: true });
  return { byOid, ignoredGroupAssignments, unknownRoleValues };
}

interface UserRow extends Record<string, unknown> {
  id: string;
  entra_oid: string;
  roles: string[];
  active: boolean;
}

/**
 * `roles.sync` (contracts §4, backlog item 10): makes `users.roles` and `users.active` match the app role
 * assignments in Entra and stamps `roles_synced_at`. A user without any assignment becomes inactive (stamping
 * `deactivated_at`) and loses all sessions; a user who lost a role keeps the session but is denied on the next
 * request (403). Every change is audited in the same transaction (actor = system).
 *
 * On a Graph failure nothing is written: the error propagates (the job retries) and `roles_synced_at` ages until
 * the roles stop counting (access.ts ROLES_MAX_AGE_MS). A partial assignment list is never applied.
 */
export async function syncRoles(db: NodePgDatabase, graph: GraphDirectoryPort, now = new Date()): Promise<RolesSyncResult> {
  const snapshot = await graph.listAppRoleAssignments();
  const plan = planAssignments(snapshot);
  return db.transaction(async (tx) => {
    const current = await tx.execute<UserRow>(
      sql`select id, entra_oid, roles, active from users where tenant_id = ${snapshot.tenantId}`,
    );
    const updates = current.rows.map((row) => {
      const planned = plan.byOid.get(row.entra_oid.toLowerCase());
      return { id: row.id, roles: planned?.roles ?? [], active: planned?.assigned ?? false, before: row };
    });
    const rolesChanged = updates.filter((u) => u.roles.join(",") !== rolesFromClaim(u.before.roles).join(",")).length;
    const deactivatedIds = updates.filter((u) => u.before.active && !u.active).map((u) => u.id);
    if (updates.length > 0) {
      const payload = JSON.stringify(updates.map(({ id, roles, active }) => ({ id, roles, active })));
      await tx.execute(sql`
        update users as u
        set roles = v.roles, active = v.active, roles_synced_at = ${now},
          deactivated_at = case when v.active then null when u.active then ${now} else u.deactivated_at end
        from jsonb_to_recordset(${payload}::jsonb) as v(id uuid, roles text[], active boolean)
        where u.id = v.id`);
    }
    const revokedPerUser = new Map<string, number>();
    const inactiveIds = updates.filter((u) => !u.active).map((u) => u.id);
    if (inactiveIds.length > 0) {
      const deleted = await tx.execute<{ user_id: string }>(
        sql`delete from sessions where user_id = any(${`{${inactiveIds.join(",")}}`}::uuid[]) returning user_id`,
      );
      for (const row of deleted.rows) revokedPerUser.set(row.user_id, (revokedPerUser.get(row.user_id) ?? 0) + 1);
    }
    for (const update of updates) {
      await recordRolesChange(tx, update.id, update.before.roles, update.roles, "roles_sync");
      if (update.before.active === update.active) continue;
      await recordAudit(tx, {
        action: update.active ? "identity.user_reactivated" : "identity.user_deactivated",
        actorUserId: null,
        target: { type: "user", id: update.id },
        ...(update.active ? {} : { details: { sessionsRevoked: revokedPerUser.get(update.id) ?? 0 } }),
      });
    }
    const sessionsRevoked = [...revokedPerUser.values()].reduce((sum, n) => sum + n, 0);
    return {
      users: updates.length,
      rolesChanged,
      deactivated: deactivatedIds.length,
      sessionsRevoked,
      ignoredGroupAssignments: plan.ignoredGroupAssignments,
      unknownRoleValues: plan.unknownRoleValues,
    };
  });
}
