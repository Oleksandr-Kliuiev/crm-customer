import "server-only";
import { resolveThemePreference, type ThemePreference } from "@crm/ui/theme-preference";
import { headers } from "next/headers";
import { THEME_HEADER } from "../theme-segment.ts";

/** Theme of the current request as the proxy resolved it from `?theme` (for pages without root params: 404). */
export async function requestTheme(): Promise<ThemePreference> {
  return resolveThemePreference((await headers()).get(THEME_HEADER));
}
