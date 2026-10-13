import { startPath } from "@crm/core/identity";
import { PageHeader } from "@crm/ui/page-header";
import { ListTodoIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { requireUser } from "../../server/session.ts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home");
  return { title: t("title") };
}

/** "I dag" (design-system §4.2): placeholder until the work queue arrives in S2. Jury-only users start at /jury. */
export default async function TodayPage() {
  const user = await requireUser();
  const start = startPath(user);
  if (start !== "/") redirect(start);
  const t = await getTranslations("home");
  return (
    <>
      <PageHeader title={t("title")} />
      <section className="flex max-w-xl flex-col items-start gap-3 rounded-xl border bg-card p-6 shadow-raised">
        <ListTodoIcon className="size-6 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">{t("lead")}</p>
      </section>
    </>
  );
}
