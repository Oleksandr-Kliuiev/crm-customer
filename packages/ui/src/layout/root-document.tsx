import type { ReactNode } from "react";
import type { ThemePreference } from "../theme/preference.ts";

export interface RootDocumentProps {
  /** BCP 47 language of the page (`<html lang>`): `nb` or `en-GB`. */
  readonly lang: string;
  /** Theme rendered by the server (staff: `crm_theme` cookie, public: `?theme`); `system` follows the OS in CSS. */
  readonly theme: ThemePreference;
  /** Staff density (`crm_density` cookie); omitted in public. */
  readonly density?: "comfortable" | "compact";
  /** Classes for `<html>`, e.g. the next/font variable that defines `--font-inter` in apps/staff. */
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * `<html>` shell of every root layout: language, theme and density come from the server, so the first paint is
 * already right without a script in <head>, a `.dark` class or localStorage (design-system §11). The theme toggle
 * changes `data-theme` on the client before React re-renders the layout, hence suppressHydrationWarning.
 */
export function RootDocument({ lang, theme, density, className, children }: RootDocumentProps) {
  return (
    <html lang={lang} data-theme={theme} data-density={density} className={className} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
