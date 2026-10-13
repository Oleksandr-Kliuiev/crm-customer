import { RootDocument } from "@crm/ui/root-document";
import { themeViewport } from "@crm/ui/theme-preference";
import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { readDevicePreferences } from "../server/preferences.ts";
import { inter } from "./fonts.ts";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return {
    title: { default: t("title"), template: `%s · ${t("title")}` },
    description: t("description"),
    robots: { index: false, follow: false },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const { theme } = await readDevicePreferences();
  const { colorScheme, themeColor } = themeViewport(theme);
  return { colorScheme, themeColor: typeof themeColor === "string" ? themeColor : [...themeColor] };
}

/**
 * Root layout: `<html lang data-theme data-density>` from the request (cookies, Accept-Language), so there is no
 * theme script and no flash. Reading cookies makes every page render per request, which the CSP nonce needs anyway.
 */
export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [locale, { theme, density }] = await Promise.all([getLocale(), readDevicePreferences()]);
  return (
    <RootDocument lang={locale} theme={theme} density={density} className={inter.variable}>
      <NextIntlClientProvider>{children}</NextIntlClientProvider>
    </RootDocument>
  );
}
