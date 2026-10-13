import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { DEV_CLIENT_ID, DEV_PERSONAS, DEV_TENANT_ID, type DevPersona } from "@crm/integrations/graph/dev-directory";
import { ClientRegistry, createClient, type MockClientOptions } from "./clients.ts";
import { type GraphFailure, GRAPH_PREFIX, GraphStub } from "./graph-stub.ts";
import { oauthError, readBody, type Sent, send } from "./http.ts";
import { renderPicker } from "./page.ts";
import {
  type ClaimOverrides,
  createSigningKey,
  pkceChallenge,
  signAppToken,
  signIdToken,
  type SigningKey,
} from "./tokens.ts";

export interface MockOidcOptions {
  /** 0 picks a free port. */
  readonly port?: number;
  /** Host name used in the issuer; `localhost` matches the browser-facing URLs of the apps. */
  readonly host?: string;
  /** Listen address when it differs from `host` (`0.0.0.0` in a container behind Caddy). */
  readonly listenHost?: string;
  /**
   * Public authority (OIDC_MOCK_ISSUER_URL, e.g. `https://oidc.localhost` behind Caddy): issuer, discovery URLs and
   * the token endpoint audience of client assertions. Default: `http://<host>:<port>`.
   */
  readonly publicUrl?: string;
  readonly tenantId?: string;
  /** Sign-in client (`crm-staff`); its app roles are what the Graph stub serves. */
  readonly clientId?: string;
  /** The sign-in client authenticates with this secret ... */
  readonly clientSecret?: string;
  /** ... or with `private_key_jwt` and this certificate (PEM); exactly one of the two. */
  readonly clientCertificatePem?: string;
  /** Further clients, e.g. `crm-worker` with a certificate and the `client_credentials` grant. */
  readonly clients?: readonly MockClientOptions[];
  /** Exact redirect URIs the mock accepts (Entra matches registered redirect URIs exactly). */
  readonly redirectUris: readonly string[];
  readonly personas?: readonly DevPersona[];
  /** Page size limit of the Graph stub's `appRoleAssignedTo` (default 2). */
  readonly graphPageSize?: number;
}

export interface MockOidc {
  /** Value for ENTRA_AUTHORITY (no tenant segment). */
  readonly authority: string;
  /** `${authority}/${tenantId}/v2.0`, the `iss` of issued tokens. */
  readonly issuer: string;
  /** Port the mock listens on (differs from the authority's when `publicUrl` is set). */
  readonly port: number;
  /** Value for GRAPH_BASE_URL (the Graph stub). */
  readonly graphBaseUrl: string;
  /** Token endpoint: the `aud` of client assertions. */
  readonly tokenEndpoint: string;
  readonly tenantId: string;
  readonly clientId: string;
  /** Overrides claims of every token issued for the persona from now on (`undefined` removes a claim). */
  setClaims(personaKey: string, overrides: ClaimOverrides): void;
  addPersona(persona: DevPersona): void;
  /** Registers another exact redirect URI (an app started on a port chosen after the mock). */
  allowRedirectUri(uri: string): void;
  /** Graph stub: replaces the user's app role assignments. */
  setUserRoles(oid: string, roles: readonly string[]): void;
  /** Graph stub: `endDateTime` of every credential of the registration. */
  setCredentialEndDate(appId: string, endDateTime: Date): void;
  /** Graph stub: the next requests fail (one entry per request). */
  failGraphRequests(...failures: GraphFailure[]): void;
  stop(): Promise<void>;
}

interface PendingCode {
  readonly persona: DevPersona;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly codeChallenge: string;
  readonly nonce: string | null;
  readonly expiresAt: number;
}

const CODE_TTL_MS = 60_000;
const TOKEN_LIFETIME_SECONDS = 3600;

/**
 * Starts a minimal OpenID Connect provider with Entra ID's URL layout
 * (`/{tenant}/oauth2/v2.0/authorize|token|logout`, `/{tenant}/discovery/v2.0/keys`), so Better Auth's Microsoft
 * provider talks to it unchanged when `ENTRA_AUTHORITY` points here. Authorization code flow with PKCE S256 for the
 * sign-in client, `client_credentials` for app-only clients; client authentication by secret or `private_key_jwt`
 * (clients.ts). A Graph stub for the worker is served under `/graph` (graph-stub.ts).
 */
export async function startMockOidc(options: MockOidcOptions): Promise<MockOidc> {
  const tenantId = options.tenantId ?? DEV_TENANT_ID;
  const clientId = options.clientId ?? DEV_CLIENT_ID;
  const personas = new Map((options.personas ?? DEV_PERSONAS).map((persona) => [persona.key, persona]));
  const overrides = new Map<string, ClaimOverrides>();
  const redirectUris = new Set(options.redirectUris);
  const codes = new Map<string, PendingCode>();
  const key: SigningKey = await createSigningKey();
  const signInClient: MockClientOptions = {
    clientId,
    grants: ["authorization_code"],
    ...(options.clientSecret === undefined ? {} : { clientSecret: options.clientSecret }),
    ...(options.clientCertificatePem === undefined ? {} : { certificatePem: options.clientCertificatePem }),
  };
  const clients = new ClientRegistry(
    await Promise.all([signInClient, ...(options.clients ?? [])].map((client) => createClient(client))),
  );
  const host = options.host ?? "localhost";
  let authority = "";
  let issuer = "";
  const prefix = `/${tenantId}`;
  const tokenEndpoint = (): string => `${authority}${prefix}/oauth2/v2.0/token`;
  const graph = new GraphStub({
    staffAppId: clientId,
    personas: () => [...personas.values()],
    clients,
    key,
    issuer: () => issuer,
    ...(options.graphPageSize === undefined ? {} : { pageSize: options.graphPageSize }),
  });

  function authorize(url: URL, response: ServerResponse): Sent {
    const query = url.searchParams;
    const redirectUri = query.get("redirect_uri") ?? "";
    const client = clients.get(query.get("client_id") ?? "");
    if (client?.grants.includes("authorization_code") !== true) {
      return oauthError(response, 400, "unauthorized_client", "unknown client");
    }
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
      clientId: client.clientId,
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

  async function authorizationCode(form: URLSearchParams, response: ServerResponse, client: string): Promise<Sent> {
    const code = form.get("code") ?? "";
    const pending = codes.get(code);
    codes.delete(code);
    if (pending === undefined || pending.expiresAt < Date.now() || pending.clientId !== client) {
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
      clientId: client,
      nonce: pending.nonce,
      overrides: overrides.get(pending.persona.key) ?? {},
    });
    return send(response, 200, {
      token_type: "Bearer",
      scope: "openid profile email",
      expires_in: TOKEN_LIFETIME_SECONDS,
      // Opaque: the CRM never stores or uses provider access tokens (S1-contracts §1.1).
      access_token: randomBytes(32).toString("base64url"),
      id_token: idToken,
    });
  }

  async function token(request: IncomingMessage, response: ServerResponse): Promise<Sent> {
    const form = new URLSearchParams(await readBody(request));
    const auth = await clients.authenticate(request, form, tokenEndpoint());
    if (!auth.ok) return oauthError(response, 401, "invalid_client", auth.description);
    const grant = form.get("grant_type") ?? "";
    if (!auth.client.grants.includes(grant as MockClientOptions["grants"][number])) {
      return oauthError(response, 400, "unauthorized_client", "grant_type is not allowed for this client");
    }
    if (grant === "authorization_code") return authorizationCode(form, response, auth.client.clientId);
    if (form.get("scope") !== "https://graph.microsoft.com/.default") {
      return oauthError(response, 400, "invalid_scope", "only https://graph.microsoft.com/.default");
    }
    const accessToken = await signAppToken(key, {
      issuer,
      tenantId,
      clientId: auth.client.clientId,
      lifetimeSeconds: TOKEN_LIFETIME_SECONDS,
    });
    return send(response, 200, { token_type: "Bearer", expires_in: TOKEN_LIFETIME_SECONDS, access_token: accessToken });
  }

  function discovery(response: ServerResponse): Sent {
    return send(response, 200, {
      issuer,
      authorization_endpoint: `${authority}${prefix}/oauth2/v2.0/authorize`,
      token_endpoint: tokenEndpoint(),
      end_session_endpoint: `${authority}${prefix}/oauth2/v2.0/logout`,
      jwks_uri: `${authority}${prefix}/discovery/v2.0/keys`,
      response_types_supported: ["code"],
      subject_types_supported: ["pairwise"],
      id_token_signing_alg_values_supported: ["RS256"],
      scopes_supported: ["openid", "profile", "email"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post", "private_key_jwt"],
      token_endpoint_auth_signing_alg_values_supported: ["PS256"],
    });
  }

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", authority === "" ? "http://localhost" : authority);
    const path = url.pathname;
    const route = `${request.method ?? "GET"} ${path.startsWith(prefix) ? path.slice(prefix.length) : path}`;
    const handle = async (): Promise<Sent> => {
      if (path === GRAPH_PREFIX || path.startsWith(`${GRAPH_PREFIX}/`)) return graph.handle(request, response, url, authority);
      const control = await graph.handleControl(request, response, route);
      if (control !== null) return control;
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
    server.listen(options.port ?? 0, options.listenHost ?? (host === "localhost" ? "127.0.0.1" : host), resolve);
  });
  const { port } = server.address() as AddressInfo;
  authority = (options.publicUrl ?? `http://${host}:${String(port)}`).replace(/\/+$/, "");
  issuer = `${authority}/${tenantId}/v2.0`;

  return {
    authority,
    issuer,
    port,
    graphBaseUrl: `${authority}${GRAPH_PREFIX}`,
    tokenEndpoint: tokenEndpoint(),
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
    setUserRoles: (oid, roles) => {
      graph.setUserRoles(oid, roles);
    },
    setCredentialEndDate: (appId, endDateTime) => {
      graph.setCredentialEndDate(appId, endDateTime);
    },
    failGraphRequests: (...failures) => {
      graph.failNext(...failures);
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
