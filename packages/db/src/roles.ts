import type { AppName } from "@crm/core/platform";

/**
 * NOLOGIN group roles (S1-contracts §2). `migrator` owns every schema object; the app groups only receive grants.
 * `migrator` is created by the environment bootstrap (it must exist before the first `SET ROLE migrator`);
 * the app groups are created by the first migration.
 */
export const MIGRATOR_ROLE = "migrator";

export const GROUP_ROLE: Readonly<Record<AppName, string>> = {
  staff: "app_staff",
  public: "app_public",
  worker: "app_worker",
  migrate: MIGRATOR_ROLE,
};

/** Unquoted PostgreSQL identifier we accept for role names (lowercase, no quoting needed). */
const ROLE_NAME = /^[a-z_][a-z0-9_]{0,62}$/;

export function isSafeRoleName(name: string): boolean {
  return ROLE_NAME.test(name);
}
