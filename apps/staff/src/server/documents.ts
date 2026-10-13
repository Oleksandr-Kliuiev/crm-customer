import { createHash } from "node:crypto";
import type { Readable } from "node:stream";
import type { DocumentForDownload, Logger } from "@crm/core/platform";
import { isStorageError, parseStorageRef, type StoragePort } from "@crm/integrations/storage";
import { downloadSecurityHeaders } from "@crm/web/security";

/**
 * Downloads (`GET /api/documents/[id]`, S1.3 step 3, conventions §5): only `clean` documents whose scanned hash is
 * the recorded one, served from the `files` zone with the headers below. The file is hashed before answering (404 on
 * a mismatch, backlog 12) and again while streaming, holding back the last chunk until it matches: a file changed in
 * between fails the transfer before it completes. The same headers are set by next.config for
 * `/api/documents/*` (config headers override a route's own), so both layers agree.
 */
export const DOWNLOAD_HEADERS: Readonly<Record<string, string>> = Object.fromEntries(
  downloadSecurityHeaders().map((header) => [header.key, header.value]),
);

/** Every response of the route carries the download headers, including 401/403 from the session guard. */
export function withDownloadHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(DOWNLOAD_HEADERS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, headers });
}

function json(status: number, error: string): Response {
  return withDownloadHeaders(Response.json({ error }, { status }));
}

/** RFC 5987 `ext-value` encoding (UTF-8, percent-encoded). */
function encodeExtValue(value: string): string {
  return encodeURIComponent(value).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** `attachment` with an ASCII fallback `filename` and the exact name in `filename*` (RFC 6266). */
export function contentDisposition(originalName: string): string {
  const fallback = originalName.replace(/[^\x20-\x7e]|["\\%]/g, "_").trim() || "download";
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeExtValue(originalName)}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface Expected {
  readonly sha256: string;
  readonly size: number;
}

/** Hashes a whole stream; null as soon as it holds more bytes than expected. */
async function digestOf(source: Readable, limit: number): Promise<{ sha256: string; size: number } | null> {
  const hash = createHash("sha256");
  let size = 0;
  try {
    for await (const chunk of source as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > limit) return null;
      hash.update(chunk);
    }
  } finally {
    source.destroy();
  }
  return { sha256: hash.digest("hex"), size };
}

/**
 * Streams `source`, hashing it, and holds back the last chunk until size and SHA-256 are verified: a file changed
 * between the pre-check and the stream errors the body before its final bytes are sent, so the client receives fewer
 * bytes than `Content-Length` and the transfer fails instead of completing.
 */
function verifiedBody(source: Readable, expected: Expected, onMismatch: () => void): ReadableStream<Uint8Array> {
  const iterator = (source as AsyncIterable<Buffer>)[Symbol.asyncIterator]();
  const hash = createHash("sha256");
  let size = 0;
  let held: Uint8Array | null = null;
  const fail = (controller: ReadableStreamDefaultController<Uint8Array>) => {
    onMismatch();
    source.destroy();
    controller.error(new Error("document integrity check failed"));
  };
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await iterator.next();
      if (next.done === true) {
        if (size !== expected.size || hash.digest("hex") !== expected.sha256) {
          fail(controller);
          return;
        }
        if (held !== null) controller.enqueue(held);
        controller.close();
        return;
      }
      size += next.value.length;
      if (size > expected.size) {
        fail(controller);
        return;
      }
      hash.update(next.value);
      if (held !== null) controller.enqueue(held);
      held = new Uint8Array(next.value);
    },
    cancel() {
      source.destroy();
    },
  });
}

export interface DownloadDeps {
  readonly find: (id: string) => Promise<DocumentForDownload | null>;
  readonly storage: StoragePort | null;
  readonly logger: Logger;
}

/** 200 with the file, 409 while it is being scanned, 404 for anything that must not be served. */
export async function serveDocument(deps: DownloadDeps, id: string): Promise<Response> {
  const storage = deps.storage;
  if (!UUID.test(id) || storage === null) return json(404, "not_found");
  const doc = await deps.find(id);
  if (doc === null) return json(404, "not_found");
  if (doc.status === "pending") return json(409, "scanning");
  if (doc.status !== "clean") return json(404, "not_found");
  const ref = parseStorageRef(doc.storagePath);
  if (doc.scannedSha256 !== doc.sha256 || ref.zone !== "files" || ref.area !== "files") {
    deps.logger.error("documents.download.inconsistent", { documentId: doc.id });
    return json(404, "not_found");
  }
  const expected: Expected = { sha256: doc.sha256, size: doc.sizeBytes };
  const open = async (): Promise<Readable | null> => {
    try {
      const opened = await storage.open(ref);
      if (opened.size === expected.size) return opened.stream;
      opened.stream.destroy();
      deps.logger.error("documents.download.size_mismatch", { documentId: doc.id });
      return null;
    } catch (error) {
      if (!isStorageError(error, "not_found")) throw error;
      deps.logger.error("documents.download.file_missing", { documentId: doc.id });
      return null;
    }
  };
  const checked = await open();
  if (checked === null) return json(404, "not_found");
  const digest = await digestOf(checked, expected.size);
  if (digest === null || digest.size !== expected.size || digest.sha256 !== expected.sha256) {
    deps.logger.error("documents.download.hash_mismatch", { documentId: doc.id });
    return json(404, "not_found");
  }
  const stream = await open();
  if (stream === null) return json(404, "not_found");
  const body = verifiedBody(stream, expected, () => {
    deps.logger.error("documents.download.hash_mismatch", { documentId: doc.id });
  });
  return new Response(body, {
    status: 200,
    headers: {
      ...DOWNLOAD_HEADERS,
      "Content-Type": doc.contentType ?? "application/octet-stream",
      "Content-Length": String(doc.sizeBytes),
      "Content-Disposition": contentDisposition(doc.originalName),
    },
  });
}
