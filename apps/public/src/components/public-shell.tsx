import { AppShell } from "@crm/ui/app-shell";
import { ThemeToggle } from "@crm/ui/theme";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LocaleSwitcher } from "./locale-switcher.tsx";

/**
 * Public page frame. No viewport-based height (it would pin an iframe's height). The theme toggle remembers the
 * choice in `?theme` only; it is hidden once embedding arrives (S2, design-system §11).
 */
export async function PublicShell({ children }: { readonly children: ReactNode }) {
  const common = await getTranslations("common");
  const meta = await getTranslations("meta");
  return (
    <AppShell
      title={meta("title")}
      skipLabel={common("skipToContent")}
      actions={
        <>
          <LocaleSwitcher />
          <ThemeToggle persistence="query" />
        </>
      }
    >
      {children}
    </AppShell>
  );
}
