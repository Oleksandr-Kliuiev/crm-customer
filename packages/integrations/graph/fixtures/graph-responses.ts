import { DEV_APP_ROLES, DEV_CLIENT_ID, devPersona } from "./dev-directory.ts";

/**
 * Microsoft Graph v1.0 responses in the shape Graph returns them (property names, `@odata.*` annotations, extra
 * fields the adapter ignores), with dev-tenant identifiers only. Used by the adapter contract tests (conventions §8).
 */
export const STAFF_SERVICE_PRINCIPAL_ID = "d0000000-0000-4000-8000-000000000001";

const role = (value: string): string => DEV_APP_ROLES.find((item) => item.value === value)?.id ?? "";

export const servicePrincipalResponse = {
  "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#servicePrincipals(id,appRoles)/$entity",
  id: STAFF_SERVICE_PRINCIPAL_ID,
  appRoles: [
    ...DEV_APP_ROLES.map((item) => ({
      allowedMemberTypes: ["User"],
      description: item.value,
      displayName: item.value,
      id: item.id,
      isEnabled: true,
      origin: "Application",
      value: item.value,
    })),
    { allowedMemberTypes: ["User"], displayName: "No value", id: "e0000000-0000-4000-8000-0000000000ff", isEnabled: true },
  ],
} as const;

function assignment(principalId: string, appRoleId: string, principalType = "User") {
  return {
    "@odata.type": "#microsoft.graph.appRoleAssignment",
    id: `aa-${principalId.slice(-4)}-${appRoleId.slice(-4)}`,
    appRoleId,
    principalId,
    principalType,
    resourceId: STAFF_SERVICE_PRINCIPAL_ID,
    resourceDisplayName: "CRM staff",
    createdDateTime: "2026-10-01T08:00:00Z",
  };
}

const page1Next = `https://graph.microsoft.com/v1.0/servicePrincipals/${STAFF_SERVICE_PRINCIPAL_ID}/appRoleAssignedTo?$skiptoken=page2`;

/** Two pages: the first links to the second, the second ends the list. */
export const assignmentPages = [
  {
    "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#servicePrincipals('…')/appRoleAssignedTo",
    "@odata.nextLink": page1Next,
    value: [
      assignment(devPersona("admin").oid, role("Admin")),
      assignment(devPersona("advisor").oid, role("Advisor")),
    ],
  },
  {
    "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#servicePrincipals('…')/appRoleAssignedTo",
    value: [
      assignment(devPersona("advisor-jury").oid, role("LegacyRole")),
      assignment("f0000000-0000-4000-8000-000000000001", "00000000-0000-0000-0000-000000000000", "Group"),
      assignment(devPersona("viewer").oid, "e0000000-0000-4000-8000-0000000000ff"),
    ],
  },
] as const;

export const applicationCredentialsResponse = {
  "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#applications(keyCredentials,passwordCredentials)/$entity",
  keyCredentials: [
    {
      customKeyIdentifier: "3F2A…",
      displayName: "CN=crm-staff",
      endDateTime: "2027-03-01T10:00:00Z",
      keyId: "c0000000-0000-4000-8000-000000000001",
      startDateTime: "2026-09-02T10:00:00Z",
      type: "AsymmetricX509Cert",
      usage: "Verify",
      key: null,
    },
  ],
  passwordCredentials: [
    {
      displayName: "local test",
      endDateTime: "2026-12-01T00:00:00Z",
      hint: "abc",
      keyId: "b0000000-0000-4000-8000-000000000001",
      secretText: null,
      startDateTime: "2026-06-01T00:00:00Z",
    },
  ],
} as const;

export const STAFF_APP_ID = DEV_CLIENT_ID;
