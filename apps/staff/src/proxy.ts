import { withPageCsp } from "@crm/web/proxy";
import { NextResponse } from "next/server";
import { getConfig } from "./server/config.ts";
import { RETURN_PATH_HEADER } from "./server/return-path.ts";

/**
 * Per-request CSP nonce for every page. Staff has no locale routing (the language comes from the `crm_locale`
 * cookie, see i18n/request.ts) and can never be framed. The requested path is passed on (overwriting any client value)
 * so `requireUser()` can send the user back to it after sign-in.
 */
export const proxy = withPageCsp(
  (request) => {
    request.headers.set(RETURN_PATH_HEADER, `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.next({ request: { headers: request.headers } });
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
