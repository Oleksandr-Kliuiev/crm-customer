// Malware scanning (D21): clamd over TCP (`zINSTREAM`, fail-closed) and an in-process fake (APP_ENV=local, tests).
export {
  isScannerError,
  parseScanReply,
  parseVersionReply,
  SCANNER_ERROR_CODES,
  type ScannerErrorCode,
  ScannerError,
  type ScannerPort,
  type ScannerVersion,
  type ScanVerdict,
  UNSCANNABLE_REASONS,
  type UnscannableReason,
  unscannableReason,
} from "./port.ts";
export { ClamdScanner, type ClamdScannerOptions } from "./adapter.ts";
export { EICAR, FakeScanner, markerReply, TEST_MARKERS } from "./fake.ts";
