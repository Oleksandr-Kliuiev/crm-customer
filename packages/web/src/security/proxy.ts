import type { NextRequest, NextResponse } from "next/server";
import { buildPageCsp, createNonce, type PageCspOptions } from "./csp.ts";

/**
 * Request header through which server components can read the CSP nonce. No component reads it today; it is kept for
 * server components that need the nonce. Any inline script must carry it.
 */
export const NONCE_HEADER = "x-nonce";

export type ProxyHandler = (request: NextRequest) => NextResponse | Promise<NextResponse>;
export type CspSettings = Omit<PageCspOptions, "nonce">;

/**
 * Wraps the app's proxy with a per-request CSP nonce. Next.js reads the nonce from the
 * request's Content-Security-Policy header while rendering and applies it to its own scripts.
 */
export function withPageCsp(handler: ProxyHandler, settings: () => CspSettings): ProxyHandler {
  return async (request) => {
    const nonce = createNonce();
    const csp = buildPageCsp({ ...settings(), nonce });
    request.headers.set(NONCE_HEADER, nonce);
    request.headers.set("content-security-policy", csp);
    const response = await handler(request);
    response.headers.set("content-security-policy", csp);
    return response;
  };
}
