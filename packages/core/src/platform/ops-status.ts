import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { opsStatus } from "./schema.ts";

/**
 * Known rows of `ops_status`; each has one writer: `entra_credentials` (`entra.credentials.check`),
 * `worker_heartbeat` (`platform.heartbeat`, every minute; the restore test measures RPO by it) and `scanner`
 * (`files.scan`: clamd reachable, signature date and whether it is older than the limit).
 */
export const OPS_STATUS_KEYS = ["entra_credentials", "worker_heartbeat", "scanner"] as const;
export type OpsStatusKey = (typeof OPS_STATUS_KEYS)[number];

/** JSON value of a status row: identifiers, codes, counts and dates only (no personal data). */
export type OpsStatusValue = Readonly<Record<string, unknown>>;

/** Inserts or replaces the row. */
export async function writeOpsStatus(
  db: NodePgDatabase,
  key: OpsStatusKey,
  value: OpsStatusValue,
  now: Date = new Date(),
): Promise<void> {
  await db
    .insert(opsStatus)
    .values({ key, value, updatedAt: now })
    .onConflictDoUpdate({ target: opsStatus.key, set: { value, updatedAt: now } });
}

export async function readOpsStatus(
  db: NodePgDatabase,
  key: OpsStatusKey,
): Promise<{ readonly value: OpsStatusValue; readonly updatedAt: Date } | null> {
  const [row] = await db.select().from(opsStatus).where(eq(opsStatus.key, key));
  return row === undefined ? null : { value: row.value as OpsStatusValue, updatedAt: row.updatedAt };
}
