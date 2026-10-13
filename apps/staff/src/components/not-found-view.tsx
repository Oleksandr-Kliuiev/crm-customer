import { buttonVariants } from "@crm/ui/components/ui/button";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { StaffShell } from "./staff-shell.tsx";

/** Localized 404 content (`app/not-found.tsx`). */
export async function NotFoundView() {
  const t = await getTranslations("notFound");
  return (
    <StaffShell>
      <section aria-labelledby="not-found-title" className="mx-auto flex max-w-xl flex-col items-center text-center">
        <p className="text-sm font-medium text-muted-foreground">{404}</p>
        <h1 id="not-found-title" className="mt-2 text-xl font-semibold">
          {t("title")}
        </h1>
        <p className="mt-4 text-sm text-muted-foreground">{t("lead")}</p>
        <Link href="/" className={buttonVariants({ className: "mt-8" })}>
          {t("back")}
        </Link>
      </section>
    </StaffShell>
  );
}
