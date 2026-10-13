import { AppShell } from "@crm/ui/app-shell";
import { buttonVariants } from "@crm/ui/button";
import { ThemeToggle } from "@crm/ui/theme";
import { getTranslations } from "next-intl/server";
import { LocaleSwitcher } from "./locale-switcher.tsx";
import { Link } from "../i18n/navigation.ts";

/** Localized 404 content, used by `[locale]/not-found.tsx` and `global-not-found.tsx`. */
export async function NotFoundView() {
  const t = await getTranslations("notFound");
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
      <section aria-labelledby="not-found-title" className="mx-auto flex max-w-xl flex-col items-center text-center">
        <p className="text-sm font-medium text-muted-foreground">404</p>
        <h1 id="not-found-title" className="mt-2 text-3xl font-semibold tracking-tight text-balance">
          {t("title")}
        </h1>
        <p className="mt-4 text-pretty text-muted-foreground">{t("lead")}</p>
        <Link href="/" className={buttonVariants({ className: "mt-8" })}>
          {t("back")}
        </Link>
      </section>
    </AppShell>
  );
}
