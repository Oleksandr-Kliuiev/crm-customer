import { sql } from "drizzle-orm";
import type { PiiModuleRegistry, SqlExecutor } from "../platform/index.ts";

/**
 * PII registry of identity (S1-contracts §1.1): staff and jury guests. `users` rows are never deleted (audit_log
 * references them): erasure overwrites e-mail and name through `privacy.anonymize_user` (SECURITY DEFINER, owner
 * migrator, EXECUTE for app_worker only), which also deletes the user's sessions and writes erasure_log + audit_log.
 * That function only anonymizes departed staff: inactive, and deactivated longer ago than `staff.departed.keep_for`.
 */
interface UserExportRow extends Record<string, unknown> {
  id: string;
}

async function exportSubject(db: SqlExecutor, subjectId: string): Promise<Readonly<Record<string, unknown>>> {
  const user = await db.execute<UserExportRow>(sql`
    select id, email, display_name, roles, is_guest, active, locale, created_at, last_login_at, deactivated_at
    from users where id = ${subjectId}`);
  if (user.rows.length === 0) return {};
  const sessions = await db.execute(sql`
    select id, created_at, expires_at, ip_hash, user_agent_hash from sessions where user_id = ${subjectId}
    order by created_at`);
  return { users: user.rows, sessions: sessions.rows };
}

export const identityPii: PiiModuleRegistry = {
  module: "identity",
  subjectType: "user",
  tables: {
    users: { email: "anonymize", display_name: "anonymize" },
    sessions: { ip_hash: "delete", user_agent_hash: "delete" },
  },
  exportSubject,
  async eraseSubject(tx, subjectId, { correlationId }) {
    const result = await tx.execute<{ anonymized: boolean }>(
      sql`select privacy.anonymize_user(${subjectId}::uuid, ${correlationId}) as anonymized`,
    );
    const erased = result.rows[0]?.anonymized === true;
    return { module: "identity", erased, rows: { users: erased ? 1 : 0 } };
  },
};

/** E-mail written by `privacy.anonymize_user`; unique per user, `.invalid` is a reserved TLD. */
export function anonymizedEmail(userId: string): string {
  return `anonymized-${userId}@anonymized.invalid`;
}

/** Not yet anonymized users deactivated by roles.sync at or before `before` (candidates for `staff.departed`). */
export async function listDeactivatedUserIds(db: SqlExecutor, before: Date): Promise<string[]> {
  const result = await db.execute<{ id: string }>(sql`
    select id from users
    where not active and deactivated_at <= ${before.toISOString()}::timestamptz
      and email <> 'anonymized-' || id::text || '@anonymized.invalid'
    order by id`);
  return result.rows.map((row) => row.id);
}
