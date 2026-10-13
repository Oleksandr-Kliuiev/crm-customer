import { and, count, desc, eq, gte, lt, type SQL, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DomainError, getCorrelationId, type SqlExecutor, uuidv7 } from "../platform/index.ts";
import type { AuditAction, AuditTargetType } from "./actions.ts";
import type { AuditQuery } from "./query.ts";
import { auditLog } from "./schema.ts";

/**
 * Detail values are identifiers and codes only (invariant 6): no spaces, no `@`, at most 128 characters. This is a
 * guard against accidental personal data such as names or e-mail addresses, not a full classifier.
 */
export type AuditDetailValue = string | number | boolean | null | readonly string[];
export type AuditDetails = Readonly<Record<string, AuditDetailValue>>;

const SAFE_TEXT = /^[A-Za-z0-9._:+-]{0,128}$/;
const SAFE_KEY = /^[a-z][A-Za-z0-9_]{0,63}$/;

export interface AuditEntryInput {
  readonly action: AuditAction;
  /** NULL = the system. */
  readonly actorUserId: string | null;
  readonly target?: { readonly type: AuditTargetType; readonly id: string } | null;
  readonly details?: AuditDetails;
  /** Defaults to the request's correlation id, else a fresh id. */
  readonly correlationId?: string;
}

function safeValue(value: AuditDetailValue): boolean {
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string") return SAFE_TEXT.test(value);
  return value.length <= 32 && value.every((item) => SAFE_TEXT.test(item));
}

export function assertSafeDetails(details: AuditDetails): void {
  for (const [key, value] of Object.entries(details)) {
    if (!SAFE_KEY.test(key) || !safeValue(value)) {
      // The key is safe to report; the value is not.
      throw new DomainError("validation_failed", "audit details must hold identifiers and codes only", {
        details: { key: SAFE_KEY.test(key) ? key : "(invalid)" },
      });
    }
  }
}

/** Appends one entry in the caller's transaction (or on its own when given the database). Returns the entry id. */
export async function recordAudit(db: SqlExecutor, entry: AuditEntryInput): Promise<string> {
  const details = entry.details ?? {};
  assertSafeDetails(details);
  const id = uuidv7();
  const correlationId = entry.correlationId ?? getCorrelationId() ?? uuidv7();
  await db.execute(sql`
    insert into ${auditLog} (id, actor_user_id, action, target_type, target_id, correlation_id, details)
    values (${id}, ${entry.actorUserId}, ${entry.action}, ${entry.target?.type ?? null}, ${entry.target?.id ?? null},
      ${correlationId}, ${JSON.stringify(details)}::jsonb)`);
  return id;
}

export interface AuditEntry {
  readonly id: string;
  readonly occurredAt: Date;
  readonly actorUserId: string | null;
  readonly action: string;
  readonly targetType: string | null;
  readonly targetId: string | null;
  readonly correlationId: string;
  readonly details: Readonly<Record<string, unknown>>;
}

export interface AuditPage {
  readonly entries: readonly AuditEntry[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

function conditions(query: AuditQuery): SQL | undefined {
  const parts: SQL[] = [];
  if (query.action !== undefined) parts.push(eq(auditLog.action, query.action));
  if (query.actorUserId !== undefined) parts.push(eq(auditLog.actorUserId, query.actorUserId));
  if (query.targetType !== undefined) parts.push(eq(auditLog.targetType, query.targetType));
  if (query.targetId !== undefined) parts.push(eq(auditLog.targetId, query.targetId));
  if (query.from !== undefined) parts.push(gte(auditLog.occurredAt, query.from));
  if (query.to !== undefined) parts.push(lt(auditLog.occurredAt, query.to));
  return parts.length === 0 ? undefined : and(...parts);
}

/** Server-side paging for /admin/audit (newest first). The caller checks `admin.audit.view` first. */
export async function listAuditEntries(db: NodePgDatabase, query: AuditQuery): Promise<AuditPage> {
  const where = conditions(query);
  const [rows, totals] = await Promise.all([
    db
      .select()
      .from(auditLog)
      .where(where)
      .orderBy(desc(auditLog.occurredAt), desc(auditLog.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db.select({ total: count() }).from(auditLog).where(where),
  ]);
  return {
    entries: rows.map((row) => ({ ...row, details: row.details as Readonly<Record<string, unknown>> })),
    total: totals[0]?.total ?? 0,
    page: query.page,
    pageSize: query.pageSize,
  };
}

/**
 * Deletes entries older than `cutoff` through `audit.purge_before` (SECURITY DEFINER, EXECUTE for app_worker only).
 * The function refuses cutoffs younger than 24 months and records its own `audit.purged` entry.
 */
export async function purgeAuditBefore(db: SqlExecutor, cutoff: Date, correlationId: string): Promise<number> {
  const result = await db.execute<{ deleted: string | number }>(
    sql`select audit.purge_before(${cutoff.toISOString()}::timestamptz, ${correlationId}) as deleted`,
  );
  return Number(result.rows[0]?.deleted ?? 0);
}
