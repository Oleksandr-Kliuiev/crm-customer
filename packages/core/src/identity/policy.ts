import { DomainError } from "../platform/index.ts";
import type { AppRole } from "./roles.ts";

/** Actions of the S1 access matrix (S1-foundation §3, S1.2). Pure functions, no I/O (conventions §5). */
export const ACTIONS = [
  "staff.enter",
  "workspace.enter",
  "dashboard.view",
  "admin.users.view",
  "admin.sessions.revoke",
  "admin.audit.view",
  "jury.assignments.view",
  "documents.read",
] as const;
export type Action = (typeof ACTIONS)[number];

const MATRIX: Readonly<Record<Action, readonly AppRole[]>> = {
  /** The app as a whole: the jury area and the no-access page. */
  "staff.enter": ["Admin", "Advisor", "Viewer", "Jury"],
  /** The staff workspace `(staff)`: deny by default for external jury guests at the segment boundary. */
  "workspace.enter": ["Admin", "Advisor", "Viewer"],
  "dashboard.view": ["Admin", "Advisor", "Viewer"],
  "admin.users.view": ["Admin"],
  "admin.sessions.revoke": ["Admin"],
  "admin.audit.view": ["Admin"],
  "jury.assignments.view": ["Jury"],
  /** Downloads through `/api/documents/[id]` (S1.3 step 3): Admin only until the S2 modules widen it per document. */
  "documents.read": ["Admin"],
};

/** Who acts: the effective roles of a session (empty when the user is inactive or roles are stale). */
export interface Principal {
  readonly roles: readonly AppRole[];
}

/** Roles that grant the action, for the "requires role X" text on the no-access page (design-system §6.6). */
export function rolesFor(action: Action): readonly AppRole[] {
  return MATRIX[action];
}

export function can(principal: Principal, action: Action): boolean {
  const allowed = MATRIX[action];
  return principal.roles.some((role) => allowed.includes(role));
}

/** Throws `DomainError("forbidden")`; the code and action are safe to log. */
export function assertCan(principal: Principal, action: Action): void {
  if (!can(principal, action)) throw new DomainError("forbidden", "action not allowed", { details: { action } });
}

/** Where a signed-in user starts: "I dag" for staff roles, "Mine vurderinger" for jury only, else no access. */
export function startPath(principal: Principal): "/" | "/jury" | "/no-access" {
  if (can(principal, "dashboard.view")) return "/";
  if (can(principal, "jury.assignments.view")) return "/jury";
  return "/no-access";
}
