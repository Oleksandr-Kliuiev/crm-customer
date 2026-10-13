import { randomUUID } from "node:crypto";
import { importPKCS8, SignJWT } from "jose";
import type { ClientCertificate } from "./certificate.ts";

/** RFC 7523 client assertion type (form field `client_assertion_type`). */
export const CLIENT_ASSERTION_TYPE = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer";

/** Entra accepts assertions valid for at most 10 minutes; a short lifetime limits replay of a leaked one. */
export const ASSERTION_LIFETIME_SECONDS = 5 * 60;

export interface ClientAssertionRequest {
  readonly clientId: string;
  /** Exact token endpoint URL; it is the assertion's `aud`. */
  readonly tokenEndpoint: string;
}

export type ClientAssertionSigner = (request: ClientAssertionRequest) => Promise<string>;

/**
 * Signs `private_key_jwt` client assertions for Entra ID (D24, architecture §6.4): PS256, header `x5t#S256`
 * (Better Auth's own signer sets only `kid`, which Entra does not use to find the certificate — feasibility §3.1),
 * `iss` = `sub` = client id, `aud` = token endpoint, a fresh `jti`, `nbf` = `iat` = now, `exp` = now + 5 min.
 */
export function createClientAssertionSigner(
  certificate: ClientCertificate,
  options: { readonly now?: () => number } = {},
): ClientAssertionSigner {
  const now = options.now ?? Date.now;
  const key = importPKCS8(certificate.privateKeyPem, "PS256");
  // Marks the promise as handled; a rejection still surfaces on the first `await key` below.
  key.catch(() => undefined);
  return async ({ clientId, tokenEndpoint }) => {
    const issuedAt = Math.floor(now() / 1000);
    return new SignJWT({ jti: randomUUID() })
      .setProtectedHeader({ alg: "PS256", typ: "JWT", "x5t#S256": certificate.thumbprintS256 })
      .setIssuer(clientId)
      .setSubject(clientId)
      .setAudience(tokenEndpoint)
      .setIssuedAt(issuedAt)
      .setNotBefore(issuedAt)
      .setExpirationTime(issuedAt + ASSERTION_LIFETIME_SECONDS)
      .sign(await key);
  };
}
