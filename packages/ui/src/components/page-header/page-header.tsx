import type { ReactNode } from "react";

export interface PageHeaderProps {
  /** The page's only `h1`; the same text goes into `<title>` (design-system §4.1). */
  readonly title: ReactNode;
  readonly titleId?: string;
  /** Optional lead under the title. */
  readonly description?: ReactNode;
  /** Breadcrumb or section navigation above the title. */
  readonly above?: ReactNode;
  /** One primary action (default Button), the rest outline/ghost. */
  readonly actions?: ReactNode;
}

/** Page header (design-system §4.1): not sticky; title left, actions right, wraps on narrow screens. */
export function PageHeader({ title, titleId, description, above, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-3">
      {above}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 id={titleId} className="text-xl font-semibold">
            {title}
          </h1>
          {description === undefined ? null : <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions === undefined ? null : <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
