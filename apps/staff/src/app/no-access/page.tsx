import { ACTIONS, type Action, rolesFor, startPath } from "@crm/core/identity";
import { buttonVariants } from "@crm/ui/components/ui/button";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { StaffShell } from "../../components/staff-shell.tsx";
import { requireUser } from "../../server/session.ts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("noAccess");
  return { title: t("title") };
}

function actionOf(value: unknown): Action | null {
  return ACTIONS.find((action) => action === value) ?? null;
}

/** Signed in, but the policy denies (design-system §6.6): says why and offers the user's own start page. */
export default async function NoAccessPage({ searchParams }: PageProps<"/no-access">) {
  const user = await requireUser();
  const action = actionOf((await searchParams)["action"]);
  const [t, roleNames, format] = await Promise.all([
    getTranslations("noAccess"),
    getTranslations("roles"),
    getFormatter(),
  ]);
  const start = startPath(user);
  let reason: string;
  if (user.restriction === "inactive") reason = t("inactive");
  else if (user.restriction === "roles_stale") reason = t("rolesStale");
  else if (user.restriction === "no_roles") reason = t("noRoles");
  else if (action === null) reason = t("page");
  else {
    // One message with a plural, roles joined by Intl.ListFormat ("Administrator, Rådgiver eller Leser"), §10.2.
    const roles = rolesFor(action).map((role) => roleNames(role));
    reason = t("pageRequires", { count: roles.length, roles: format.list(roles, { type: "disjunction" }) });
  }
  return (
    <StaffShell user={user}>
      <section aria-labelledby="no-access-title" className="mx-auto flex max-w-xl flex-col items-center text-center">
        <h1 id="no-access-title" className="text-xl font-semibold">
          {t("title")}
        </h1>
        <p className="mt-4 text-sm text-muted-foreground">{reason}</p>
        {user.restriction === "roles_stale" ? (
          <Link href="/sign-in" prefetch={false} className={buttonVariants({ className: "mt-8" })}>
            {t("signInAgain")}
          </Link>
        ) : start === "/no-access" ? null : (
          <Link href={start} className={buttonVariants({ className: "mt-8" })}>
            {start === "/jury" ? t("jury") : t("home")}
          </Link>
        )}
      </section>
    </StaffShell>
  );
}
