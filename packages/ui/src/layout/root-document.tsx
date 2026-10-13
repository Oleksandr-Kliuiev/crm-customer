import type { ReactNode } from "react";
import { THEME_BOOT_SCRIPT } from "../theme/script.ts";

export interface RootDocumentProps {
  /** BCP 47 language of the page (`<html lang>`). */
  readonly lang: string;
  /** Per-request CSP nonce from the proxy; the theme boot script is inline and needs it. */
  readonly nonce: string | undefined;
  readonly children: ReactNode;
}

/**
 * `<html>` shell shared by root layouts and `global-not-found`: language, and the theme applied before first paint.
 * The boot script is a parser-inserted inline script in <head> (next/script would defer it to the bootstrap
 * chunk). Browsers hide the nonce attribute after parsing and the script sets a theme class on <html>, hence
 * suppressHydrationWarning on both.
 */
export function RootDocument({ lang, nonce, children }: RootDocumentProps) {
  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
