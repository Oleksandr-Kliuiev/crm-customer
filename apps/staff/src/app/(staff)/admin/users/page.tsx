import { PageHeader } from "@crm/ui/page-header";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { TableSkeleton } from "../../../../components/table-skeleton.tsx";
import { requireUserFor } from "../../../../server/session.ts";
import { UsersTable } from "./_components/users-table.tsx";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.users");
  return { title: t("title") };
}

/**
 * /admin/users (S1.2): CRM users with their Entra roles (read-only; roles are managed in Entra ID), guest flag, last
 * sign-in and status. Admins can end a user's sessions. Few rows in S1, so no paging; sorted by name.
 */
export default async function AdminUsersPage() {
  // The policy check comes first and outside the Suspense boundary: a refusal is an HTTP 307, never a streamed page.
  const user = await requireUserFor("admin.users.view");
  const t = await getTranslations("admin.users");
  const columns = ["name", "email", "roles", "guest", "lastLogin", "active", "sessions"] as const;
  return (
    <>
      <PageHeader title={t("title")} titleId="users-title" description={t("lead")} />
      <Suspense fallback={<TableSkeleton columns={columns.map((column) => t(`columns.${column}`))} />}>
        <UsersTable user={user} labelledBy="users-title" />
      </Suspense>
    </>
  );
}
