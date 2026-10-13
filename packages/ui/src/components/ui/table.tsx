import { cn } from "cn";
import type { ComponentProps } from "react";

/*
 * shadcn/ui Table with the project edits (design-system §8): the scroll container is a focusable, labelled region
 * (`role="region"`, `aria-labelledby`, `tabIndex={0}`, `focus-ring-inset`) so keyboard users can scroll wide tables;
 * header cells take `scope="col"`; numbers and dates use `tabular-nums` at the call site.
 */
function TableRegion({ className, ...props }: ComponentProps<"div"> & { readonly "aria-labelledby": string }) {
  return (
    <div
      role="region"
      tabIndex={0}
      data-slot="table-region"
      className={cn("focus-ring-inset relative w-full overflow-x-auto rounded-md border", className)}
      {...props}
    />
  );
}

function Table({ className, ...props }: ComponentProps<"table">) {
  return <table data-slot="table" className={cn("w-full caption-bottom text-sm", className)} {...props} />;
}

function TableCaption({ className, ...props }: ComponentProps<"caption">) {
  return <caption data-slot="table-caption" className={cn("sr-only", className)} {...props} />;
}

function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={cn("bg-muted/50 [&_tr]:border-b", className)} {...props} />;
}

function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr data-slot="table-row" className={cn("border-b transition-colors hover:bg-muted/50", className)} {...props} />;
}

function TableHead({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      scope="col"
      className={cn(
        "h-(--row-h) px-(--cell-px) text-left align-middle font-medium whitespace-nowrap text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: ComponentProps<"td">) {
  // Height and padding follow the density tokens (tokens §7): `data-density="compact"` tightens every table.
  return <td data-slot="table-cell" className={cn("h-(--row-h) px-(--cell-px) py-1 align-middle", className)} {...props} />;
}

export { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRegion, TableRow };
