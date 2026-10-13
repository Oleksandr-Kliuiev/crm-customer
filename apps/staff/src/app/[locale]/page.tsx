import { AppShell } from "@crm/ui/app-shell";
import { ThemeToggle } from "@crm/ui/theme";
import { LayoutDashboardIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LocaleSwitcher } from "../../components/locale-switcher.tsx";

/** Placeholder start page until sign-in and the dashboard arrive in S1.2. */
// Pages render per request (CSP nonce), so the locale comes from the proxy; no static params needed.
export default async function HomePage() {
  const t = await getTranslations("home");
  const common = await getTranslations("common");
  const meta = await getTranslations("meta");
  return (
    <AppShell
      title={meta("title")}
      skipLabel={common("skipToContent")}
      actions={
        <>
          <LocaleSwitcher />
          <ThemeToggle />
        </>
      }
    >
      <section aria-labelledby="home-title" className="mx-auto flex max-w-xl flex-col items-center text-center">
        <div className="mb-6 flex size-12 items-center justify-center rounded-xl border bg-card shadow-xs">
          <LayoutDashboardIcon className="size-6 text-muted-foreground" aria-hidden />
        </div>
        <h1 id="home-title" className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {t("title")}
        </h1>
        <p className="mt-4 text-base text-pretty text-muted-foreground sm:text-lg">{t("lead")}</p>
        <p className="mt-8 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm text-muted-foreground">
          <span className="size-2 rounded-full bg-success" aria-hidden />
          {t("status")}
        </p>
      </section>
    </AppShell>
  );
}
