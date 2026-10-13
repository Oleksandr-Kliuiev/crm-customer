import { FORMATS, TIME_ZONE } from "@crm/ui/formats";
import { INTL_LOCALES } from "@crm/ui/locales";
import { LOCALE_COOKIE } from "@crm/ui/preferences";
import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { resolveStaffLocale } from "./locale.ts";

const shared = {
  nb: () => import("@crm/ui/messages/nb.json"),
  en: () => import("@crm/ui/messages/en.json"),
};
const own = {
  nb: () => import("../../messages/nb.json"),
  en: () => import("../../messages/en.json"),
};

/** Staff has no locale routing: the language comes from the request (see locale.ts); `en` renders as en-GB. */
export default getRequestConfig(async () => {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  const locale = resolveStaffLocale(cookieStore.get(LOCALE_COOKIE)?.value, headerList.get("accept-language"));
  const [common, app] = await Promise.all([shared[locale](), own[locale]()]);
  return {
    locale: INTL_LOCALES[locale],
    timeZone: TIME_ZONE,
    formats: FORMATS,
    messages: { ...common.default, ...app.default },
  };
});
