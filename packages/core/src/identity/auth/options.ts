import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { BetterAuthOptions } from "better-auth";
import type { MicrosoftEntraIDProfile } from "better-auth/social-providers";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { createClientAssertionSigner } from "@crm/integrations/entra";
import { type EntraClientCredential, type Logger, uuidv7 } from "../../platform/index.ts";
import { ClaimsError } from "../claims.ts";
import { identitySchema } from "../schema.ts";
import { recordRolesChange, recordSignIn, storedRoles } from "./audit-events.ts";
import { createFingerprint } from "./fingerprint.ts";
import { createIdTokenVerifier } from "./id-token.ts";
import { previousRoles, rememberPreviousRoles, rememberVerifiedIdentity, verifiedIdentity } from "./sign-in-scope.ts";

/** Absolute session lifetime (contracts §4); never extended by activity. */
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

export const AUTH_BASE_PATH = "/api/auth";

/** Scopes requested from Entra (backlog item 6): no `User.Read`, no `offline_access`, so no refresh token. */
export const ENTRA_SCOPES = ["openid", "profile", "email"] as const;

export interface IdentityAuthSettings {
  readonly db: NodePgDatabase;
  readonly logger: Logger;
  readonly secret: string;
  /** Public origin of apps/staff, e.g. https://crm.example.no. */
  readonly baseUrl: string;
  readonly tenantId: string;
  readonly clientId: string;
  /** Certificate (`private_key_jwt`, D24) or, with APP_ENV=local only, a client secret (config enforces this). */
  readonly credential: EntraClientCredential;
  readonly authority: string;
}

/**
 * Better Auth's `clientSecret` or `clientAssertion` (mutually exclusive). The assertion comes from the project's
 * signer (`x5t#S256` header, PS256), not Better Auth's built-in one, which sets only `kid` (feasibility §3.1).
 */
function clientAuthentication(credential: EntraClientCredential) {
  if (credential.kind === "secret") return { clientSecret: credential.clientSecret };
  const sign = createClientAssertionSigner(credential.certificate);
  return {
    clientAssertion: ({ clientId, tokenEndpoint }: { clientId: string; tokenEndpoint: string }) =>
      sign({ clientId, tokenEndpoint }),
  };
}

/** Fields only the server sets (backlog item 1): rejected from every user-input path of Better Auth. */
const SERVER_OWNED = [
  "entraOid",
  "tenantId",
  "roles",
  "isGuest",
  "active",
  "rolesSyncedAt",
  "lastLoginAt",
  "deactivatedAt",
] as const;

/** Fields a sign-in never changes either: the Entra keys are the lookup, `active` belongs to roles.sync. */
const NEVER_ON_SIGN_IN = ["entraOid", "tenantId", "active", "deactivatedAt"] as const;

/**
 * Better Auth merges a hook's `data` into the original write, so stripping keys has no effect: a write that carries
 * a server-owned field is refused as a whole instead (backlog item 1, second layer behind `input: false`).
 */
function carriesAny(data: Record<string, unknown>, fields: readonly string[]): boolean {
  return fields.some((field) => data[field] !== undefined);
}

/** Provider tokens and passwords are never persisted (contracts §1.1); the CHECK on `accounts` backs this up. */
function withoutSecrets(data: Record<string, unknown>): Record<string, unknown> {
  return {
    ...data,
    accessToken: null,
    refreshToken: null,
    idToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
    password: null,
  };
}

export function buildAuthOptions(settings: IdentityAuthSettings) {
  const { logger } = settings;
  const verifyIdToken = createIdTokenVerifier(settings);
  const fingerprint = createFingerprint(settings.secret);

  return {
    appName: "CRM",
    baseURL: settings.baseUrl,
    basePath: AUTH_BASE_PATH,
    secret: settings.secret,
    trustedOrigins: [settings.baseUrl],
    telemetry: { enabled: false },
    logger: {
      level: "warn",
      // Only Better Auth's message: its extra arguments can carry profiles or e-mail addresses.
      log: (level, message) => {
        if (level === "error") logger.error("auth.library", { detail: message });
        else logger.warn("auth.library", { detail: message });
      },
    },
    database: drizzleAdapter(settings.db, { provider: "pg", schema: identitySchema, transaction: true }),
    advanced: {
      database: { generateId: () => uuidv7() },
      cookiePrefix: "crm",
      useSecureCookies: settings.baseUrl.startsWith("https://"),
    },
    onAPIError: { errorURL: `${settings.baseUrl}/sign-in` },
    // Better Auth's default allows 3 sign-in starts per 10 s per IP, which locks out colleagues behind one office NAT
    // at 9:00. Starting a sign-in only redirects to Entra (which has its own protection), so allow 30 per minute.
    rateLimit: { customRules: { "/sign-in/social": { window: 60, max: 30 } } },
    emailAndPassword: { enabled: false },
    user: {
      modelName: "users",
      fields: { name: "displayName" },
      changeEmail: { enabled: false },
      deleteUser: { enabled: false },
      // `required: false`: Better Auth checks required fields before the create hook fills them; the NOT NULL
      // constraints of `users` still reject a row without them.
      additionalFields: {
        entraOid: { type: "string", input: false, required: false },
        tenantId: { type: "string", input: false, required: false },
        roles: { type: "string[]", input: false, required: false },
        isGuest: { type: "boolean", input: false, required: false },
        active: { type: "boolean", input: false, required: false },
        locale: { type: "string", input: false, required: false },
        rolesSyncedAt: { type: "date", input: false, required: false },
        lastLoginAt: { type: "date", input: false, required: false },
        deactivatedAt: { type: "date", input: false, required: false },
      },
    },
    session: {
      modelName: "sessions",
      fields: { ipAddress: "ipHash", userAgent: "userAgentHash" },
      expiresIn: SESSION_TTL_SECONDS,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    account: {
      modelName: "accounts",
      accountLinking: { enabled: false, disableImplicitLinking: true },
      encryptOAuthTokens: false,
      storeAccountCookie: false,
    },
    verification: { modelName: "verifications" },
    socialProviders: {
      microsoft: {
        clientId: settings.clientId,
        ...clientAuthentication(settings.credential),
        tenantId: settings.tenantId,
        authority: settings.authority,
        disableDefaultScope: true,
        scope: [...ENTRA_SCOPES],
        disableProfilePhoto: true,
        disableIdTokenSignIn: true,
        overrideUserInfoOnSignIn: true,
        getUserInfo: async (tokens) => {
          if (tokens.idToken === undefined) return null;
          try {
            const identity = await verifyIdToken(tokens.idToken);
            rememberVerifiedIdentity(identity);
            return {
              user: { name: identity.displayName, email: identity.email, emailVerified: false },
              // Only the account key and tenant: Better Auth passes this record on as the "raw profile".
              data: { oid: identity.oid, tid: identity.tenantId } as Partial<MicrosoftEntraIDProfile> as MicrosoftEntraIDProfile,
            };
          } catch (error) {
            const reason = error instanceof ClaimsError ? error.code : error instanceof Error ? error.name : "unknown";
            logger.warn("auth.id_token_rejected", { reason });
            return null;
          }
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: (user) => {
            const identity = verifiedIdentity();
            if (identity === null || carriesAny(user, SERVER_OWNED)) return Promise.resolve(false);
            const now = new Date();
            return Promise.resolve({
              data: {
                ...user,
                name: identity.displayName,
                email: identity.email,
                emailVerified: false,
                entraOid: identity.oid,
                tenantId: identity.tenantId,
                roles: [...identity.roles],
                isGuest: identity.isGuest,
                active: true,
                rolesSyncedAt: now,
                lastLoginAt: now,
              },
            });
          },
          after: async (user) => {
            const identity = verifiedIdentity();
            if (identity !== null) await recordRolesChange(settings.db, user.id, [], identity.roles, "sign_in");
          },
        },
        update: {
          before: async (data) => {
            const identity = verifiedIdentity();
            // Outside a verified sign-in nothing may touch authorization fields; `active` never changes on sign-in.
            if (carriesAny(data, identity === null ? SERVER_OWNED : NEVER_ON_SIGN_IN)) {
              logger.warn("auth.user_update_refused", { signIn: identity !== null });
              return false;
            }
            if (identity === null) return { data };
            const stored = await storedRoles(settings.db, identity);
            if (stored !== null) rememberPreviousRoles(stored);
            const now = new Date();
            return {
              data: {
                ...data,
                emailVerified: false,
                roles: [...identity.roles],
                isGuest: identity.isGuest,
                rolesSyncedAt: now,
                lastLoginAt: now,
              },
            };
          },
          after: async (user) => {
            const identity = verifiedIdentity();
            const before = previousRoles();
            if (identity !== null && before !== null) {
              await recordRolesChange(settings.db, user.id, before, identity.roles, "sign_in");
            }
          },
        },
      },
      account: {
        create: { before: (account) => Promise.resolve({ data: withoutSecrets(account) }) },
        update: { before: (account) => Promise.resolve({ data: withoutSecrets(account) }) },
      },
      session: {
        create: {
          before: (session) => {
            // Sessions are created only by a verified Entra sign-in (all other sign-in endpoints are disabled).
            if (verifiedIdentity() === null) return Promise.resolve(false);
            return Promise.resolve({
              data: {
                ...session,
                ipAddress: fingerprint(session.ipAddress),
                userAgent: fingerprint(session.userAgent),
              },
            });
          },
          after: async (session) => {
            const identity = verifiedIdentity();
            if (identity !== null) await recordSignIn(settings.db, session.userId, session.id, identity.isGuest);
          },
        },
      },
    },
  } satisfies BetterAuthOptions;
}
