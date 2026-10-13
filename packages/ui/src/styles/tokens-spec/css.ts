import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "tailwindcss";

/** Custom property declarations (`--name: value`) of the first block that follows `marker`. */
export function blockDeclarations(css: string, marker: string): Map<string, string> {
  const start = css.indexOf(marker);
  if (start === -1) throw new Error(`globals.css has no block ${marker}`);
  const open = start + marker.length;
  const body = css.slice(open, css.indexOf("}", open));
  const declarations = new Map<string, string>();
  for (const match of body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    const [, name, value] = match as unknown as [string, string, string];
    declarations.set(name, value.trim());
  }
  return declarations;
}

/** Custom property declarations of every block that follows `marker` (e.g. both `:root {` blocks), merged in order. */
export function allBlockDeclarations(css: string, marker: string): Map<string, string> {
  const merged = new Map<string, string>();
  for (let start = css.indexOf(marker); start !== -1; start = css.indexOf(marker, start + marker.length)) {
    for (const [name, value] of blockDeclarations(css.slice(start), marker)) merged.set(name, value);
  }
  return merged;
}

/** The body of the `@theme inline { … }` block. */
export function themeInlineBlock(css: string): string {
  const start = css.indexOf("@theme inline {");
  if (start === -1) throw new Error("globals.css has no @theme inline block");
  return css.slice(start, css.indexOf("\n}", start));
}

const require = createRequire(import.meta.url);

/** Resolves a CSS `@import` the way the apps' PostCSS pipeline does (package `style` export or a path). */
function resolveStylesheet(id: string, base: string): string {
  if (id.startsWith(".")) return path.resolve(base, id);
  if (id === "tailwindcss") return require.resolve("tailwindcss/index.css");
  // tw-animate-css exports its stylesheet only under the `style` condition, which require.resolve ignores.
  if (id === "tw-animate-css")
    return fileURLToPath(new URL("../../../node_modules/tw-animate-css/dist/tw-animate.css", import.meta.url));
  return require.resolve(id);
}

/** Compiles globals.css with Tailwind and returns the CSS generated for these class candidates. */
export async function buildUtilities(cssPath: string, candidates: readonly string[]): Promise<string> {
  const css = await readFile(cssPath, "utf8");
  const compiler = await compile(css, {
    base: path.dirname(cssPath),
    loadStylesheet: async (id, base) => {
      const file = resolveStylesheet(id, base);
      return { path: file, base: path.dirname(file), content: await readFile(file, "utf8") };
    },
  });
  return compiler.build([...candidates]);
}
