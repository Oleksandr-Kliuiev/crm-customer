import { buttonVariants } from "@crm/ui/components/ui/button";
import { getTranslations } from "next-intl/server";
import { Link } from "../i18n/navigation.ts";
import { requestTheme } from "../server/theme.ts";
import { themeQuery } from "../theme-segment.ts";
import { PublicShell } from "./public-shell.tsx";

/** Localized 404 content, used by `[locale]/[theme]/not-found.tsx` and `global-not-found.tsx`. */
export async function NotFoundView() {
  const t = await getTranslations("notFound");
  const theme = await requestTheme();
  return (
    <PublicShell>
      <section aria-labelledby="not-found-title" className="mx-auto flex max-w-xl flex-col items-center text-center">
        <p className="text-sm font-medium text-muted-foreground">{404}</p>
        <h1 id="not-found-title" className="mt-2 text-2xl font-semibold">
          {t("title")}
        </h1>
        <p className="mt-4 text-base text-muted-foreground">{t("lead")}</p>
        <Link href={{ pathname: "/", query: themeQuery(theme) }} className={buttonVariants({ className: "mt-8" })}>
          {t("back")}
        </Link>
      </section>
    </PublicShell>
  );
}
