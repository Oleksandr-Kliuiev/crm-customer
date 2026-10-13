import { RootDocument } from "@crm/ui/root-document";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { NotFoundView } from "../components/not-found-view.tsx";
import { requestTheme } from "../server/theme.ts";
import "./globals.css";

/**
 * Server-rendered 404 for every unmatched URL (`/en/unknown`, `/nb/t/a.b.c`). It bypasses the `[locale]/[theme]`
 * root layout, whose own not-found.tsx would only render after hydration (dynamic root segments), so the locale
 * comes from the proxy's next-intl header (see i18n/request.ts) and the theme from the proxy's theme header.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  const meta = await getTranslations("meta");
  return { title: `${t("title")} · ${meta("title")}` };
}

export default async function GlobalNotFound() {
  await connection();
  const [locale, theme] = await Promise.all([getLocale(), requestTheme()]);
  return (
    <RootDocument lang={locale} theme={theme}>
      <NextIntlClientProvider>
        <NotFoundView />
      </NextIntlClientProvider>
    </RootDocument>
  );
}
