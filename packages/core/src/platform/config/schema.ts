import { z } from "zod";
import { LOG_LEVELS } from "../logger/levels.ts";

export const APP_NAMES = ["staff", "public", "worker", "migrate"] as const;
export type AppName = (typeof APP_NAMES)[number];

export const APP_ENVS = ["local", "test", "prod"] as const;
export type AppEnv = (typeof APP_ENVS)[number];

/** Connection pool sizes per app (S1-contracts §6). */
export const POOL_MAX: Readonly<Record<AppName, number>> = { staff: 5, public: 3, worker: 4, migrate: 2 };

/** Per-app connection string (a secret: `<NAME>_FILE` outside APP_ENV=local; S1.3 §5). */
export const DATABASE_URL_VARIABLE: Readonly<Record<AppName, string>> = {
  staff: "DATABASE_URL_STAFF",
  public: "DATABASE_URL_PUBLIC",
  worker: "DATABASE_URL_WORKER",
  migrate: "DATABASE_URL_MIGRATE",
};

/** Superuser connection for the role bootstrap only (loopback locally, Unix socket in the stack). */
export const ADMIN_URL_VARIABLE = "DATABASE_URL_ADMIN";

/**
 * Secret variables per app (S1.3 §5): each one may be given as `<NAME>_FILE` (file content, trailing newline
 * removed); outside APP_ENV=local only the file form is accepted (AGENTS invariant 4). An app resolves only its own.
 */
export const SECRET_VARIABLES: Readonly<Record<AppName, readonly string[]>> = {
  // ENTRA_CLIENT_SECRET is accepted only with APP_ENV=local (S1.3 §5); outside it, config/entra.ts refuses it.
  staff: [DATABASE_URL_VARIABLE.staff, "BETTER_AUTH_SECRET", "ENTRA_CLIENT_SECRET"],
  public: [DATABASE_URL_VARIABLE.public],
  worker: [DATABASE_URL_VARIABLE.worker],
  migrate: [DATABASE_URL_VARIABLE.migrate],
};

/** The role bootstrap creates every app's LOGIN role, so it reads all database URLs plus the superuser one. */
export const BOOTSTRAP_SECRET_VARIABLES: readonly string[] = [...Object.values(DATABASE_URL_VARIABLE), ADMIN_URL_VARIABLE];

/** Empty strings in env files mean "not set". */
const optionalText = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).optional(),
);

const httpUrl = (message: string) =>
  z.url({ protocol: /^https?$/, error: message }).transform((value) => value.replace(/\/+$/, ""));

const postgresUrl = z.url({ protocol: /^postgres(ql)?$/, error: "must be a postgres:// URL" });

/** Shared variables (S1.3 §5). Values never appear in error messages. */
export const baseEnvSchema = z.object({
  APP_ENV: z.enum(APP_ENVS, { error: `must be one of: ${APP_ENVS.join(", ")}` }),
  LOG_LEVEL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.enum(LOG_LEVELS, { error: `must be one of: ${LOG_LEVELS.join(", ")}` }).default("info"),
  ),
});

export const staffAuthEnvSchema = z.object({
  BETTER_AUTH_SECRET: optionalText.pipe(z.string().min(32, "must be at least 32 characters").optional()),
  BETTER_AUTH_URL: optionalText.pipe(httpUrl("must be an http(s) URL").optional()),
  ENTRA_TENANT_ID: optionalText.pipe(z.guid("must be a GUID").optional()),
  ENTRA_CLIENT_ID: optionalText.pipe(z.guid("must be a GUID").optional()),
  ENTRA_CLIENT_SECRET: optionalText,
  /**
   * Sign-in authority without the tenant segment. Unset means Microsoft Entra ID. Any other value (the local mock
   * OIDC provider, packages/oidc-mock) is accepted only with APP_ENV=local, so test and prod always use Entra.
   */
  ENTRA_AUTHORITY: optionalText.pipe(httpUrl("must be an http(s) URL").optional()),
});

/** The real Entra ID authority (S1-contracts §5: staff → Entra ID is an allowed outbound call). */
export const ENTRA_AUTHORITY = "https://login.microsoftonline.com";

/**
 * Placeholder secret committed in `.env.example` for the local mock sign-in. It signs only local cookies and is
 * rejected outside APP_ENV=local.
 */
export const EXAMPLE_AUTH_SECRET = "local-only-better-auth-secret-never-deploy-00000";

/**
 * Prefix shared by every auth-secret placeholder ever committed to `.env.example`, the superseded S1.2 value
 * included (all public in git history). Outside APP_ENV=local any secret with this prefix is rejected, so a renamed
 * placeholder must keep it (`env-example.test.ts` checks the current one).
 */
export const PLACEHOLDER_AUTH_SECRET_PREFIX = "local-only-better-auth-secret-";

export const GRAPH_ADAPTERS = ["entra", "fake"] as const;
export type GraphAdapterKind = (typeof GRAPH_ADAPTERS)[number];

/** The real Microsoft Graph origin (S1-contracts §5: worker → Graph is an allowed outbound call). */
export const GRAPH_BASE_URL = "https://graph.microsoft.com";

/**
 * Worker: Microsoft Graph adapter for `roles.sync` and `entra.credentials.check`; `fake` (fixture directory) only
 * with APP_ENV=local. The `entra` adapter authenticates as `crm-worker` with a certificate (D24).
 */
export const workerEnvSchema = z.object({
  GRAPH_ADAPTER: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.enum(GRAPH_ADAPTERS, { error: `must be one of: ${GRAPH_ADAPTERS.join(", ")}` }).default("entra"),
  ),
  ENTRA_TENANT_ID: optionalText.pipe(z.guid("must be a GUID").optional()),
  ENTRA_STAFF_CLIENT_ID: optionalText.pipe(z.guid("must be a GUID").optional()),
  ENTRA_WORKER_CLIENT_ID: optionalText.pipe(z.guid("must be a GUID").optional()),
  /** Like staff: anything but Entra ID only with APP_ENV=local (the mock). */
  ENTRA_AUTHORITY: optionalText.pipe(httpUrl("must be an http(s) URL").optional()),
  /** Anything but GRAPH_BASE_URL only with APP_ENV=local (the Graph stub of the mock). */
  GRAPH_BASE_URL: optionalText.pipe(httpUrl("must be an http(s) URL").optional()),
});

export const publicEnvSchema = z.object({
  PUBLIC_FRAME_ANCESTORS: z.string({ error: "is required" }).trim().min(1, "is required"),
});

export { optionalText, postgresUrl };
