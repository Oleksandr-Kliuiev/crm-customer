// Microsoft Graph integration (conventions §8): the real adapter `entra` (`crm-worker` registration with a
// certificate, Application.Read.All — D24) and the fixture directory `fake` (APP_ENV=local and tests only).
export {
  type AppCredential,
  type AppCredentialKind,
  type ApplicationCredentials,
  type AppRoleAssignment,
  type AppRoleAssignmentSnapshot,
  GRAPH_ERROR_CODES,
  GraphError,
  type GraphErrorCode,
  type GraphDirectoryPort,
  type PrincipalType,
} from "./port.ts";
export { EntraGraphDirectory, type EntraGraphOptions } from "./adapter.ts";
export { GRAPH_BASE_URL, retryAfterMs } from "./http.ts";
export { devAssignments, FakeGraphDirectory } from "./fake.ts";
