import { createHmac, hkdfSync } from "node:crypto";

/**
 * Session fingerprints (backlog item 6): the client IP and User-Agent are kept only as keyed HMAC-SHA-256, so equal
 * values can be compared (e.g. "same device") without storing them. The key is derived from BETTER_AUTH_SECRET with
 * HKDF and a fixed purpose label, so it differs from Better Auth's own cookie-signing key.
 */
export type Fingerprint = (value: string | null | undefined) => string | null;

export function createFingerprint(secret: string): Fingerprint {
  const key = Buffer.from(hkdfSync("sha256", secret, "crm.identity", "session-fingerprint-v1", 32));
  return (value) => {
    if (value === null || value === undefined || value === "") return null;
    return createHmac("sha256", key).update(value).digest("hex");
  };
}
