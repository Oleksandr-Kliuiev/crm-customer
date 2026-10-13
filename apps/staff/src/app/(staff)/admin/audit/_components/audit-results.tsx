import { type AuditQuery, listAuditEntries } from "@crm/core/audit";
import { displayNamesByIds, type SessionUser } from "@crm/core/identity";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getDatabase } from "../../../../../server/db.ts";
import { AuditPagination } from "./audit-pagination.tsx";
import { AuditTable } from "./audit-table.tsx";
import { hasFilters, pageHref, type SearchParams } from "./audit-url.ts";

/**
 * The data part of /admin/audit (server-paged), streamed behind the page's skeleton (design-system §6.5). The page
 * has already checked `admin.audit.view` before the Suspense boundary.
 */
export async function AuditResults({
  user,
  query,
  params,
  labelledBy,
}: {
  readonly user: SessionUser;
  readonly query: AuditQuery;
  readonly params: SearchParams;
  readonly labelledBy: string;
}) {
  const { db } = getDatabase();
  const page = await listAuditEntries(db, query);
  const last = Math.max(1, Math.ceil(page.total / page.pageSize));
  // A page past the end (old link, fewer results after filtering) would show "no events" next to "10 results".
  if (page.page > last) redirect(pageHref(params, last));
  const ids = page.entries.flatMap((entry) => [
    ...(entry.actorUserId === null ? [] : [entry.actorUserId]),
    ...(entry.targetType === "user" && entry.targetId !== null ? [entry.targetId] : []),
  ]);
  const [names, t] = await Promise.all([displayNamesByIds(db, user, ids), getTranslations("admin.audit")]);
  const from = page.total === 0 ? 0 : (page.page - 1) * page.pageSize + 1;
  const to = Math.min(page.total, page.page * page.pageSize);
  return (
    <>
      <p role="status" className="mb-3 text-sm text-muted-foreground">
        {page.entries.length === 0 ? t("results", { count: page.total }) : t("range", { from, to, total: page.total })}
      </p>
      {page.entries.length === 0 ? (
        <section className="rounded-xl border p-6">
          <h2 className="text-base font-semibold">{hasFilters(query) ? t("emptyFiltered") : t("empty")}</h2>
        </section>
      ) : (
        <AuditTable entries={page.entries} names={names} labelledBy={labelledBy} />
      )}
      <AuditPagination params={params} page={page.page} last={last} />
    </>
  );
}
