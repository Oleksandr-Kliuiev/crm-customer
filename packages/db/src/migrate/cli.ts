import { createLogger } from "@crm/core/platform";
import pg from "pg";
import { runMigrate } from "./run.ts";

const logger = createLogger({ level: "info", service: "migrate" });

try {
  await runMigrate({ env: process.env, logger });
  logger.info("migrate finished");
} catch (error: unknown) {
  // The logger keeps messages of ConfigError/DomainError only. PostgreSQL errors raised by DDL carry no user data,
  // so their SQLSTATE and message are added to make failed migrations debuggable.
  const database = error instanceof pg.DatabaseError ? { sqlState: error.code, reason: error.message } : {};
  logger.fatal("migrate failed", { error, ...database });
  process.exitCode = 1;
}
