import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { allBlockDeclarations, blockDeclarations, buildUtilities } from "./tokens-spec/css.ts";

// Non-colour tokens of globals.css against docs/design/tokens.md §5, §7, §8, §9, §10, §11, so a regression to the
// shadcn defaults (design-system §16 step 0) fails. Colours, contrast and hex: tokens.test.ts.

const cssPath = fileURLToPath(new URL("./globals.css", import.meta.url));
const css = readFileSync(cssPath, "utf8");

/** tokens §5, §7, §8, §11: `:root` (both blocks). */
const ROOT: Readonly<Record<string, string>> = {
  radius: "0.5rem",
  "control-h": "2.25rem",
  "control-h-sm": "2rem",
  "row-h": "2.5rem",
  "cell-px": "0.75rem",
  "card-p": "1.5rem",
  "section-gap": "1.5rem",
  "control-h-public": "2.75rem",
  "duration-fast": "100ms",
  "duration-base": "150ms",
  "duration-moderate": "200ms",
  "duration-slow": "300ms",
};

/** tokens §7: `[data-density="compact"]`. */
const COMPACT: Readonly<Record<string, string>> = {
  "control-h": "2rem",
  "control-h-sm": "1.75rem",
  "row-h": "2rem",
  "cell-px": "0.5rem",
  "card-p": "1rem",
  "section-gap": "1rem",
};

/** tokens §5, §8, §11: `@theme inline`. */
const THEME_INLINE: Readonly<Record<string, string>> = {
  "font-sans": 'var(--font-inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif)',
  "font-mono": "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  "radius-sm": "calc(var(--radius) * 0.6)",
  "radius-md": "calc(var(--radius) * 0.8)",
  "radius-lg": "var(--radius)",
  "radius-xl": "calc(var(--radius) * 1.4)",
  "radius-2xl": "calc(var(--radius) * 1.8)",
  "ease-standard": "cubic-bezier(0.2, 0, 0.38, 0.9)",
  "ease-enter": "cubic-bezier(0, 0, 0.38, 0.9)",
  "ease-exit": "cubic-bezier(0.2, 0, 1, 0.9)",
  "shadow-raised": "var(--elevation-raised)",
  "shadow-overlay": "var(--elevation-overlay)",
};

/** tokens §9: elevation per theme. */
const ELEVATION = {
  light: {
    "elevation-raised": "0 1px 2px 0 rgb(0 0 0 / 0.05)",
    "elevation-overlay": "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
  },
  dark: {
    "elevation-raised": "0 0 #0000",
    "elevation-overlay": "0 10px 15px -3px rgb(0 0 0 / 0.5), 0 4px 6px -4px rgb(0 0 0 / 0.5)",
  },
} as const;

function entries(table: Readonly<Record<string, string>>) {
  return Object.entries(table).map(([name, value]) => ({ name, value }));
}

describe("scale tokens (tokens §5, §7, §8, §11)", () => {
  const root = allBlockDeclarations(css, "\n:root {");
  const compact = blockDeclarations(css, '[data-density="compact"] {');
  const inline = blockDeclarations(css, "@theme inline {");

  it.each(entries(ROOT))(":root --$name is $value", ({ name, value }) => {
    expect(root.get(name)).toBe(value);
  });

  it.each(entries(COMPACT))("compact --$name is $value", ({ name, value }) => {
    expect(compact.get(name)).toBe(value);
  });

  it.each(entries(THEME_INLINE))("@theme --$name is $value", ({ name, value }) => {
    expect(inline.get(name)).toBe(value);
  });
});

describe("elevation (tokens §9)", () => {
  const blocks = {
    light: blockDeclarations(css, "\n:root {"),
    dark: blockDeclarations(css, '[data-theme="dark"] {'),
    system: blockDeclarations(css, '[data-theme="system"] {'),
  };
  const cases = (["light", "dark", "system"] as const).flatMap((block) =>
    entries(ELEVATION[block === "light" ? "light" : "dark"]).map((entry) => ({ block, ...entry })),
  );

  it.each(cases)("$block: --$name is $value", ({ block, name, value }) => {
    expect(blocks[block].get(name)).toBe(value);
  });
});

describe("focus utilities (tokens §5, §10)", () => {
  it.each([
    { utility: "focus-ring", selector: ".focus-ring:focus-visible", offset: "2px" },
    { utility: "focus-ring-inset", selector: ".focus-ring-inset:focus-visible", offset: "-2px" },
    { utility: "item-highlight", selector: ".item-highlight", offset: "-2px" },
  ])("$utility draws a solid 2px ring outline, offset $offset", async ({ utility, selector, offset }) => {
    const output = await buildUtilities(cssPath, [utility]);
    const compact = output.replace(/\s+/g, " ");
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rule = new RegExp(`${escaped} \\{ outline: 2px solid var\\(--color-ring\\); outline-offset: ${offset}; \\}`);
    expect(compact).toMatch(rule);
  });
});
