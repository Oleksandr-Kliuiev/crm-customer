import type { ReactNode } from "react";

export interface AppShellProps {
  /** Product name shown in the header; plain text, no client branding. */
  readonly title: ReactNode;
  /** Localized "skip to main content" label. */
  readonly skipLabel: string;
  /** Header controls, e.g. language and theme menus. */
  readonly actions: ReactNode;
  readonly children: ReactNode;
}

/** Page frame shared by staff and public: skip link, sticky header, single <main> landmark. */
export function AppShell({ title, skipLabel, actions, children }: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-[3px] focus:ring-ring/50"
      >
        {skipLabel}
      </a>
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="text-base font-semibold tracking-tight">{title}</div>
          <div className="flex items-center gap-1">{actions}</div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 outline-none sm:px-6 sm:py-16">
        {children}
      </main>
    </div>
  );
}
