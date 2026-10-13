import {
  formatStorageRef,
  isStorageError,
  parseStorageRef,
  type StoragePort,
  type StorageRef,
} from "@crm/integrations/storage";
import { and, asc, eq, inArray, lt, lte } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { documents } from "../schema.ts";

/** `pending → clean | infected | failed` (architecture §9). Only `clean` is ever served. */
export const DOCUMENT_STATUSES = ["pending", "clean", "infected", "failed"] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

/** Codes stored in `documents.failure_reason`. */
export const DOCUMENT_FAILURE_REASONS = [
  "type_not_allowed",
  "type_mismatch",
  "hash_mismatch",
  "unreadable",
  "too_large",
  "limits_exceeded",
  "encrypted",
  "broken_executable",
  "ole2_macros",
  "scanner_unavailable",
] as const;
export type DocumentFailureReason = (typeof DOCUMENT_FAILURE_REASONS)[number];

export type DocumentRow = typeof documents.$inferSelect;
type DocumentUpdate = Partial<Omit<typeof documents.$inferInsert, "id" | "createdAt">>;

/**
 * Takes pending documents that are due (one by id, or the oldest `limit`) and leases them: `next_scan_at` moves to
 * `leaseUntil`, so a parallel run (cron sweep and the job enqueued at ingest) skips them, and a crashed worker's
 * documents come back after the lease. `SKIP LOCKED` keeps concurrent claims apart.
 */
export async function claimPendingDocuments(
  db: NodePgDatabase,
  options: { readonly now: Date; readonly leaseUntil: Date; readonly limit: number; readonly id?: string },
): Promise<DocumentRow[]> {
  const conditions = [eq(documents.status, "pending"), lte(documents.nextScanAt, options.now)];
  if (options.id !== undefined) conditions.push(eq(documents.id, options.id));
  const due = db
    .select({ id: documents.id })
    .from(documents)
    .where(and(...conditions))
    .orderBy(asc(documents.nextScanAt))
    .limit(options.limit)
    .for("update", { skipLocked: true });
  const claimed = await db
    .update(documents)
    .set({ nextScanAt: options.leaseUntil, updatedAt: options.now })
    .where(inArray(documents.id, due))
    .returning();
  return claimed.sort((a, b) => a.nextScanAt.getTime() - b.nextScanAt.getTime() || a.id.localeCompare(b.id));
}

export async function updateDocument(db: NodePgDatabase, id: string, update: DocumentUpdate): Promise<void> {
  await db.update(documents).set(update).where(eq(documents.id, id));
}

/** What the download route needs; null if the document does not exist. */
export interface DocumentForDownload {
  readonly id: string;
  readonly status: DocumentStatus;
  readonly storagePath: string;
  readonly sha256: string;
  readonly scannedSha256: string | null;
  readonly sizeBytes: number;
  readonly contentType: string | null;
  readonly originalName: string;
}

export async function findDocumentForDownload(db: NodePgDatabase, id: string): Promise<DocumentForDownload | null> {
  const [row] = await db
    .select({
      id: documents.id,
      status: documents.status,
      storagePath: documents.storagePath,
      sha256: documents.sha256,
      scannedSha256: documents.scannedSha256,
      sizeBytes: documents.sizeBytes,
      contentType: documents.contentType,
      originalName: documents.originalName,
    })
    .from(documents)
    .where(eq(documents.id, id));
  return row === undefined ? null : { ...row, status: row.status as DocumentStatus };
}

/**
 * Deletion hook for `privacy` (S1.3 step 3; links to data subjects arrive in S2): removes the file wherever it is,
 * then the row. Returns false if the row did not exist. A file already gone is not an error.
 */
export async function deleteDocument(db: NodePgDatabase, storage: StoragePort, id: string): Promise<boolean> {
  const [row] = await db.select({ storagePath: documents.storagePath }).from(documents).where(eq(documents.id, id));
  if (row === undefined) return false;
  await removeDocumentFiles(storage, id, row.storagePath);
  const deleted = await db.delete(documents).where(eq(documents.id, id)).returning({ id: documents.id });
  return deleted.length > 0;
}

/**
 * Removes every copy a document's file can have: `storage_path` plus `quarantine/<id>` and `files/files/<id>` (a
 * scan interrupted between a move and the status update can leave the file in the zone it was moving to). Returns
 * the number of objects removed.
 */
export async function removeDocumentFiles(storage: StoragePort, id: string, storagePath: string): Promise<number> {
  const refs: StorageRef[] = [
    parseStorageRef(storagePath),
    { zone: "quarantine", key: id },
    { zone: "files", area: "files", key: id },
  ];
  const seen = new Set<string>();
  let removed = 0;
  for (const ref of refs) {
    const key = formatStorageRef(ref);
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      if (await storage.remove(ref)) removed += 1;
    } catch (error) {
      if (!isStorageError(error, "not_found")) throw error;
    }
  }
  return removed;
}

/** Ids of `infected` and `failed` documents untouched since `before` (retention category `files.quarantine`). */
export async function listRejectedDocumentIds(db: NodePgDatabase, before: Date): Promise<string[]> {
  const rows = await db
    .select({ id: documents.id })
    .from(documents)
    .where(and(inArray(documents.status, ["infected", "failed"]), lt(documents.updatedAt, before)))
    .orderBy(asc(documents.id));
  return rows.map((row) => row.id);
}
