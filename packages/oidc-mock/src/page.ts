import type { DevPersona } from "@crm/integrations/graph/dev-directory";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Account picker of the mock provider: one link per persona, carrying the original authorize query plus
 * `mock_persona`. Plain HTML without scripts; developer tooling, so English only.
 */
export function renderPicker(personas: readonly DevPersona[], authorizeUrl: URL): string {
  const items = personas
    .map((persona) => {
      const target = new URL(authorizeUrl);
      target.searchParams.set("mock_persona", persona.key);
      const roles = persona.roles.length > 0 ? persona.roles.join(", ") : "no app role";
      const kind = persona.guest ? "guest" : "member";
      return (
        `<li><a href="${escapeHtml(target.pathname + target.search)}">${escapeHtml(persona.name)}</a>` +
        `<span> ${escapeHtml(persona.username)} · ${escapeHtml(roles)} · ${kind}</span></li>`
      );
    })
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mock Entra ID sign-in</title>
<style>
body{font-family:system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem;line-height:1.5;color:#18181b;background:#fff}
li{margin:.5rem 0}span{color:#52525b;display:block;font-size:.875rem}
a{color:#1d4ed8}a:focus-visible{outline:2px solid #1d4ed8;outline-offset:2px}
</style>
</head>
<body>
<main>
<h1>Mock Entra ID sign-in</h1>
<p>Local development only. Pick an account; the CRM receives an Entra-shaped ID token for it.</p>
<ul>
${items}
</ul>
</main>
</body>
</html>`;
}
