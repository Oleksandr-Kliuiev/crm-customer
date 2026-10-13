import { GraphHttp, type GraphHttpOptions } from "./http.ts";
import {
  type AppCredential,
  type ApplicationCredentials,
  type AppRoleAssignment,
  type AppRoleAssignmentSnapshot,
  GraphError,
  type GraphDirectoryPort,
  type PrincipalType,
} from "./port.ts";

export interface EntraGraphOptions extends GraphHttpOptions {
  readonly tenantId: string;
  /** Application (client) id of `crm-staff`, whose app role assignments `roles.sync` reads. */
  readonly staffAppId: string;
  /** `$top` for `appRoleAssignedTo` (Graph allows up to 999). */
  readonly pageSize?: number;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRINCIPAL_TYPES: readonly PrincipalType[] = ["User", "Group", "ServicePrincipal"];
/** Default access (no specific app role) as Graph reports it in `appRoleId`. */
const DEFAULT_ACCESS_ROLE = "00000000-0000-0000-0000-000000000000";

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function list(value: unknown, operation: string): readonly unknown[] {
  if (!Array.isArray(value)) throw new GraphError("invalid_response", operation);
  return value;
}

function text(value: unknown, operation: string): string {
  if (typeof value !== "string" || value === "") throw new GraphError("invalid_response", operation);
  return value;
}

function appIdFilter(appId: string, operation: string): string {
  if (!GUID.test(appId)) throw new GraphError("invalid_response", operation);
  return `(appId='${appId}')`;
}

/**
 * Real Microsoft Graph adapter for the `crm-worker` registration (D24): app-only token by client credentials with a
 * certificate (`ClientCredentialsTokenSource`), `Application.Read.All`. Contract tests run against recorded
 * responses (`fixtures/graph-responses.ts`) and the local Graph stub of packages/oidc-mock.
 */
export class EntraGraphDirectory implements GraphDirectoryPort {
  readonly #http: GraphHttp;
  readonly #options: EntraGraphOptions;

  constructor(options: EntraGraphOptions) {
    this.#options = options;
    this.#http = new GraphHttp(options);
  }

  async listAppRoleAssignments(): Promise<AppRoleAssignmentSnapshot> {
    const operation = "listAppRoleAssignments";
    const principal = await this.#http.getJson(
      `/servicePrincipals${appIdFilter(this.#options.staffAppId, operation)}?$select=id,appRoles`,
      operation,
    );
    if (!isObject(principal)) throw new GraphError("invalid_response", operation);
    const principalId = text(principal["id"], operation);
    if (!GUID.test(principalId)) throw new GraphError("invalid_response", operation);
    const roleValues = new Map<string, string | null>();
    for (const role of list(principal["appRoles"], operation)) {
      if (!isObject(role)) throw new GraphError("invalid_response", operation);
      const value = role["value"];
      roleValues.set(text(role["id"], operation), typeof value === "string" && value !== "" ? value : null);
    }

    const assignments: AppRoleAssignment[] = [];
    const top = String(this.#options.pageSize ?? 999);
    let next: string | null =
      `/servicePrincipals/${principalId}/appRoleAssignedTo?$select=principalId,principalType,appRoleId&$top=${top}`;
    // A failing page rejects the whole call (port.ts): nothing partial ever reaches roles.sync.
    while (next !== null) {
      const page = await this.#http.getJson(next, operation);
      if (!isObject(page)) throw new GraphError("invalid_response", operation);
      for (const item of list(page["value"], operation)) assignments.push(this.#assignment(item, roleValues, operation));
      const link = page["@odata.nextLink"];
      if (link !== undefined && typeof link !== "string") throw new GraphError("invalid_response", operation);
      next = link ?? null;
    }
    return { tenantId: this.#options.tenantId, assignments };
  }

  async getApplicationCredentials(appId: string): Promise<ApplicationCredentials> {
    const operation = "getApplicationCredentials";
    const application = await this.#http.getJson(
      `/applications${appIdFilter(appId, operation)}?$select=keyCredentials,passwordCredentials`,
      operation,
    );
    if (!isObject(application)) throw new GraphError("invalid_response", operation);
    const credentials: AppCredential[] = [];
    const groups = [
      ["certificate", application["keyCredentials"]],
      ["secret", application["passwordCredentials"]],
    ] as const;
    for (const [kind, items] of groups) {
      for (const item of list(items ?? [], operation)) {
        if (!isObject(item)) throw new GraphError("invalid_response", operation);
        const endDateTime = new Date(text(item["endDateTime"], operation));
        if (Number.isNaN(endDateTime.getTime())) throw new GraphError("invalid_response", operation);
        credentials.push({ kind, keyId: text(item["keyId"], operation), endDateTime });
      }
    }
    return { appId, credentials };
  }

  #assignment(item: unknown, roleValues: ReadonlyMap<string, string | null>, operation: string): AppRoleAssignment {
    if (!isObject(item)) throw new GraphError("invalid_response", operation);
    const principalType = item["principalType"];
    if (!PRINCIPAL_TYPES.includes(principalType as PrincipalType)) throw new GraphError("invalid_response", operation);
    const roleId = text(item["appRoleId"], operation);
    return {
      principalId: text(item["principalId"], operation),
      principalType: principalType as PrincipalType,
      appRoleValue: roleId === DEFAULT_ACCESS_ROLE ? null : (roleValues.get(roleId) ?? null),
    };
  }
}
