import { withPageCsp } from "@crm/web/proxy";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing.ts";
import { getConfig } from "./server/config.ts";

const intl = createMiddleware(routing);

/** Locale routing plus a per-request CSP nonce. Staff pages can never be framed. */
export const proxy = withPageCsp(
  (request) => {
    // Language comes from the URL or an explicit choice (cookie), never from Accept-Language: nb is the default.
    request.headers.delete("accept-language");
    return intl(request);
  },
  () => ({
    frameAncestors: ["'none'"],
    dev: process.env.NODE_ENV === "development",
    upgradeInsecureRequests: getConfig().appEnv !== "local",
  }),
);

export const config = {
  // Everything except API routes and real static assets, so every rendered HTML page (including 404s and
  // dotted paths such as `/t/<header>.<payload>.<signature>`) gets the CSP and frame-ancestors.
  matcher: ["/((?!api/|_next/static/|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml|\\.well-known/).*)"],
};
