import { can, listUsersForAdmin, type SessionUser } from "@crm/core/identity";
import { Badge } from "@crm/ui/components/ui/badge";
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
import { getDatabase } from "../../../../../server/db.ts";
import { RevokeSessions } from "./revoke-sessions.tsx";

/**
 * The data part of /admin/users, streamed behind the page's skeleton (design-system §6.5): the caller has already
 * checked `admin.users.view`, so a refusal is a real 307 before anything streams.
 */
export async function UsersTable({ user, labelledBy }: { readonly user: SessionUser; readonly labelledBy: string }) {
  const [rows, t, roleNames, format] = await Promise.all([
    listUsersForAdmin(getDatabase().db, user),
    getTranslations("admin.users"),
    getTranslations("roles"),
    getFormatter(),
  ]);
  const canRevoke = can(user, "admin.sessions.revoke");
  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">{t("count", { count: rows.length })}</p>
      {rows.length === 0 ? (
        <section className="rounded-xl border p-6">
          <h2 className="text-base font-semibold">{t("empty")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("emptyLead")}</p>
        </section>
      ) : (
        <TableRegion aria-labelledby={labelledBy}>
          <Table>
            <TableCaption>{t("caption")}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.name")}</TableHead>
                <TableHead>{t("columns.email")}</TableHead>
                <TableHead>{t("columns.roles")}</TableHead>
                <TableHead>{t("columns.guest")}</TableHead>
                <TableHead>{t("columns.lastLogin")}</TableHead>
                <TableHead>{t("columns.active")}</TableHead>
                <TableHead className="text-right">{t("columns.sessions")}</TableHead>
                {canRevoke ? <TableHead>{t("columns.actions")}</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.displayName}</TableCell>
                  <TableCell>
                    {/* At most two lines (design-system §8), broken anywhere only when an address has no break. */}
                    <span className="line-clamp-2 wrap-anywhere">{row.email}</span>
                  </TableCell>
                  <TableCell>
                    {row.roles.length === 0 ? (
                      <span className="text-muted-foreground">{t("noRoles")}</span>
                    ) : (
                      <span className="flex flex-wrap gap-1">
                        {row.roles.map((role) => (
                          <Badge key={role} variant="outline">
                            {roleNames(role)}
                          </Badge>
                        ))}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{row.isGuest ? t("yes") : t("no")}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {row.lastLoginAt === null ? t("never") : format.dateTime(row.lastLoginAt, "shortWithTime")}
                  </TableCell>
                  <TableCell>
                    <Badge variant={row.active ? "success" : "secondary"}>{row.active ? t("active") : t("inactive")}</Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{format.number(row.activeSessions, "integer")}</TableCell>
                  {canRevoke ? (
                    <TableCell>
                      <RevokeSessions
                        userId={row.id}
                        name={row.displayName}
                        activeSessions={row.activeSessions}
                        isSelf={row.id === user.id}
                      />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableRegion>
      )}
    </>
  );
}
