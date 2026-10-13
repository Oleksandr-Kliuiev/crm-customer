import { DEFAULT_LOCALE, LOCALES } from "@crm/ui/locales";
import { defineRouting } from "next-intl/routing";

/**
 * Staff routing: nb at `/`, en at `/en`. An explicit language choice is remembered in a cookie for a year;
 * the proxy ignores Accept-Language, so nb stays the default for everyone who has not chosen.
 */
export const LOCALE_COOKIE = { name: "crm-locale", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" } as const;

export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "as-needed",
  localeDetection: true,
  localeCookie: LOCALE_COOKIE,
});
