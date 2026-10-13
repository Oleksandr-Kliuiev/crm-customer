import { randomBytes } from "node:crypto";
import { APP_NAMES, type AppName, createLogger, DATABASE_URL_VARIABLE, type Env } from "@crm/core/platform";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import pg from "pg";
import { ADMIN_URL_VARIABLE } from "../bootstrap/plan.ts";
import { runMigrate } from "../migrate/run.ts";
import { exampleEnv } from "./env.ts";

/**
 * Same image as docker-compose.yml, so tests run against the local major and minor. Pinned by digest (like the
 * Dockerfiles and compose): a re-pushed tag cannot change what CI tests with. Bump tag and digest together.
 */
export const POSTGRES_IMAGE =
  "postgres:17.11-alpine3.24@sha256:b0f9560a2de083e2cc7382e75f808c7381a32852a7ec49117deedb300e552b24";
const DATABASE = "crm";

/** LOGIN role per app, as in `.env.example`; passwords are random per container. */
const LOGIN: Readonly<Record<AppName, string>> = {
  staff: "crm_staff",
  public: "crm_public",
  worker: "crm_worker",
  migrate: "crm_migrate",
};

export interface TestDatabase {
  /** Complete local environment (`.env.example` + this container's URLs), valid for `loadConfig` of every app. */
  readonly env: Env;
  /** Connection URL per app LOGIN role, plus the container superuser as `admin`. */
  readonly urls: Readonly<Record<AppName | "admin", string>>;
  readonly container: StartedPostgreSqlContainer;
  /** Runs `pnpm db:migrate` logic (bootstrap → Graphile Worker → SQL migrations → memberships) again. */
  migrate(): Promise<void>;
  /** Stops and removes the container; safe to call more than once (e.g. to simulate an outage, then in afterAll). */
  stop(): Promise<void>;
}

function devPassword(): string {
  return randomBytes(18).toString("hex");
}

function url(user: string, password: string, host: string, port: number): string {
  return `postgres://${user}:${password}@${host}:${String(port)}/${DATABASE}`;
}

/**
 * Starts a throwaway PostgreSQL 17 container and migrates it exactly like `pnpm db:migrate` does locally.
 * The bootstrap accepts loopback hosts only, so a remote Docker host is not supported.
 */
export async function startTestDatabase(options: { readonly migrate?: boolean } = {}): Promise<TestDatabase> {
  const adminPassword = devPassword();
  const container = await new PostgreSqlContainer(POSTGRES_IMAGE)
    .withDatabase(DATABASE)
    .withUsername("postgres")
    .withPassword(adminPassword)
    .withEnvironment({ POSTGRES_INITDB_ARGS: "--auth-host=scram-sha-256" })
    .start();
  const reportedHost = container.getHost();
  const host = reportedHost === "localhost" ? "127.0.0.1" : reportedHost;
  const port = container.getPort();

  const urls = { admin: url("postgres", adminPassword, host, port) } as Record<AppName | "admin", string>;
  const overrides: Record<string, string> = { LOG_LEVEL: "silent", [ADMIN_URL_VARIABLE]: urls.admin };
  for (const app of APP_NAMES) {
    urls[app] = url(LOGIN[app], devPassword(), host, port);
    overrides[DATABASE_URL_VARIABLE[app]] = urls[app];
  }
  const env = exampleEnv(overrides);
  const logger = createLogger({ level: "silent", service: "migrate" });

  let stopping: Promise<unknown> | undefined;
  const database: TestDatabase = {
    env,
    urls,
    container,
    migrate: () => runMigrate({ env, logger }),
    stop: async () => {
      stopping ??= container.stop();
      await stopping;
    },
  };
  if (options.migrate !== false) await database.migrate();
  return database;
}

/** Runs `fn` with a dedicated client (one session) and always closes it. */
export async function withClient<T>(connectionString: string, fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString, application_name: "crm-int-test" });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}
