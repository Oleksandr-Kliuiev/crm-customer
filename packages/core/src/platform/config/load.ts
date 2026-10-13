import { ConfigError, type ConfigIssue } from "../errors.ts";
import type { LogLevel } from "../logger/levels.ts";
import {
  CLIENT_SECRET_VARIABLE,
  resolveStaffAuth,
  resolveWorkerGraph,
  type StaffAuthConfig,
  type WorkerGraphConfig,
} from "./entra.ts";
import {
  type PublicStorageConfig,
  resolveScanner,
  resolveStorage,
  type ScannerConfig,
  type StaffStorageConfig,
  type WorkerStorageConfig,
} from "./files.ts";
import { parseFrameAncestors } from "./frame-ancestors.ts";
import { parseInto } from "./parse.ts";
import {
  type AppEnv,
  type AppName,
  baseEnvSchema,
  DATABASE_URL_VARIABLE,
  POOL_MAX,
  postgresUrl,
  publicEnvSchema,
  SECRET_VARIABLES,
} from "./schema.ts";
import { type Env, readUtf8, resolveSecrets, withoutFailedSecrets } from "./secrets.ts";

export type { Env } from "./secrets.ts";
export type { EntraClientCredential, StaffAuthConfig, WorkerGraphConfig } from "./entra.ts";
export type { PublicStorageConfig, ScannerConfig, StaffStorageConfig, WorkerStorageConfig } from "./files.ts";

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

export interface StaffConfig extends BaseConfig {
  readonly app: "staff";
  /** Null only locally before Entra is configured; required in test and prod. */
  readonly auth: StaffAuthConfig | null;
  /** `inbox-staff` and `files` (read-only); null only locally without STORAGE_* (downloads answer 404). */
  readonly storage: StaffStorageConfig | null;
}

export interface PublicConfig extends BaseConfig {
  readonly app: "public";
  readonly frameAncestors: readonly string[];
  /** `inbox-public` (written by the upload forms of S2); null only locally without STORAGE_INBOX_PUBLIC_DIR. */
  readonly storage: PublicStorageConfig | null;
}

export interface WorkerConfig extends BaseConfig {
  readonly app: "worker";
  /**
   * Graph access for `roles.sync` and `entra.credentials.check`: the real adapter with the `crm-worker` certificate,
   * the fixture directory (local only), or null locally when Entra is not configured.
   */
  readonly graph: WorkerGraphConfig | null;
  /** Inboxes, quarantine and files; null only locally without STORAGE_* (`files.scan` then fails its precondition). */
  readonly storage: WorkerStorageConfig | null;
  /** clamd, the in-process fake (local only), or null locally without a scanner (files stay pending). */
  readonly scanner: ScannerConfig | null;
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

/**
 * Reads and validates the environment for one app. Secrets may come from `<NAME>_FILE` (outside APP_ENV=local only
 * from there). Throws ConfigError listing every problem at once, so the process fails fast at startup instead of
 * on first use. Messages name variables only, never values, file contents or paths.
 */
export function loadConfig<A extends AppName>(app: A, rawEnv: Env = process.env): ConfigByApp[A] {
  const secretIssues: ConfigIssue[] = [];
  const base = parseInto(baseEnvSchema, rawEnv, secretIssues);
  const appEnv: AppEnv = base?.APP_ENV ?? "prod";
  // The client secret exists only locally; outside local it is refused as a whole (config/entra.ts), not resolved.
  const secretNames = SECRET_VARIABLES[app].filter((name) => appEnv === "local" || name !== CLIENT_SECRET_VARIABLE);
  const secrets = resolveSecrets(rawEnv, secretNames, appEnv, secretIssues);
  const env = secrets.env;

  const issues: ConfigIssue[] = [];
  const database = resolveDatabase(app, env, issues);
  const auth = app === "staff" ? resolveStaffAuth(appEnv, env, rawEnv, issues, readUtf8) : null;
  const graph = app === "worker" ? resolveWorkerGraph(appEnv, env, issues, readUtf8) : null;
  const staffStorage = app === "staff" ? resolveStorage("staff", appEnv, env, issues) : null;
  const publicStorage = app === "public" ? resolveStorage("public", appEnv, env, issues) : null;
  const workerStorage = app === "worker" ? resolveStorage("worker", appEnv, env, issues) : null;
  const scanner = app === "worker" ? resolveScanner(appEnv, env, issues) : null;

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
    staff: () => ({ ...common, app: "staff", auth: auth ?? null, storage: staffStorage }),
    public: () => ({ ...common, app: "public", frameAncestors, storage: publicStorage }),
    worker: () => ({ ...common, app: "worker", graph: graph ?? null, storage: workerStorage, scanner }),
    migrate: () => ({ ...common, app: "migrate" }),
  };
  // TypeScript cannot narrow a mapped lookup by a generic key; the map above is exhaustive per app.
  const config = (byApp[app] as () => ConfigByApp[A])();
  Object.freeze(config);
  return config;
}
