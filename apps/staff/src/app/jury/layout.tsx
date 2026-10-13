import { can } from "@crm/core/identity";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { StaffShell } from "../../components/staff-shell.tsx";
import { requireUserFor } from "../../server/session.ts";

/**
 * Jury area (design-system §4.13): its own frame titled "Mine vurderinger" with language, theme and user menus;
 * staff members who also review get "Til CRM". Only users with the Jury role.
 */
export default async function JuryLayout({ children }: { readonly children: ReactNode }) {
  const user = await requireUserFor("jury.assignments.view");
  const t = await getTranslations("jury");
  return (
    <StaffShell user={user} title={t("title")} crmLink={can(user, "dashboard.view")} touch>
      {children}
    </StaffShell>
  );
}
