import { API_CSP } from "./csp.ts";

export type WebApp = "staff" | "public";

export interface HeaderEntry {
  readonly key: string;
  readonly value: string;
}

/** Disables powerful features none of the apps use (minimal Permissions-Policy, conventions §5). */
export const PERMISSIONS_POLICY = [
  "accelerometer=()",
  "browsing-topics=()",
  "camera=()",
  "display-capture=()",
  "geolocation=()",
  "gyroscope=()",
  "magnetometer=()",
  "microphone=()",
  "payment=()",
  "usb=()",
].join(", ");

/**
 * Static headers for every response (next.config `headers()`). The page CSP carries a nonce and is set
 * per request by the proxy; this list never contains it. No HSTS: its only owner is the TLS edge (Caddy in prod, D19),
 * so the apps never pin HTTPS on hosts like localhost.
 */
export function staticSecurityHeaders(app: WebApp): HeaderEntry[] {
  const headers: HeaderEntry[] = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
  ];
  if (app === "staff") {
    // Legacy clickjacking guard for browsers without CSP frame-ancestors; public is embeddable by design.
    headers.push({ key: "X-Frame-Options", value: "DENY" });
    headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow" });
  }
  return headers;
}

/** Headers for `/api/*`: data only, never cached by shared caches. */
export function apiSecurityHeaders(): HeaderEntry[] {
  return [
    { key: "Content-Security-Policy", value: API_CSP },
    { key: "Cache-Control", value: "no-store" },
  ];
}
