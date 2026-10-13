import { isLocale, type Locale } from "@crm/ui/locales";
import { negotiateLocale } from "@crm/ui/negotiate";

/**
 * Staff UI language (design-system §10.1): the signed-in user's stored choice (`users.locale`), else the device's
 * `crm_locale` cookie (set before sign-in and on every switch), else Accept-Language, else nb. Staff URLs carry no
 * language. The `xms_pl` claim is not requested (scopes stay `openid profile email`).
 */
export function resolveStaffLocale(
  cookie: string | undefined,
  acceptLanguage: string | null,
  userLocale: Locale | null = null,
): Locale {
  if (userLocale !== null) return userLocale;
  return isLocale(cookie) ? cookie : negotiateLocale(acceptLanguage);
}
