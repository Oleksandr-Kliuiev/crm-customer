/**
 * Fictitious development tenant shared by the local mock OIDC provider (packages/oidc-mock) and the fake Graph
 * adapter, so sign-in claims and `roles.sync` agree locally, in integration tests and in E2E. No real people: names
 * are invented, addresses use the reserved `.test` domain. The GUIDs match `.env.example`.
 */
export const DEV_TENANT_ID = "6f1c2a3e-0d4b-4c5e-9a7f-1b2c3d4e5f60";
export const DEV_CLIENT_ID = "3b9e7c1a-5f2d-4e8b-a6c4-0d1e2f3a4b5c";
/** Dev counterpart of the `crm-worker` registration (app-only Graph, client credentials with a certificate). */
export const DEV_WORKER_CLIENT_ID = "9d2f4b6a-1c3e-4a5b-8d7f-2e4c6a8b0d1f";

/**
 * App roles of the dev `crm-staff` registration (ids as Graph returns them in `appRoles` and `appRoleAssignedTo`).
 * `LegacyRole` stands for a value the CRM does not know.
 */
export const DEV_APP_ROLES: readonly { readonly id: string; readonly value: string }[] = [
  { id: "e0000000-0000-4000-8000-000000000001", value: "Admin" },
  { id: "e0000000-0000-4000-8000-000000000002", value: "Advisor" },
  { id: "e0000000-0000-4000-8000-000000000003", value: "Viewer" },
  { id: "e0000000-0000-4000-8000-000000000004", value: "Jury" },
  { id: "e0000000-0000-4000-8000-000000000005", value: "LegacyRole" },
];

export interface DevPersona {
  /** Stable key used by the mock sign-in page and tests. */
  readonly key: string;
  readonly oid: string;
  readonly name: string;
  /** `preferred_username`: the sign-in name (UPN, or the guest's home address). */
  readonly username: string;
  /** Optional `email` claim; absent for the one-time-passcode guest to exercise the preferred_username fallback. */
  readonly email: string | null;
  /** App role values as Entra puts them into the `roles` claim (unknown values included on purpose). */
  readonly roles: readonly string[];
  /** B2B guest: optional claim `acct` = 1. */
  readonly guest: boolean;
}

export const DEV_PERSONAS: readonly DevPersona[] = [
  {
    key: "admin",
    oid: "a0000000-0000-4000-8000-000000000001",
    name: "Ada Administrator",
    username: "ada.admin@crm-dev.test",
    email: "ada.admin@crm-dev.test",
    roles: ["Admin"],
    guest: false,
  },
  {
    key: "advisor",
    oid: "a0000000-0000-4000-8000-000000000002",
    name: "Aksel Rådgiver",
    username: "aksel.radgiver@crm-dev.test",
    email: "aksel.radgiver@crm-dev.test",
    roles: ["Advisor"],
    guest: false,
  },
  {
    key: "viewer",
    oid: "a0000000-0000-4000-8000-000000000003",
    name: "Vera Leser",
    username: "vera.leser@crm-dev.test",
    email: "vera.leser@crm-dev.test",
    roles: ["Viewer"],
    guest: false,
  },
  {
    key: "jury",
    oid: "a0000000-0000-4000-8000-000000000004",
    name: "Jonas Jurymedlem",
    username: "jonas.jury@partner-dev.test",
    email: null,
    roles: ["Jury"],
    guest: true,
  },
  {
    key: "advisor-jury",
    oid: "a0000000-0000-4000-8000-000000000005",
    name: "Siri Rådgiver-Jury",
    username: "siri.radgiver@crm-dev.test",
    email: "siri.radgiver@crm-dev.test",
    roles: ["Advisor", "Jury", "LegacyRole"],
    guest: false,
  },
  {
    key: "no-role",
    oid: "a0000000-0000-4000-8000-000000000006",
    name: "Nils Utenrolle",
    username: "nils.utenrolle@crm-dev.test",
    email: "nils.utenrolle@crm-dev.test",
    roles: [],
    guest: false,
  },
];

export function devPersona(key: string): DevPersona {
  const persona = DEV_PERSONAS.find((candidate) => candidate.key === key);
  if (persona === undefined) throw new Error(`unknown dev persona "${key}"`);
  return persona;
}
