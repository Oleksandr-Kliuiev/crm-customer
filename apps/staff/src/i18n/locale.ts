import { isLocale, type Locale } from "@crm/ui/locales";
import { negotiateLocale } from "@crm/ui/negotiate";

/**
 * Staff UI language until S1.2 (design-system §10.1): an explicit choice in the `crm_locale` cookie, otherwise
 * Accept-Language, otherwise nb. Staff URLs carry no language. From S1.2 `users.locale` and the `xms_pl` claim
 * come first.
 */
export function resolveStaffLocale(cookie: string | undefined, acceptLanguage: string | null): Locale {
  return isLocale(cookie) ? cookie : negotiateLocale(acceptLanguage);
}
