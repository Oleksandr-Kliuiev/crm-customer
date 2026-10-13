"use client";

import { LocaleMenu } from "@crm/ui/locale-menu";
import { useLocale } from "next-intl";
import { useState } from "react";
import { getPathname, usePathname } from "../i18n/navigation.ts";

/**
 * Switches language on the current page with a full document load. `[locale]` is the root segment, so a client
 * transition would re-render <html> and drop the theme class set by the boot script; a reload re-runs it.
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
        window.location.assign(getPathname({ href: pathname, locale: next }) + window.location.search);
      }}
    />
  );
}
