import type { Column, ColumnBuilderBase } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

/**
 * Marks Drizzle columns that hold personal data (S1-contracts §1.3). Every marked column must appear in its module's
 * PII registry and vice versa; the privacy module's completeness test compares both. The mark lives on the column's
 * config object, which Drizzle shares between the builder and the built column, so no Drizzle internals are patched.
 */
const marked = new WeakSet<object>();

interface WithConfig {
  readonly config: object;
}

function configOf(value: unknown): object | undefined {
  if (typeof value !== "object" || value === null || !("config" in value)) return undefined;
  const { config } = value as WithConfig;
  return typeof config === "object" ? config : undefined;
}

/** Wraps a column builder: `email: pii(text("email").notNull())`. */
export function pii<Builder extends ColumnBuilderBase>(builder: Builder): Builder {
  const config = configOf(builder);
  if (config === undefined) throw new TypeError("pii(): expected a Drizzle column builder");
  marked.add(config);
  return builder;
}

export function isPiiColumn(column: Column): boolean {
  const config = configOf(column);
  return config !== undefined && marked.has(config);
}

/**
 * What erasure does with a registered column (S1-contracts §1.3): `delete` removes the row, `anonymize` overwrites
 * the value and keeps the row (e.g. `users`, referenced by `audit_log`).
 */
export type PiiErasureAction = "delete" | "anonymize";

/** Executes SQL inside the caller's transaction; satisfied by Drizzle's database and transaction objects. */
export interface SqlExecutor {
  execute: NodePgDatabase["execute"];
}

/** Everything a module holds about one subject, as JSON (GDPR art. 15/20). Only the module's own tables. */
export type ExportHook = (db: SqlExecutor, subjectId: string) => Promise<Readonly<Record<string, unknown>>>;

export interface ErasureReport {
  readonly module: string;
  /** False when the module had nothing to erase (already erased, unknown subject). */
  readonly erased: boolean;
  /** Affected row counts per table; identifiers and numbers only. */
  readonly rows: Readonly<Record<string, number>>;
}

/** Erases or anonymizes a subject inside the caller's transaction. */
export type EraseHook = (tx: SqlExecutor, subjectId: string, context: { readonly correlationId: string }) => Promise<ErasureReport>;

/**
 * A module's PII registry (`<module>/pii.ts`): table → column → erasure action, plus the export and erase hooks.
 * The types live in platform so modules can declare registries without importing `privacy` (which composes them).
 */
export interface PiiModuleRegistry {
  readonly module: string;
  /** Kind of data subject the hooks take an id of, e.g. `user` (staff and jury guests). */
  readonly subjectType: string;
  readonly tables: Readonly<Record<string, Readonly<Record<string, PiiErasureAction>>>>;
  readonly exportSubject: ExportHook;
  readonly eraseSubject: EraseHook;
}
