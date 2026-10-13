/** HTML/header checks for the standalone server tests of staff and public (test-only, `@crm/web/testing`). */

/** The nonce from a response's Content-Security-Policy header, if any. */
export function cspNonce(response: Response): string | undefined {
  return /'nonce-([^']+)'/.exec(response.headers.get("content-security-policy") ?? "")?.[1];
}

/** All `<script …>` opening tags of a document. */
export function scriptTags(html: string): string[] {
  return html.match(/<script\b[^>]*>/g) ?? [];
}

/** Script tags that do not carry exactly this nonce (they would be blocked by `'strict-dynamic'`). */
export function scriptsWithoutNonce(html: string, nonce: string): string[] {
  return scriptTags(html).filter((tag) => !tag.includes(`nonce="${nonce}"`));
}

/** Attributes of the document's `<html>` opening tag (`lang`, `data-theme`, …). */
export function htmlAttributes(html: string): Record<string, string> {
  const tag = /<html\b([^>]*)>/.exec(html)?.[1] ?? "";
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map((match) => [match[1] ?? "", match[2] ?? ""]));
}

/** Inline scripts (no `src`) inside <head>; the theme must not need one (design-system §11). */
export function inlineHeadScripts(html: string): string[] {
  const head = html.slice(0, Math.max(0, html.indexOf("</head>")));
  return scriptTags(head).filter((tag) => !/\ssrc=/.test(tag));
}
