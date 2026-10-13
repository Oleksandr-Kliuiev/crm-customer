/** Theme preference: an explicit light or dark theme, or `system`, which CSS resolves via `prefers-color-scheme`. */
export const THEME_PREFERENCES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === "string" && (THEME_PREFERENCES as readonly string[]).includes(value);
}

/** Whitelists a cookie or query value; anything else is `system` (design-system §11). */
export function resolveThemePreference(value: string | null | undefined): ThemePreference {
  return isThemePreference(value) ? value : "system";
}

/** Page background per theme (tokens.md hex map), for the browser UI colour. */
const BACKGROUND = { light: "#ffffff", dark: "#0a0a0a" } as const;

export interface ThemeViewport {
  readonly colorScheme: "light" | "dark" | "light dark";
  readonly themeColor: string | readonly { readonly media: string; readonly color: string }[];
}

/**
 * `<meta name="color-scheme">` and `theme-color` matching the server-rendered theme, so the canvas and native
 * controls never show the other scheme before the stylesheet applies (design-system §11).
 */
export function themeViewport(preference: ThemePreference): ThemeViewport {
  if (preference !== "system") return { colorScheme: preference, themeColor: BACKGROUND[preference] };
  return {
    colorScheme: "light dark",
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: BACKGROUND.light },
      { media: "(prefers-color-scheme: dark)", color: BACKGROUND.dark },
    ],
  };
}
