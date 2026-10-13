import { type AuditEntry, isAuditAction } from "@crm/core/audit";
import { ACTIONS, isAppRole } from "@crm/core/identity";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRegion,
  TableRow,
} from "@crm/ui/components/ui/table";
import { getFormatter, getTranslations } from "next-intl/server";
import { auditDetailParts, type DetailFormat } from "./audit-details.ts";
import { ACTION_MESSAGE } from "./audit-url.ts";

const POLICY_ACTION_MESSAGE = {
  "staff.enter": "staff_enter",
  "workspace.enter": "workspace_enter",
  "dashboard.view": "dashboard_view",
  "admin.users.view": "admin_users_view",
  "admin.sessions.revoke": "admin_sessions_revoke",
  "admin.audit.view": "admin_audit_view",
  "jury.assignments.view": "jury_assignments_view",
  "documents.read": "documents_read",
} as const satisfies Record<(typeof ACTIONS)[number], string>;

/**
 * Audit rows, newest first. Only ids and codes are stored (S1-contracts §1.2); names of users are looked up for
 * display and fall back to the id when a user is unknown. Details are codes and counts, shown in words
 * (audit-details.ts).
 */
export async function AuditTable({
  entries,
  names,
  labelledBy,
}: {
  readonly entries: readonly AuditEntry[];
  readonly names: ReadonlyMap<string, string>;
  readonly labelledBy: string;
}) {
  const [t, format, roleNames] = await Promise.all([
    getTranslations("admin.audit"),
    getFormatter(),
    getTranslations("roles"),
  ]);
  const detailFormat: DetailFormat = {
    text: (key, values) => t(`details.${key}`, values),
    role: (code) => (isAppRole(code) ? roleNames(code) : null),
    policyAction: (code) => {
      const action = ACTIONS.find((candidate) => candidate === code);
      return action === undefined ? null : t(`policyActions.${POLICY_ACTION_MESSAGE[action]}`);
    },
    list: (items) => format.list(items, { type: "conjunction" }),
    date: (value) => format.dateTime(value, "short"),
  };
  const person = (id: string | null) =>
    id === null ? t("system") : (names.get(id) ?? t("unknownUser", { id: id.slice(0, 8) }));
  return (
    <TableRegion aria-labelledby={labelledBy}>
      <Table>
        <TableCaption>{t("caption")}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t("columns.time")}</TableHead>
            <TableHead>{t("columns.actor")}</TableHead>
            <TableHead>{t("columns.action")}</TableHead>
            <TableHead>{t("columns.target")}</TableHead>
            <TableHead>{t("columns.details")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell className="whitespace-nowrap tabular-nums">
                {format.dateTime(entry.occurredAt, "shortWithTime")}
              </TableCell>
              <TableCell>{person(entry.actorUserId)}</TableCell>
              <TableCell>
                {isAuditAction(entry.action) ? t(`actions.${ACTION_MESSAGE[entry.action]}`) : entry.action}
              </TableCell>
              <TableCell>
                {entry.targetId === null ? null : entry.targetType === "user" ? (
                  person(entry.targetId)
                ) : (
                  <span className="font-mono text-xs slashed-zero tabular-nums">{entry.targetId.slice(0, 8)}</span>
                )}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {auditDetailParts(entry.details, detailFormat).join(" · ")}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableRegion>
  );
}
