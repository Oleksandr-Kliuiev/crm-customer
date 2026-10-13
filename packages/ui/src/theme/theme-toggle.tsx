"use client";

import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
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
import { isThemePreference, type ThemePreference } from "./preference.ts";
import { setThemePreference, type ThemePersistence, useThemePreference } from "./store.ts";

const OPTIONS: readonly { value: ThemePreference; Icon: typeof SunIcon }[] = [
  { value: "light", Icon: SunIcon },
  { value: "dark", Icon: MoonIcon },
  { value: "system", Icon: MonitorIcon },
];

export interface ThemeToggleProps {
  /** Where the choice is remembered: the `crm_theme` cookie (staff) or the `?theme` query (public). */
  readonly persistence: ThemePersistence;
}

/** Light / dark / system menu. The trigger icon follows the applied theme through CSS, so it never flashes. */
export function ThemeToggle({ persistence }: ThemeToggleProps) {
  const t = useTranslations("common.theme");
  const preference = useThemePreference();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={t("label")} title={t("label")} />}>
        <SunIcon className="dark:hidden" aria-hidden />
        <MoonIcon className="hidden dark:block" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuRadioGroup
          value={preference}
          onValueChange={(value) => {
            if (isThemePreference(value)) setThemePreference(value, persistence);
          }}
        >
          <DropdownMenuLabel>{t("label")}</DropdownMenuLabel>
          {OPTIONS.map(({ value, Icon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <Icon aria-hidden />
              {t(value)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
