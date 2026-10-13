import { withPageCsp } from "@crm/web/proxy";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing.ts";
import { getConfig } from "./server/config.ts";

const intl = createMiddleware(routing);

/** Locale routing plus a per-request CSP nonce. Framing is limited to PUBLIC_FRAME_ANCESTORS. */
export const proxy = withPageCsp(intl, () => {
  const config = getConfig();
  return {
    frameAncestors: config.frameAncestors,
    dev: process.env.NODE_ENV === "development",
    upgradeInsecureRequests: config.appEnv !== "local",
  };
});

export const config = {
  // Everything except API routes and real static assets, so every rendered HTML page (including 404s and
  // dotted paths such as `/t/<header>.<payload>.<signature>`) gets the CSP and frame-ancestors.
  matcher: ["/((?!api/|_next/static/|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml|\\.well-known/).*)"],
};
