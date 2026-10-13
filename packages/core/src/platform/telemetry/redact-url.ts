/**
 * URL redaction for logs and telemetry (S1-contracts §7): drops credentials, query and fragment,
 * and masks path segments that carry tokens — either because they follow a token-bearing prefix
 * (`/t/<token>`, `/unsubscribe/<token>`) or because they look like a secret (long opaque string, JWT).
 * UUIDs and short numeric ids are kept: they are identifiers, not secrets.
 */
export const REDACTED_SEGMENT = "[redacted]";

const TOKEN_PREFIXES = new Set([
  "t",
  "token",
  "tokens",
  "unsubscribe",
  "verify",
  "confirm",
  "invite",
  "reset",
  "magic",
  "magic-link",
  "sign",
  "signing",
  "cancel",
  "consent",
  "download",
  "sas",
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPAQUE = /^[A-Za-z0-9_\-+=.~%]{24,}$/;
const JWT = /^[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*$/;

function looksLikeSecret(segment: string): boolean {
  if (UUID.test(segment)) return false;
  return JWT.test(segment) || OPAQUE.test(segment);
}

export function redactPath(path: string): string {
  const segments = path.split("/");
  let previousIsPrefix = false;
  const redacted = segments.map((segment) => {
    const masked = segment !== "" && (previousIsPrefix || looksLikeSecret(segment));
    previousIsPrefix = TOKEN_PREFIXES.has(segment.toLowerCase());
    return masked ? REDACTED_SEGMENT : segment;
  });
  return redacted.join("/");
}

const ABSOLUTE = /^[a-z][a-z0-9+.-]*:\/\//i;

/** Redacts an absolute URL or a path (`/t/abc?x=1`). Never throws. */
export function redactUrl(input: string): string {
  if (ABSOLUTE.test(input)) {
    try {
      const url = new URL(input);
      return `${url.protocol}//${url.host}${redactPath(url.pathname)}`;
    } catch {
      return REDACTED_SEGMENT;
    }
  }
  const end = input.search(/[?#]/);
  return redactPath(end === -1 ? input : input.slice(0, end));
}

/**
 * Redacts URLs and paths embedded in a span name, e.g. Next.js `fetch GET https://host/t/<token>?sig=…`.
 * Words that are neither absolute URLs nor paths (`GET`, `render route (app) /[locale]`) are kept.
 */
export function redactSpanName(name: string): string {
  return name
    .split(" ")
    .map((word) => (ABSOLUTE.test(word) || word.startsWith("/") ? redactUrl(word) : word))
    .join(" ");
}

/** OpenTelemetry attribute keys that hold URLs or paths (current and legacy semantic conventions). */
const URL_ATTRIBUTES = new Set(["url.full", "url.path", "http.url", "http.target", "url.original"]);
/** Attributes that repeat the span name (Next.js), which may embed a URL. */
const SPAN_NAME_ATTRIBUTES = new Set(["next.span_name"]);
/**
 * Query strings and cookies may carry tokens; the user agent and client IP are personal data (the project keeps
 * the user agent only as an HMAC hash, S1-contracts §1), so they never reach telemetry.
 */
const DROPPED_ATTRIBUTES = new Set([
  "url.query",
  "url.fragment",
  "http.request.header.cookie",
  "user_agent.original",
  "http.user_agent",
  "client.address",
  "http.client_ip",
]);

export type AttributeValue = string | number | boolean | readonly (string | number | boolean | null | undefined)[];

/** Returns a copy of span/log attributes with URL values redacted and query attributes removed. */
export function redactTelemetryAttributes(
  attributes: Readonly<Record<string, AttributeValue | undefined>>,
): Record<string, AttributeValue | undefined> {
  const output: Record<string, AttributeValue | undefined> = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (DROPPED_ATTRIBUTES.has(key)) continue;
    if (typeof value === "string" && URL_ATTRIBUTES.has(key)) output[key] = redactUrl(value);
    else if (typeof value === "string" && SPAN_NAME_ATTRIBUTES.has(key)) output[key] = redactSpanName(value);
    else output[key] = value;
  }
  return output;
}
