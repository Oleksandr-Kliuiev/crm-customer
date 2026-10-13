import { identityPii } from "../identity/index.ts";
import { documentsPii, type PiiModuleRegistry, type SqlExecutor } from "../platform/index.ts";

/**
 * All module PII registries (S1-contracts §1.3). A module with personal data adds its `<module>/pii.ts` registry
 * here; `registry.test.ts` fails when a column marked with `pii()` in any schema.ts is missing or vice versa.
 */
export const PII_REGISTRIES: readonly PiiModuleRegistry[] = [identityPii, documentsPii];

/** `table.column` of every registered personal field. */
export function registeredPiiColumns(registries: readonly PiiModuleRegistry[] = PII_REGISTRIES): string[] {
  return registries
    .flatMap((registry) =>
      Object.entries(registry.tables).flatMap(([table, columns]) => Object.keys(columns).map((column) => `${table}.${column}`)),
    )
    .sort();
}

/** Everything held about one subject, keyed by module (GDPR art. 15/20). */
export async function exportSubject(
  db: SqlExecutor,
  subjectType: string,
  subjectId: string,
): Promise<Readonly<Record<string, unknown>>> {
  const result: Record<string, unknown> = {};
  for (const registry of PII_REGISTRIES) {
    if (registry.subjectType === subjectType) result[registry.module] = await registry.exportSubject(db, subjectId);
  }
  return result;
}
