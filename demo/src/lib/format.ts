// Dates and numbers the way a Norwegian office reads them (Europe/Oslo, nb-NO); English mirrors en-GB.
export type Lang = "nb" | "en";

const TZ = "Europe/Oslo";
const loc = (lang: Lang) => (lang === "nb" ? "nb-NO" : "en-GB");

/** Demo clock: the real "now", so relative dates ("i dag", "i går") stay fresh whenever the demo is opened. */
export const NOW = new Date();
export const DAY = 86_400_000;

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY);
}

/** A time on a day relative to today, e.g. at(-2, 14, 30) = two days ago at 14:30. */
export function at(dayOffset: number, hour: number, minute = 0): Date {
  const d = startOfDay(addDays(NOW, dayOffset));
  d.setHours(hour, minute, 0, 0);
  return d;
}

export function fmtDate(d: Date, lang: Lang, withYear = false): string {
  return new Intl.DateTimeFormat(loc(lang), {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(d);
}

export function fmtTime(d: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(loc(lang), { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(d);
}

export function fmtWeekday(d: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(loc(lang), { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(d);
}

export function dayDiff(d: Date): number {
  return Math.round((startOfDay(d).getTime() - startOfDay(NOW).getTime()) / DAY);
}

/** "i dag 09:10", "i går 14:02", "tir. 13. okt." — what a feed shows. */
export function fmtWhen(d: Date, lang: Lang): string {
  const diff = dayDiff(d);
  const time = fmtTime(d, lang);
  if (diff === 0) return lang === "nb" ? `i dag ${time}` : `today ${time}`;
  if (diff === -1) return lang === "nb" ? `i går ${time}` : `yesterday ${time}`;
  if (diff === 1) return lang === "nb" ? `i morgen ${time}` : `tomorrow ${time}`;
  return fmtDate(d, lang);
}

export function fmtDue(d: Date, lang: Lang): string {
  const diff = dayDiff(d);
  if (diff === 0) return lang === "nb" ? "i dag" : "today";
  if (diff === 1) return lang === "nb" ? "i morgen" : "tomorrow";
  if (diff < 0) return lang === "nb" ? `${-diff} d. over frist` : `${-diff} d overdue`;
  return fmtDate(d, lang);
}

export function fmtNumber(n: number, lang: Lang, digits = 0): string {
  return new Intl.NumberFormat(loc(lang), { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
}

/** Kroner without decimals: "229 000 kr" / "NOK 229,000". */
export function fmtKr(n: number, lang: Lang): string {
  const v = fmtNumber(Math.round(n), lang);
  return lang === "nb" ? `${v} kr` : `NOK ${v}`;
}

export function fmtPct(n: number, lang: Lang): string {
  return `${fmtNumber(n * 100, lang)} %`;
}

/** Organisation numbers are written in groups of three: 923 609 016. */
export function fmtOrgnr(orgnr: string): string {
  return orgnr.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function isoDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
