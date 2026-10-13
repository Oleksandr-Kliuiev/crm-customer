/**
 * Values transcribed from docs/design/tokens.md: the hex map (§2, §2.1, §12) and the contrast tables (§4.1–4.3).
 * The token test compares them with globals.css, so a change to either side must update both.
 */

/** Token → [light hex, dark hex]; `null` where the document gives no hex (light `control-fill` is transparent). */
export const HEX: Readonly<Record<string, readonly [string | null, string]>> = {
  background: ["#ffffff", "#0a0a0a"],
  foreground: ["#0a0a0a", "#eeeeee"],
  card: ["#ffffff", "#171717"],
  "card-foreground": ["#0a0a0a", "#eeeeee"],
  popover: ["#ffffff", "#1e1e1e"],
  "popover-foreground": ["#0a0a0a", "#eeeeee"],
  "surface-overlay": ["#ffffff", "#1e1e1e"],
  "surface-sunken": ["#f5f5f5", "#060606"],
  primary: ["#171717", "#e5e5e5"],
  "primary-foreground": ["#fafafa", "#171717"],
  secondary: ["#f5f5f5", "#262626"],
  "secondary-foreground": ["#171717", "#eeeeee"],
  muted: ["#f5f5f5", "#262626"],
  "muted-foreground": ["#696969", "#b7b7b7"],
  accent: ["#f5f5f5", "#262626"],
  "accent-foreground": ["#171717", "#eeeeee"],
  border: ["#e5e5e5", "#ffffff1a"],
  input: ["#868686", "#ffffff61"],
  "control-fill": [null, "#ffffff0b"],
  ring: ["#155dfc", "#51a2ff"],
  link: ["#1447e6", "#8ec5ff"],
  selected: ["#eff6ff", "#111a36"],
  "selected-foreground": ["#1447e6", "#bedbff"],
  destructive: ["#c10007", "#ff6467"],
  "destructive-foreground": ["#ffffff", "#0a0a0a"],
  "destructive-subtle": ["#fef2f2", "#2e0d0b"],
  "destructive-subtle-foreground": ["#c10007", "#ffa2a2"],
  "destructive-subtle-hover": ["#fce2e0", "#3c1311"],
  success: ["#008236", "#05df72"],
  "success-foreground": ["#ffffff", "#0a0a0a"],
  "success-subtle": ["#f0fdf4", "#0a1f11"],
  "success-subtle-foreground": ["#016630", "#7bf1a8"],
  warning: ["#ffb900", "#ffb900"],
  "warning-foreground": ["#461901", "#461901"],
  "warning-subtle": ["#fffbeb", "#2d1408"],
  "warning-subtle-foreground": ["#973c00", "#ffd230"],
  info: ["#155dfc", "#51a2ff"],
  "info-foreground": ["#ffffff", "#0a0a0a"],
  "info-subtle": ["#eff6ff", "#111a36"],
  "info-subtle-foreground": ["#1447e6", "#8ec5ff"],
  sidebar: ["#fafafa", "#060606"],
  "sidebar-foreground": ["#0a0a0a", "#eeeeee"],
  "sidebar-primary": ["#171717", "#e5e5e5"],
  "sidebar-primary-foreground": ["#fafafa", "#171717"],
  "sidebar-accent": ["#eeeeee", "#1e1e1e"],
  "sidebar-accent-foreground": ["#0a0a0a", "#eeeeee"],
  "sidebar-border": ["#e5e5e5", "#ffffff1a"],
  "sidebar-ring": ["#155dfc", "#51a2ff"],
  "chart-1": ["#155dfc", "#51a2ff"],
  "chart-2": ["#00786f", "#00d5be"],
  "chart-3": ["#f54900", "#ff8904"],
  "chart-4": ["#7f22fe", "#a684ff"],
  "chart-5": ["#e60076", "#fb64b6"],
  "chart-neutral": ["#808080", "#808080"],
  "tag-1-subtle": ["#f1f5f9", "#1d242f"],
  "tag-1-subtle-foreground": ["#1d293d", "#cad5e2"],
  "tag-2-subtle": ["#dff2fe", "#0f293a"],
  "tag-2-subtle-foreground": ["#00598a", "#74d4ff"],
  "tag-3-subtle": ["#cefafe", "#132a34"],
  "tag-3-subtle-foreground": ["#005f78", "#53eafd"],
  "tag-4-subtle": ["#cbfbf1", "#112b28"],
  "tag-4-subtle-foreground": ["#005f5a", "#46ecd5"],
  "tag-5-subtle": ["#e0e7ff", "#1b1d44"],
  "tag-5-subtle-foreground": ["#372aac", "#a3b3ff"],
  "tag-6-subtle": ["#f3e8ff", "#2f1646"],
  "tag-6-subtle-foreground": ["#6e11b0", "#dab2ff"],
  "tag-7-subtle": ["#fae8ff", "#3b153d"],
  "tag-7-subtle-foreground": ["#8a0194", "#f4a8ff"],
  "tag-8-subtle": ["#fce7f3", "#441425"],
  "tag-8-subtle-foreground": ["#a3004c", "#fda5d5"],
};

/** Every colour token of §2, §2.1 and §12; each must exist in both themes and be registered in `@theme`. */
export const COLOR_TOKENS: readonly string[] = Object.keys(HEX);

/**
 * One table line: a foreground token against one or more surfaces, with the documented ratios per surface.
 * A surface is `token`, `token/NN` (opacity in %) or a stack `top>bottom` (top composited over bottom); the
 * foreground is composited over the resolved surface when it is translucent, or over `fgOn` when given.
 */
export interface ContrastRow {
  readonly fg: string;
  readonly on: readonly string[];
  readonly light: readonly number[];
  readonly dark: readonly number[];
  readonly target: 3 | 4.5;
  /** Surface under the foreground when it differs from `on` (per index). */
  readonly fgOn?: readonly string[];
}

const row = (fg: string, on: string[], light: number[], dark: number[], target: 3 | 4.5): ContrastRow => ({
  fg,
  on,
  light,
  dark,
  target,
});

const SUBTLE_STATUSES = ["success", "warning", "destructive", "info"] as const;

/** §4.1 Text (4.5:1). */
export const TEXT_ROWS: readonly ContrastRow[] = [
  row("foreground", ["background", "card", "popover"], [19.8, 19.8, 19.8], [17.06, 15.45, 14.37], 4.5),
  row("foreground", ["muted", "selected", "surface-sunken"], [18.16, 18.19, 18.16], [13.04, 14.78, 17.46], 4.5),
  row("foreground", ["control-fill>background"], [19.8], [15.74], 4.5),
  row("sidebar-foreground", ["sidebar", "sidebar-accent"], [18.97, 17.06], [17.46, 14.37], 4.5),
  row("muted-foreground", ["background", "card", "popover"], [5.49, 5.49, 5.49], [9.87, 8.94, 8.31], 4.5),
  row("muted-foreground", ["muted", "selected", "surface-sunken"], [5.04, 5.04, 5.04], [7.55, 8.55, 10.1], 4.5),
  row("muted-foreground", ["sidebar", "sidebar-accent"], [5.26, 4.73], [10.1, 8.31], 4.5),
  row(
    "muted-foreground",
    ["control-fill>background", "control-fill>card", "control-fill>popover"],
    [5.49, 5.49, 5.49],
    [9.11, 8.03, 7.35],
    4.5,
  ),
  row("primary-foreground", ["primary", "primary/80>background"], [17.18, 9.19], [14.23, 9.14], 4.5),
  row("secondary-foreground", ["secondary"], [16.44], [13.04], 4.5),
  row(
    "link",
    ["background", "card", "popover", "muted", "selected"],
    [6.83, 6.83, 6.83, 6.27, 6.28],
    [10.92, 9.89, 9.19, 8.35, 9.45],
    4.5,
  ),
  row("selected-foreground", ["selected"], [6.28], [12.06], 4.5),
  row(
    "destructive",
    ["background", "card", "popover", "muted"],
    [6.42, 6.42, 6.42, 5.89],
    [6.85, 6.21, 5.77, 5.24],
    4.5,
  ),
  row("destructive-foreground", ["destructive"], [6.42], [6.85], 4.5),
  row(
    "destructive-subtle-foreground",
    ["destructive-subtle", "destructive-subtle-hover"],
    [5.87, 5.23],
    [9.28, 8.46],
    4.5,
  ),
  row("success-foreground", ["success"], [4.95], [11.13], 4.5),
  row("warning-foreground", ["warning"], [8.71], [8.71], 4.5),
  row("info-foreground", ["info"], [5.25], [7.51], 4.5),
  row("success-subtle-foreground", ["success-subtle"], [6.81], [12.32], 4.5),
  row("warning-subtle-foreground", ["warning-subtle"], [6.84], [11.94], 4.5),
  row("info-subtle-foreground", ["info-subtle"], [6.28], [9.45], 4.5),
  row("success-subtle-foreground", ["background", "card"], [7.13, 7.13], [14.13, 12.8], 4.5),
  row("warning-subtle-foreground", ["background", "card"], [7.09, 7.09], [13.68, 12.39], 4.5),
  row("destructive-subtle-foreground", ["background", "card"], [6.42, 6.42], [10.32, 9.34], 4.5),
  row("info-subtle-foreground", ["background", "card"], [6.83, 6.83], [10.92, 9.89], 4.5),
  ...(
    [
      [13.34, 10.5],
      [6.53, 9.01],
      [6.44, 10.33],
      [6.68, 10.16],
      [8.16, 8.0],
      [7.51, 8.91],
      [7.18, 8.74],
      [6.71, 8.39],
    ] as const
  ).map(([light, dark], i) => row(`tag-${i + 1}-subtle-foreground`, [`tag-${i + 1}-subtle`], [light], [dark], 4.5)),
];

/** §4.2 Borders, focus, graphics (3:1). */
export const GRAPHIC_ROWS: readonly ContrastRow[] = [
  row("input", ["background", "card", "popover", "muted"], [3.64, 3.64, 3.64, 3.34], [3.5, 3.57, 3.57, 3.43], 3),
  row("input", ["sidebar", "surface-sunken", "selected"], [3.49, 3.34, 3.35], [3.48, 3.48, 3.52], 3),
  // Field border against its own fill. The border box is not filled (`bg-clip-padding`), so the translucent dark
  // `input` sits on the bare surface while the fill lies over it: the worse of the two readings.
  {
    ...row(
      "input",
      ["control-fill>background", "control-fill>card", "control-fill>popover"],
      [3.64, 3.64, 3.64],
      [3.23, 3.2, 3.15],
      3,
    ),
    fgOn: ["background", "card", "popover"],
  },
  row("ring", ["background", "card", "popover", "muted"], [5.25, 5.25, 5.25, 4.81], [7.51, 6.8, 6.32, 5.74], 3),
  row(
    "ring",
    ["selected", "sidebar", "sidebar-accent", "surface-sunken"],
    [4.82, 5.03, 4.52, 4.81],
    [6.5, 7.68, 6.32, 7.68],
    3,
  ),
  row("ring", ["destructive-subtle", "success-subtle", "warning-subtle"], [4.8, 5.01, 5.06], [6.76, 6.54, 6.55], 3),
  ...(
    [
      [5.25, 6.8],
      [5.36, 9.61],
      [3.6, 7.54],
      [5.89, 6.29],
      [4.54, 6.49],
    ] as const
  ).map(([light, dark], i) => row(`chart-${i + 1}`, ["card"], [light], [dark], 3)),
  row("chart-neutral", ["card"], [3.95], [4.54], 3),
];

/** §4.3 State indicators (3:1). The status-dot line is checked separately as a minimum. */
export const STATE_ROWS: readonly ContrastRow[] = [
  row(
    "primary",
    ["background", "card", "popover", "selected"],
    [17.93, 17.93, 17.93, 16.47],
    [15.72, 14.23, 13.23, 13.61],
    3,
  ),
  row("foreground", ["background"], [19.8], [17.06], 3),
  row("sidebar-foreground", ["sidebar"], [18.97], [17.46], 3),
  row("ring", ["popover", "accent"], [5.25, 4.81], [6.32, 5.74], 3),
  row("input", ["background", "card"], [3.64, 3.64], [3.5, 3.57], 3),
];

/** §4.3 status dot: `*-subtle-foreground` on `card`, at least these ratios. */
export const STATUS_DOT_MIN = { light: 6.42, dark: 9.34, statuses: SUBTLE_STATUSES } as const;
