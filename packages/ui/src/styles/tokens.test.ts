import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrast, over, parseColor, parseHex, type Rgb8, toRgb8 } from "./tokens-spec/color.ts";
import { blockDeclarations, buildUtilities, themeInlineBlock } from "./tokens-spec/css.ts";
import {
  COLOR_TOKENS,
  type ContrastRow,
  GRAPHIC_ROWS,
  HEX,
  STATE_ROWS,
  STATUS_DOT_MIN,
  TEXT_ROWS,
} from "./tokens-spec/expected.ts";

// Checks globals.css against docs/design/tokens.md (§14): theme blocks, @theme registration, contrast, hex map.

const cssPath = fileURLToPath(new URL("./globals.css", import.meta.url));
const css = readFileSync(cssPath, "utf8");
const light = blockDeclarations(css, "\n:root {");
const dark = blockDeclarations(css, '[data-theme="dark"] {');
const system = blockDeclarations(css, '[data-theme="system"] {');

type Theme = "light" | "dark";
const THEMES: Readonly<Record<Theme, Map<string, string>>> = { light, dark };

/** Tolerance against the documented ratios (tokens §14.3). */
const TOLERANCE = 0.05;

function token(theme: Theme, name: string): Rgb8 {
  const value = THEMES[theme].get(name);
  const parsed = value === undefined ? null : parseColor(value);
  if (!parsed) throw new Error(`${theme}: --${name} is missing or not an oklch() colour (${String(value)})`);
  return toRgb8(parsed);
}

/** Resolves `token`, `token/NN` and stacks `top>bottom` to an opaque colour; the last layer must be opaque. */
function surface(theme: Theme, expression: string): Rgb8 {
  const layers = expression.split(">").map((layer) => {
    const [name = "", opacity] = layer.split("/");
    const color = token(theme, name);
    return opacity === undefined ? color : { ...color, alpha: color.alpha * (Number(opacity) / 100) };
  });
  const base = layers.pop();
  if (base?.alpha !== 1) throw new Error(`${theme}: the bottom of ${expression} must be opaque`);
  return layers.reduceRight((below, layer) => over(layer, below), base);
}

function ratio(theme: Theme, fg: string, on: string, fgOn = on): number {
  const background = surface(theme, on);
  return contrast(over(token(theme, fg), surface(theme, fgOn)), background);
}

function cases(rows: readonly ContrastRow[]) {
  return rows.flatMap((row) =>
    (["light", "dark"] as const).flatMap((theme) =>
      row.on.map((on, i) => ({
        theme,
        fg: row.fg,
        on,
        fgOn: row.fgOn?.[i] ?? on,
        documented: row[theme][i],
        target: row.target,
      })),
    ),
  );
}

describe("theme blocks (tokens §14.1)", () => {
  it("defines the same dark tokens for data-theme=dark and for data-theme=system with a dark preference", () => {
    expect(dark.size).toBeGreaterThan(COLOR_TOKENS.length);
    expect([...system]).toEqual([...dark]);
  });

  it("sets color-scheme per theme block", () => {
    expect(css).toMatch(/:root \{\n\s+color-scheme: light;/);
    expect(css).toMatch(/\[data-theme="dark"\] \{\n\s+color-scheme: dark;/);
    expect(css).toMatch(/\[data-theme="system"\] \{\n\s+color-scheme: dark;/);
  });

  it.each(COLOR_TOKENS)("defines --%s as a colour in both themes", (name) => {
    expect(parseColor(light.get(name) ?? "")).not.toBeNull();
    expect(parseColor(dark.get(name) ?? "")).not.toBeNull();
  });

  it("defines in dark every custom property of the light block except the radius", () => {
    expect([...dark.keys()].sort()).toEqual([...light.keys()].filter((name) => name !== "radius").sort());
  });
});

describe("@theme registration (tokens §14.2)", () => {
  const theme = themeInlineBlock(css);

  it.each(COLOR_TOKENS)("maps --color-%s to its variable", (name) => {
    expect(theme).toContain(`--color-${name}: var(--${name});`);
  });

  it("generates a utility for every token", async () => {
    const candidates = COLOR_TOKENS.map((name) => (name.endsWith("-foreground") ? `text-${name}` : `bg-${name}`));
    const output = await buildUtilities(cssPath, candidates);
    const missing = candidates.filter((candidate) => !output.includes(`.${candidate} {`));
    expect(missing).toEqual([]);
  });
});

describe("contrast (tokens §4, §14.3)", () => {
  describe.each([
    ["§4.1 text", TEXT_ROWS],
    ["§4.2 borders, focus, graphics", GRAPHIC_ROWS],
    ["§4.3 state indicators", STATE_ROWS],
  ] as const)("%s", (_label, rows) => {
    it.each(cases(rows))("$theme: $fg on $on ≈ $documented", ({ theme, fg, on, fgOn, documented, target }) => {
      const actual = ratio(theme, fg, on, fgOn);
      expect(actual).toBeGreaterThanOrEqual(target);
      expect(Math.abs(actual - (documented ?? Number.NaN))).toBeLessThanOrEqual(TOLERANCE);
    });
  });

  it.each(["light", "dark"] as const)("%s: status dots reach the documented minimum on card", (theme) => {
    const ratios = STATUS_DOT_MIN.statuses.map((status) => ratio(theme, `${status}-subtle-foreground`, "card"));
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(STATUS_DOT_MIN[theme] - TOLERANCE);
  });
});

describe("hex map (tokens §14.4)", () => {
  const entries = Object.entries(HEX).flatMap(([name, [lightHex, darkHex]]) => [
    ...(lightHex === null ? [] : [{ theme: "light" as const, name, hex: lightHex }]),
    { theme: "dark" as const, name, hex: darkHex },
  ]);

  it.each(entries)("$theme: --$name matches $hex within ±1 per channel", ({ theme, name, hex }) => {
    const actual = token(theme, name);
    const expected = parseHex(hex);
    for (const channel of ["r", "g", "b"] as const) {
      expect(Math.abs(actual[channel] - expected[channel])).toBeLessThanOrEqual(1);
    }
    expect(Math.abs(Math.round(actual.alpha * 255) - Math.round(expected.alpha * 255))).toBeLessThanOrEqual(1);
  });
});
