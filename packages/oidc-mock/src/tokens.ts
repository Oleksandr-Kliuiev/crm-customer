import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { DevPersona } from "@crm/integrations/graph/dev-directory";
import { type CryptoKey, exportJWK, generateKeyPair, type JWK, SignJWT } from "jose";

/** Claims a test can override per persona to imitate tenant changes, broken tokens or role edits in Entra. */
export type ClaimOverrides = Readonly<Record<string, unknown>>;

export interface SigningKey {
  readonly kid: string;
  readonly privateKey: CryptoKey;
  readonly publicKey: CryptoKey;
  readonly publicJwk: JWK;
}

export async function createSigningKey(): Promise<SigningKey> {
  const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
  const kid = randomBytes(8).toString("hex");
  const publicJwk = { ...(await exportJWK(publicKey)), kid, alg: "RS256", use: "sig" };
  return { kid, privateKey, publicKey, publicJwk };
}

/** Audience of app-only Graph tokens (`https://graph.microsoft.com/.default`). */
export const GRAPH_AUDIENCE = "https://graph.microsoft.com";
export const GRAPH_APP_ROLE = "Application.Read.All";

export interface AppTokenInput {
  readonly issuer: string;
  readonly tenantId: string;
  readonly clientId: string;
  readonly lifetimeSeconds: number;
}

/** App-only access token for Graph, shaped like Entra's v1 tokens for Graph (`appid`, `roles`, `tid`). */
export function signAppToken(key: SigningKey, input: AppTokenInput): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    aud: GRAPH_AUDIENCE,
    iss: input.issuer,
    tid: input.tenantId,
    appid: input.clientId,
    azp: input.clientId,
    idtyp: "app",
    roles: [GRAPH_APP_ROLE],
    iat: now,
    nbf: now,
    exp: now + input.lifetimeSeconds,
    uti: randomUUID().replaceAll("-", ""),
  })
    .setProtectedHeader({ alg: "RS256", kid: key.kid, typ: "JWT" })
    .sign(key.privateKey);
}

/** Pairwise `sub` as Entra issues it: stable per user and application, different from `oid`. */
function pairwiseSubject(persona: DevPersona, clientId: string): string {
  return createHash("sha256").update(`${clientId}:${persona.oid}`).digest("base64url").slice(0, 43);
}

export interface IdTokenInput {
  readonly persona: DevPersona;
  readonly issuer: string;
  readonly tenantId: string;
  readonly clientId: string;
  readonly nonce: string | null;
  readonly overrides: ClaimOverrides;
}

/**
 * An Entra ID v2.0 ID token: `oid`, `tid`, `preferred_username`, optional `email`, `roles` only when assigned,
 * optional claim `acct` (0 member, 1 guest), `ver` 2.0. Overrides win, and an override of `undefined` removes a claim.
 */
export async function signIdToken(key: SigningKey, input: IdTokenInput): Promise<string> {
  const { persona } = input;
  const now = Math.floor(Date.now() / 1000);
  const claims: Record<string, unknown> = {
    iss: input.issuer,
    aud: input.clientId,
    sub: pairwiseSubject(persona, input.clientId),
    oid: persona.oid,
    tid: input.tenantId,
    name: persona.name,
    preferred_username: persona.username,
    acct: persona.guest ? 1 : 0,
    ver: "2.0",
    iat: now,
    nbf: now,
    exp: now + 3600,
    uti: randomUUID().replaceAll("-", ""),
  };
  if (persona.email !== null) claims["email"] = persona.email;
  if (persona.roles.length > 0) claims["roles"] = [...persona.roles];
  if (input.nonce !== null) claims["nonce"] = input.nonce;
  for (const [name, value] of Object.entries(input.overrides)) {
    if (value === undefined) Reflect.deleteProperty(claims, name);
    else claims[name] = value;
  }
  return new SignJWT(claims).setProtectedHeader({ alg: "RS256", kid: key.kid, typ: "JWT" }).sign(key.privateKey);
}

/** PKCE S256 (RFC 7636 §4.6). */
export function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}
