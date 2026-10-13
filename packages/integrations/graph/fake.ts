import { DEV_CLIENT_ID, DEV_PERSONAS, DEV_TENANT_ID, DEV_WORKER_CLIENT_ID } from "./fixtures/dev-directory.ts";
import {
  type AppCredential,
  type ApplicationCredentials,
  type AppRoleAssignment,
  type AppRoleAssignmentSnapshot,
  GraphError,
  type GraphDirectoryPort,
} from "./port.ts";

/**
 * In-memory Graph directory for local development and tests (conventions §8). Starts from the dev tenant fixture;
 * tests change assignments or make the next calls fail to exercise `roles.sync` behaviour.
 */
export class FakeGraphDirectory implements GraphDirectoryPort {
  readonly tenantId: string;
  #assignments: AppRoleAssignment[];
  #credentials = new Map<string, AppCredential[]>();
  #failures: GraphError[] = [];
  #calls = 0;

  constructor(options: { tenantId?: string; assignments?: readonly AppRoleAssignment[]; now?: Date } = {}) {
    this.tenantId = options.tenantId ?? DEV_TENANT_ID;
    this.#assignments = [...(options.assignments ?? devAssignments())];
    // Both dev registrations hold one certificate valid for another 150 days (D24: rotation at least every 180).
    const endDateTime = new Date((options.now ?? new Date()).getTime() + 150 * 24 * 60 * 60 * 1000);
    for (const [index, appId] of [DEV_CLIENT_ID, DEV_WORKER_CLIENT_ID].entries()) {
      this.#credentials.set(appId, [
        { kind: "certificate", keyId: `c0000000-0000-4000-8000-00000000000${String(index + 1)}`, endDateTime },
      ]);
    }
  }

  get calls(): number {
    return this.#calls;
  }

  listAppRoleAssignments(): Promise<AppRoleAssignmentSnapshot> {
    this.#calls += 1;
    const failure = this.#failures.shift();
    if (failure !== undefined) return Promise.reject(failure);
    return Promise.resolve({ tenantId: this.tenantId, assignments: this.#assignments.map((item) => ({ ...item })) });
  }

  getApplicationCredentials(appId: string): Promise<ApplicationCredentials> {
    this.#calls += 1;
    const failure = this.#failures.shift();
    if (failure !== undefined) return Promise.reject(failure);
    const credentials = this.#credentials.get(appId);
    if (credentials === undefined) return Promise.reject(new GraphError("not_found", "getApplicationCredentials"));
    return Promise.resolve({ appId, credentials: credentials.map((item) => ({ ...item })) });
  }

  /** Replaces the credentials of a registration (unknown app ids answer `not_found`). */
  setCredentials(appId: string, credentials: readonly AppCredential[]): void {
    this.#credentials.set(appId, credentials.map((item) => ({ ...item })));
  }

  /** Replaces the user's assignments with one assignment per role value (empty: unassigned from the app). */
  setUserRoles(oid: string, roleValues: readonly string[]): void {
    this.#assignments = this.#assignments.filter((item) => item.principalId !== oid);
    for (const value of roleValues) {
      this.#assignments.push({ principalId: oid, principalType: "User", appRoleValue: value });
    }
  }

  addAssignment(assignment: AppRoleAssignment): void {
    this.#assignments.push({ ...assignment });
  }

  /** The next `count` calls fail with the given code. */
  failNext(code: GraphError["code"], count = 1): void {
    for (let index = 0; index < count; index += 1) {
      this.#failures.push(new GraphError(code, "fake"));
    }
  }
}

/** Assignments of the dev personas, one per role value, as Graph lists them. */
export function devAssignments(): AppRoleAssignment[] {
  return DEV_PERSONAS.flatMap((persona) =>
    persona.roles.map((value) => ({ principalId: persona.oid, principalType: "User" as const, appRoleValue: value })),
  );
}
