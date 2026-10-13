/**
 * Staff navigation (design-system §3.1–3.2). Items whose module is not built yet are listed as "coming" (not links),
 * so the frame already has its final shape; role-gated items appear only when the policy allows them. Pure data:
 * client components import it, so it must not import server modules (the policy is evaluated by the caller).
 */
export type NavKey =
  | "today"
  | "notifications"
  | "tasks"
  | "organizations"
  | "people"
  | "applications"
  | "events"
  | "meetings"
  | "forms"
  | "email"
  | "settings"
  | "admin"
  | "myReviews";

export type NavGroupKey = "crm" | "work" | "tools" | null;

export interface NavItem {
  readonly key: NavKey;
  readonly href: string;
  /** Built in this release: a link. Otherwise shown as "coming" without a link. */
  readonly available: boolean;
  /** Path prefix that marks the item as current (`aria-current="page"`). */
  readonly match?: string;
}

export interface NavGroup {
  readonly key: NavGroupKey;
  readonly items: readonly NavItem[];
}

const coming = (key: NavKey, href: string): NavItem => ({ key, href, available: false });

/** Main groups, top to bottom; the footer group (settings, admin, reviews) comes from `footerItems`. */
export function navGroups(): readonly NavGroup[] {
  return [
    {
      key: null,
      items: [{ key: "today", href: "/", available: true }, coming("notifications", "/notifications"), coming("tasks", "/tasks")],
    },
    { key: "crm", items: [coming("organizations", "/organizations"), coming("people", "/people")] },
    {
      key: "work",
      items: [coming("applications", "/applications"), coming("events", "/events"), coming("meetings", "/meetings")],
    },
    { key: "tools", items: [coming("forms", "/forms"), coming("email", "/email")] },
  ];
}

/** What the policy allows the signed-in user, computed on the server (`can(user, …)`). */
export interface NavAccess {
  readonly admin: boolean;
  readonly jury: boolean;
}

/** Footer items: settings (S2), Admin for the Admin role, "Mine vurderinger" for staff who also are jury members. */
export function footerItems(access: NavAccess): readonly NavItem[] {
  const items: NavItem[] = [coming("settings", "/settings")];
  if (access.admin) items.push({ key: "admin", href: "/admin/users", available: true, match: "/admin" });
  if (access.jury) items.push({ key: "myReviews", href: "/jury", available: true, match: "/jury" });
  return items;
}

/** Whether `pathname` belongs to the item: exact for "/", prefix for sections. */
export function isCurrent(item: NavItem, pathname: string): boolean {
  if (!item.available) return false;
  const base = item.match ?? item.href;
  if (base === "/") return pathname === "/";
  return pathname === base || pathname.startsWith(`${base}/`);
}
