import { createFormatter } from "next-intl";
import { describe, expect, it } from "vitest";
import { FORMATS, TIME_ZONE } from "./formats.ts";
import { INTL_LOCALES, uiLocaleOf } from "./locales.ts";

// 13 October 2026, 09:05 in Oslo (CEST, UTC+2).
const DATE = new Date("2026-10-13T07:05:00Z");

function formatterFor(locale: string) {
  return createFormatter({ locale, timeZone: TIME_ZONE, formats: FORMATS });
}

describe("named formats (design-system §10.3)", () => {
  it("English UI formats dates as en-GB: 13/10/2026", () => {
    const format = formatterFor(INTL_LOCALES.en);
    expect(format.dateTime(DATE, "short")).toBe("13/10/2026");
    expect(format.dateTime(DATE, "medium")).toBe("13 Oct 2026");
    expect(format.dateTime(DATE, "time")).toBe("09:05");
    expect(format.number(1234567.891, "decimal")).toBe("1,234,567.89");
    expect(format.list(["A", "B", "C"], "and")).toBe("A, B and C");
  });

  it("bokmål formats dates without slashes and numbers with NBSP and U+2212", () => {
    const format = formatterFor(INTL_LOCALES.nb);
    expect(format.dateTime(DATE, "short")).toBe("13.10.2026");
    expect(format.dateTime(DATE, "medium")).toBe("13. okt. 2026");
    expect(format.dateTime(DATE, "time")).toBe("09:05");
    expect(format.number(1234567.891, "decimal")).toBe("1 234 567,89");
    expect(format.number(-5, "integer")).toBe("−5");
    expect(format.number(1234.5, "currency")).toBe("1 234,50 kr");
    expect(format.list(["A", "B", "C"], "and")).toBe("A, B og C");
  });

  it("maps next-intl locales back to UI languages", () => {
    expect(uiLocaleOf("en-GB")).toBe("en");
    expect(uiLocaleOf("nb")).toBe("nb");
    expect(uiLocaleOf("de")).toBe("nb");
  });
});
