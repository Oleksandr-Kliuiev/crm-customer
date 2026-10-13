"use client";

import { LocaleMenu } from "@crm/ui/locale-menu";
import { INTL_LOCALES, uiLocaleOf } from "@crm/ui/locales";
import { useLocale } from "next-intl";
import { useState } from "react";
import { getPathname, usePathname } from "../i18n/navigation.ts";

/**
 * Switches language on the current page with a full document load: `[locale]` is a root segment, so `<html lang>`
 * changes. The query (`?theme`) is kept.
 */
export function LocaleSwitcher() {
  const locale = uiLocaleOf(useLocale());
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  return (
    <LocaleMenu
      current={locale}
      disabled={pending}
      onSelect={(next) => {
        setPending(true);
        window.location.assign(getPathname({ href: pathname, locale: INTL_LOCALES[next] }) + window.location.search);
      }}
    />
  );
}
