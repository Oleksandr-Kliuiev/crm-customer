// Public API of the audit module (`@crm/core/audit`): the append-only audit log (S1-contracts §1.2).
// Rules: packages/core/src/audit/AGENTS.md.
export { AUDIT_ACTIONS, AUDIT_TARGET_TYPES, type AuditAction, type AuditTargetType, isAuditAction } from "./actions.ts";
export { AUDIT_PAGE_SIZES, type AuditQuery, auditQuerySchema, parseAuditQuery } from "./query.ts";
export { auditLog } from "./schema.ts";
export {
  assertSafeDetails,
  type AuditDetails,
  type AuditDetailValue,
  type AuditEntry,
  type AuditEntryInput,
  type AuditPage,
  listAuditEntries,
  purgeAuditBefore,
  recordAudit,
} from "./service.ts";
