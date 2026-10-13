import { createRemoteJWKSet, jwtVerify } from "jose";
import { type EntraIdentity, identityFromClaims } from "../claims.ts";

export interface IdTokenVerifierOptions {
  /** Without the tenant segment, e.g. https://login.microsoftonline.com. */
  readonly authority: string;
  readonly tenantId: string;
  readonly clientId: string;
}

/**
 * Verifies an Entra ID v2.0 ID token before anything is read from it: RS256 signature against the tenant's JWKS,
 * issuer of the configured tenant, audience = this app, expiry with one minute of clock skew. Better Auth's Microsoft
 * provider only decodes the token from the back-channel token response; this check adds signature and issuer
 * validation (S1-contracts §5) and pins the tenant (`tid`).
 */
export function createIdTokenVerifier(options: IdTokenVerifierOptions): (idToken: string) => Promise<EntraIdentity> {
  const base = `${options.authority}/${options.tenantId}`;
  const jwks = createRemoteJWKSet(new URL(`${base}/discovery/v2.0/keys`), { timeoutDuration: 5_000 });
  const issuer = `${base}/v2.0`;
  return async (idToken) => {
    const { payload } = await jwtVerify(idToken, jwks, {
      issuer,
      audience: options.clientId,
      algorithms: ["RS256"],
      clockTolerance: 60,
      requiredClaims: ["exp", "iat", "oid", "tid"],
    });
    return identityFromClaims(payload, options.tenantId);
  };
}
