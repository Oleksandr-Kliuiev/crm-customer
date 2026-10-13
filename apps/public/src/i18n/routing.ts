import { DEFAULT_LOCALE, LOCALES } from "@crm/ui/locales";
import { defineRouting } from "next-intl/routing";

/**
 * Public routing: nb at `/`, en at `/en`. The URL alone decides the language: pages are embedded in the client's
 * website (third-party iframes cannot rely on cookies) and links from e-mails must open in the language they name.
 */
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "as-needed",
  localeDetection: false,
  localeCookie: false,
});
