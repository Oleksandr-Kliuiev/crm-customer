import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { DEV_CLIENT_ID, DEV_PERSONAS, DEV_TENANT_ID, type DevPersona } from "@crm/integrations/graph/dev-directory";
import { renderPicker } from "./page.ts";
import { type ClaimOverrides, createSigningKey, pkceChallenge, signIdToken, type SigningKey } from "./tokens.ts";

export interface MockOidcOptions {
  /** 0 picks a free port. */
  readonly port?: number;
  /** Host name used in the issuer; `localhost` matches the browser-facing URLs of the apps. */
  readonly host?: string;
  readonly tenantId?: string;
  readonly clientId?: string;
  readonly clientSecret: string;
  /** Exact redirect URIs the mock accepts (Entra matches registered redirect URIs exactly). */
  readonly redirectUris: readonly string[];
  readonly personas?: readonly DevPersona[];
}

export interface MockOidc {
  /** Value for ENTRA_AUTHORITY (no tenant segment). */
  readonly authority: string;
  /** `${authority}/${tenantId}/v2.0`, the `iss` of issued tokens. */
  readonly issuer: string;
  readonly tenantId: string;
  readonly clientId: string;
  /** Overrides claims of every token issued for the persona from now on (`undefined` removes a claim). */
  setClaims(personaKey: string, overrides: ClaimOverrides): void;
  addPersona(persona: DevPersona): void;
  /** Registers another exact redirect URI (an app started on a port chosen after the mock). */
  allowRedirectUri(uri: string): void;
  stop(): Promise<void>;
}

interface PendingCode {
  readonly persona: DevPersona;
  readonly redirectUri: string;
  readonly codeChallenge: string;
  readonly nonce: string | null;
  readonly expiresAt: number;
}

const CODE_TTL_MS = 60_000;

/** Marker returned by every responder, so handlers can `return send(...)` without returning void expressions. */
type Sent = true;

function send(response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): Sent {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  const type = typeof body === "string" ? "text/html; charset=utf-8" : "application/json";
  response.writeHead(status, { "content-type": type, "cache-control": "no-store", ...headers });
  response.end(text);
  return true;
}

function oauthError(response: ServerResponse, status: number, error: string, description: string): Sent {
  return send(response, status, { error, error_description: description });
}

async function readForm(request: IncomingMessage): Promise<URLSearchParams> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
}

function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Client credentials from HTTP Basic or the form body (client_secret_basic / client_secret_post). */
function clientCredentials(request: IncomingMessage, form: URLSearchParams): { id: string; secret: string } {
  const header = request.headers.authorization ?? "";
  if (header.startsWith("Basic ")) {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const separator = decoded.indexOf(":");
    return {
      id: decodeURIComponent(decoded.slice(0, separator)),
      secret: decodeURIComponent(decoded.slice(separator + 1)),
    };
  }
  return { id: form.get("client_id") ?? "", secret: form.get("client_secret") ?? "" };
}

/**
 * Starts a minimal OpenID Connect provider with Entra ID's URL layout
 * (`/{tenant}/oauth2/v2.0/authorize|token|logout`, `/{tenant}/discovery/v2.0/keys`), so Better Auth's Microsoft
 * provider talks to it unchanged when `ENTRA_AUTHORITY` points here. Authorization code flow with PKCE S256 only.
 */
export async function startMockOidc(options: MockOidcOptions): Promise<MockOidc> {
  const tenantId = options.tenantId ?? DEV_TENANT_ID;
  const clientId = options.clientId ?? DEV_CLIENT_ID;
  const personas = new Map((options.personas ?? DEV_PERSONAS).map((persona) => [persona.key, persona]));
  const overrides = new Map<string, ClaimOverrides>();
  const redirectUris = new Set(options.redirectUris);
  const codes = new Map<string, PendingCode>();
  const key: SigningKey = await createSigningKey();
  const host = options.host ?? "localhost";
  let authority = "";
  let issuer = "";
  const prefix = `/${tenantId}`;

  function authorize(url: URL, response: ServerResponse): Sent {
    const query = url.searchParams;
    const redirectUri = query.get("redirect_uri") ?? "";
    if (query.get("client_id") !== clientId) return oauthError(response, 400, "unauthorized_client", "unknown client");
    if (!redirectUris.has(redirectUri)) {
      return oauthError(response, 400, "invalid_request", "redirect_uri is not registered");
    }
    if (query.get("response_type") !== "code") {
      return oauthError(response, 400, "unsupported_response_type", "only code");
    }
    const scopes = (query.get("scope") ?? "").split(" ");
    const challenge = query.get("code_challenge") ?? "";
    if (!scopes.includes("openid") || query.get("code_challenge_method") !== "S256" || challenge === "") {
      return oauthError(response, 400, "invalid_request", "openid scope and PKCE S256 are required");
    }
    const personaKey = query.get("mock_persona");
    if (personaKey === null) return send(response, 200, renderPicker([...personas.values()], url));
    const persona = personas.get(personaKey);
    if (persona === undefined) return oauthError(response, 400, "invalid_request", "unknown mock_persona");
    const code = randomBytes(24).toString("base64url");
    codes.set(code, {
      persona,
      redirectUri,
      codeChallenge: challenge,
      nonce: query.get("nonce"),
      expiresAt: Date.now() + CODE_TTL_MS,
    });
    const target = new URL(redirectUri);
    target.searchParams.set("code", code);
    const state = query.get("state");
    if (state !== null) target.searchParams.set("state", state);
    return send(response, 302, "", { location: target.toString() });
  }

  async function token(request: IncomingMessage, response: ServerResponse): Promise<Sent> {
    const form = await readForm(request);
    const client = clientCredentials(request, form);
    if (client.id !== clientId || !sameSecret(client.secret, options.clientSecret)) {
      return oauthError(response, 401, "invalid_client", "client authentication failed");
    }
    if (form.get("grant_type") !== "authorization_code") {
      return oauthError(response, 400, "unsupported_grant_type", "only authorization_code");
    }
    const code = form.get("code") ?? "";
    const pending = codes.get(code);
    codes.delete(code);
    if (pending === undefined || pending.expiresAt < Date.now()) {
      return oauthError(response, 400, "invalid_grant", "unknown or expired code");
    }
    if (form.get("redirect_uri") !== pending.redirectUri) {
      return oauthError(response, 400, "invalid_grant", "redirect_uri mismatch");
    }
    if (pkceChallenge(form.get("code_verifier") ?? "") !== pending.codeChallenge) {
      return oauthError(response, 400, "invalid_grant", "PKCE verification failed");
    }
    const idToken = await signIdToken(key, {
      persona: pending.persona,
      issuer,
      tenantId,
      clientId,
      nonce: pending.nonce,
      overrides: overrides.get(pending.persona.key) ?? {},
    });
    return send(response, 200, {
      token_type: "Bearer",
      scope: "openid profile email",
      expires_in: 3600,
      // Opaque: the CRM never stores or uses provider access tokens (S1-contracts §1.1).
      access_token: randomBytes(32).toString("base64url"),
      id_token: idToken,
    });
  }

  function discovery(response: ServerResponse): Sent {
    return send(response, 200, {
      issuer,
      authorization_endpoint: `${authority}${prefix}/oauth2/v2.0/authorize`,
      token_endpoint: `${authority}${prefix}/oauth2/v2.0/token`,
      end_session_endpoint: `${authority}${prefix}/oauth2/v2.0/logout`,
      jwks_uri: `${authority}${prefix}/discovery/v2.0/keys`,
      response_types_supported: ["code"],
      subject_types_supported: ["pairwise"],
      id_token_signing_alg_values_supported: ["RS256"],
      scopes_supported: ["openid", "profile", "email"],
      code_challenge_methods_supported: ["S256"],
    });
  }

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", authority === "" ? "http://localhost" : authority);
    const path = url.pathname;
    const route = `${request.method ?? "GET"} ${path.startsWith(prefix) ? path.slice(prefix.length) : path}`;
    const handle = async (): Promise<Sent> => {
      if (!path.startsWith(`${prefix}/`)) return oauthError(response, 404, "invalid_tenant", "unknown tenant");
      switch (route) {
        case "GET /v2.0/.well-known/openid-configuration":
          return discovery(response);
        case "GET /discovery/v2.0/keys":
          return send(response, 200, { keys: [key.publicJwk] });
        case "GET /oauth2/v2.0/authorize":
          return authorize(url, response);
        case "POST /oauth2/v2.0/token":
          return token(request, response);
        case "GET /oauth2/v2.0/logout": {
          const target = url.searchParams.get("post_logout_redirect_uri");
          const allowed = target !== null && [...redirectUris].some((uri) => new URL(uri).origin === new URL(target).origin);
          return allowed ? send(response, 302, "", { location: target }) : send(response, 200, "Signed out.");
        }
        default:
          return oauthError(response, 404, "not_found", "unknown endpoint");
      }
    };
    handle().catch(() => {
      if (!response.headersSent) oauthError(response, 500, "server_error", "mock failure");
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 0, host === "localhost" ? "127.0.0.1" : host, resolve);
  });
  const { port } = server.address() as AddressInfo;
  authority = `http://${host}:${String(port)}`;
  issuer = `${authority}/${tenantId}/v2.0`;

  return {
    authority,
    issuer,
    tenantId,
    clientId,
    setClaims(personaKey, claimOverrides) {
      overrides.set(personaKey, { ...claimOverrides });
    },
    addPersona(persona) {
      personas.set(persona.key, persona);
    },
    allowRedirectUri(uri) {
      redirectUris.add(uri);
    },
    stop: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((error) => {
          if (error === undefined) resolve();
          else reject(error);
        });
      }),
  };
}
