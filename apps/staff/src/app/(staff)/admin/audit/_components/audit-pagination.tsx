import { buttonVariants } from "@crm/ui/components/ui/button";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { pageHref, pageWindow, type SearchParams } from "./audit-url.ts";

const GAP = "\u2026";

/** Numbered server paging (design-system §8): links, so every page has its own URL. */
export async function AuditPagination({
  params,
  page,
  last,
}: {
  readonly params: SearchParams;
  readonly page: number;
  readonly last: number;
}) {
  if (last <= 1) return null;
  const t = await getTranslations("admin.audit.pagination");
  const link = (variant: "outline" | "ghost") => buttonVariants({ variant, size: "sm" });
  return (
    <nav aria-label={t("label")} className="mt-4">
      <ul className="flex flex-wrap items-center gap-1">
        {page > 1 ? (
          <li>
            <Link href={pageHref(params, page - 1)} className={link("ghost")}>
              {t("previous")}
            </Link>
          </li>
        ) : null}
        {pageWindow(page, last).map((number, index) =>
          number === null ? (
            <li key={`gap-${String(index)}`} aria-hidden className="px-1 text-muted-foreground">
              {GAP}
            </li>
          ) : (
            <li key={number}>
              <Link
                href={pageHref(params, number)}
                aria-label={t("page", { page: number })}
                aria-current={number === page ? "page" : undefined}
                className={`${link(number === page ? "outline" : "ghost")} tabular-nums aria-[current=page]:font-semibold`}
              >
                {number}
              </Link>
            </li>
          ),
        )}
        {page < last ? (
          <li>
            <Link href={pageHref(params, page + 1)} className={link("ghost")}>
              {t("next")}
            </Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
