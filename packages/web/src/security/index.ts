// Security headers and CSP for the Next.js apps. Safe to import from next.config.ts (no Next.js runtime imports).
export { API_CSP, buildPageCsp, createNonce, type PageCspOptions } from "./csp.ts";
export {
  apiSecurityHeaders,
  DOWNLOAD_CSP,
  downloadSecurityHeaders,
  type HeaderEntry,
  PERMISSIONS_POLICY,
  staticSecurityHeaders,
  type WebApp,
} from "./headers.ts";
