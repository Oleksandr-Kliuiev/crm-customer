import { timingSafeEqual, X509Certificate } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { certificateThumbprintS256, CLIENT_ASSERTION_TYPE } from "@crm/integrations/entra";
import { type CryptoKey, decodeJwt, decodeProtectedHeader, importX509, jwtVerify } from "jose";

export type MockGrant = "authorization_code" | "client_credentials";

/**
 * A client registration of the mock: a client secret (local sign-in, `client_secret_basic/post`) or a certificate
 * (`private_key_jwt`, as `crm-staff` and `crm-worker` in Entra — D24). A client with a certificate never accepts a
 * secret.
 */
export interface MockClientOptions {
  readonly clientId: string;
  readonly clientSecret?: string;
  readonly certificatePem?: string;
  readonly grants: readonly MockGrant[];
}

export interface MockClient extends MockClientOptions {
  readonly thumbprintS256: string | null;
  readonly certificateNotAfter: Date | null;
  readonly publicKey: CryptoKey | null;
}

/** Entra rejects assertions valid for longer than 10 minutes. */
const MAX_ASSERTION_LIFETIME_SECONDS = 600;

export type ClientAuthResult =
  | { readonly ok: true; readonly client: MockClient }
  | { readonly ok: false; readonly description: string };

function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function basicCredentials(request: IncomingMessage): { id: string; secret: string } | null {
  const header = request.headers.authorization ?? "";
  if (!header.startsWith("Basic ")) return null;
  const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  const separator = decoded.indexOf(":");
  return {
    id: decodeURIComponent(decoded.slice(0, separator)),
    secret: decodeURIComponent(decoded.slice(separator + 1)),
  };
}

export async function createClient(options: MockClientOptions): Promise<MockClient> {
  if (options.certificatePem === undefined) {
    if (options.clientSecret === undefined) throw new Error(`oidc-mock: client ${options.clientId} needs a secret or a certificate`);
    return { ...options, thumbprintS256: null, certificateNotAfter: null, publicKey: null };
  }
  if (options.clientSecret !== undefined) throw new Error(`oidc-mock: client ${options.clientId}: secret or certificate, not both`);
  return {
    ...options,
    thumbprintS256: certificateThumbprintS256(options.certificatePem),
    certificateNotAfter: new X509Certificate(options.certificatePem).validToDate,
    publicKey: await importX509(options.certificatePem, "PS256"),
  };
}

/**
 * Client authentication at the token endpoint: `client_secret_basic`/`client_secret_post` for secret clients,
 * `private_key_jwt` for certificate clients — signature (PS256) with the registered certificate, `x5t#S256`,
 * `iss` = `sub` = client id, `aud` = token endpoint, validity (at most 10 minutes) and single use of `jti`.
 */
export class ClientRegistry {
  readonly #clients = new Map<string, MockClient>();
  readonly #usedJti = new Map<string, number>();

  constructor(clients: readonly MockClient[]) {
    for (const client of clients) this.#clients.set(client.clientId, client);
  }

  get(clientId: string): MockClient | undefined {
    return this.#clients.get(clientId);
  }

  all(): readonly MockClient[] {
    return [...this.#clients.values()];
  }

  async authenticate(request: IncomingMessage, form: URLSearchParams, tokenEndpoint: string): Promise<ClientAuthResult> {
    const assertion = form.get("client_assertion");
    const basic = basicCredentials(request);
    const secret = basic?.secret ?? form.get("client_secret");
    if (assertion !== null) {
      if (secret !== null) return { ok: false, description: "client_assertion cannot be combined with a client secret" };
      return this.#verifyAssertion(assertion, form, tokenEndpoint);
    }
    const client = this.#clients.get(basic?.id ?? form.get("client_id") ?? "");
    if (client === undefined || secret === null) return { ok: false, description: "client authentication failed" };
    if (client.clientSecret === undefined) {
      return { ok: false, description: "client secret is not accepted for a client with a certificate" };
    }
    return sameSecret(secret, client.clientSecret) ? { ok: true, client } : { ok: false, description: "client authentication failed" };
  }

  async #verifyAssertion(assertion: string, form: URLSearchParams, tokenEndpoint: string): Promise<ClientAuthResult> {
    if (form.get("client_assertion_type") !== CLIENT_ASSERTION_TYPE) {
      return { ok: false, description: "unsupported client_assertion_type" };
    }
    let header: ReturnType<typeof decodeProtectedHeader>;
    let issuer: unknown;
    try {
      header = decodeProtectedHeader(assertion);
      issuer = decodeJwt(assertion).iss;
    } catch {
      return { ok: false, description: "malformed client assertion" };
    }
    const formClientId = form.get("client_id");
    const client = typeof issuer === "string" ? this.#clients.get(issuer) : undefined;
    if (client === undefined || client.publicKey === null || (formClientId !== null && formClientId !== client.clientId)) {
      return { ok: false, description: "unknown client or client without a certificate" };
    }
    if (header.alg !== "PS256") return { ok: false, description: "client assertion must be signed with PS256" };
    if (header["x5t#S256"] !== client.thumbprintS256) {
      return { ok: false, description: "x5t#S256 does not match a registered certificate" };
    }
    let payload: Awaited<ReturnType<typeof jwtVerify>>["payload"];
    try {
      ({ payload } = await jwtVerify(assertion, client.publicKey, {
        algorithms: ["PS256"],
        issuer: client.clientId,
        subject: client.clientId,
        audience: tokenEndpoint,
        requiredClaims: ["jti", "exp", "nbf"],
      }));
    } catch (error) {
      const { code, claim } = error as { code?: unknown; claim?: unknown };
      const detail = `${typeof code === "string" ? code : "invalid"}${typeof claim === "string" ? ` ${claim}` : ""}`;
      return { ok: false, description: `client assertion rejected (${detail})` };
    }
    const exp = payload.exp ?? 0;
    const start = payload.nbf ?? payload.iat ?? 0;
    if (exp - start > MAX_ASSERTION_LIFETIME_SECONDS) {
      return { ok: false, description: "client assertion is valid for more than 10 minutes" };
    }
    const now = Math.floor(Date.now() / 1000);
    for (const [jti, expiry] of this.#usedJti) if (expiry < now) this.#usedJti.delete(jti);
    const key = `${client.clientId}:${String(payload.jti)}`;
    if (this.#usedJti.has(key)) return { ok: false, description: "client assertion jti was already used" };
    this.#usedJti.set(key, exp);
    return { ok: true, client };
  }
}
