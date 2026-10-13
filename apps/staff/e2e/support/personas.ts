import { DEV_PERSONAS, type DevPersona } from "@crm/integrations/graph/dev-directory";

/**
 * Personas of the E2E mock tenant: the shared dev directory plus accounts that only one test signs in with (session
 * revocation, language preference, sign-out), so what those tests change cannot disturb tests running in parallel. Fictitious, `.test` domain.
 */
export const REVOKE_TARGET: DevPersona = {
  key: "e2e-revoke-target",
  oid: "a0000000-0000-4000-8000-0000000000e1",
  name: "Rita Revokert",
  username: "rita.revokert@crm-dev.test",
  email: "rita.revokert@crm-dev.test",
  roles: ["Viewer"],
  guest: false,
};

/** Changes its stored language; isolated for the same reason. */
export const LOCALE_SWITCHER: DevPersona = {
  key: "e2e-locale",
  oid: "a0000000-0000-4000-8000-0000000000e2",
  name: "Liv Språkbytter",
  username: "liv.sprak@crm-dev.test",
  email: "liv.sprak@crm-dev.test",
  roles: ["Viewer"],
  guest: false,
};

/** Signs out; isolated so other tests' sessions and languages stay untouched. */
export const SIGN_OUT_USER: DevPersona = {
  key: "e2e-sign-out",
  oid: "a0000000-0000-4000-8000-0000000000e3",
  name: "Sander Utlogger",
  username: "sander.ut@crm-dev.test",
  email: "sander.ut@crm-dev.test",
  roles: ["Advisor"],
  guest: false,
};

export const E2E_PERSONAS: readonly DevPersona[] = [...DEV_PERSONAS, REVOKE_TARGET, LOCALE_SWITCHER, SIGN_OUT_USER];

export function persona(key: string): DevPersona {
  const found = E2E_PERSONAS.find((candidate) => candidate.key === key);
  if (found === undefined) throw new Error(`unknown E2E persona ${key}`);
  return found;
}
