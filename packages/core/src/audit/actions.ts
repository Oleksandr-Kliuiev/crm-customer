/**
 * Audit event codes (S1-contracts §1.2: `audit_log.action` is a code from this list). Codes written by database
 * functions (`audit.purge_before`, `privacy.anonymize_user`) are listed too; integration tests check every stored
 * action against this list. New events are added here first.
 */
export const AUDIT_ACTIONS = [
  /** A user signed in (details: sessionId, guest). */
  "identity.sign_in",
  /** A user signed out (details: sessionId). */
  "identity.sign_out",
  /** A signed-in user was refused an action (details: action, restriction). */
  "identity.access_denied",
  /** Application roles of a user changed (details: before, after, source = sign_in | roles_sync). */
  "identity.roles_changed",
  /** roles.sync deactivated a user without any app assignment (details: sessionsRevoked). */
  "identity.user_deactivated",
  /** roles.sync reactivated a user who has an app assignment again. */
  "identity.user_reactivated",
  /** An admin ended every session of a user (details: sessions). */
  "identity.sessions_revoked",
  /** `audit.purge_before` removed entries older than the cutoff (details: cutoff, deleted). */
  "audit.purged",
  /** `privacy.anonymize_user` anonymized a departed staff member (details: category). */
  "privacy.user_anonymized",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Kinds of `audit_log.target_id`. */
export const AUDIT_TARGET_TYPES = ["user", "session"] as const;
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

const ACTION_SET = new Set<string>(AUDIT_ACTIONS);

export function isAuditAction(value: unknown): value is AuditAction {
  return typeof value === "string" && ACTION_SET.has(value);
}
