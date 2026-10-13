import {
  ADMIN_URL_VARIABLE,
  APP_NAMES,
  type AppName,
  BOOTSTRAP_SECRET_VARIABLES,
  ConfigError,
  type ConfigIssue,
  DATABASE_URL_VARIABLE,
  type Env,
  requireSecrets,
} from "@crm/core/platform";
import { GROUP_ROLE, isSafeRoleName } from "../roles.ts";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
const RESERVED_LOGINS = new Set(["postgres", ...Object.values(GROUP_ROLE)]);

export interface LoginRoleSpec {
  readonly app: AppName;
  /** LOGIN role, e.g. crm_staff; taken from the user name in the app's DATABASE_URL_*. */
  readonly login: string;
  /** Dev-only password from the same URL; set when the role is created. */
  readonly password: string;
  /** Group role the login becomes a member of (app_staff, ..., migrator). */
  readonly group: string;
}

export interface BootstrapPlan {
  readonly adminUrl: string;
  readonly database: string;
  readonly logins: readonly LoginRoleSpec[];
}

interface ParsedUrl {
  readonly user: string;
  readonly password: string;
  readonly database: string;
}

function parseLocalUrl(variable: string, env: Env, issues: ConfigIssue[]): ParsedUrl | undefined {
  const raw = env[variable]?.trim() ?? "";
  if (raw === "") {
    issues.push({ variable, message: "is required for the local database bootstrap" });
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    issues.push({ variable, message: "must be a postgres:// URL" });
    return undefined;
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    issues.push({ variable, message: "must be a postgres:// URL" });
    return undefined;
  }
  if (!LOOPBACK_HOSTS.has(url.hostname)) {
    issues.push({ variable, message: "must point to a loopback host (the bootstrap is local only)" });
    return undefined;
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (database === "") {
    issues.push({ variable, message: "must name a database" });
    return undefined;
  }
  return { user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), database };
}

/**
 * Builds the local bootstrap plan from the environment; the URLs may come from `<NAME>_FILE` (only file reads, no
 * other I/O). Error messages name variables only, never their values. Refuses to run outside APP_ENV=local: the
 * production-like stack gets its own bootstrap entry point (S1.3 step 4).
 */
export function planLocalBootstrap(rawEnv: Env): BootstrapPlan {
  const issues: ConfigIssue[] = [];
  if (rawEnv["APP_ENV"] !== "local") {
    issues.push({ variable: "APP_ENV", message: "must be local: this bootstrap is for pnpm db:migrate only" });
    throw new ConfigError("migrate", issues);
  }
  const env = requireSecrets("migrate", rawEnv, BOOTSTRAP_SECRET_VARIABLES);
  const admin = parseLocalUrl(ADMIN_URL_VARIABLE, env, issues);
  const logins: LoginRoleSpec[] = [];
  const seen = new Set<string>();
  for (const app of APP_NAMES) {
    const variable = DATABASE_URL_VARIABLE[app];
    const parsed = parseLocalUrl(variable, env, issues);
    if (parsed === undefined) continue;
    if (!isSafeRoleName(parsed.user) || RESERVED_LOGINS.has(parsed.user)) {
      issues.push({ variable, message: "user must be a lowercase role name that is not postgres or a group role" });
    } else if (seen.has(parsed.user)) {
      issues.push({ variable, message: "user must differ from the other apps' users" });
    }
    if (parsed.password === "") issues.push({ variable, message: "must contain a password" });
    if (admin !== undefined && parsed.database !== admin.database) {
      issues.push({ variable, message: `must use the same database as ${ADMIN_URL_VARIABLE}` });
    }
    seen.add(parsed.user);
    logins.push({ app, login: parsed.user, password: parsed.password, group: GROUP_ROLE[app] });
  }
  if (issues.length > 0 || admin === undefined) throw new ConfigError("migrate", issues);
  return { adminUrl: env[ADMIN_URL_VARIABLE]?.trim() ?? "", database: admin.database, logins };
}
