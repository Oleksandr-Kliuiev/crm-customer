"use client";

import { LocaleMenu } from "@crm/ui/locale-menu";
import { uiLocaleOf } from "@crm/ui/locales";
import { LOCALE_COOKIE, writePreferenceCookie } from "@crm/ui/preferences";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

/**
 * Switches the staff language on the current page: stores the choice in the `crm_locale` cookie and re-renders
 * the page on the server (staff URLs carry no language). Client state of the page is kept.
 */
export function LocaleSwitcher() {
  const locale = uiLocaleOf(useLocale());
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <LocaleMenu
      current={locale}
      disabled={pending}
      onSelect={(next) => {
        writePreferenceCookie(LOCALE_COOKIE, next);
        startTransition(() => {
          router.refresh();
        });
      }}
    />
  );
}
