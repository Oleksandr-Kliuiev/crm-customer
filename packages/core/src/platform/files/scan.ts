import { createHash } from "node:crypto";
import {
  isScannerError,
  type ScannerPort,
  type ScannerVersion,
  type ScanVerdict,
  unscannableReason,
} from "@crm/integrations/scanner";
import {
  formatStorageRef,
  isStorageError,
  parseStorageRef,
  type StoragePort,
  type StorageRef,
} from "@crm/integrations/storage";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Logger } from "../logger/logger.ts";
import { writeOpsStatus } from "../ops-status.ts";
import {
  claimPendingDocuments,
  type DocumentFailureReason,
  type DocumentRow,
  updateDocument,
} from "./documents.ts";
import { checkFileType, MAGIC_HEAD_BYTES } from "./magic.ts";

/** Scan scheduling (S1.3 step 3). Backoff: 5, 10, 20, ... minutes up to 6 h; `failed` after 10 transient errors. */
export const SCAN_POLICY = {
  batchSize: 20,
  leaseMs: 15 * 60_000,
  maxAttempts: 10,
  backoffBaseMs: 5 * 60_000,
  backoffMaxMs: 6 * 60 * 60_000,
  /** Stale signatures: try again at the next sweep, without counting an attempt. */
  staleRetryMs: 5 * 60_000,
} as const;

export interface ScanDeps {
  readonly db: NodePgDatabase;
  readonly storage: StoragePort;
  readonly scanner: ScannerPort;
  readonly logger: Logger;
  readonly maxSignatureAgeHours: number;
  readonly now?: () => Date;
}

export type ScanOutcome = "clean" | "infected" | "failed" | "retry" | "deferred";

export type ScannerState =
  | { readonly status: "ok"; readonly version: ScannerVersion }
  | { readonly status: "stale"; readonly version: ScannerVersion }
  | { readonly status: "unavailable" };

const HOUR_MS = 60 * 60_000;

/** `zVERSION` once per run; the result is written to `ops_status.scanner` for `checks.sh`. */
export async function checkScanner(deps: ScanDeps, now: Date): Promise<ScannerState> {
  let state: ScannerState;
  try {
    const version = await deps.scanner.version();
    const date = version.signatureDate;
    const fresh = date !== null && now.getTime() - date.getTime() <= deps.maxSignatureAgeHours * HOUR_MS;
    state = { status: fresh ? "ok" : "stale", version };
  } catch (error) {
    if (!isScannerError(error)) throw error;
    deps.logger.warn("files.scan.scanner_unavailable", { code: error.code });
    state = { status: "unavailable" };
  }
  const version = state.status === "unavailable" ? null : state.version;
  await writeOpsStatus(
    deps.db,
    "scanner",
    {
      status: state.status,
      checkedAt: now.toISOString(),
      engine: version?.engine ?? null,
      signatureVersion: version?.signatureVersion ?? null,
      signatureDate: version?.signatureDate?.toISOString() ?? null,
      maxSignatureAgeHours: deps.maxSignatureAgeHours,
    },
    now,
  );
  return state;
}

function backoffMs(attempts: number): number {
  return Math.min(SCAN_POLICY.backoffBaseMs * 2 ** Math.max(0, attempts - 1), SCAN_POLICY.backoffMaxMs);
}

interface StreamScan {
  readonly verdict: ScanVerdict;
  readonly sha256: string;
  readonly size: number;
}

/** One claimed document through the steps of S1.3 step 3 (quarantine, type, signatures, stream, verdict). */
class Scan {
  readonly #deps: ScanDeps;
  readonly #doc: DocumentRow;
  readonly #now: Date;
  readonly #quarantine: StorageRef;

  constructor(deps: ScanDeps, doc: DocumentRow, now: Date) {
    this.#deps = deps;
    this.#doc = doc;
    this.#now = now;
    this.#quarantine = { zone: "quarantine", key: doc.id };
  }

  async #fail(reason: DocumentFailureReason, signature: string | null = null): Promise<ScanOutcome> {
    await updateDocument(this.#deps.db, this.#doc.id, {
      status: "failed",
      failureReason: reason,
      scanSignature: signature,
      updatedAt: this.#now,
    });
    this.#deps.logger.warn("files.scan.failed", { documentId: this.#doc.id, reason });
    return "failed";
  }

  /** Scanner unavailable or ERROR: back off; `failed` once the attempts are used up. */
  async #retry(code: string): Promise<ScanOutcome> {
    const attempts = this.#doc.scanAttempts + 1;
    if (attempts >= SCAN_POLICY.maxAttempts) {
      await updateDocument(this.#deps.db, this.#doc.id, { scanAttempts: attempts });
      return this.#fail("scanner_unavailable");
    }
    const nextScanAt = new Date(this.#now.getTime() + backoffMs(attempts));
    await updateDocument(this.#deps.db, this.#doc.id, { scanAttempts: attempts, nextScanAt, updatedAt: this.#now });
    this.#deps.logger.warn("files.scan.retry", { documentId: this.#doc.id, code, attempts });
    return "retry";
  }

  /**
   * Brings the file into quarantine: from the inbox (verified against `documents.sha256`), or back from `files`
   * after a crash between the quarantine → files move and the `clean` update (it is scanned again; `storage_path`
   * already names the quarantine then). `unreadable` when it is gone.
   */
  async #toQuarantine(): Promise<"ok" | DocumentFailureReason> {
    const current = parseStorageRef(this.#doc.storagePath);
    const inQuarantine = current.zone === "quarantine";
    if (inQuarantine && (await this.#deps.storage.stat(this.#quarantine)) !== null) return "ok";
    const files: StorageRef = { zone: "files", area: "files", key: this.#doc.id };
    for (const from of inQuarantine ? [files] : [current, files]) {
      try {
        await this.#deps.storage.move(from, this.#quarantine, { expectedSha256: this.#doc.sha256 });
        break;
      } catch (error) {
        if (isStorageError(error, "hash_mismatch")) return "hash_mismatch";
        if (!isStorageError(error, "not_found")) throw error;
      }
    }
    if ((await this.#deps.storage.stat(this.#quarantine)) === null) return "unreadable";
    if (!inQuarantine) {
      await updateDocument(this.#deps.db, this.#doc.id, {
        storagePath: formatStorageRef(this.#quarantine),
        updatedAt: this.#now,
      });
    }
    return "ok";
  }

  /** Streams the quarantined file to the scanner, hashing the same bytes (architecture §12). */
  async #scanStream(): Promise<StreamScan> {
    const opened = await this.#deps.storage.open(this.#quarantine);
    const hash = createHash("sha256");
    let size = 0;
    async function* hashed(): AsyncIterable<Uint8Array> {
      for await (const chunk of opened.stream as AsyncIterable<Buffer>) {
        hash.update(chunk);
        size += chunk.length;
        yield chunk;
      }
    }
    try {
      const verdict = await this.#deps.scanner.scan(hashed());
      return { verdict, sha256: hash.digest("hex"), size };
    } finally {
      opened.stream.destroy();
    }
  }

  async run(scanner: ScannerState): Promise<ScanOutcome> {
    const moved = await this.#toQuarantine();
    if (moved !== "ok") return this.#fail(moved);

    let head: Uint8Array;
    try {
      head = await this.#deps.storage.readHead(this.#quarantine, MAGIC_HEAD_BYTES);
    } catch (error) {
      if (isStorageError(error, "not_found")) return this.#fail("unreadable");
      throw error;
    }
    const type = checkFileType(head, this.#doc.originalName);
    if (!type.ok) return this.#fail(type.reason);
    if (this.#doc.contentType !== type.contentType) {
      await updateDocument(this.#deps.db, this.#doc.id, { contentType: type.contentType, updatedAt: this.#now });
    }

    if (scanner.status === "unavailable") return this.#retry("unavailable");
    if (scanner.status === "stale") {
      const nextScanAt = new Date(this.#now.getTime() + SCAN_POLICY.staleRetryMs);
      await updateDocument(this.#deps.db, this.#doc.id, { nextScanAt, updatedAt: this.#now });
      this.#deps.logger.warn("files.scan.signatures_stale", { documentId: this.#doc.id });
      return "deferred";
    }

    let result: StreamScan;
    try {
      result = await this.#scanStream();
    } catch (error) {
      if (isScannerError(error)) return error.code === "size_limit" ? this.#fail("too_large") : this.#retry(error.code);
      // The file could not be read (missing or I/O error): fail-closed, never served.
      this.#deps.logger.error("files.scan.read_failed", { documentId: this.#doc.id, error });
      return this.#fail("unreadable");
    }
    if (result.sha256 !== this.#doc.sha256 || result.size !== this.#doc.sizeBytes) return this.#fail("hash_mismatch");

    if (result.verdict.result === "found") {
      const { signature } = result.verdict;
      const reason = unscannableReason(signature);
      if (reason !== null) return this.#fail(reason, signature);
      await updateDocument(this.#deps.db, this.#doc.id, {
        status: "infected",
        scanSignature: signature,
        scannedSha256: result.sha256,
        scannedAt: this.#now,
        updatedAt: this.#now,
      });
      this.#deps.logger.warn("files.scan.infected", { documentId: this.#doc.id });
      return "infected";
    }

    const clean: StorageRef = { zone: "files", area: "files", key: this.#doc.id };
    try {
      await this.#deps.storage.move(this.#quarantine, clean, { expectedSha256: result.sha256 });
    } catch (error) {
      if (isStorageError(error, "hash_mismatch")) return this.#fail("hash_mismatch");
      throw error;
    }
    await updateDocument(this.#deps.db, this.#doc.id, {
      status: "clean",
      storagePath: formatStorageRef(clean),
      scannedSha256: result.sha256,
      scannedAt: this.#now,
      failureReason: null,
      updatedAt: this.#now,
    });
    return "clean";
  }
}

export interface ScanRunResult {
  readonly scanner: ScannerState["status"];
  readonly outcomes: Readonly<Record<ScanOutcome, number>>;
  /** Documents whose scan threw unexpectedly; their lease expires and they are retried. */
  readonly errors: number;
}

/**
 * `files.scan` (S1.3 step 3): checks the scanner once, then scans the claimed documents — one by id (job enqueued
 * at ingest) or the due batch (cron sweep). Fail-closed: only an explicit OK for bytes with the recorded SHA-256
 * makes a file `clean`.
 */
export async function runScan(deps: ScanDeps, options: { readonly documentId?: string } = {}): Promise<ScanRunResult> {
  const now = deps.now?.() ?? new Date();
  const scanner = await checkScanner(deps, now);
  const claimed = await claimPendingDocuments(deps.db, {
    now,
    leaseUntil: new Date(now.getTime() + SCAN_POLICY.leaseMs),
    limit: options.documentId === undefined ? SCAN_POLICY.batchSize : 1,
    ...(options.documentId === undefined ? {} : { id: options.documentId }),
  });
  const outcomes: Record<ScanOutcome, number> = { clean: 0, infected: 0, failed: 0, retry: 0, deferred: 0 };
  let errors = 0;
  for (const doc of claimed) {
    try {
      outcomes[await new Scan(deps, doc, now).run(scanner)] += 1;
    } catch (error) {
      errors += 1;
      deps.logger.error("files.scan.error", { documentId: doc.id, error });
    }
  }
  return { scanner: scanner.status, outcomes, errors };
}
