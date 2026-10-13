// Public API of the identity module (`@crm/core/identity`): sign-in (Better Auth + Entra ID), sessions, roles and
// the S1 access policy. Contracts: docs/stages/S1-contracts.md §1.1, §4; spike notes: docs/spikes/s1.2-better-auth-entra.md.
export {
  type AccessRestriction,
  ROLES_MAX_AGE_MS,
  type SessionUser,
  sessionUserFrom,
  toUserContext,
  type UserAccessRow,
} from "./access.ts";
export { type AdminUserRow, displayNamesByIds, listUsersForAdmin, setUserLocale } from "./admin.ts";
export { AUTH_ENDPOINTS, createIdentityAuth, type IdentityAuth, type SessionRef } from "./auth/create.ts";
export { createFingerprint } from "./auth/fingerprint.ts";
export {
  AUTH_BASE_PATH,
  buildAuthOptions,
  ENTRA_SCOPES,
  type IdentityAuthSettings,
  SESSION_TTL_SECONDS,
} from "./auth/options.ts";
export { runInAuthScope } from "./auth/sign-in-scope.ts";
export { ClaimsError, type ClaimsErrorCode, type EntraIdentity, identityFromClaims } from "./claims.ts";
export {
  checkEntraCredentials,
  CREDENTIAL_STATUSES,
  type CredentialStatus,
  credentialStatus,
  type CredentialsReport,
  type EntraRegistration,
  type RegistrationReport,
} from "./credentials-check.ts";
export { createIdentityJobs, CREDENTIALS_CHECK_CRONTAB, type IdentityJobDeps, ROLES_SYNC_CRONTAB } from "./jobs.ts";
export { anonymizedEmail, identityPii, listDeactivatedUserIds } from "./pii.ts";
export { type Action, ACTIONS, assertCan, can, type Principal, rolesFor, startPath } from "./policy.ts";
export { APP_ROLES, type AppRole, isAppRole, roleCode, rolesFromClaim } from "./roles.ts";
export { planAssignments, type RolesSyncResult, syncRoles } from "./roles-sync.ts";
export { accounts, identitySchema, sessions, users, verifications } from "./schema.ts";
export {
  accessStatus,
  authenticate,
  type IdentityDeps,
  recordAccessDenied,
  revokeUserSessions,
} from "./service.ts";
