import { redirect } from "next/navigation";
import { requireUserFor } from "../../../server/session.ts";

/** `/admin` opens the first section. */
export default async function AdminIndexPage() {
  await requireUserFor("admin.users.view");
  redirect("/admin/users");
}
