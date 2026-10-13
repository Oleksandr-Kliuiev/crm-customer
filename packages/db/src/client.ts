import type { DatabaseConfig, Logger } from "@crm/core/platform";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { isSafeRoleName } from "./roles.ts";

/** Supplies an Entra access token for PostgreSQL (Azure, S1.3); called for every new physical connection. */
export type EntraTokenProvider = () => Promise<string>;

export interface PoolOptions {
  /** Shown in pg_stat_activity, e.g. "crm-staff". */
  readonly applicationName: string;
  readonly logger: Logger;
  /** Role switched to at connection start (`SET ROLE`), e.g. `migrator` for migrations. */
  readonly role?: string;
  /** Required when the config is an Entra (managed identity) connection. */
  readonly entraToken?: EntraTokenProvider;
}

const CONNECT_TIMEOUT_MS = 5_000;
const IDLE_TIMEOUT_MS = 30_000;

/**
 * Creates a small direct pool (S1-contracts §6: no PgBouncer, pool size per app from config).
 * Client errors (e.g. a restarted server) are logged instead of crashing the process.
 */
export function createPool(config: DatabaseConfig, options: PoolOptions): pg.Pool {
  if (options.role !== undefined && !isSafeRoleName(options.role)) {
    throw new Error("createPool: role must be a plain lowercase identifier");
  }
  const common: pg.PoolConfig = {
    max: config.poolMax,
    application_name: options.applicationName,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    idleTimeoutMillis: IDLE_TIMEOUT_MS,
    ...(options.role === undefined ? {} : { options: `-c role=${options.role}` }),
  };
  let poolConfig: pg.PoolConfig;
  if (config.kind === "url") {
    poolConfig = { ...common, connectionString: config.url };
  } else {
    const { entraToken } = options;
    if (entraToken === undefined) {
      throw new Error("createPool: an Entra token provider is required for managed identity connections");
    }
    poolConfig = {
      ...common,
      host: config.host,
      database: config.database,
      user: config.user,
      password: entraToken,
      ssl: { rejectUnauthorized: true },
    };
  }
  const pool = new pg.Pool(poolConfig);
  pool.on("error", (error) => {
    options.logger.error("database idle client error", { error });
  });
  // A checked-out client can also emit errors (e.g. a terminated backend while LISTENing); log, never crash.
  pool.on("connect", (client) => {
    client.on("error", (error) => {
      options.logger.error("database client error", { error });
    });
  });
  return pool;
}

export type Database = NodePgDatabase;

export interface DatabaseHandle {
  readonly db: Database;
  readonly pool: pg.Pool;
  close(): Promise<void>;
}

/** Drizzle client over a per-app pool. Callers own the handle and must `close()` it on shutdown. */
export function createDb(config: DatabaseConfig, options: PoolOptions): DatabaseHandle {
  const pool = createPool(config, options);
  return {
    db: drizzle({ client: pool }),
    pool,
    close: () => pool.end(),
  };
}

/** Readiness probe: true when a trivial query succeeds within the timeout. Never throws. */
export async function pingDatabase(pool: pg.Pool, timeoutMs = 2_000): Promise<boolean> {
  try {
    await pool.query({ text: "select 1", query_timeout: timeoutMs } as pg.QueryConfig);
    return true;
  } catch {
    return false;
  }
}
