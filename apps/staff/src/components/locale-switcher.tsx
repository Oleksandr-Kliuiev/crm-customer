"use client";

import { LocaleMenu } from "@crm/ui/locale-menu";
import { uiLocaleOf } from "@crm/ui/locales";
import { LOCALE_COOKIE, writePreferenceCookie } from "@crm/ui/preferences";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocaleAction } from "../app/actions.ts";

/**
 * Switches the staff language on the current page: stores the choice in the `crm_locale` cookie and, when signed in,
 * in `users.locale` (server action), then re-renders the page on the server (staff URLs carry no language). Client
 * state of the page is kept.
 */
export function LocaleSwitcher({ signedIn = false }: { readonly signedIn?: boolean }) {
  const locale = uiLocaleOf(useLocale());
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <LocaleMenu
      current={locale}
      disabled={pending}
      onSelect={(next) => {
        writePreferenceCookie(LOCALE_COOKIE, next);
        startTransition(async () => {
          if (signedIn) await setLocaleAction(next);
          router.refresh();
        });
      }}
    />
  );
}
