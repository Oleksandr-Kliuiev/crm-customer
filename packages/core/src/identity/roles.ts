/**
 * Application roles (S1-foundation access matrix). Values are the Entra app role `value`s and are stored as is in
 * `users.roles`; the database CHECK accepts exactly this list.
 */
export const APP_ROLES = ["Admin", "Advisor", "Viewer", "Jury"] as const;
export type AppRole = (typeof APP_ROLES)[number];

const KNOWN = new Set<string>(APP_ROLES);

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && KNOWN.has(value);
}

/**
 * Maps the `roles` claim (or Graph assignment values) to application roles: unknown values are ignored, duplicates
 * removed, order normalised to APP_ROLES. A missing or malformed claim means "no roles" (fail closed), never an error
 * that could be mistaken for a sign-in outage.
 */
export function rolesFromClaim(claim: unknown): AppRole[] {
  if (!Array.isArray(claim)) return [];
  const present = new Set(claim.filter(isAppRole));
  return APP_ROLES.filter((role) => present.has(role));
}

/** Lowercase role code for the database user context (platform `UserContext`, RLS settings). */
export function roleCode(role: AppRole): string {
  return role.toLowerCase();
}
