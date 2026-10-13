import { withPageCsp } from "@crm/web/proxy";
import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "./i18n/routing.ts";
import { getConfig } from "./server/config.ts";
import { resolveThemePreference } from "@crm/ui/theme-preference";
import { THEME_HEADER, themedPathname } from "./theme-segment.ts";

const intl = createMiddleware(routing);

/**
 * Locale routing (next-intl), then the theme: the internal path gets the `[theme]` segment from `?theme`
 * (theme-segment.ts). Redirects pass unchanged. Plus a per-request CSP nonce; framing is limited to
 * PUBLIC_FRAME_ANCESTORS.
 */
function route(request: NextRequest) {
  const theme = resolveThemePreference(request.nextUrl.searchParams.get("theme"));
  // next-intl forwards the request headers to rendering, so the 404 (no root params) sees the theme too.
  request.headers.set(THEME_HEADER, theme);
  const response = intl(request);
  if (response.headers.has("location")) return response;
  const target = new URL(response.headers.get("x-middleware-rewrite") ?? request.url);
  target.pathname = themedPathname(target.pathname, theme);
  // Same as NextResponse.rewrite, but keeps the request headers (nonce, locale) next-intl forwards.
  response.headers.delete("x-middleware-next");
  response.headers.set("x-middleware-rewrite", target.toString());
  return response;
}

export const proxy = withPageCsp(route, () => {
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
