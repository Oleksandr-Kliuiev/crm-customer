import type { SessionUser } from "@crm/core/identity";
import { AppShell } from "@crm/ui/app-shell";
import { buttonVariants } from "@crm/ui/components/ui/button";
import { ThemeToggle } from "@crm/ui/theme";
import { LayoutDashboardIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { ReactNode } from "react";
import { LocaleSwitcher } from "./locale-switcher.tsx";
import { UserMenu } from "./shell/user-menu.tsx";

/**
 * Frame without the sidebar: sign-in, no access, 404 and the jury area (design-system §4.13). The header has the
 * language and theme menus and, when signed in, the user menu; staff members who also review get a link to the CRM.
 */
export async function StaffShell({
  children,
  user,
  title,
  crmLink = false,
  touch = false,
}: {
  readonly children: ReactNode;
  /** The signed-in user; absent on the sign-in and 404 pages. */
  readonly user?: SessionUser;
  /** Header title; defaults to the product name. */
  readonly title?: string;
  /** Show "Til CRM" (jury frame for users who also have a staff role). */
  readonly crmLink?: boolean;
  /**
   * Jury area and sign-in (used by guests on phones): header controls at least 44×44 px (design-system §9.2,
   * `--control-h-public`).
   */
  readonly touch?: boolean;
}) {
  const [common, meta, shell] = await Promise.all([
    getTranslations("common"),
    getTranslations("meta"),
    getTranslations("shell.user"),
  ]);
  return (
    <AppShell
      title={title ?? meta("title")}
      skipLabel={common("skipToContent")}
      fillViewport
      actions={
        <div
          className={
            touch
              ? "flex items-center gap-1 [&_:is(a,button)]:min-h-(--control-h-public) [&_:is(a,button)]:min-w-(--control-h-public)"
              : "flex items-center gap-1"
          }
        >
          {crmLink ? (
            // Icon only below `sm` so the header fits 320 px; the text stays the accessible name (sr-only).
            <Link href="/" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <LayoutDashboardIcon aria-hidden />
              <span className="sr-only sm:not-sr-only">{shell("toCrm")}</span>
            </Link>
          ) : null}
          <LocaleSwitcher signedIn={user !== undefined} />
          <ThemeToggle persistence="cookie" />
          {user === undefined ? null : <UserMenu name={user.displayName} email={user.email} guest={user.isGuest} />}
        </div>
      }
    >
      {children}
    </AppShell>
  );
}
