/**
 * Microsoft Graph port used by the worker (invariant 3: side effects and Graph calls only from apps/worker).
 * Reads: who is assigned which app role of the CRM enterprise application (`roles.sync`), and when the credentials
 * of an app registration expire (`entra.credentials.check`).
 *
 * Semantics of the real adapter (`adapter.ts`, `Application.Read.All` for `crm-worker`,
 * docs/ops/entra-app-registration.md): `GET /servicePrincipals(appId='…')?$select=id,appRoles` resolves app role ids
 * to their `value` (Admin, Advisor, ...), then `GET /servicePrincipals/{id}/appRoleAssignedTo` is read page by page
 * (`@odata.nextLink`) to the end. A failed page fails the whole call: a partial list must never be treated as
 * complete, because missing assignments remove roles.
 */
export type PrincipalType = "User" | "Group" | "ServicePrincipal";

export interface AppRoleAssignment {
  /** Object id of the assigned principal (for users: the `oid` claim). */
  readonly principalId: string;
  readonly principalType: PrincipalType;
  /**
   * `value` of the assigned app role, or null for the default access role (id 00000000-…) and for roles without a
   * value. Unknown values are ignored by the caller.
   */
  readonly appRoleValue: string | null;
}

export interface AppRoleAssignmentSnapshot {
  /** Tenant of the directory that was read; the caller only touches users of this tenant. */
  readonly tenantId: string;
  /** Complete list (all pages). */
  readonly assignments: readonly AppRoleAssignment[];
}

export type AppCredentialKind = "certificate" | "secret";

export interface AppCredential {
  readonly kind: AppCredentialKind;
  /** `keyId` of the credential (a GUID, no secret material). */
  readonly keyId: string;
  readonly endDateTime: Date;
}

export interface ApplicationCredentials {
  readonly appId: string;
  /** `keyCredentials` (certificates) and `passwordCredentials` (client secrets) of the registration. */
  readonly credentials: readonly AppCredential[];
}

export interface GraphDirectoryPort {
  /** Throws GraphError on any failure (network, throttling after retries, permissions, malformed response). */
  listAppRoleAssignments(): Promise<AppRoleAssignmentSnapshot>;
  /** `GET /applications(appId='…')?$select=keyCredentials,passwordCredentials`; throws GraphError. */
  getApplicationCredentials(appId: string): Promise<ApplicationCredentials>;
}

export const GRAPH_ERROR_CODES = [
  "unavailable",
  "throttled",
  "unauthorized",
  "forbidden",
  "not_found",
  "invalid_response",
] as const;
export type GraphErrorCode = (typeof GRAPH_ERROR_CODES)[number];

/** Typed failure of a Graph call. The message names the operation only, never directory data. */
export class GraphError extends Error {
  override readonly name = "GraphError";
  readonly code: GraphErrorCode;

  constructor(code: GraphErrorCode, operation: string, options: { cause?: unknown } = {}) {
    super(`graph ${operation} failed: ${code}`, options.cause === undefined ? undefined : { cause: options.cause });
    this.code = code;
  }
}
