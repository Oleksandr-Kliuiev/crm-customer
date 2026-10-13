"use client";

import {
  BellIcon,
  BuildingIcon,
  CalendarDaysIcon,
  CalendarIcon,
  ClipboardListIcon,
  FileTextIcon,
  GavelIcon,
  HouseIcon,
  type LucideIcon,
  MailIcon,
  SettingsIcon,
  ShieldIcon,
  SquareCheckIcon,
  UsersIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type NavAccess, type NavGroup, type NavItem, type NavKey, footerItems, isCurrent, navGroups } from "./nav-items.ts";

const ICONS: Readonly<Record<NavKey, LucideIcon>> = {
  today: HouseIcon,
  notifications: BellIcon,
  tasks: SquareCheckIcon,
  organizations: BuildingIcon,
  people: UsersIcon,
  applications: FileTextIcon,
  events: CalendarIcon,
  meetings: CalendarDaysIcon,
  forms: ClipboardListIcon,
  email: MailIcon,
  settings: SettingsIcon,
  admin: ShieldIcon,
  myReviews: GavelIcon,
};

const ITEM =
  "relative flex min-h-8 items-center gap-2 rounded-md px-2 py-1.5 text-sm [&_svg]:size-4 [&_svg]:shrink-0";

function Item({ item, pathname }: { readonly item: NavItem; readonly pathname: string }) {
  const t = useTranslations("shell.nav");
  const Icon = ICONS[item.key];
  if (!item.available) {
    return (
      <li>
        <span className={`${ITEM} text-muted-foreground`}>
          <Icon aria-hidden />
          <span className="flex-1">{t(item.key)}</span>
          <span className="rounded-sm border px-1 text-xs">{t("comingSoon")}</span>
        </span>
      </li>
    );
  }
  const current = isCurrent(item, pathname);
  return (
    <li>
      <Link
        href={item.href}
        aria-current={current ? "page" : undefined}
        className={`${ITEM} focus-ring-inset text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:before:absolute aria-[current=page]:before:inset-y-1 aria-[current=page]:before:left-0 aria-[current=page]:before:w-0.5 aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-sidebar-foreground forced-colors:aria-[current=page]:before:bg-[CanvasText]`}
      >
        <Icon aria-hidden />
        {t(item.key)}
      </Link>
    </li>
  );
}

function Group({ group, pathname, idPrefix }: { readonly group: NavGroup; readonly pathname: string; readonly idPrefix: string }) {
  const t = useTranslations("shell.nav");
  const headingId = group.key === null ? undefined : `${idPrefix}-${group.key}`;
  return (
    <div className="flex flex-col gap-1">
      {group.key === null ? null : (
        <div id={headingId} className="px-2 pt-3 text-xs font-medium text-muted-foreground">
          {t(group.key)}
        </div>
      )}
      <ul aria-labelledby={headingId} className="flex flex-col gap-0.5">
        {group.items.map((item) => (
          <Item key={item.key} item={item} pathname={pathname} />
        ))}
      </ul>
    </div>
  );
}

/**
 * Main navigation (design-system §3.1): groups without colour fills; the current item has `aria-current="page"`, a
 * 2px bar and medium weight (tokens §4.3). Used in the sidebar (≥ 768px) and in the mobile menu, hence `idPrefix`.
 */
export function SidebarNav({ access, idPrefix }: { readonly access: NavAccess; readonly idPrefix: string }) {
  const t = useTranslations("shell.nav");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="flex flex-1 flex-col justify-between gap-4">
      <div className="flex flex-col gap-1">
        {navGroups().map((group) => (
          <Group key={group.key ?? "main"} group={group} pathname={pathname} idPrefix={idPrefix} />
        ))}
      </div>
      <ul className="flex flex-col gap-0.5 border-t border-sidebar-border pt-3">
        {footerItems(access).map((item) => (
          <Item key={item.key} item={item} pathname={pathname} />
        ))}
      </ul>
    </nav>
  );
}
