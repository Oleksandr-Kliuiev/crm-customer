import { AppShell } from "@crm/ui/app-shell";
import { ThemeToggle } from "@crm/ui/theme";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LocaleSwitcher } from "./locale-switcher.tsx";

/** Staff page frame until the sidebar arrives (S2): header with language and theme menus. */
export async function StaffShell({ children }: { readonly children: ReactNode }) {
  const common = await getTranslations("common");
  const meta = await getTranslations("meta");
  return (
    <AppShell
      title={meta("title")}
      skipLabel={common("skipToContent")}
      fillViewport
      actions={
        <>
          <LocaleSwitcher />
          <ThemeToggle persistence="cookie" />
        </>
      }
    >
      {children}
    </AppShell>
  );
}
