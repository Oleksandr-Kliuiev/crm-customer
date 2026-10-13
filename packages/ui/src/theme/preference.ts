/** Theme preference shared by the inline boot script and the client store. */
export const THEME_PREFERENCES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

/** localStorage key; per origin, so staff and public keep separate choices. */
export const THEME_STORAGE_KEY = "crm-theme";

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === "string" && (THEME_PREFERENCES as readonly string[]).includes(value);
}
