import { describe, expect, it } from "vitest";
import { ClaimsError, identityFromClaims } from "./claims.ts";
import { rolesFromClaim } from "./roles.ts";

const TENANT = "6f1c2a3e-0d4b-4c5e-9a7f-1b2c3d4e5f60";
const base = {
  oid: "A0000000-0000-4000-8000-000000000001",
  tid: TENANT,
  name: "Ada Administrator",
  email: "Ada.Admin@crm-dev.test",
  preferred_username: "ada.upn@crm-dev.test",
  roles: ["Admin"],
  acct: 0,
};

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    if (error instanceof ClaimsError) return error.code;
    throw error;
  }
  return "accepted";
}

describe("rolesFromClaim", () => {
  it("means no access without roles", () => {
    expect(rolesFromClaim(undefined)).toEqual([]);
    expect(rolesFromClaim([])).toEqual([]);
    expect(rolesFromClaim("Admin")).toEqual([]);
  });

  it("ignores unknown values, case variants and duplicates", () => {
    expect(rolesFromClaim(["LegacyRole", "admin", 42, null, "Jury", "Jury"])).toEqual(["Jury"]);
  });

  it("keeps several roles in a stable order", () => {
    expect(rolesFromClaim(["Jury", "Viewer", "Advisor", "Admin"])).toEqual(["Admin", "Advisor", "Viewer", "Jury"]);
  });
});

describe("identityFromClaims", () => {
  it("maps oid and tid explicitly, lowercases e-mail and keeps the display name", () => {
    expect(identityFromClaims(base, TENANT)).toEqual({
      oid: "a0000000-0000-4000-8000-000000000001",
      tenantId: TENANT,
      email: "ada.admin@crm-dev.test",
      displayName: "Ada Administrator",
      roles: ["Admin"],
      isGuest: false,
    });
  });

  it("falls back to preferred_username when there is no email claim", () => {
    expect(identityFromClaims({ ...base, email: undefined }, TENANT).email).toBe("ada.upn@crm-dev.test");
    expect(identityFromClaims({ ...base, email: "  " }, TENANT).email).toBe("ada.upn@crm-dev.test");
  });

  it("rejects a token without any e-mail-like claim", () => {
    expect(codeOf(() => identityFromClaims({ ...base, email: undefined, preferred_username: undefined }, TENANT))).toBe(
      "missing_email",
    );
  });

  it("uses the e-mail as display name when the name claim is missing", () => {
    expect(identityFromClaims({ ...base, name: undefined }, TENANT).displayName).toBe("ada.admin@crm-dev.test");
  });

  it("rejects another tenant and malformed identifiers", () => {
    expect(codeOf(() => identityFromClaims({ ...base, tid: "00000000-0000-4000-8000-000000000000" }, TENANT))).toBe(
      "tenant_mismatch",
    );
    expect(codeOf(() => identityFromClaims({ ...base, oid: "not-a-guid" }, TENANT))).toBe("invalid_claims");
    expect(codeOf(() => identityFromClaims({ ...base, oid: undefined }, TENANT))).toBe("invalid_claims");
  });

  it("recognises guests by acct, or by idp when acct is not configured", () => {
    expect(identityFromClaims({ ...base, acct: 1 }, TENANT).isGuest).toBe(true);
    expect(identityFromClaims({ ...base, acct: "1" }, TENANT).isGuest).toBe(true);
    expect(identityFromClaims({ ...base, acct: undefined }, TENANT).isGuest).toBe(false);
    const external = { ...base, acct: undefined, idp: "https://sts.windows.net/11111111-1111-4111-8111-111111111111/" };
    expect(identityFromClaims(external, TENANT).isGuest).toBe(true);
    const own = { ...base, acct: undefined, idp: `https://sts.windows.net/${TENANT}/` };
    expect(identityFromClaims(own, TENANT).isGuest).toBe(false);
    expect(identityFromClaims({ ...base, acct: 0, idp: "live.com" }, TENANT).isGuest).toBe(false);
  });

  it("treats a malformed roles claim as no roles", () => {
    expect(identityFromClaims({ ...base, roles: "Admin" }, TENANT).roles).toEqual([]);
    expect(identityFromClaims({ ...base, roles: ["Viewer", "Unknown"] }, TENANT).roles).toEqual(["Viewer"]);
  });
});
