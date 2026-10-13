// Microsoft Graph integration (conventions §8). The real adapter (managed identity, Application.Read.All) joins in
// S1.3 together with the other worker ports (backlog item 25); until then the worker refuses to sync roles in Azure.
export {
  type AppRoleAssignment,
  type AppRoleAssignmentSnapshot,
  GRAPH_ERROR_CODES,
  GraphError,
  type GraphErrorCode,
  type GraphDirectoryPort,
  type PrincipalType,
} from "./port.ts";
export { devAssignments, FakeGraphDirectory } from "./fake.ts";
