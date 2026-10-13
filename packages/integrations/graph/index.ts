// Microsoft Graph integration (conventions §8). The real adapter (`crm-worker` registration with a certificate,
// Application.Read.All) joins in S1.3 step 2 (backlog item 25); until then roles.sync works only with GRAPH_ADAPTER=fake.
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
