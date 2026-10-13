import "server-only";
import { DENSITY_COOKIE, type Density, resolveDensity, THEME_COOKIE } from "@crm/ui/preferences";
import { resolveThemePreference, type ThemePreference } from "@crm/ui/theme-preference";
import { cookies } from "next/headers";

export interface DevicePreferences {
  readonly theme: ThemePreference;
  readonly density: Density;
}

/** Theme and density of this device (design-system §11): `crm_theme` and `crm_density` cookies, whitelisted. */
export async function readDevicePreferences(): Promise<DevicePreferences> {
  const store = await cookies();
  return {
    theme: resolveThemePreference(store.get(THEME_COOKIE)?.value),
    density: resolveDensity(store.get(DENSITY_COOKIE)?.value),
  };
}
