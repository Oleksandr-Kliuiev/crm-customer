import { FileTextIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PublicShell } from "../../../components/public-shell.tsx";

/** Placeholder start page until public forms arrive in S2. */
export default async function HomePage() {
  const t = await getTranslations("home");
  return (
    <PublicShell>
      <section aria-labelledby="home-title" className="mx-auto flex max-w-xl flex-col items-center text-center">
        <div className="mb-6 flex size-12 items-center justify-center rounded-xl border bg-card shadow-raised">
          <FileTextIcon className="size-6 text-muted-foreground" aria-hidden />
        </div>
        <h1 id="home-title" className="text-2xl font-semibold">
          {t("title")}
        </h1>
        <p className="mt-4 text-base text-muted-foreground">{t("lead")}</p>
        <p className="mt-8 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-base text-muted-foreground">
          <span className="size-2 rounded-full bg-success-subtle-foreground" aria-hidden />
          {t("status")}
        </p>
      </section>
    </PublicShell>
  );
}
