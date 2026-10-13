/** UI languages of every app: Norwegian bokmål (default) and English. */
export const LOCALES = ["nb", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "nb";

/** Language names are always shown in their own language, so a user can find theirs in any UI language. */
export const LOCALE_NATIVE_NAMES: Readonly<Record<Locale, string>> = {
  nb: "Norsk bokmål",
  en: "English",
};

/**
 * next-intl locale of each UI language: also `<html lang>` and the `Intl` formatting locale (design-system §10.1).
 * Bare `en` would format as en-US ("10/13/26", "9:05 AM"), so English is always en-GB. `nb` formats as nb-NO.
 */
export const INTL_LOCALES = { nb: "nb", en: "en-GB" } as const satisfies Record<Locale, string>;
export type IntlLocale = (typeof INTL_LOCALES)[Locale];

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** UI language of a next-intl locale (`en-GB` → `en`); unknown tags fall back to the default. */
export function uiLocaleOf(intlLocale: string): Locale {
  const language = intlLocale.split("-")[0];
  return isLocale(language) ? language : DEFAULT_LOCALE;
}
