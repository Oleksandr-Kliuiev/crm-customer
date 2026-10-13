import { INTL_LOCALES } from "@crm/ui/locales";
import { defineRouting } from "next-intl/routing";

/**
 * Public routing (design-system §10.1): `/nb/…` and `/en/…` (internally `en-GB`, so English formats as en-GB).
 * The URL alone decides the language of a page: it is embedded in the client's website (third-party iframes cannot
 * rely on cookies) and links from e-mails must open in the language they name. Only a bare path without a prefix
 * (`/`) is redirected by Accept-Language; no locale cookie is ever set.
 */
export const routing = defineRouting({
  locales: [INTL_LOCALES.nb, INTL_LOCALES.en],
  defaultLocale: INTL_LOCALES.nb,
  localePrefix: { mode: "always", prefixes: { [INTL_LOCALES.en]: "/en" } },
  localeDetection: true,
  localeCookie: false,
  alternateLinks: false,
});
