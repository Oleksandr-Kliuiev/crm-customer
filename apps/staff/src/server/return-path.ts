/**
 * Return-to-URL after sign-in (design-system §6.8): the proxy copies the requested path into this request header,
 * `requireUser()` passes it to the sign-in page as `?next=`, and the sign-in button hands it to Better Auth as the
 * callback URL. Only same-origin paths survive; anything else falls back to the start page.
 */
export const RETURN_PATH_HEADER = "x-crm-return-path";

const MAX_LENGTH = 512;

/** A safe same-origin path (`/admin/audit?page=2`), or null. Rejects `//host`, `/\host`, schemes and control characters. */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_LENGTH) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  // eslint-disable-next-line no-control-regex -- control characters are exactly what this rejects
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;
  let parsed: URL;
  try {
    parsed = new URL(value, "http://return.invalid");
  } catch {
    return null;
  }
  if (parsed.origin !== "http://return.invalid") return null;
  const path = `${parsed.pathname}${parsed.search}`;
  // The sign-in page itself and the auth API are never a destination.
  if (path === "/" || path.startsWith("/sign-in") || path.startsWith("/api/")) return null;
  return path;
}

/** The sign-in URL for a request that needs a session, carrying the return path when there is one. */
export function signInUrl(returnPath: string | null): string {
  const safe = safeReturnPath(returnPath);
  return safe === null ? "/sign-in" : `/sign-in?next=${encodeURIComponent(safe)}`;
}
