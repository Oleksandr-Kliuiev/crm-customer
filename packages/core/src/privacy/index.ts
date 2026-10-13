// Public API of the privacy module (`@crm/core/privacy`): retention rules, erasure log, the PII registry of all
// modules and the export hook (S1-contracts §1.3). Rules: packages/core/src/privacy/AGENTS.md.
export {
  RETENTION_ACTIONS,
  RETENTION_CATEGORIES,
  type RetentionAction,
  type RetentionCategory,
} from "./categories.ts";
export { jobs as privacyJobs, RETENTION_CRONTAB } from "./jobs.ts";
export { exportSubject, PII_REGISTRIES, registeredPiiColumns } from "./registry.ts";
export { applyRetention, type RetentionResult, type RetentionRun } from "./retention.ts";
export { erasureLog, retentionRules } from "./schema.ts";
