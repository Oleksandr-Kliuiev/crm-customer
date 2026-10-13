// Fails the build if a client component imports this module.
import "server-only";
import { type Action, accessStatus, authenticate, can, recordAccessDenied, type SessionUser } from "@crm/core/identity";
import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { getIdentityAuth } from "./auth.ts";
import { getLogger } from "./config.ts";
import { getDatabase } from "./db.ts";
import { RETURN_PATH_HEADER, signInUrl } from "./return-path.ts";

/** The request's user, resolved once per request (React `cache`), never across requests (contracts §4). */
const currentUser = cache(async (): Promise<SessionUser | null> => {
  return authenticate({ auth: getIdentityAuth(), db: getDatabase().db }, await headers());
});

/**
 * Invariant 1: every page, layout, route handler and server action of apps/staff outside the allowlist of
 * S1-contracts §5 calls this first (apps/staff/src/app/routes.test.ts checks it). Without a valid session it
 * redirects to the sign-in page (which returns to the requested path afterwards); the returned user may still have
 * no effective roles — check the policy next.
 */
export async function requireUser(): Promise<SessionUser> {
  const user = await currentUser();
  if (user === null) redirect(signInUrl((await headers()).get(RETURN_PATH_HEADER)));
  return user;
}

/**
 * The stored UI language of the signed-in user (design-system §10.1), for the i18n request config. Never throws and
 * never redirects: pages without a session (sign-in, 404) and a missing auth configuration simply give null.
 */
export async function signedInLocale(): Promise<"nb" | "en" | null> {
  try {
    return (await currentUser())?.locale ?? null;
  } catch (error) {
    // Next.js control-flow errors (dynamic rendering bailout) must propagate.
    unstable_rethrow(error);
    return null;
  }
}

/** Audits a refusal (`identity.access_denied`); a failing audit write is logged but never turns a denial into access. */
async function denied(user: SessionUser, action: Action): Promise<void> {
  try {
    await recordAccessDenied(getDatabase().db, user, action);
  } catch (error) {
    getLogger().error("audit.write_failed", { event: "identity.access_denied", error });
  }
}

/** For pages: the signed-in user if the policy allows the action, otherwise the no-access page. */
export async function requireUserFor(action: Action): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user, action)) {
    await denied(user, action);
    redirect(`/no-access?action=${encodeURIComponent(action)}`);
  }
  return user;
}

/**
 * For route handlers: 401 without a session, 403 when the policy denies (no redirects for API clients). The mapping
 * is the identity module's `accessStatus`, which the session integration tests exercise (revoke, 8 h, roles.sync).
 */
export async function requireApiUser(action: Action): Promise<SessionUser | Response> {
  const user = await currentUser();
  const status = accessStatus(user, action);
  if (user === null || status === 401) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (status === 403) {
    await denied(user, action);
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  return user;
}
