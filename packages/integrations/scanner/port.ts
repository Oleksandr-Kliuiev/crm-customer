/**
 * Malware scanner port (D21): the worker streams a quarantined file to clamd (`zINSTREAM`). Fail-closed: only an
 * explicit `OK` is clean. clamd reports files it could not fully inspect as heuristic findings (with
 * `AlertExceedsMax`, `AlertEncrypted`, `AlertBrokenExecutables`, `AlertOLE2Macros` enabled in the stack's
 * clamd.conf); `unscannableReason` maps those to a `failed` reason instead of `infected`.
 */
export interface ScannerVersion {
  /** e.g. `ClamAV 1.4.3`. */
  readonly engine: string;
  /** Version of the daily signature database, or null when clamd has none loaded. */
  readonly signatureVersion: number | null;
  /** Build time of the loaded signature database (UTC), or null when unknown: treated as stale. */
  readonly signatureDate: Date | null;
}

export type ScanVerdict = { readonly result: "ok" } | { readonly result: "found"; readonly signature: string };

export interface ScannerPort {
  /** `zVERSION`; throws ScannerError. */
  version(): Promise<ScannerVersion>;
  /**
   * Streams the bytes to the scanner and returns its verdict. Throws ScannerError when the scanner is unavailable,
   * times out, reports an error or the stream exceeds its size limit; errors of `source` propagate unchanged.
   */
  scan(source: AsyncIterable<Uint8Array>): Promise<ScanVerdict>;
}

export const SCANNER_ERROR_CODES = ["unavailable", "timeout", "size_limit", "scan_error", "protocol"] as const;
export type ScannerErrorCode = (typeof SCANNER_ERROR_CODES)[number];

/** Messages carry codes only. */
export class ScannerError extends Error {
  override readonly name = "ScannerError";
  readonly code: ScannerErrorCode;

  constructor(code: ScannerErrorCode, options: { cause?: unknown } = {}) {
    super(`scanner: ${code}`, options.cause === undefined ? undefined : { cause: options.cause });
    this.code = code;
  }
}

export function isScannerError(error: unknown): error is ScannerError {
  return error instanceof ScannerError;
}

export const UNSCANNABLE_REASONS = ["limits_exceeded", "encrypted", "broken_executable", "ole2_macros"] as const;
export type UnscannableReason = (typeof UNSCANNABLE_REASONS)[number];

const UNSCANNABLE: readonly (readonly [RegExp, UnscannableReason])[] = [
  [/^Heuristics\.Limits\.Exceeded(\.|$)/, "limits_exceeded"],
  [/^Heuristics\.Encrypted(\.|$)/, "encrypted"],
  [/^Broken\.Executable(\.|$)/, "broken_executable"],
  [/^Heuristics\.OLE2\.ContainsMacros(\.|$)/, "ole2_macros"],
];

/**
 * A finding that means "could not be inspected" (limits, encryption, broken executables, Office macros) rather than
 * a malware signature; such files are `failed` and never served (architecture §12). Null for real signatures.
 */
export function unscannableReason(signature: string): UnscannableReason | null {
  for (const [pattern, reason] of UNSCANNABLE) if (pattern.test(signature)) return reason;
  return null;
}

/** Parses the reply to `zINSTREAM` (without the trailing NUL). */
export function parseScanReply(reply: string): ScanVerdict {
  const text = reply.trim();
  if (text === "stream: OK") return { result: "ok" };
  const found = /^stream: (\S.*) FOUND$/.exec(text);
  if (found?.[1] !== undefined) return { result: "found", signature: found[1] };
  if (/size limit exceeded/i.test(text)) throw new ScannerError("size_limit");
  if (/ERROR$/.test(text)) throw new ScannerError("scan_error");
  throw new ScannerError("protocol");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `Mon Oct 12 07:47:21 2026` (C `asctime` of the clamd container, UTC). */
function parseClamDate(value: string): Date | null {
  const match = /^[A-Z][a-z]{2} ([A-Z][a-z]{2}) +(\d{1,2}) (\d{2}):(\d{2}):(\d{2}) (\d{4})$/.exec(value.trim());
  if (match === null) return null;
  const [, month = "", day = "", hours = "", minutes = "", seconds = "", year = ""] = match;
  const monthIndex = MONTHS.indexOf(month);
  if (monthIndex === -1) return null;
  const date = new Date(Date.UTC(Number(year), monthIndex, Number(day), Number(hours), Number(minutes), Number(seconds)));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Parses `ClamAV 1.4.3/27795/Mon Oct 12 07:47:21 2026`; without a database clamd answers `ClamAV 1.4.3`. */
export function parseVersionReply(reply: string): ScannerVersion {
  const text = reply.trim();
  if (!text.startsWith("ClamAV ")) throw new ScannerError("protocol");
  const [engine = "", database, date] = text.split("/");
  const signatureVersion = database !== undefined && /^\d+$/.test(database) ? Number(database) : null;
  return { engine, signatureVersion, signatureDate: date === undefined ? null : parseClamDate(date) };
}
