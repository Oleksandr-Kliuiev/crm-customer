"use client";

import { LanguagesIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "../components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu.tsx";
import { isLocale, type Locale, LOCALE_NATIVE_NAMES, LOCALES } from "./locales.ts";

export interface LocaleMenuProps {
  readonly current: Locale;
  readonly onSelect: (locale: Locale) => void;
  readonly disabled?: boolean;
}

/** Language menu. Routing stays in the app (next-intl navigation); this component only presents the choice. */
export function LocaleMenu({ current, onSelect, disabled = false }: LocaleMenuProps) {
  const t = useTranslations("common.locale");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        render={<Button variant="ghost" size="sm" />}
      >
        {/* The accessible name ("Språk nb") contains the visible code (WCAG 2.5.3 Label in Name). */}
        <LanguagesIcon aria-hidden />
        <span className="sr-only">{t("label")} </span>
        <span className="uppercase">{current}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuRadioGroup
          value={current}
          onValueChange={(value) => {
            if (isLocale(value) && value !== current) onSelect(value);
          }}
        >
          <DropdownMenuLabel>{t("label")}</DropdownMenuLabel>
          {LOCALES.map((locale) => (
            <DropdownMenuRadioItem key={locale} value={locale} lang={locale}>
              {LOCALE_NATIVE_NAMES[locale]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
