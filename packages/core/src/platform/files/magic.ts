/**
 * Upload type allowlist by magic bytes (architecture §12). The file name's extension must name the same type as
 * the content; Office macro formats (`.docm`, `.xlsm`, legacy OLE2 `.doc`/`.xls`) are not on the list, and macros in
 * OOXML archives are caught by clamd (`Heuristics.OLE2.ContainsMacros`). Plain text and HTML have no magic number
 * and are not accepted.
 */
type Magic = "pdf" | "png" | "jpeg" | "webp" | "zip";

/** Bytes needed to detect every type below. */
export const MAGIC_HEAD_BYTES = 16;

const ALLOWED_EXTENSIONS: Readonly<Record<string, { readonly magic: Magic; readonly contentType: string }>> = {
  pdf: { magic: "pdf", contentType: "application/pdf" },
  png: { magic: "png", contentType: "image/png" },
  jpg: { magic: "jpeg", contentType: "image/jpeg" },
  jpeg: { magic: "jpeg", contentType: "image/jpeg" },
  webp: { magic: "webp", contentType: "image/webp" },
  zip: { magic: "zip", contentType: "application/zip" },
  docx: { magic: "zip", contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  xlsx: { magic: "zip", contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  pptx: { magic: "zip", contentType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" },
};

function startsWith(head: Uint8Array, bytes: readonly number[], offset = 0): boolean {
  return head.length >= offset + bytes.length && bytes.every((byte, index) => head[offset + index] === byte);
}

const ascii = (text: string): number[] => [...Buffer.from(text, "latin1")];

export function detectMagic(head: Uint8Array): Magic | null {
  if (startsWith(head, ascii("%PDF-"))) return "pdf";
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(head, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(head, ascii("RIFF")) && startsWith(head, ascii("WEBP"), 8)) return "webp";
  // A local file header: empty archives (PK\x05\x06) and spanned archives are not accepted.
  if (startsWith(head, [0x50, 0x4b, 0x03, 0x04])) return "zip";
  return null;
}

export type TypeCheck =
  | { readonly ok: true; readonly contentType: string }
  | { readonly ok: false; readonly reason: "type_not_allowed" | "type_mismatch" };

/** The allowed type of a file, or why it is refused: unknown content or extension, or the two disagree. */
export function checkFileType(head: Uint8Array, originalName: string): TypeCheck {
  const magic = detectMagic(head);
  const dot = originalName.lastIndexOf(".");
  const extension = dot === -1 ? "" : originalName.slice(dot + 1).toLowerCase();
  const allowed = Object.hasOwn(ALLOWED_EXTENSIONS, extension) ? ALLOWED_EXTENSIONS[extension] : undefined;
  if (magic === null || allowed === undefined) return { ok: false, reason: "type_not_allowed" };
  if (allowed.magic !== magic) return { ok: false, reason: "type_mismatch" };
  return { ok: true, contentType: allowed.contentType };
}
