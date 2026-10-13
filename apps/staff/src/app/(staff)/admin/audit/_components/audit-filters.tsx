import { AUDIT_ACTIONS, AUDIT_PAGE_SIZES, type AuditQuery } from "@crm/core/audit";
import { Button, buttonVariants } from "@crm/ui/components/ui/button";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ACTION_MESSAGE } from "./audit-url.ts";
import { osloDate } from "./oslo-day.ts";

const FIELD =
  "focus-ring h-(--control-h) rounded-md border border-input bg-control-fill px-2.5 text-sm text-foreground";

function isoDate(value: Date | undefined): string {
  return value === undefined ? "" : osloDate(value);
}

/**
 * Filters of /admin/audit as a plain GET form: the state lives in the URL (design-system §8), works without
 * JavaScript and survives reloads and shared links. `to` is shown as typed (inclusive day).
 */
export async function AuditFilters({
  query,
  toParam,
  filtered,
}: {
  readonly query: AuditQuery;
  readonly toParam: string;
  readonly filtered: boolean;
}) {
  const t = await getTranslations("admin.audit");
  return (
    <form method="get" action="/admin/audit" aria-label={t("filters.label")} className="mb-4 flex flex-wrap items-end gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="audit-action" className="text-sm font-medium">
          {t("filters.action")}
        </label>
        <select id="audit-action" name="action" defaultValue={query.action ?? ""} className={FIELD}>
          <option value="">{t("filters.allActions")}</option>
          {AUDIT_ACTIONS.map((action) => (
            <option key={action} value={action}>
              {t(`actions.${ACTION_MESSAGE[action]}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="audit-from" className="text-sm font-medium">
          {t("filters.from")}
        </label>
        <input id="audit-from" name="from" type="date" defaultValue={isoDate(query.from)} className={FIELD} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="audit-to" className="text-sm font-medium">
          {t("filters.to")}
        </label>
        <input id="audit-to" name="to" type="date" defaultValue={toParam} className={FIELD} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="audit-size" className="text-sm font-medium">
          {t("filters.pageSize")}
        </label>
        <select id="audit-size" name="pageSize" defaultValue={String(query.pageSize)} className={FIELD}>
          {AUDIT_PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </div>
      {query.actorUserId === undefined ? null : <input type="hidden" name="actorUserId" value={query.actorUserId} />}
      {query.targetId === undefined ? null : <input type="hidden" name="targetId" value={query.targetId} />}
      {query.targetType === undefined ? null : <input type="hidden" name="targetType" value={query.targetType} />}
      <Button type="submit">{t("filters.apply")}</Button>
      {filtered ? (
        <Link href="/admin/audit" className={buttonVariants({ variant: "ghost" })}>
          {t("filters.clear")}
        </Link>
      ) : null}
    </form>
  );
}
