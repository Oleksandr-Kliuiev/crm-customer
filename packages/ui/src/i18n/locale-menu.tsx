"use client";

import { LanguagesIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "../components/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../components/dropdown-menu.tsx";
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
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button variant="ghost" size="sm" aria-label={`${t("label")}: ${LOCALE_NATIVE_NAMES[current]}`}>
          <LanguagesIcon aria-hidden />
          <span className="uppercase" aria-hidden>
            {current}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{t("label")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={current}
          onValueChange={(value) => {
            if (isLocale(value) && value !== current) onSelect(value);
          }}
        >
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
