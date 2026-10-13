import { type AuditAction, type AuditQuery, parseAuditQuery } from "@crm/core/audit";
import { osloStartOfDay } from "./oslo-day.ts";

/** Message key per audit code (`identity.sign_in` → `identity_sign_in`; dots would nest in the catalogue). */
export const ACTION_MESSAGE = {
  "identity.sign_in": "identity_sign_in",
  "identity.sign_out": "identity_sign_out",
  "identity.access_denied": "identity_access_denied",
  "identity.roles_changed": "identity_roles_changed",
  "identity.user_deactivated": "identity_user_deactivated",
  "identity.user_reactivated": "identity_user_reactivated",
  "identity.sessions_revoked": "identity_sessions_revoked",
  "audit.purged": "audit_purged",
  "privacy.user_anonymized": "privacy_user_anonymized",
} as const satisfies Record<AuditAction, string>;

export type SearchParams = Readonly<Record<string, string | readonly string[] | undefined>>;

function first(value: string | readonly string[] | undefined): string | undefined {
  return typeof value === "string" ? value : value?.[0];
}

/**
 * The audit query of the URL (design-system §8: filters live in the URL). Date-only `from`/`to` (the date fields)
 * are Oslo calendar days, as the table shows times: `from` starts at 00:00 Oslo time, and `to` includes that whole
 * day, so the exclusive upper bound is 00:00 Oslo time on the next day (DST-aware).
 */
export function auditQueryFromUrl(params: SearchParams): AuditQuery {
  const query = parseAuditQuery(params);
  const from = osloStartOfDay(first(params["from"]) ?? "");
  const to = osloStartOfDay(first(params["to"]) ?? "", 1);
  return {
    ...query,
    ...(query.from !== undefined && from !== null ? { from } : {}),
    ...(query.to !== undefined && to !== null ? { to } : {}),
  };
}

/** Whether the URL narrows the list (for "Ingen treff for disse filtrene" and "Nullstill filtre"). */
export function hasFilters(query: AuditQuery): boolean {
  return [query.action, query.actorUserId, query.targetType, query.targetId, query.from, query.to].some(
    (value) => value !== undefined,
  );
}

/** The current URL with `page` replaced; other filters are kept as they were typed. */
export function pageHref(params: SearchParams, page: number): string {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const single = first(value);
    if (key !== "page" && single !== undefined && single !== "") next.set(key, single);
  }
  if (page > 1) next.set("page", String(page));
  const search = next.toString();
  return search === "" ? "/admin/audit" : `/admin/audit?${search}`;
}

/** Page numbers around the current one, with first and last; `null` marks a gap. */
export function pageWindow(current: number, last: number): readonly (number | null)[] {
  const pages = new Set([1, last, current - 1, current, current + 1].filter((page) => page >= 1 && page <= last));
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  for (const page of sorted) {
    const previous = out.at(-1);
    if (typeof previous === "number" && page - previous > 1) out.push(null);
    out.push(page);
  }
  return out;
}
