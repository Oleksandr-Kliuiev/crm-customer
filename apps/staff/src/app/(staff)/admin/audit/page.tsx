import { PageHeader } from "@crm/ui/page-header";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { TableSkeleton } from "../../../../components/table-skeleton.tsx";
import { requireUserFor } from "../../../../server/session.ts";
import { AuditFilters } from "./_components/audit-filters.tsx";
import { AuditResults } from "./_components/audit-results.tsx";
import { auditQueryFromUrl, hasFilters } from "./_components/audit-url.ts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.audit");
  return { title: t("title") };
}

/** /admin/audit (S1.2): the audit log, paged on the server, filters in the URL (design-system §8). Admin only. */
export default async function AdminAuditPage({ searchParams }: PageProps<"/admin/audit">) {
  // The policy check comes first and outside the Suspense boundary: a refusal is an HTTP 307, never a streamed page.
  const user = await requireUserFor("admin.audit.view");
  const [params, t] = await Promise.all([searchParams, getTranslations("admin.audit")]);
  const query = auditQueryFromUrl(params);
  const toParam = typeof params["to"] === "string" ? params["to"] : "";
  const columns = ["time", "actor", "action", "target", "details"] as const;
  return (
    <>
      <PageHeader title={t("title")} titleId="audit-title" description={t("lead")} />
      <AuditFilters query={query} toParam={toParam} filtered={hasFilters(query)} />
      {/* Keyed by the query, so a new filter or page shows the skeleton instead of stale rows. */}
      <Suspense
        key={JSON.stringify(query)}
        fallback={<TableSkeleton columns={columns.map((column) => t(`columns.${column}`))} />}
      >
        <AuditResults user={user} query={query} params={params} labelledBy="audit-title" />
      </Suspense>
    </>
  );
}
