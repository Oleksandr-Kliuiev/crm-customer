import { RootDocument } from "@crm/ui/root-document";
import { NONCE_HEADER } from "@crm/web/proxy";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { NotFoundView } from "../components/not-found-view.tsx";
import "./globals.css";

/**
 * Server-rendered 404 for every unmatched URL (`/en/unknown`, `/t/a.b.c`). It bypasses the `[locale]` layout,
 * so the locale comes from the proxy's next-intl header (see i18n/request.ts) and the theme from RootDocument.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  const meta = await getTranslations("meta");
  return { title: `${t("title")} · ${meta("title")}` };
}

export default async function GlobalNotFound() {
  const locale = await getLocale();
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined;
  return (
    <RootDocument lang={locale} nonce={nonce}>
      <NextIntlClientProvider>
        <NotFoundView />
      </NextIntlClientProvider>
    </RootDocument>
  );
}
