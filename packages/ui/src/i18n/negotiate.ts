import { DEFAULT_LOCALE, isLocale, type Locale } from "./locales.ts";

/** Norwegian variants map to bokmål until nynorsk is supported (design-system §10.2). */
const ALIASES: Readonly<Record<string, Locale>> = { no: "nb", nn: "nb" };

/**
 * Picks the UI language from an Accept-Language header: highest q-value first, ties in header order; the default
 * when nothing matches. Only the primary subtag counts (`en-US` → `en`).
 */
export function negotiateLocale(header: string | null | undefined): Locale {
  if (header === null || header === undefined || header.trim() === "") return DEFAULT_LOCALE;
  const ranges = header
    .split(",")
    .map((part, index) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.map((param) => /^\s*q=([\d.]+)\s*$/.exec(param)?.[1]).find((value) => value !== undefined);
      return { language: tag.trim().toLowerCase().split("-")[0] ?? "", q: q === undefined ? 1 : Number(q), index };
    })
    .filter((range) => range.q > 0 && !Number.isNaN(range.q))
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const { language } of ranges) {
    const locale = ALIASES[language] ?? language;
    if (isLocale(locale)) return locale;
  }
  return DEFAULT_LOCALE;
}
