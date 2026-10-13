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

/**
 * True when the theme boot script is a parser-inserted inline script inside <head> carrying the nonce, rather than
 * queued in `self.__next_s` for the bootstrap chunk (which would run after first paint).
 */
export function hasThemeBootInHead(html: string, nonce: string, marker = "crm-theme"): boolean {
  const head = html.slice(0, html.indexOf("</head>"));
  const start = head.indexOf(`<script nonce="${nonce}">`);
  if (start === -1) return false;
  const body = head.slice(start, head.indexOf("</script>", start));
  return body.includes(marker) && !body.includes("__next_s");
}
