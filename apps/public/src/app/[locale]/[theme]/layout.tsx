import { RootDocument } from "@crm/ui/root-document";
import { isThemePreference, themeViewport } from "@crm/ui/theme-preference";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { routing } from "../../../i18n/routing.ts";
import "../../globals.css";

export async function generateMetadata({ params }: LayoutProps<"/[locale]/[theme]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: { default: t("title"), template: `%s · ${t("title")}` }, description: t("description") };
}

export async function generateViewport({ params }: LayoutProps<"/[locale]/[theme]">): Promise<Viewport> {
  const { theme } = await params;
  const { colorScheme, themeColor } = themeViewport(isThemePreference(theme) ? theme : "system");
  return { colorScheme, themeColor: typeof themeColor === "string" ? themeColor : [...themeColor] };
}

/**
 * Root layout of public pages. `locale` and `theme` are root params set by the proxy (`/en/…?theme=dark` →
 * `/en-GB/dark/…`), so `<html lang data-theme>` needs no cookie and no script (design-system §11). `connection()`
 * keeps rendering per request: Next.js can only put the per-request CSP nonce on its scripts when it renders the
 * page for that request.
 */
export default async function PublicRootLayout({ children, params }: LayoutProps<"/[locale]/[theme]">) {
  await connection();
  const { locale, theme } = await params;
  if (!hasLocale(routing.locales, locale) || !isThemePreference(theme)) notFound();
  return (
    <RootDocument lang={locale} theme={theme}>
      <NextIntlClientProvider>{children}</NextIntlClientProvider>
    </RootDocument>
  );
}
