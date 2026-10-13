"use client";

import { LocaleMenu } from "@crm/ui/locale-menu";
import { useLocale } from "next-intl";
import { useState } from "react";
import { getPathname, usePathname } from "../i18n/navigation.ts";
import { LOCALE_COOKIE } from "../i18n/routing.ts";

/**
 * Switches language on the current page with a full document load. `[locale]` is the root segment, so a client
 * transition would re-render <html> and drop the theme class set by the boot script; a reload re-runs it.
 * The choice is stored first: without it the proxy would send `/` back to a previously chosen `/en`.
 */
export function LocaleSwitcher() {
  const locale = useLocale();
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  return (
    <LocaleMenu
      current={locale}
      disabled={pending}
      onSelect={(next) => {
        setPending(true);
        document.cookie = `${LOCALE_COOKIE.name}=${next}; path=/; max-age=${String(LOCALE_COOKIE.maxAge)}; samesite=${LOCALE_COOKIE.sameSite}`;
        window.location.assign(getPathname({ href: pathname, locale: next }) + window.location.search);
      }}
    />
  );
}
