// Turns dist/index.html into dist/page.html for the Claude Artifact publisher: the publisher wraps the page in its own
// <html>/<head>/<body> skeleton, so the page keeps only its title, stylesheets, mount point and module script.
import { readFileSync, writeFileSync } from "node:fs";

const html = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
const pick = (re) => [...html.matchAll(re)].map((m) => m[0]);
const title = pick(/<title>[^<]*<\/title>/g)[0] ?? "<title>Skreddersydd CRM</title>";
const links = pick(/<link [^>]*>/g).map((tag) => tag.replace(' href="./', ' href="'));
const scripts = pick(/<script type="module"[^>]*><\/script>/g).map((tag) => tag.replace(' src="./', ' src="'));
const page = [title, ...links, '<div id="root"></div>', ...scripts, ""].join("\n");
writeFileSync(new URL("../dist/page.html", import.meta.url), page);
console.log("dist/page.html:\n" + page);
