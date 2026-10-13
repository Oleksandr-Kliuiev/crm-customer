// Fails the build if a client component imports this module (secrets and pools stay on the server).
import "server-only";
import { createLogger, loadConfig, type Logger, type StaffConfig } from "@crm/core/platform";

let config: StaffConfig | undefined;
let logger: Logger | undefined;

/** Validated environment, loaded once per process (fails fast from instrumentation `register`). */
export function getConfig(): StaffConfig {
  config ??= loadConfig("staff");
  return config;
}

export function getLogger(): Logger {
  logger ??= createLogger({ level: getConfig().logLevel, service: "staff" });
  return logger;
}
