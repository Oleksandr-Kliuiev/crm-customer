"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";

const SECTIONS = [
  { key: "users", href: "/admin/users" },
  { key: "audit", href: "/admin/audit" },
] as const;

/**
 * Admin section links as line tabs (design-system §5.3: 2px bar `after:bg-foreground`, `aria-current="page"`).
 * Plain links, not ARIA tabs: each section is its own page.
 */
export function AdminNav({ users, audit }: { readonly users: boolean; readonly audit: boolean }) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  const visible = SECTIONS.filter((section) => (section.key === "users" ? users : audit));
  if (visible.length === 0) return null;
  return (
    <nav aria-label={t("sections")} className="mb-6 border-b">
      <ul className="-mb-px flex gap-4 overflow-x-auto">
        {visible.map((section) => {
          const current = pathname === section.href || pathname.startsWith(`${section.href}/`);
          return (
            <li key={section.key}>
              <Link
                href={section.href}
                aria-current={current ? "page" : undefined}
                className="focus-ring-inset relative inline-flex h-10 items-center px-1 text-sm text-muted-foreground hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:bottom-0 aria-[current=page]:after:h-0.5 aria-[current=page]:after:bg-foreground forced-colors:aria-[current=page]:after:bg-[CanvasText]"
              >
                {t(`${section.key}.title`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
