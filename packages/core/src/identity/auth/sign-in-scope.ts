import { AsyncLocalStorage } from "node:async_hooks";
import type { EntraIdentity } from "../claims.ts";

/**
 * Carries the identity from the verified ID token (provider `getUserInfo`) to the database hooks of the same request.
 * Better Auth drops server-owned fields (`input: false`) from provider profiles on purpose, so the authorization
 * fields (oid, tid, roles, guest flag) never travel through its user-input path; the hooks read them from here.
 * Outside an auth request, or before a token was verified, there is no identity and user creation is refused.
 */
interface Scope {
  identity: EntraIdentity | null;
  /** Roles stored before this sign-in updated the user (for the `identity.roles_changed` audit event). */
  previousRoles: readonly string[] | null;
}

const storage = new AsyncLocalStorage<Scope>();

export function runInAuthScope<T>(fn: () => Promise<T>): Promise<T> {
  return storage.run({ identity: null, previousRoles: null }, fn);
}

export function rememberVerifiedIdentity(identity: EntraIdentity): void {
  const scope = storage.getStore();
  if (scope === undefined) throw new Error("identity: token verified outside an auth request scope");
  scope.identity = identity;
}

export function verifiedIdentity(): EntraIdentity | null {
  return storage.getStore()?.identity ?? null;
}

export function rememberPreviousRoles(roles: readonly string[]): void {
  const scope = storage.getStore();
  if (scope !== undefined) scope.previousRoles = roles;
}

export function previousRoles(): readonly string[] | null {
  return storage.getStore()?.previousRoles ?? null;
}
