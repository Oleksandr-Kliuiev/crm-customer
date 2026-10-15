// Page frame shared by every screen (design-system §4.1): breadcrumbs, one h1, actions on the right; the header is
// not sticky, a list's toolbar is.
import { ChevronRight } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { go, type Route } from "../lib/store";

export interface Crumb {
  label: string;
  to?: Route;
}

export function PageHeader({ crumbs, title, meta, actions, children, className = "" }: { crumbs?: Crumb[]; title: ReactNode; meta?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <header className={`px-5 pt-4 pb-3 lg:px-8 lg:pt-5 ${className}`}>
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Brødsmuler" className="mb-1.5 flex min-w-0 items-center gap-1 text-[13px] text-muted-foreground">
          {crumbs.map((c, i) => (
            <Fragment key={c.label}>
              {i > 0 && <ChevronRight size={13} className="shrink-0 opacity-60" />}
              {c.to ? (
                <button type="button" onClick={() => go(c.to!)} className="focus-ring truncate rounded hover:text-foreground">
                  {c.label}
                </button>
              ) : (
                <span className="truncate">{c.label}</span>
              )}
            </Fragment>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="min-w-0 text-xl font-semibold">{title}</h1>
        {meta}
        {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

/** Content width per page type: lists use the full panel, reading pages a comfortable measure. */
export function Page({ children, width = "full", className = "" }: { children: ReactNode; width?: "full" | "wide" | "narrow"; className?: string }) {
  const max = width === "narrow" ? "max-w-3xl" : width === "wide" ? "max-w-[1240px]" : "";
  return <div className={`mx-auto w-full ${max} ${className}`}>{children}</div>;
}
