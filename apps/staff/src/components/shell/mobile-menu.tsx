"use client";

import { MenuIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";

/**
 * "Meny" below 768 px (design-system §3.1, simplified for S1.2, backlog 35): a native `<details>` disclosure that
 * also closes like an overlay (§3.4) — on Esc (focus back to the toggle), on navigation and when focus leaves it —
 * so it never stays open over the next page and never hides the focused element (2.4.11).
 */
export function MobileMenu({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  const details = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (details.current !== null) details.current.open = false;
  }, [pathname]);

  return (
    <details
      ref={details}
      className="relative md:hidden"
      onKeyDown={(event) => {
        const element = details.current;
        if (event.key !== "Escape" || element === null || !element.open) return;
        event.preventDefault();
        element.open = false;
        element.querySelector("summary")?.focus();
      }}
      onBlur={(event) => {
        const element = details.current;
        if (element !== null && !element.contains(event.relatedTarget)) element.open = false;
      }}
    >
      <summary className="focus-ring flex h-(--control-h) cursor-pointer list-none items-center gap-1.5 rounded-md px-2.5 text-sm font-medium hover:bg-muted [&::-webkit-details-marker]:hidden">
        <MenuIcon className="size-4" aria-hidden />
        {label}
      </summary>
      <div className="absolute top-full left-0 z-40 mt-2 flex max-h-[calc(100dvh-5rem)] w-72 flex-col overflow-y-auto rounded-md border bg-sidebar p-3 text-sidebar-foreground shadow-overlay">
        {children}
      </div>
    </details>
  );
}
