/** UI languages of every app: Norwegian bokmål (default) and English. */
export const LOCALES = ["nb", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "nb";

/** Language names are always shown in their own language, so a user can find theirs in any UI language. */
export const LOCALE_NATIVE_NAMES: Readonly<Record<Locale, string>> = {
  nb: "Norsk bokmål",
  en: "English",
};

/** BCP 47 tags for `Intl` formatting and the `lang` attribute. */
export const LOCALE_TAGS: Readonly<Record<Locale, string>> = { nb: "nb-NO", en: "en-GB" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}
