/**
 * Content Security Policy for the Next.js apps (conventions §5).
 * Pages get a per-request nonce with 'strict-dynamic'; API routes return data only and get a deny-all policy.
 */
export interface PageCspOptions {
  /** Fresh, unpredictable value per request (see createNonce). */
  readonly nonce: string;
  /** CSP `frame-ancestors` sources: `'none'` for staff, PUBLIC_FRAME_ANCESTORS for public. */
  readonly frameAncestors: readonly string[];
  /** next dev needs 'unsafe-eval' (React debugging); production never gets it. */
  readonly dev: boolean;
  /** Adds `upgrade-insecure-requests`; off locally where apps run over plain http. */
  readonly upgradeInsecureRequests: boolean;
}

const NONCE = /^[A-Za-z0-9+/=_-]{16,}$/;

export function createNonce(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString("base64");
}

export function buildPageCsp(options: PageCspOptions): string {
  if (!NONCE.test(options.nonce)) throw new Error("buildPageCsp: nonce must be a base64 token");
  if (options.frameAncestors.length === 0) throw new Error("buildPageCsp: frameAncestors must not be empty");
  const scriptSrc = ["'self'", `'nonce-${options.nonce}'`, "'strict-dynamic'"];
  if (options.dev) scriptSrc.push("'unsafe-eval'");
  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    // Inline style attributes come from SSR of UI primitives; style injection is a low-impact vector.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${options.frameAncestors.join(" ")}`,
  ];
  if (options.upgradeInsecureRequests) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

/** API routes never render HTML: nothing may load, run or embed them. */
export const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
