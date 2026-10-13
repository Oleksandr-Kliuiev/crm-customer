import { LayoutDashboardIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { StaffShell } from "../components/staff-shell.tsx";

/** Placeholder start page until sign-in and the dashboard arrive in S1.2. */
export default async function HomePage() {
  const t = await getTranslations("home");
  return (
    <StaffShell>
      <section aria-labelledby="home-title" className="mx-auto flex max-w-xl flex-col items-center text-center">
        <div className="mb-6 flex size-12 items-center justify-center rounded-xl border bg-card shadow-raised">
          <LayoutDashboardIcon className="size-6 text-muted-foreground" aria-hidden />
        </div>
        <h1 id="home-title" className="text-xl font-semibold">
          {t("title")}
        </h1>
        <p className="mt-4 text-sm text-muted-foreground">{t("lead")}</p>
        <p className="mt-8 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm text-muted-foreground">
          <span className="size-2 rounded-full bg-success-subtle-foreground" aria-hidden />
          {t("status")}
        </p>
      </section>
    </StaffShell>
  );
}
