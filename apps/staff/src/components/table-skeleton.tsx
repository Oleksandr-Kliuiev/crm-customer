import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@crm/ui/components/ui/table";
import { getTranslations } from "next-intl/server";

/**
 * Loading state of a list (design-system §6.5): Suspense fallback under the real page header, with the real table
 * header and pulsing placeholder rows (only with motion allowed), announced once as "Laster …" for screen readers.
 * Pages check their policy before the Suspense boundary, so a refusal stays an HTTP redirect.
 */
export async function TableSkeleton({ columns, rows = 8 }: { readonly columns: readonly string[]; readonly rows?: number }) {
  const t = await getTranslations("shell");
  return (
    <>
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <div aria-hidden className="overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column}>{column}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: rows }, (_, row) => (
              <TableRow key={row}>
                {columns.map((column) => (
                  <TableCell key={column}>
                    <span className="block h-3 w-3/4 rounded-sm bg-muted motion-safe:animate-pulse" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
