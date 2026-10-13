import { DEV_PERSONAS, DEV_TENANT_ID } from "./fixtures/dev-directory.ts";
import {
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
  #failures: GraphError[] = [];
  #calls = 0;

  constructor(options: { tenantId?: string; assignments?: readonly AppRoleAssignment[] } = {}) {
    this.tenantId = options.tenantId ?? DEV_TENANT_ID;
    this.#assignments = [...(options.assignments ?? devAssignments())];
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
      this.#failures.push(new GraphError(code, "listAppRoleAssignments"));
    }
  }
}

/** Assignments of the dev personas, one per role value, as Graph lists them. */
export function devAssignments(): AppRoleAssignment[] {
  return DEV_PERSONAS.flatMap((persona) =>
    persona.roles.map((value) => ({ principalId: persona.oid, principalType: "User" as const, appRoleValue: value })),
  );
}
