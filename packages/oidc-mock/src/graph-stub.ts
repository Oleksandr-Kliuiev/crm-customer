import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { DEV_APP_ROLES, type DevPersona } from "@crm/integrations/graph/dev-directory";
import { jwtVerify } from "jose";
import type { ClientRegistry } from "./clients.ts";
import { readBody, type Sent, send } from "./http.ts";
import { GRAPH_APP_ROLE, GRAPH_AUDIENCE, type SigningKey } from "./tokens.ts";

/** Graph stub lives under this path of the mock (GRAPH_BASE_URL = `<authority>/graph`). */
export const GRAPH_PREFIX = "/graph";
const SERVICE_PRINCIPAL_ID = "d0000000-0000-4000-8000-000000000001";
const DAY_MS = 24 * 60 * 60 * 1000;

export interface GraphFailure {
  readonly status: number;
  readonly retryAfter?: string;
  /** Applies to the first request whose URL contains this text (e.g. `$skiptoken` for a later page); default: any. */
  readonly match?: string;
}

export interface GraphStubOptions {
  readonly staffAppId: string;
  readonly personas: () => readonly DevPersona[];
  readonly clients: ClientRegistry;
  readonly key: SigningKey;
  readonly issuer: () => string;
  /** Upper bound of `appRoleAssignedTo` page size, small by default so paging is always exercised. */
  readonly pageSize?: number;
}

function graphError(response: ServerResponse, status: number, code: string, headers: Record<string, string> = {}): Sent {
  return send(response, status, { error: { code, message: code } }, headers);
}

function stableGuid(seed: string): string {
  const hex = createHash("sha256").update(seed).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Minimal Microsoft Graph v1.0 for the worker (local only): the `crm-staff` service principal with the dev app roles,
 * its `appRoleAssignedTo` from the persona fixtures (paged with `@odata.nextLink`), and `applications(appId='…')` with
 * `keyCredentials`/`passwordCredentials` of the registered mock clients. Requires an app token from this mock with
 * `Application.Read.All`. Tests and the running stack change assignments and credential expiry through the methods
 * below or `POST /_mock/roles` and `POST /_mock/credentials`.
 */
export class GraphStub {
  readonly #options: GraphStubOptions;
  readonly #roles = new Map<string, readonly string[]>();
  readonly #endDates = new Map<string, Date>();
  readonly #failures: GraphFailure[] = [];

  constructor(options: GraphStubOptions) {
    this.#options = options;
  }

  /** Replaces a user's app role assignments (empty: unassigned). Unknown role values are kept out of Graph. */
  setUserRoles(oid: string, roles: readonly string[]): void {
    this.#roles.set(oid, [...roles]);
  }

  /** Overrides `endDateTime` of every credential of the registration. */
  setCredentialEndDate(appId: string, endDateTime: Date): void {
    this.#endDates.set(appId, endDateTime);
  }

  /** The next matching Graph requests (one per entry) fail with the given status and optional Retry-After. */
  failNext(...failures: GraphFailure[]): void {
    this.#failures.push(...failures);
  }

  async handleControl(request: IncomingMessage, response: ServerResponse, route: string): Promise<Sent | null> {
    if (route !== "POST /_mock/roles" && route !== "POST /_mock/credentials") return null;
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(await readBody(request)) as Record<string, unknown>;
    } catch {
      return send(response, 400, { error: "invalid_json" });
    }
    if (route === "POST /_mock/roles") {
      const { oid, roles } = body;
      if (typeof oid !== "string" || !Array.isArray(roles) || !roles.every((role) => typeof role === "string")) {
        return send(response, 400, { error: "expected { oid, roles: string[] }" });
      }
      this.setUserRoles(oid, roles);
      return send(response, 200, { ok: true });
    }
    const { appId, endDateTime } = body;
    const date = typeof endDateTime === "string" ? new Date(endDateTime) : new Date(Number.NaN);
    if (typeof appId !== "string" || Number.isNaN(date.getTime())) {
      return send(response, 400, { error: "expected { appId, endDateTime: ISO date }" });
    }
    this.setCredentialEndDate(appId, date);
    return send(response, 200, { ok: true });
  }

  async handle(request: IncomingMessage, response: ServerResponse, url: URL, authority: string): Promise<Sent> {
    if (request.method !== "GET") return graphError(response, 405, "Request_BadRequest");
    if (!(await this.#authorized(request))) return graphError(response, 401, "InvalidAuthenticationToken");
    const target = `${url.pathname}${url.search}`;
    const index = this.#failures.findIndex((item) => item.match === undefined || target.includes(item.match));
    const failure = index === -1 ? undefined : this.#failures.splice(index, 1)[0];
    if (failure !== undefined) {
      const headers: Record<string, string> = failure.retryAfter === undefined ? {} : { "retry-after": failure.retryAfter };
      return graphError(response, failure.status, "injected_failure", headers);
    }
    const path = decodeURIComponent(url.pathname.slice(GRAPH_PREFIX.length));
    const appId = /^\/v1\.0\/(servicePrincipals|applications)\(appId='([^']+)'\)$/.exec(path);
    if (appId?.[1] === "servicePrincipals") {
      if (appId[2] !== this.#options.staffAppId) return graphError(response, 404, "Request_ResourceNotFound");
      return send(response, 200, { id: SERVICE_PRINCIPAL_ID, appRoles: DEV_APP_ROLES.map((role) => ({ ...role, isEnabled: true })) });
    }
    if (appId?.[1] === "applications") return this.#application(response, appId[2] ?? "");
    if (path === `/v1.0/servicePrincipals/${SERVICE_PRINCIPAL_ID}/appRoleAssignedTo`) {
      return this.#assignments(response, url, authority);
    }
    return graphError(response, 404, "Request_ResourceNotFound");
  }

  async #authorized(request: IncomingMessage): Promise<boolean> {
    const header = request.headers.authorization ?? "";
    if (!header.startsWith("Bearer ")) return false;
    try {
      const { payload } = await jwtVerify(header.slice(7), this.#options.key.publicKey, {
        issuer: this.#options.issuer(),
        audience: GRAPH_AUDIENCE,
      });
      return Array.isArray(payload["roles"]) && payload["roles"].includes(GRAPH_APP_ROLE);
    } catch {
      return false;
    }
  }

  #assignments(response: ServerResponse, url: URL, authority: string): Sent {
    const roleIds = new Map(DEV_APP_ROLES.map((role) => [role.value, role.id]));
    const all = this.#options.personas().flatMap((persona) =>
      (this.#roles.get(persona.oid) ?? persona.roles).flatMap((value) => {
        const appRoleId = roleIds.get(value);
        return appRoleId === undefined ? [] : [{ principalId: persona.oid, principalType: "User", appRoleId }];
      }),
    );
    const top = Number(url.searchParams.get("$top") ?? "100");
    const size = Math.max(1, Math.min(Number.isFinite(top) ? top : 100, this.#options.pageSize ?? 2));
    const offset = Number(url.searchParams.get("$skiptoken") ?? "0") || 0;
    const body: Record<string, unknown> = { value: all.slice(offset, offset + size) };
    if (offset + size < all.length) {
      const next = new URL(`${authority}${url.pathname}`);
      next.searchParams.set("$top", String(size));
      next.searchParams.set("$skiptoken", String(offset + size));
      body["@odata.nextLink"] = next.toString();
    }
    return send(response, 200, body);
  }

  #application(response: ServerResponse, appId: string): Sent {
    const client = this.#options.clients.get(appId);
    if (client === undefined) return graphError(response, 404, "Request_ResourceNotFound");
    const override = this.#endDates.get(appId);
    const credential = (kind: string, fallback: Date) => ({
      keyId: stableGuid(`${appId}:${kind}`),
      endDateTime: (override ?? fallback).toISOString(),
    });
    return send(response, 200, {
      keyCredentials:
        client.certificateNotAfter === null ? [] : [{ ...credential("cert", client.certificateNotAfter), type: "AsymmetricX509Cert" }],
      passwordCredentials:
        client.clientSecret === undefined ? [] : [credential("secret", new Date(Date.now() + 180 * DAY_MS))],
    });
  }
}
