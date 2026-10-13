// Client theme API: toggle component and store. The boot script is exported separately (`@crm/ui/theme-script`).
export { isThemePreference, THEME_PREFERENCES, THEME_STORAGE_KEY, type ThemePreference } from "./preference.ts";
export { setThemePreference, useThemePreference } from "./store.ts";
export { ThemeToggle } from "./theme-toggle.tsx";
