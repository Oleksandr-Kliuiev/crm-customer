/**
 * Parses PUBLIC_FRAME_ANCESTORS (space or comma separated) into CSP `frame-ancestors` sources.
 * Only `'none'`, `'self'` and plain origins (optionally with a leading `*.` wildcard) are accepted,
 * so the value cannot inject other CSP directives.
 */
const ORIGIN = /^(https?):\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?$/;
/** Keywords may be written without quotes, since env file parsers strip them. */
const KEYWORDS = new Map([
  ["'none'", "'none'"],
  ["none", "'none'"],
  ["'self'", "'self'"],
  ["self", "'self'"],
]);

export type FrameAncestorsResult =
  | { ok: true; sources: readonly string[] }
  | { ok: false; message: string };

export function parseFrameAncestors(raw: string, allowHttp: boolean): FrameAncestorsResult {
  const tokens = raw
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter((token) => token !== "");
  if (tokens.length === 0) return { ok: false, message: "is required" };

  const sources: string[] = [];
  for (const [index, token] of tokens.entries()) {
    const lowered = token.toLowerCase().replace(/\/$/, "");
    const keyword = KEYWORDS.get(lowered);
    if (keyword !== undefined) {
      sources.push(keyword);
      continue;
    }
    const match = ORIGIN.exec(lowered);
    if (match === null) return { ok: false, message: `entry #${index + 1} is not an origin or 'self'/'none'` };
    if (match[1] === "http" && !allowHttp) return { ok: false, message: `entry #${index + 1} must use https` };
    sources.push(lowered);
  }
  if (sources.includes("'none'") && sources.length > 1) {
    return { ok: false, message: "'none' cannot be combined with other sources" };
  }
  return { ok: true, sources: [...new Set(sources)] };
}
