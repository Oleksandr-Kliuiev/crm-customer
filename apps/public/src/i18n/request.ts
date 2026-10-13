import { FORMATS, TIME_ZONE } from "@crm/ui/formats";
import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { headers } from "next/headers";
import { locale as rootLocale } from "next/root-params";
import { routing } from "./routing.ts";

const shared = {
  nb: () => import("@crm/ui/messages/nb.json"),
  "en-GB": () => import("@crm/ui/messages/en.json"),
};
const own = {
  nb: () => import("../../messages/nb.json"),
  "en-GB": () => import("../../messages/en.json"),
};

/** Request header in which the next-intl proxy passes the locale it resolved for the URL. */
const PROXY_LOCALE_HEADER = "x-next-intl-locale";

// The locale is the root `[locale]` segment (next/root-params). global-not-found has no such segment (rootLocale()
// resolves to undefined there despite its type); then the locale the proxy resolved for the URL applies.
// next-intl calls this once per request.
export default getRequestConfig(async () => {
  const segment = (await rootLocale()) as string | undefined;
  const requested = segment ?? (await headers()).get(PROXY_LOCALE_HEADER) ?? undefined;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const [common, app] = await Promise.all([shared[locale](), own[locale]()]);
  return { locale, timeZone: TIME_ZONE, formats: FORMATS, messages: { ...common.default, ...app.default } };
});
