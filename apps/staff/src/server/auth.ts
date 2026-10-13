// Fails the build if a client component imports this module (secrets and pools stay on the server).
import "server-only";
import { createIdentityAuth, type IdentityAuth } from "@crm/core/identity";
import { getConfig, getLogger } from "./config.ts";
import { getDatabase } from "./db.ts";

// Survives dev hot reloads together with the pool it uses.
const holder = globalThis as typeof globalThis & { __crmStaffAuth?: IdentityAuth };

/**
 * Better Auth with the Microsoft (Entra ID) provider, or the local mock OIDC provider when ENTRA_AUTHORITY points to
 * it (APP_ENV=local only). Created on first use, so `next build` needs no runtime configuration.
 */
export function getIdentityAuth(): IdentityAuth {
  if (holder.__crmStaffAuth !== undefined) return holder.__crmStaffAuth;
  const { auth } = getConfig();
  if (auth === null) {
    throw new Error("staff: sign-in is not configured (set BETTER_AUTH_* and ENTRA_* as in .env.example)");
  }
  holder.__crmStaffAuth = createIdentityAuth({
    db: getDatabase().db,
    logger: getLogger(),
    secret: auth.secret,
    baseUrl: auth.url,
    tenantId: auth.tenantId,
    clientId: auth.clientId,
    clientSecret: auth.clientSecret,
    authority: auth.authority,
  });
  return holder.__crmStaffAuth;
}
