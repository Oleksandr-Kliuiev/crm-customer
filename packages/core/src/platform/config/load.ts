import type { z } from "zod";
import { ConfigError, type ConfigIssue } from "../errors.ts";
import type { LogLevel } from "../logger/levels.ts";
import { parseFrameAncestors } from "./frame-ancestors.ts";
import {
  type AppEnv,
  type AppName,
  baseEnvSchema,
  blobEnvSchema,
  DATABASE_URL_VARIABLE,
  ENTRA_AUTHORITY,
  EXAMPLE_AUTH_SECRET,
  type GraphAdapterKind,
  POOL_MAX,
  postgresUrl,
  publicEnvSchema,
  staffAuthEnvSchema,
  workerEnvSchema,
} from "./schema.ts";

export type Env = Readonly<Record<string, string | undefined>>;

/** Local password connection (APP_ENV=local only). */
export interface DatabaseUrlConfig {
  readonly kind: "url";
  readonly url: string;
  readonly poolMax: number;
}

/** Azure: password is an Entra token obtained through the user-assigned managed identity. */
export interface DatabaseEntraConfig {
  readonly kind: "entra";
  readonly host: string;
  readonly database: string;
  readonly user: string;
  readonly managedIdentityClientId: string;
  readonly poolMax: number;
}

export type DatabaseConfig = DatabaseUrlConfig | DatabaseEntraConfig;

interface BaseConfig {
  readonly appEnv: AppEnv;
  readonly logLevel: LogLevel;
  readonly appInsightsConnectionString: string | null;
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
  readonly blobAccountUrl: string;
  /** Null only locally before Entra is configured; required in test and prod. */
  readonly auth: StaffAuthConfig | null;
}

export interface PublicConfig extends BaseConfig {
  readonly app: "public";
  readonly blobAccountUrl: string;
  readonly frameAncestors: readonly string[];
}

export interface WorkerConfig extends BaseConfig {
  readonly app: "worker";
  readonly blobAccountUrl: string;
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

function resolveDatabase(app: AppName, appEnv: AppEnv, env: Env, issues: ConfigIssue[]): DatabaseConfig | undefined {
  const variable = DATABASE_URL_VARIABLE[app];
  const rawUrl = env[variable]?.trim() ?? "";
  if (rawUrl !== "") {
    if (appEnv !== "local") {
      issues.push({ variable, message: "is only allowed with APP_ENV=local (Azure uses Entra tokens)" });
      return undefined;
    }
    const url = postgresUrl.safeParse(rawUrl);
    if (!url.success) {
      issues.push({ variable, message: "must be a postgres:// URL" });
      return undefined;
    }
    return { kind: "url", url: url.data, poolMax: POOL_MAX[app] };
  }

  const entraVariables = ["PGHOST", "PGDATABASE", "PGUSER", "AZURE_CLIENT_ID"] as const;
  const missing = entraVariables.filter((name) => (env[name]?.trim() ?? "") === "");
  if (missing.length > 0) {
    const hint = appEnv === "local" ? `set ${variable}, or ` : "";
    issues.push({ variable: missing.join(", "), message: `${hint}is required for the database connection` });
    return undefined;
  }
  const [host, database, user, clientId] = entraVariables.map((name) => env[name]?.trim() ?? "");
  return {
    kind: "entra",
    host: host ?? "",
    database: database ?? "",
    user: user ?? "",
    managedIdentityClientId: clientId ?? "",
    poolMax: POOL_MAX[app],
  };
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
  if (appEnv === "prod" && values.BETTER_AUTH_URL?.startsWith("https://") !== true) {
    issues.push({ variable: "BETTER_AUTH_URL", message: "must use https in prod" });
    return undefined;
  }
  const authority = parsed.ENTRA_AUTHORITY ?? ENTRA_AUTHORITY;
  // Invariant 8: a test sign-in provider exists only locally; test and prod always sign in through Entra ID.
  if (appEnv !== "local" && authority !== ENTRA_AUTHORITY) {
    issues.push({ variable: "ENTRA_AUTHORITY", message: `must be unset or ${ENTRA_AUTHORITY} outside APP_ENV=local` });
    return undefined;
  }
  if (appEnv !== "local" && values.BETTER_AUTH_SECRET === EXAMPLE_AUTH_SECRET) {
    issues.push({ variable: "BETTER_AUTH_SECRET", message: "must not be the .env.example placeholder" });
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
 * Reads and validates the environment for one app. Throws ConfigError listing every problem at once,
 * so the process fails fast at startup instead of on first use.
 */
export function loadConfig<A extends AppName>(app: A, env: Env = process.env): ConfigByApp[A] {
  const issues: ConfigIssue[] = [];
  const base = parseInto(baseEnvSchema, env, issues);
  const appEnv = base?.APP_ENV ?? "prod";
  const database = resolveDatabase(app, appEnv, env, issues);
  const blob = app === "migrate" ? undefined : parseInto(blobEnvSchema, env, issues);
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

  if (issues.length > 0 || base === undefined || database === undefined) throw new ConfigError(app, issues);

  const common: BaseConfig = {
    appEnv: base.APP_ENV,
    logLevel: base.LOG_LEVEL,
    appInsightsConnectionString: base.APPLICATIONINSIGHTS_CONNECTION_STRING ?? null,
    database: Object.freeze(database),
  };
  const blobAccountUrl = blob?.BLOB_ACCOUNT_URL ?? "";
  const byApp: { [K in AppName]: () => ConfigByApp[K] } = {
    staff: () => ({ ...common, app: "staff", blobAccountUrl, auth: auth ?? null }),
    public: () => ({ ...common, app: "public", blobAccountUrl, frameAncestors }),
    worker: () => ({ ...common, app: "worker", blobAccountUrl, graphAdapter }),
    migrate: () => ({ ...common, app: "migrate" }),
  };
  // TypeScript cannot narrow a mapped lookup by a generic key; the map above is exhaustive per app.
  const config = (byApp[app] as () => ConfigByApp[A])();
  Object.freeze(config);
  return config;
}
