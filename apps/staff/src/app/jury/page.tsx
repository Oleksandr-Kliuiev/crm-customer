import { PageHeader } from "@crm/ui/page-header";
import { GavelIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUserFor } from "../../server/session.ts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("jury");
  return { title: t("title") };
}

/** "Mine vurderinger": start page of jury members; an empty state until reviews arrive (S3). */
export default async function JuryPage() {
  await requireUserFor("jury.assignments.view");
  const t = await getTranslations("jury");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("title")} description={t("lead")} />
      <section className="flex flex-col items-start gap-2 rounded-xl border bg-card p-6 shadow-raised">
        <GavelIcon className="size-6 text-muted-foreground" aria-hidden />
        <h2 className="text-base font-semibold">{t("empty")}</h2>
        <p className="text-sm text-muted-foreground">{t("emptyLead")}</p>
      </section>
    </div>
  );
}
