import { can } from "@crm/core/identity";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { WorkspaceShell } from "../../components/shell/workspace-shell.tsx";
import { requireUser, requireUserFor } from "../../server/session.ts";

/**
 * Staff workspace: only staff roles (`workspace.enter`), checked at the segment boundary so a future page guarded
 * by `requireUser()` alone is still closed to external jury guests. Jury-only users go to their own start page.
 */
export default async function StaffLayout({ children }: { readonly children: ReactNode }) {
  const signedIn = await requireUser();
  if (!can(signedIn, "workspace.enter") && can(signedIn, "jury.assignments.view")) redirect("/jury");
  const user = await requireUserFor("workspace.enter");
  return <WorkspaceShell user={user}>{children}</WorkspaceShell>;
}
