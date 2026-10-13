/**
 * Colour maths for the token test, exactly as tokens.md §14 prescribes: OKLCH → OKLab → linear sRGB (Ottosson's
 * matrices) → clip to [0, 1] → sRGB encoding → rounding to 8 bits; alpha is composited on the 8-bit gamma values of
 * the surface (with rounding); WCAG 2 luminance with the 0.04045 threshold.
 */

/** A parsed CSS colour: OKLCH plus alpha (0…1). `transparent` is black with alpha 0. */
export interface Oklch {
  readonly l: number;
  readonly c: number;
  readonly h: number;
  readonly alpha: number;
}

/** 8-bit sRGB channels plus alpha (0…1). */
export interface Rgb8 {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly alpha: number;
}

const OKLCH_PATTERN = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)(%?)\s*)?\)$/;

/** Parses `oklch(L C H)`, `oklch(L C H / A%)` and `transparent`; returns null for anything else. */
export function parseColor(value: string): Oklch | null {
  const trimmed = value.trim();
  if (trimmed === "transparent") return { l: 0, c: 0, h: 0, alpha: 0 };
  const match = OKLCH_PATTERN.exec(trimmed);
  if (!match) return null;
  const [, l, c, h, a, percent] = match;
  const alpha = a === undefined ? 1 : Number(a) / (percent === "%" ? 100 : 1);
  return { l: Number(l), c: Number(c), h: Number(h), alpha };
}

function encode(linear: number): number {
  const clipped = Math.min(1, Math.max(0, linear));
  const gamma = clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
  return Math.round(gamma * 255);
}

/** OKLCH → 8-bit sRGB (gamut clipped per channel). Alpha is kept as is. */
export function toRgb8({ l, c, h, alpha }: Oklch): Rgb8 {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const lp = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mp = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const sp = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: encode(4.0767416621 * lp - 3.3077115913 * mp + 0.2309699292 * sp),
    g: encode(-1.2684380046 * lp + 2.6097574011 * mp - 0.3413193965 * sp),
    b: encode(-0.0041960863 * lp - 0.7034186147 * mp + 1.707614701 * sp),
    alpha,
  };
}

/** Composites `top` over an opaque `bottom` on 8-bit gamma values, rounding each channel. */
export function over(top: Rgb8, bottom: Rgb8): Rgb8 {
  const mix = (t: number, u: number) => Math.round(top.alpha * t + (1 - top.alpha) * u);
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), alpha: 1 };
}

function linearize(channel: number): number {
  const s = channel / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance({ r, g, b }: Rgb8): number {
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/** WCAG 2 contrast ratio of two opaque colours. */
export function contrast(x: Rgb8, y: Rgb8): number {
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Parses `#rrggbb` or `#rrggbbaa`. */
export function parseHex(hex: string): Rgb8 {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})([\da-f]{2})?$/i.exec(hex);
  if (!match) throw new Error(`invalid hex colour ${hex}`);
  const [, r, g, b, a] = match as unknown as [string, string, string, string, string | undefined];
  return {
    r: parseInt(r, 16),
    g: parseInt(g, 16),
    b: parseInt(b, 16),
    alpha: a === undefined ? 1 : parseInt(a, 16) / 255,
  };
}
