import { TIME_ZONE } from "@crm/ui/formats";

/**
 * Calendar days of the date filters in the app's time zone (Europe/Oslo, design-system §10.1), so that "Fra dato
 * 13.10.2026" starts at 00:00 Oslo time, as the table shows it, and not at 00:00 UTC. DST-aware via Intl.
 */
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

const parts = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function zoned(instant: Date): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.formatToParts(instant).find((part) => part.type === type)?.value ?? "0");
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
    second: value("second"),
  };
}

/** Offset of Oslo from UTC at `instant`, in milliseconds (+1 h in winter, +2 h in summer). */
function offsetAt(instant: Date): number {
  const local = zoned(instant);
  const asUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

export function isDateOnly(value: string): boolean {
  return DATE_ONLY.test(value);
}

/** 00:00 in Oslo on the given `YYYY-MM-DD` day (plus `addDays`), as an instant. Null for anything else. */
export function osloStartOfDay(value: string, addDays = 0): Date | null {
  const match = DATE_ONLY.exec(value);
  if (match === null) return null;
  const naive = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + addDays);
  if (Number.isNaN(naive)) return null;
  // Midnight never falls into Oslo's DST gap (02:00–03:00), so one correction with the offset found there suffices.
  const guess = new Date(naive - offsetAt(new Date(naive)));
  return new Date(naive - offsetAt(guess));
}

/** The Oslo calendar day of an instant as `YYYY-MM-DD` (value of a date field). */
export function osloDate(instant: Date): string {
  const { year, month, day } = zoned(instant);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
