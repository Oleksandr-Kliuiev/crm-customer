import { can, type SessionUser } from "@crm/core/identity";
import { ThemeToggle } from "@crm/ui/theme";
import { SearchIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LocaleSwitcher } from "../locale-switcher.tsx";
import { MobileMenu } from "./mobile-menu.tsx";
import type { NavAccess } from "./nav-items.ts";
import { SidebarNav } from "./sidebar-nav.tsx";
import { UserMenu } from "./user-menu.tsx";

/**
 * Staff workspace frame (design-system §3.1): sidebar (16rem, `--sidebar` tone) from 768px, below that a "Meny"
 * disclosure with the same navigation; header with the search placeholder (palette arrives in S2), language, theme
 * and user menus; one `<main>`. Nothing is sticky at max-height 500px (§9.2).
 */
export async function WorkspaceShell({ user, children }: { readonly user: SessionUser; readonly children: ReactNode }) {
  const [common, meta, shell] = await Promise.all([
    getTranslations("common"),
    getTranslations("meta"),
    getTranslations("shell"),
  ]);
  const access: NavAccess = { admin: can(user, "admin.users.view"), jury: can(user, "jury.assignments.view") };
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="focus-ring sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-overlay"
      >
        {common("skipToContent")}
      </a>
      {/* A plain wrapper: the <nav> inside is the landmark (an <aside> would add a stray "complementary" one). */}
      <div className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-sidebar-border bg-sidebar p-3 text-sidebar-foreground md:flex [@media(max-height:500px)]:static [@media(max-height:500px)]:h-auto">
        <div className="px-2 pt-1 text-base font-semibold">{meta("title")}</div>
        <SidebarNav access={access} idPrefix="sidebar" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b bg-background [@media(max-height:500px)]:static">
          <div className="flex h-14 items-center gap-2 px-4 md:px-6">
            <MobileMenu label={shell("menu.open")}>
              <SidebarNav access={access} idPrefix="mobile" />
            </MobileMenu>
            <button
              type="button"
              aria-disabled="true"
              aria-describedby="search-coming"
              className="focus-ring flex h-(--control-h) min-w-0 flex-1 cursor-not-allowed items-center gap-2 rounded-md border bg-control-fill px-2.5 text-sm text-muted-foreground sm:max-w-xs"
            >
              <SearchIcon className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{shell("search.label")}</span>
              <span aria-hidden className="ml-auto hidden rounded-sm border px-1 text-xs sm:inline">
                {shell("nav.comingSoon")}
              </span>
              <span id="search-coming" className="sr-only">
                {shell("search.comingSoon")}
              </span>
            </button>
            <div className="ml-auto flex items-center gap-1">
              <LocaleSwitcher signedIn />
              <ThemeToggle persistence="cookie" />
              <UserMenu name={user.displayName} email={user.email} guest={user.isGuest} />
            </div>
          </div>
        </header>
        <main id="main" className="w-full max-w-7xl flex-1 px-4 py-6 md:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
