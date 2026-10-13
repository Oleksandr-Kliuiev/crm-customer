import type { UserContext } from "../platform/index.ts";
import type { Principal } from "./policy.ts";
import { type AppRole, roleCode, rolesFromClaim } from "./roles.ts";

/**
 * Roles older than this are not trusted (backlog item 10). Sign-in and every successful `roles.sync` (each 15 min)
 * refresh `roles_synced_at`; after four missed sync cycles — Graph down, worker stopped — the session keeps working
 * but grants nothing until the user signs in again (fail closed).
 */
export const ROLES_MAX_AGE_MS = 60 * 60 * 1000;

/** Why a signed-in user has no effective roles; shown on the no-access page. */
export type AccessRestriction = "inactive" | "roles_stale" | "no_roles";

export interface UserAccessRow {
  readonly id: string;
  readonly displayName: string;
  readonly email: string;
  readonly roles: readonly string[];
  readonly isGuest: boolean;
  readonly active: boolean;
  readonly locale: string | null;
  readonly rolesSyncedAt: Date;
}

/** The authenticated user of one request; `roles` are the effective roles every policy check uses. */
export interface SessionUser extends Principal {
  readonly id: string;
  readonly sessionId: string;
  readonly sessionExpiresAt: Date;
  readonly displayName: string;
  readonly email: string;
  readonly isGuest: boolean;
  readonly locale: "nb" | "en" | null;
  /** Roles stored for the user, shown in the UI even when they are not effective. */
  readonly assignedRoles: readonly AppRole[];
  readonly restriction: AccessRestriction | null;
}

export interface SessionInfo {
  readonly sessionId: string;
  readonly expiresAt: Date;
}

function restrictionOf(row: UserAccessRow, assigned: readonly AppRole[], now: Date): AccessRestriction | null {
  if (!row.active) return "inactive";
  if (now.getTime() - row.rolesSyncedAt.getTime() > ROLES_MAX_AGE_MS) return "roles_stale";
  if (assigned.length === 0) return "no_roles";
  return null;
}

/** Combines the database row (read on every request, contracts §4) with the session into effective access. */
export function sessionUserFrom(row: UserAccessRow, session: SessionInfo, now: Date): SessionUser {
  const assignedRoles = rolesFromClaim(row.roles);
  const restriction = restrictionOf(row, assignedRoles, now);
  return {
    id: row.id,
    sessionId: session.sessionId,
    sessionExpiresAt: session.expiresAt,
    displayName: row.displayName,
    email: row.email,
    isGuest: row.isGuest,
    locale: row.locale === "nb" || row.locale === "en" ? row.locale : null,
    assignedRoles,
    roles: restriction === null ? assignedRoles : [],
    restriction,
  };
}

/** Database user context for row-level security (platform `withUserContext`). */
export function toUserContext(user: SessionUser): UserContext {
  return { id: user.id, roles: user.roles.map(roleCode), isGuest: user.isGuest };
}
