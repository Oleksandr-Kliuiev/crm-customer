// Client theme API: the toggle component and the store. Server-safe parsing lives in `@crm/ui/theme-preference`.
export { setThemePreference, type ThemePersistence, useThemePreference } from "./store.ts";
export { ThemeToggle, type ThemeToggleProps } from "./theme-toggle.tsx";
