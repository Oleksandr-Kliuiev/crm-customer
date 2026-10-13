import type { ScannerPort, ScannerVersion, ScanVerdict } from "./port.ts";
import { ScannerError } from "./port.ts";

/**
 * Test content markers understood by FakeScanner and the clamd test stub (`testing.ts`). EICAR is the standard
 * antivirus test string; the others stand in for files clamd reports with heuristic findings (S1.3 §6 checks 8, 16).
 */
export const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
export const TEST_MARKERS = {
  limits: "CRM-SCANNER-TEST:LIMITS-EXCEEDED",
  encrypted: "CRM-SCANNER-TEST:ENCRYPTED",
  macros: "CRM-SCANNER-TEST:OLE2-MACROS",
  error: "CRM-SCANNER-TEST:ERROR",
} as const;

/** clamd's reply (without NUL) for the bytes, by marker. */
export function markerReply(data: Buffer): string {
  if (data.includes(EICAR)) return "stream: Eicar-Test-Signature FOUND";
  if (data.includes(TEST_MARKERS.limits)) return "stream: Heuristics.Limits.Exceeded.MaxRecursion FOUND";
  if (data.includes(TEST_MARKERS.encrypted)) return "stream: Heuristics.Encrypted.Zip FOUND";
  if (data.includes(TEST_MARKERS.macros)) return "stream: Heuristics.OLE2.ContainsMacros FOUND";
  if (data.includes(TEST_MARKERS.error)) return "stream: Can't allocate memory ERROR";
  return "stream: OK";
}

/**
 * In-process scanner for `pnpm dev` (`SCANNER_ADAPTER=fake`, APP_ENV=local only) and unit tests: answers by the
 * markers above with fresh signatures. Never used outside local; the stack runs real clamd.
 */
export class FakeScanner implements ScannerPort {
  signatureDate: Date | null;
  /** When set, every call fails with this error (clamd down). */
  failure: ScannerError | null = null;
  scans = 0;

  constructor(options: { signatureDate?: Date | null } = {}) {
    this.signatureDate = options.signatureDate === undefined ? new Date() : options.signatureDate;
  }

  version(): Promise<ScannerVersion> {
    if (this.failure !== null) return Promise.reject(this.failure);
    return Promise.resolve({ engine: "FakeScanner", signatureVersion: 1, signatureDate: this.signatureDate });
  }

  async scan(source: AsyncIterable<Uint8Array>): Promise<ScanVerdict> {
    const parts: Buffer[] = [];
    for await (const chunk of source) parts.push(Buffer.from(chunk));
    if (this.failure !== null) throw this.failure;
    this.scans += 1;
    const reply = markerReply(Buffer.concat(parts));
    const found = /^stream: (.+) FOUND$/.exec(reply);
    if (found?.[1] !== undefined) return { result: "found", signature: found[1] };
    if (reply.endsWith("ERROR")) throw new ScannerError("scan_error");
    return { result: "ok" };
  }
}
