/**
 * The "Detaljer" column of /admin/audit in words (design-system §10.2, §12): audit entries store codes and counts
 * only (S1-contracts §1.2); this turns the known ones into catalog sentences with localized role names. Empty and
 * internal values (session ids, `false`, `null`) are skipped; an unknown key falls back to `key: value`.
 */
export type DetailMessage =
  | "roles"
  | "none"
  | "sourceSignIn"
  | "sourceRolesSync"
  | "guest"
  | "sessions"
  | "deleted"
  | "cutoff"
  | "action"
  | "restrictionInactive"
  | "restrictionNoRoles"
  | "restrictionRolesStale"
  | "departedStaff";

export interface DetailFormat {
  text(key: DetailMessage, values?: Readonly<Record<string, string | number>>): string;
  /** Localized role name, or null for an unknown code. */
  role(code: string): string | null;
  /** Localized name of a policy action, or null for an unknown code. */
  policyAction(code: string): string | null;
  /** Conjunction list ("Rådgiver og Jury"). */
  list(items: readonly string[]): string;
  date(value: Date): string;
}

/** Details that are internal identifiers, never shown. */
const HIDDEN = new Set(["sessionId"]);
const RESTRICTION: Readonly<Record<string, DetailMessage>> = {
  inactive: "restrictionInactive",
  no_roles: "restrictionNoRoles",
  roles_stale: "restrictionRolesStale",
};

function codes(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function plain(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(", ");
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : "";
}

function roleList(value: unknown, format: DetailFormat): string {
  const names = codes(value).map((code) => format.role(code) ?? code);
  return names.length === 0 ? format.text("none") : format.list(names);
}

function part(key: string, value: unknown, details: Readonly<Record<string, unknown>>, format: DetailFormat): string | null {
  if (value === null || value === undefined || value === false || value === "" || HIDDEN.has(key)) return null;
  switch (key) {
    case "before":
      return null; // rendered together with "after"
    case "after":
      return format.text("roles", { before: roleList(details["before"], format), after: roleList(value, format) });
    case "source":
      if (value === "sign_in") return format.text("sourceSignIn");
      if (value === "roles_sync") return format.text("sourceRolesSync");
      break;
    case "guest":
      return value === true ? format.text("guest") : null;
    case "sessions":
    case "sessionsRevoked":
      if (typeof value === "number") return format.text("sessions", { count: value });
      break;
    case "deleted": {
      const count = Number(value);
      if (Number.isFinite(count)) return format.text("deleted", { count });
      break;
    }
    case "cutoff": {
      const date = new Date(plain(value));
      if (!Number.isNaN(date.getTime())) return format.text("cutoff", { date: format.date(date) });
      break;
    }
    case "action": {
      const name = format.policyAction(plain(value));
      if (name !== null) return format.text("action", { name });
      break;
    }
    case "restriction": {
      const message = RESTRICTION[plain(value)];
      if (message !== undefined) return format.text(message);
      break;
    }
    case "category":
      if (value === "staff.departed") return format.text("departedStaff");
      break;
    default:
      break;
  }
  return `${key}: ${plain(value)}`;
}

export function auditDetailParts(details: Readonly<Record<string, unknown>>, format: DetailFormat): string[] {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(details)) {
    const text = part(key, value, details, format);
    if (text !== null) parts.push(text);
  }
  // "before" without "after" (not written today) still shows.
  if ("before" in details && !("after" in details)) parts.push(`before: ${plain(details["before"])}`);
  return parts;
}
