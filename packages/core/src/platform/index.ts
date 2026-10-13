// Public API of the platform module. Other modules and apps import only from here (`@crm/core/platform`).
export {
  APP_ENVS,
  ADMIN_URL_VARIABLE,
  APP_NAMES,
  type AppEnv,
  type AppName,
  BOOTSTRAP_SECRET_VARIABLES,
  DATABASE_URL_VARIABLE,
  ENTRA_AUTHORITY,
  GRAPH_ADAPTERS,
  GRAPH_BASE_URL,
  type GraphAdapterKind,
  POOL_MAX,
} from "./config/schema.ts";
export {
  type ConfigByApp,
  type DatabaseConfig,
  type EntraClientCredential,
  type Env,
  loadConfig,
  type MigrateConfig,
  type PublicConfig,
  type StaffAuthConfig,
  type StaffConfig,
  type WorkerConfig,
  type WorkerGraphConfig,
} from "./config/load.ts";
export { parseFrameAncestors } from "./config/frame-ancestors.ts";
export { requireSecrets } from "./config/secrets.ts";
export {
  ConfigError,
  type ConfigIssue,
  DOMAIN_ERROR_CODES,
  DomainError,
  type DomainErrorCode,
  type DomainErrorDetails,
  isDomainError,
} from "./errors.ts";
export { isUuid, isUuidV7, uuidv7 } from "./ids.ts";
export { LOG_LEVELS, type LogLevel } from "./logger/levels.ts";
export { createLogger, type LogFields, type Logger, type LoggerOptions } from "./logger/logger.ts";
export {
  CORRELATION_HEADER,
  correlationIdFrom,
  getCorrelationId,
  runWithCorrelationId,
} from "./logger/correlation.ts";
export { REDACTED, serializeError, type SerializedError } from "./logger/sanitize.ts";
export {
  type AttributeValue,
  REDACTED_SEGMENT,
  redactSpanName,
  redactTelemetryAttributes,
  redactUrl,
} from "./telemetry/redact-url.ts";
export {
  type TransactionQuery,
  USER_CONTEXT_SETTINGS,
  type UserContext,
  withUserContext,
} from "./user-context.ts";
export {
  defineJob,
  type IntegrationPorts,
  type JobContext,
  type JobDefinition,
  type JobMap,
  type JobSchedule,
  TASK_NAME,
} from "./jobs/define.ts";
export { FAILED_JOB_KEEP_DAYS, purgeFailedJobs } from "./jobs/failed.ts";
export {
  OPS_STATUS_KEYS,
  type OpsStatusKey,
  type OpsStatusValue,
  readOpsStatus,
  writeOpsStatus,
} from "./ops-status.ts";
export { opsStatus } from "./schema.ts";
export { jobs as platformJobs } from "./jobs.ts";
export {
  type ErasureReport,
  type EraseHook,
  type ExportHook,
  isPiiColumn,
  pii,
  type PiiErasureAction,
  type PiiModuleRegistry,
  type SqlExecutor,
} from "./pii.ts";
