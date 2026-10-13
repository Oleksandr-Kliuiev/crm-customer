import { isUuid } from "./ids.ts";

/**
 * The acting user as seen by database row-level security (S1-contracts §7). Defined in platform so that
 * withUserContext does not depend on the identity module; identity builds it from the session.
 */
export interface UserContext {
  readonly id: string;
  /** Application role codes, e.g. `admin`, `advisor`. */
  readonly roles: readonly string[];
  readonly isGuest: boolean;
}

/** PostgreSQL custom settings read by RLS policies via `current_setting('<name>', true)`. */
export const USER_CONTEXT_SETTINGS = {
  userId: "app.user_id",
  /** Comma-separated role codes; use `string_to_array(current_setting('app.user_roles', true), ',')`. */
  roles: "app.user_roles",
  /** `true` or `false`. */
  isGuest: "app.user_is_guest",
} as const;

/** Minimal query port satisfied by a pg client inside a transaction; packages/db adapts Drizzle to it. */
export interface TransactionQuery {
  query(text: string, values: readonly unknown[]): Promise<unknown>;
}

const ROLE_CODE = /^[a-z][a-z0-9_]{0,62}$/;

const SET_CONTEXT_SQL =
  `select set_config('${USER_CONTEXT_SETTINGS.userId}', $1, true),` +
  ` set_config('${USER_CONTEXT_SETTINGS.roles}', $2, true),` +
  ` set_config('${USER_CONTEXT_SETTINGS.isGuest}', $3, true)`;

export function assertValidUserContext(ctx: UserContext): void {
  if (!isUuid(ctx.id)) throw new TypeError("UserContext.id must be a UUID");
  for (const role of ctx.roles) {
    if (!ROLE_CODE.test(role)) throw new TypeError("UserContext.roles must be lowercase role codes");
  }
}

/**
 * Binds the user to the current transaction. `set_config(..., true)` is transaction-local, so the context
 * disappears at COMMIT/ROLLBACK and never leaks to the next borrower of a pooled connection. Called outside
 * a transaction it lasts only for this single statement, so RLS sees no user and denies access (fail closed).
 */
export async function withUserContext(tx: TransactionQuery, ctx: UserContext): Promise<void> {
  assertValidUserContext(ctx);
  const roles = [...new Set(ctx.roles)].sort().join(",");
  await tx.query(SET_CONTEXT_SQL, [ctx.id, roles, ctx.isGuest ? "true" : "false"]);
}
