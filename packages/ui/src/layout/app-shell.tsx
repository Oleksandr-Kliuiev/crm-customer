import type { ReactNode } from "react";

export interface AppShellProps {
  /** Product name shown in the header; plain text, no client branding. */
  readonly title: ReactNode;
  /** Localized "skip to main content" label. */
  readonly skipLabel: string;
  /** Header controls, e.g. language and theme menus. */
  readonly actions: ReactNode;
  /**
   * Staff: the frame fills the viewport (`min-h-dvh`). Public pages leave it off: inside an iframe a viewport-based
   * height would pin the frame's height (tokens.md §5).
   */
  readonly fillViewport?: boolean;
  readonly children: ReactNode;
}

/**
 * Page frame shared by staff and public: skip link, header (sticky at z-30, the navigation layer of tokens §9; static at max-height 500px, design-system
 * §9.2), single <main> landmark. `<main>` has no tabindex:
 * following the skip link moves the sequential focus start point there without drawing a focus outline around it.
 */
export function AppShell({ title, skipLabel, actions, fillViewport = false, children }: AppShellProps) {
  return (
    <div className={fillViewport ? "flex min-h-dvh flex-col" : "flex flex-col"}>
      <a
        href="#main"
        className="focus-ring sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-overlay"
      >
        {skipLabel}
      </a>
      <header className="sticky top-0 z-30 border-b [@media(max-height:500px)]:static bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 md:px-6 lg:px-8">
          {/* The title gives way (truncates) so the controls never push the page wider than 320 px (WCAG 1.4.10). */}
          <div className="min-w-0 truncate text-base font-semibold">{title}</div>
          <div className="flex shrink-0 items-center gap-1">{actions}</div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:py-16 md:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
