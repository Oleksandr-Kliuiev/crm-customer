import { z } from "zod";
import { AUDIT_ACTIONS, AUDIT_TARGET_TYPES } from "./actions.ts";

export const AUDIT_PAGE_SIZES = [25, 50, 100] as const;

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" || value === null ? undefined : value), schema.optional());

/**
 * Filters of /admin/audit as they appear in the URL (design-system §8: filters live in the URL). Unknown or
 * malformed values fall back to "no filter" / defaults instead of failing the page.
 */
export const auditQuerySchema = z.object({
  action: optional(z.enum(AUDIT_ACTIONS)).catch(undefined),
  actorUserId: optional(z.uuid()).catch(undefined),
  targetType: optional(z.enum(AUDIT_TARGET_TYPES)).catch(undefined),
  targetId: optional(z.uuid()).catch(undefined),
  from: optional(z.coerce.date()).catch(undefined),
  to: optional(z.coerce.date()).catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  pageSize: z.coerce
    .number()
    .refine((value): value is (typeof AUDIT_PAGE_SIZES)[number] => (AUDIT_PAGE_SIZES as readonly number[]).includes(value))
    .catch(50),
});
export type AuditQuery = z.output<typeof auditQuerySchema>;

/** Parses URL search params (`?action=…&page=2`); repeated keys use the first value. */
export function parseAuditQuery(params: Readonly<Record<string, string | readonly string[] | undefined>>): AuditQuery {
  const flat: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(params)) flat[key] = typeof value === "string" ? value : value?.[0];
  return auditQuerySchema.parse(flat);
}
