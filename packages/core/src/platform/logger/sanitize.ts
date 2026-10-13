import { ConfigError, isDomainError } from "../errors.ts";
import { redactUrl } from "../telemetry/redact-url.ts";

/**
 * Makes log fields safe: personal data and secrets are replaced by markers, errors are reduced to
 * type/code/stack, URLs lose query strings and token segments. Logs carry identifiers only.
 */
export const REDACTED = "[redacted]";

const SENSITIVE_PARTS = [
  "password",
  "passwd",
  "secret",
  "token",
  "authorization",
  "cookie",
  "apikey",
  "credential",
  "email",
  "phone",
  "mobile",
  "address",
  "birth",
  "ssn",
  "nationalid",
  "fodselsnummer",
  "personnummer",
  "body",
  "payload",
  "useragent",
  "signature",
] as const;

const SENSITIVE_EXACT = new Set([
  "ip",
  "name",
  "firstname",
  "lastname",
  "fullname",
  "displayname",
  "givenname",
  "familyname",
  "surname",
  "tel",
  "comment",
  "message",
  "note",
  "notes",
  "text",
]);

const URL_KEYS = new Set(["url", "path", "href", "target", "route", "referer", "referrer", "location"]);
const EMAIL_LIKE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const MAX_DEPTH = 5;
const MAX_STRING = 1024;
const MAX_ARRAY = 50;

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function isSensitiveKey(key: string): boolean {
  const normalized = normalizeKey(key);
  return SENSITIVE_EXACT.has(normalized) || SENSITIVE_PARTS.some((part) => normalized.includes(part));
}

function isUrlKey(key: string): boolean {
  const normalized = normalizeKey(key);
  return URL_KEYS.has(normalized) || normalized.endsWith("url");
}

function sanitizeString(value: string): string {
  if (EMAIL_LIKE.test(value)) return REDACTED;
  return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
}

export interface SerializedError {
  type: string;
  code?: string;
  message?: string;
  stack?: string;
  cause?: SerializedError;
}

/**
 * Messages of unexpected errors may embed user data (e.g. database constraint details), so only
 * DomainError/ConfigError messages, which are developer-authored, are kept.
 */
export function serializeError(error: unknown, depth = 0): SerializedError {
  if (!(error instanceof Error)) return { type: typeof error };
  const result: SerializedError = { type: error.name };
  if (isDomainError(error)) result.code = error.code;
  if (isDomainError(error) || error instanceof ConfigError) result.message = error.message;
  const frames = error.stack?.split("\n").filter((line) => line.trimStart().startsWith("at "));
  if (frames !== undefined && frames.length > 0) result.stack = frames.map((line) => line.trim()).join("\n");
  if (error.cause !== undefined && depth < 3) result.cause = serializeError(error.cause, depth + 1);
  return result;
}

export function sanitizeValue(value: unknown, key = "", depth = 0): unknown {
  if (key !== "" && isSensitiveKey(key)) return value === undefined || value === null ? value : REDACTED;
  if (value instanceof Error) return serializeError(value);
  if (typeof value === "string") return sanitizeString(isUrlKey(key) ? redactUrl(value) : value);
  if (value === null || typeof value !== "object") {
    return typeof value === "function" || typeof value === "symbol" ? undefined : value;
  }
  if (value instanceof URL) return redactUrl(value.href);
  if (value instanceof Date) return value.toISOString();
  if (depth >= MAX_DEPTH) return "[truncated]";
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ARRAY).map((item: unknown) => sanitizeValue(item, key, depth + 1));
  }
  const output: Record<string, unknown> = {};
  for (const [childKey, child] of Object.entries(value)) {
    output[childKey] = sanitizeValue(child, childKey, depth + 1);
  }
  return output;
}

export function sanitizeFields(fields: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) output[key] = sanitizeValue(value, key, 0);
  return output;
}
