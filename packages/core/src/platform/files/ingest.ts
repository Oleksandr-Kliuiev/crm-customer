import { type ByteSource, formatStorageRef, type InboxZone, isStorageError, type StoragePort } from "@crm/integrations/storage";
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DomainError } from "../errors.ts";
import { uuidv7 } from "../ids.ts";
import type { SqlExecutor } from "../pii.ts";
import { documents } from "../schema.ts";

/**
 * Upload size limit (S1.3 decision; the stack's clamd StreamMaxLength is set above it, so a file within this limit
 * is never refused by clamd for its size alone).
 */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/** Longest accepted original file name (characters). */
export const MAX_ORIGINAL_NAME_LENGTH = 255;

/**
 * The uploaded name, NFC-normalized. It is metadata only (never a path): control characters, path separators and
 * names longer than 255 characters are refused.
 */
export function normalizeOriginalName(name: string): string {
  const normalized = name.normalize("NFC").trim();
  if (
    normalized.length === 0 ||
    normalized.length > MAX_ORIGINAL_NAME_LENGTH ||
    /[\p{Cc}\p{Cf}/\\]/u.test(normalized) ||
    normalized === "." ||
    normalized === ".."
  ) {
    throw new DomainError("validation_failed", "invalid file name", { details: { field: "originalName" } });
  }
  return normalized;
}

/** Puts `files.scan` for the document on the queue inside the caller's transaction. */
export type EnqueueScan = (tx: SqlExecutor, documentId: string) => Promise<void>;

/**
 * Worker-side enqueue (the worker may call `graphile_worker.add_job` directly, conventions §7). staff and public use
 * `queue.enqueue_staff/public` once their upload forms add `files.scan` to the allowlists (S2).
 */
export const enqueueScanAsWorker: EnqueueScan = async (tx, documentId) => {
  await tx.execute(sql`
    select graphile_worker.add_job(
      'files.scan', json_build_object('documentId', ${documentId}::text),
      job_key => ${`files.scan:${documentId}`}, max_attempts => 3)`);
};

export interface IngestInput {
  readonly zone: InboxZone;
  readonly originalName: string;
  readonly content: ByteSource;
  readonly maxBytes?: number;
}

export interface IngestedDocument {
  readonly id: string;
  readonly sha256: string;
  readonly size: number;
}

/**
 * Ingest (S1.3 step 3): the file goes to the caller's inbox under a server-generated key, then the `documents` row
 * (`pending`, SHA-256 and size of what was written) and the `files.scan` job are written in one transaction. If the
 * transaction fails, the inbox file is removed again.
 */
export async function ingestDocument(
  deps: { readonly db: NodePgDatabase; readonly storage: StoragePort; readonly enqueue: EnqueueScan },
  input: IngestInput,
): Promise<IngestedDocument> {
  const originalName = normalizeOriginalName(input.originalName);
  const id = uuidv7();
  const ref = { zone: input.zone, key: id } as const;
  let stored;
  try {
    stored = await deps.storage.write(ref, input.content, { maxBytes: input.maxBytes ?? MAX_UPLOAD_BYTES });
  } catch (error) {
    if (isStorageError(error, "too_large")) {
      throw new DomainError("validation_failed", "file too large", { details: { reason: "too_large" } });
    }
    throw error;
  }
  if (stored.size === 0) {
    await deps.storage.remove(ref);
    throw new DomainError("validation_failed", "empty file", { details: { reason: "empty" } });
  }
  try {
    await deps.db.transaction(async (tx) => {
      await tx.insert(documents).values({
        id,
        storagePath: formatStorageRef(ref),
        source: input.zone,
        sha256: stored.sha256,
        sizeBytes: stored.size,
        originalName,
        status: "pending",
        // The scan job claims documents due by the worker's clock; the database clock may run slightly ahead.
        nextScanAt: new Date(),
      });
      await deps.enqueue(tx, id);
    });
  } catch (error) {
    await deps.storage.remove(ref).catch(() => false);
    throw error;
  }
  return { id, sha256: stored.sha256, size: stored.size };
}
