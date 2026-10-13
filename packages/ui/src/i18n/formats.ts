import type { Formats } from "next-intl";

/** Every date, time and number is formatted in this zone: containers run in UTC (design-system §10.1). */
export const TIME_ZONE = "Europe/Oslo";

/**
 * The only formats the UI may use (design-system §10.2: named global formats). Call them by name, e.g.
 * `format.dateTime(date, "short")` → 13.10.2026 (nb) / 13/10/2026 (en-GB).
 */
export const FORMATS = {
  dateTime: {
    short: { dateStyle: "short" },
    medium: { dateStyle: "medium" },
    full: { dateStyle: "full" },
    time: { timeStyle: "short" },
    shortWithTime: { dateStyle: "short", timeStyle: "short" },
  },
  number: {
    integer: { maximumFractionDigits: 0 },
    decimal: { maximumFractionDigits: 2 },
    percent: { style: "percent", maximumFractionDigits: 1 },
    currency: { style: "currency", currency: "NOK" },
  },
  list: {
    and: { type: "conjunction" },
    or: { type: "disjunction" },
  },
} as const satisfies Formats;
