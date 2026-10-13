import type { ThemePreference } from "@crm/ui/theme-preference";

/**
 * Request header with the whitelisted theme, set by the proxy for every page request. global-not-found has no
 * root params (unmatched URLs never reach `[theme]`), so the 404 reads the theme from here.
 */
export const THEME_HEADER = "x-crm-theme";

/**
 * Public pages take their theme from `?theme=light|dark|system` (set by the embed snippet, design-system §11). The
 * proxy rewrites the request into the internal `app/[locale]/[theme]/` segment, so the root layout reads the theme
 * as a root param: no cookie, no script. The theme is already whitelisted (`resolveThemePreference`).
 */
export function themedPathname(internalPathname: string, theme: ThemePreference): string {
  const [, locale = "", ...rest] = internalPathname.split("/");
  return ["", locale, theme, ...rest].join("/");
}

/** Query that keeps an explicit theme on internal links; `system` is the default and needs none. */
export function themeQuery(theme: ThemePreference): Record<string, string> {
  return theme === "system" ? {} : { theme };
}
