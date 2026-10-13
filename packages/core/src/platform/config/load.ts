import type { z } from "zod";
import { ConfigError, type ConfigIssue } from "../errors.ts";
import type { LogLevel } from "../logger/levels.ts";
import { parseFrameAncestors } from "./frame-ancestors.ts";
import {
  type AppEnv,
  type AppName,
  baseEnvSchema,
  DATABASE_URL_VARIABLE,
  ENTRA_AUTHORITY,
  type GraphAdapterKind,
  KNOWN_PLACEHOLDER_AUTH_SECRETS,
  POOL_MAX,
  postgresUrl,
  publicEnvSchema,
  SECRET_VARIABLES,
  staffAuthEnvSchema,
  workerEnvSchema,
} from "./schema.ts";
import { type Env, resolveSecrets, withoutFailedSecrets } from "./secrets.ts";

export type { Env } from "./secrets.ts";

/**
 * The app's own connection (S1.3 §5: one form for every environment). The URL carries the LOGIN role's password,
 * so outside APP_ENV=local it comes only from `DATABASE_URL_<APP>_FILE`.
 */
export interface DatabaseConfig {
  readonly url: string;
  readonly poolMax: number;
}

interface BaseConfig {
  readonly appEnv: AppEnv;
  readonly logLevel: LogLevel;
  readonly database: DatabaseConfig;
}

export interface StaffAuthConfig {
  readonly secret: string;
  readonly url: string;
  readonly tenantId: string;
  readonly clientId: string;
  readonly clientSecret: string;
  /** Without the tenant segment: Entra ID, or the local mock OIDC provider (APP_ENV=local only). */
  readonly authority: string;
}

export interface StaffConfig extends BaseConfig {
  readonly app: "staff";
  /** Null only locally before Entra is configured; required in test and prod. */
  readonly auth: StaffAuthConfig | null;
}

export interface PublicConfig extends BaseConfig {
  readonly app: "public";
  readonly frameAncestors: readonly string[];
}

export interface WorkerConfig extends BaseConfig {
  readonly app: "worker";
  /** Graph adapter for `roles.sync`: the real one (S1.3) or the fixture directory (local only). */
  readonly graphAdapter: GraphAdapterKind;
}

export interface MigrateConfig extends BaseConfig {
  readonly app: "migrate";
}

export interface ConfigByApp {
  staff: StaffConfig;
  public: PublicConfig;
  worker: WorkerConfig;
  migrate: MigrateConfig;
}

function parseInto<T>(schema: z.ZodType<T>, env: Env, issues: ConfigIssue[]): T | undefined {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    issues.push({ variable: String(issue.path[0] ?? "(env)"), message: issue.message });
  }
  return undefined;
}

function resolveDatabase(app: AppName, env: Env, issues: ConfigIssue[]): DatabaseConfig | undefined {
  const variable = DATABASE_URL_VARIABLE[app];
  const rawUrl = env[variable]?.trim() ?? "";
  if (rawUrl === "") {
    issues.push({ variable, message: `is required (or ${variable}_FILE)` });
    return undefined;
  }
  const url = postgresUrl.safeParse(rawUrl);
  if (!url.success) {
    issues.push({ variable, message: "must be a postgres:// URL" });
    return undefined;
  }
  return { url: url.data, poolMax: POOL_MAX[app] };
}

function resolveStaffAuth(appEnv: AppEnv, env: Env, issues: ConfigIssue[]): StaffAuthConfig | null | undefined {
  const parsed = parseInto(staffAuthEnvSchema, env, issues);
  if (parsed === undefined) return undefined;
  const values = {
    BETTER_AUTH_SECRET: parsed.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: parsed.BETTER_AUTH_URL,
    ENTRA_TENANT_ID: parsed.ENTRA_TENANT_ID,
    ENTRA_CLIENT_ID: parsed.ENTRA_CLIENT_ID,
    ENTRA_CLIENT_SECRET: parsed.ENTRA_CLIENT_SECRET,
  };
  const missing = Object.entries(values)
    .filter(([, value]) => value === undefined)
    .map(([name]) => name);
  const allMissing = missing.length === Object.keys(values).length;
  if (appEnv === "local" && allMissing) return null;
  if (missing.length > 0) {
    const scope = appEnv === "local" ? "is required once any auth variable is set" : "is required";
    issues.push({ variable: missing.join(", "), message: scope });
    return undefined;
  }
  if (appEnv !== "local" && values.BETTER_AUTH_URL?.startsWith("https://") !== true) {
    issues.push({ variable: "BETTER_AUTH_URL", message: "must use https outside APP_ENV=local" });
    return undefined;
  }
  const authority = parsed.ENTRA_AUTHORITY ?? ENTRA_AUTHORITY;
  // Invariant 8: a test sign-in provider exists only locally; test and prod always sign in through Entra ID.
  if (appEnv !== "local" && authority !== ENTRA_AUTHORITY) {
    issues.push({ variable: "ENTRA_AUTHORITY", message: `must be unset or ${ENTRA_AUTHORITY} outside APP_ENV=local` });
    return undefined;
  }
  if (appEnv !== "local" && KNOWN_PLACEHOLDER_AUTH_SECRETS.includes(values.BETTER_AUTH_SECRET ?? "")) {
    issues.push({ variable: "BETTER_AUTH_SECRET", message: "must not be a .env.example placeholder" });
    return undefined;
  }
  return {
    authority,
    secret: values.BETTER_AUTH_SECRET ?? "",
    url: values.BETTER_AUTH_URL ?? "",
    tenantId: values.ENTRA_TENANT_ID ?? "",
    clientId: values.ENTRA_CLIENT_ID ?? "",
    clientSecret: values.ENTRA_CLIENT_SECRET ?? "",
  };
}

/**
 * Reads and validates the environment for one app. Secrets may come from `<NAME>_FILE` (outside APP_ENV=local only
 * from there). Throws ConfigError listing every problem at once, so the process fails fast at startup instead of
 * on first use. Messages name variables only, never values, file contents or paths.
 */
export function loadConfig<A extends AppName>(app: A, rawEnv: Env = process.env): ConfigByApp[A] {
  const secretIssues: ConfigIssue[] = [];
  const base = parseInto(baseEnvSchema, rawEnv, secretIssues);
  const appEnv = base?.APP_ENV ?? "prod";
  const secrets = resolveSecrets(rawEnv, SECRET_VARIABLES[app], appEnv, secretIssues);
  const env = secrets.env;

  const issues: ConfigIssue[] = [];
  const database = resolveDatabase(app, env, issues);
  const auth = app === "staff" ? resolveStaffAuth(appEnv, env, issues) : null;
  let graphAdapter: GraphAdapterKind = "entra";
  if (app === "worker") {
    const parsed = parseInto(workerEnvSchema, env, issues);
    if (parsed?.GRAPH_ADAPTER === "fake" && appEnv !== "local") {
      issues.push({ variable: "GRAPH_ADAPTER", message: "fake is only allowed with APP_ENV=local" });
    } else if (parsed !== undefined) graphAdapter = parsed.GRAPH_ADAPTER;
  }

  let frameAncestors: readonly string[] = [];
  if (app === "public") {
    const parsed = parseInto(publicEnvSchema, env, issues);
    if (parsed !== undefined) {
      const result = parseFrameAncestors(parsed.PUBLIC_FRAME_ANCESTORS, appEnv === "local");
      if (result.ok) frameAncestors = Object.freeze([...result.sources]);
      else issues.push({ variable: "PUBLIC_FRAME_ANCESTORS", message: result.message });
    }
  }

  const allIssues = [...secretIssues, ...withoutFailedSecrets(issues, secrets.failed)];
  if (allIssues.length > 0 || base === undefined || database === undefined) throw new ConfigError(app, allIssues);

  const common: BaseConfig = {
    appEnv: base.APP_ENV,
    logLevel: base.LOG_LEVEL,
    database: Object.freeze(database),
  };
  const byApp: { [K in AppName]: () => ConfigByApp[K] } = {
    staff: () => ({ ...common, app: "staff", auth: auth ?? null }),
    public: () => ({ ...common, app: "public", frameAncestors }),
    worker: () => ({ ...common, app: "worker", graphAdapter }),
    migrate: () => ({ ...common, app: "migrate" }),
  };
  // TypeScript cannot narrow a mapped lookup by a generic key; the map above is exhaustive per app.
  const config = (byApp[app] as () => ConfigByApp[A])();
  Object.freeze(config);
  return config;
}
