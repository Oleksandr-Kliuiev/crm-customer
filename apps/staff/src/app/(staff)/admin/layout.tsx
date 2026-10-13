import { can } from "@crm/core/identity";
import type { ReactNode } from "react";
import { requireUser } from "../../../server/session.ts";
import { AdminNav } from "./_components/admin-nav.tsx";

/**
 * Admin area (design-system §4.11). Each page checks its own policy action; the section navigation lists only the
 * sections the user may open.
 */
export default async function AdminLayout({ children }: { readonly children: ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <AdminNav users={can(user, "admin.users.view")} audit={can(user, "admin.audit.view")} />
      {children}
    </>
  );
}
