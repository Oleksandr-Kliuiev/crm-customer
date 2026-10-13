import { betterAuth } from "better-auth";
import { recordSignOut } from "./audit-events.ts";
import { AUTH_BASE_PATH, buildAuthOptions, type IdentityAuthSettings } from "./options.ts";
import { runInAuthScope } from "./sign-in-scope.ts";

/**
 * The only Better Auth endpoints reachable over HTTP (backlog item 1). Everything else — e-mail/password, profile
 * and e-mail changes, account linking, session listing, token endpoints — answers 404 before the library sees it.
 */
export const AUTH_ENDPOINTS: readonly string[] = [
  "POST /sign-in/social",
  "GET /callback/microsoft",
  "POST /sign-out",
];

export interface SessionRef {
  readonly sessionId: string;
  readonly userId: string;
  readonly expiresAt: Date;
}

export interface IdentityAuth {
  /** Route handler for `/api/auth/*` (apps/staff `app/api/auth/[...all]/route.ts`). */
  handler(request: Request): Promise<Response>;
  /** Validates the session cookie against the database (no cookie cache, no refresh). Null when absent or expired. */
  getSession(headers: Headers): Promise<SessionRef | null>;
}

function endpointOf(request: Request): string | null {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith(`${AUTH_BASE_PATH}/`)) return null;
  return `${request.method.toUpperCase()} ${pathname.slice(AUTH_BASE_PATH.length)}`;
}

export function createIdentityAuth(settings: IdentityAuthSettings): IdentityAuth {
  const auth = betterAuth(buildAuthOptions(settings));

  async function getSession(headers: Headers): Promise<SessionRef | null> {
    const result = await auth.api.getSession({
      headers,
      query: { disableCookieCache: true, disableRefresh: true },
    });
    if (result === null) return null;
    return { sessionId: result.session.id, userId: result.user.id, expiresAt: result.session.expiresAt };
  }

  /** Sign-out is audited here: Better Auth deletes the session row, so the session is resolved before. */
  async function signOut(request: Request): Promise<Response> {
    const session = await getSession(request.headers);
    const response = await auth.handler(request);
    if (session !== null && response.ok) await recordSignOut(settings.db, session.userId, session.sessionId);
    return response;
  }

  return {
    handler(request) {
      const endpoint = endpointOf(request);
      if (endpoint === null || !AUTH_ENDPOINTS.includes(endpoint)) {
        return Promise.resolve(Response.json({ error: "not_found" }, { status: 404 }));
      }
      return runInAuthScope(() => (endpoint === "POST /sign-out" ? signOut(request) : auth.handler(request)));
    },
    getSession,
  };
}
