import { z } from "zod";
import { type AppRole, rolesFromClaim } from "./roles.ts";

/** Identity of a signed-in Entra user as the CRM stores it; built only from a verified ID token. */
export interface EntraIdentity {
  /** `oid`: object id in the tenant, stable across applications. With `tid` the user's identity key. */
  readonly oid: string;
  readonly tenantId: string;
  /** `email`, or `preferred_username` when the tenant sends no email claim. Lowercase. */
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly AppRole[];
  readonly isGuest: boolean;
}

export const CLAIMS_ERROR_CODES = ["tenant_mismatch", "invalid_claims", "missing_email"] as const;
export type ClaimsErrorCode = (typeof CLAIMS_ERROR_CODES)[number];

/** Why claims were rejected. Carries a code only: claim values may be personal data. */
export class ClaimsError extends Error {
  override readonly name = "ClaimsError";
  readonly code: ClaimsErrorCode;

  constructor(code: ClaimsErrorCode) {
    super(`id token claims rejected: ${code}`);
    this.code = code;
  }
}

const nonEmpty = z.string().trim().min(1).max(320);

const claimsSchema = z.object({
  oid: z.guid(),
  tid: z.guid(),
  name: nonEmpty.optional().catch(undefined),
  email: nonEmpty.optional().catch(undefined),
  preferred_username: nonEmpty.optional().catch(undefined),
  roles: z.unknown().optional(),
  /** Optional claim: 0 member, 1 guest. */
  acct: z.union([z.literal(0), z.literal(1), z.literal("0"), z.literal("1")]).optional().catch(undefined),
  /** Identity provider of a user from outside the tenant (guests), when `acct` is not configured. */
  idp: nonEmpty.optional().catch(undefined),
});

function guestOf(acct: 0 | 1 | "0" | "1" | undefined, idp: string | undefined, tenantId: string): boolean {
  if (acct !== undefined) return acct === 1 || acct === "1";
  // Fallback without the `acct` optional claim: Entra sets `idp` only for users authenticated outside the tenant.
  return idp !== undefined && idp !== `https://sts.windows.net/${tenantId}/`;
}

/**
 * Maps verified ID token claims to the CRM identity. Identity is `oid` + `tid` (never `sub`, which is pairwise per
 * app, nor e-mail, which can change); the tenant must be the configured one.
 */
export function identityFromClaims(claims: Readonly<Record<string, unknown>>, expectedTenantId: string): EntraIdentity {
  const parsed = claimsSchema.safeParse(claims);
  if (!parsed.success) throw new ClaimsError("invalid_claims");
  const data = parsed.data;
  if (data.tid.toLowerCase() !== expectedTenantId.toLowerCase()) throw new ClaimsError("tenant_mismatch");
  const email = (data.email ?? data.preferred_username)?.toLowerCase();
  if (email === undefined) throw new ClaimsError("missing_email");
  return {
    oid: data.oid.toLowerCase(),
    tenantId: data.tid.toLowerCase(),
    email,
    displayName: data.name ?? email,
    roles: rolesFromClaim(data.roles),
    isGuest: guestOf(data.acct, data.idp, data.tid.toLowerCase()),
  };
}
