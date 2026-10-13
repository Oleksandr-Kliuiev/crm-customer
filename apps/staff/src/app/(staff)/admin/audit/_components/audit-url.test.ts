import { describe, expect, it } from "vitest";
import { auditQueryFromUrl, hasFilters, pageHref, pageWindow } from "./audit-url.ts";
import { osloDate, osloStartOfDay } from "./oslo-day.ts";

describe("/admin/audit URL state", () => {
  it("reads filters from the URL and makes a date-only 'to' inclusive", () => {
    const query = auditQueryFromUrl({ action: "identity.sign_in", from: "2026-10-01", to: "2026-10-13", page: "2" });
    expect(query.action).toBe("identity.sign_in");
    // Oslo days: summer time (UTC+2) on both dates.
    expect(query.from?.toISOString()).toBe("2026-09-30T22:00:00.000Z");
    expect(query.to?.toISOString()).toBe("2026-10-13T22:00:00.000Z");
    expect(query.page).toBe(2);
    expect(hasFilters(query)).toBe(true);
  });

  it("counts an event at 00:30 Oslo time to its own Oslo day, not the previous UTC day", () => {
    const event = new Date("2026-10-12T22:30:00.000Z"); // 13.10.2026 00:30 in Oslo
    const day = auditQueryFromUrl({ from: "2026-10-13", to: "2026-10-13" });
    expect(day.from !== undefined && event >= day.from).toBe(true);
    expect(day.to !== undefined && event < day.to).toBe(true);
    const before = auditQueryFromUrl({ to: "2026-10-12" });
    expect(before.to !== undefined && event < before.to).toBe(false);
    expect(osloDate(event)).toBe("2026-10-13");
  });

  it("follows the DST changes (last Sundays of March and October)", () => {
    expect(osloStartOfDay("2026-03-29")?.toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(osloStartOfDay("2026-03-30")?.toISOString()).toBe("2026-03-29T22:00:00.000Z");
    expect(osloStartOfDay("2026-10-25")?.toISOString()).toBe("2026-10-24T22:00:00.000Z");
    expect(osloStartOfDay("2026-10-26")?.toISOString()).toBe("2026-10-25T23:00:00.000Z");
    expect(osloStartOfDay("2026-10-25", 1)?.toISOString()).toBe("2026-10-25T23:00:00.000Z");
    expect(osloStartOfDay("2026-12-31", 1)?.toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(osloStartOfDay("13.10.2026")).toBeNull();
  });

  it("falls back to defaults for unknown values", () => {
    const query = auditQueryFromUrl({ action: "drop table", pageSize: "7", page: "-1" });
    expect(query).toMatchObject({ action: undefined, page: 1, pageSize: 50 });
    expect(hasFilters(query)).toBe(false);
  });

  it("builds page links that keep the filters", () => {
    expect(pageHref({ action: "identity.sign_in", page: "3", to: "" }, 4)).toBe("/admin/audit?action=identity.sign_in&page=4");
    expect(pageHref({ page: "3" }, 1)).toBe("/admin/audit");
  });

  it("shows first, last and the neighbours of the current page", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pageWindow(2, 3)).toEqual([1, 2, 3]);
  });
});
