/**
 * Device preferences of staff (design-system §10.1, §11). Plain values readable by the server, so the first HTML
 * already carries `<html lang data-theme data-density>`; nothing here is personal data or a secret.
 */
export const LOCALE_COOKIE = "crm_locale";
export const THEME_COOKIE = "crm_theme";
export const DENSITY_COOKIE = "crm_density";

/** One year, in seconds. */
export const PREFERENCE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const DENSITIES = ["comfortable", "compact"] as const;
export type Density = (typeof DENSITIES)[number];

export function resolveDensity(value: string | undefined): Density {
  return value === "compact" ? "compact" : "comfortable";
}

/**
 * Writes a preference cookie from the browser: `Path=/; SameSite=Lax`, one year, `Secure` on https. Plain http is
 * only used locally (localhost), where WebKit drops `Secure` cookies.
 */
export function writePreferenceCookie(name: string, value: string): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${String(PREFERENCE_COOKIE_MAX_AGE)}; SameSite=Lax${secure}`;
}
