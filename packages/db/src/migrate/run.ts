import { fileURLToPath } from "node:url";
import { type Env, loadConfig, type Logger } from "@crm/core/platform";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate as drizzleMigrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { grantAppMemberships, prepareRoles } from "../bootstrap/apply.ts";
import { type BootstrapPlan, planLocalBootstrap } from "../bootstrap/plan.ts";
import { createPool, type EntraTokenProvider } from "../client.ts";
import { MIGRATOR_ROLE } from "../roles.ts";
import { migrateGraphileWorker } from "./graphile.ts";

export const MIGRATIONS_FOLDER = fileURLToPath(new URL("../../migrations", import.meta.url));
export const DRIZZLE_MIGRATIONS_SCHEMA = "drizzle";
export const DRIZZLE_MIGRATIONS_TABLE = "__drizzle_migrations";

export interface MigrateOptions {
  readonly env: Env;
  readonly logger: Logger;
  /** Azure (S1.3): token provider for the managed identity connection. */
  readonly entraToken?: EntraTokenProvider;
}

async function withAdminClient<T>(plan: BootstrapPlan, run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: plan.adminUrl, application_name: "crm-bootstrap" });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

async function assertMigratorSession(pool: pg.Pool): Promise<void> {
  const result = await pool.query<{ role: string }>("select current_user as role");
  if (result.rows[0]?.role !== MIGRATOR_ROLE) {
    throw new Error(`migrations must run as ${MIGRATOR_ROLE}; the session did not switch roles`);
  }
}

/**
 * `pnpm db:migrate`: local bootstrap (APP_ENV=local only) → Graphile Worker schema → Drizzle SQL migrations →
 * app group memberships. Every step is idempotent, so a re-run changes nothing.
 */
export async function runMigrate(options: MigrateOptions): Promise<void> {
  const { env, logger } = options;
  const config = loadConfig("migrate", env);
  const plan = config.appEnv === "local" ? planLocalBootstrap(env) : null;

  if (plan !== null) {
    const changes = await withAdminClient(plan, (client) => prepareRoles(client, plan));
    logger.info("bootstrap roles", { changes, changed: changes.length > 0 });
  }

  const pool = createPool(config.database, {
    applicationName: "crm-migrate",
    logger,
    role: MIGRATOR_ROLE,
    ...(options.entraToken === undefined ? {} : { entraToken: options.entraToken }),
  });
  try {
    await assertMigratorSession(pool);
    await migrateGraphileWorker(pool, logger);
    logger.info("graphile worker schema up to date");
    await drizzleMigrate(drizzle({ client: pool }), {
      migrationsFolder: MIGRATIONS_FOLDER,
      migrationsSchema: DRIZZLE_MIGRATIONS_SCHEMA,
      migrationsTable: DRIZZLE_MIGRATIONS_TABLE,
    });
    logger.info("drizzle migrations applied");
  } finally {
    await pool.end();
  }

  if (plan !== null) {
    const changes = await withAdminClient(plan, (client) => grantAppMemberships(client, plan));
    logger.info("bootstrap memberships", { changes, changed: changes.length > 0 });
  }
}
