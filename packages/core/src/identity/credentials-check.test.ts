import { describe, expect, it } from "vitest";
import { credentialStatus } from "./credentials-check.ts";

const now = new Date("2026-10-13T06:00:00Z");
const inDays = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

describe("credentialStatus (docs/ops/entra-app-registration.md §6: warnings at 30, 14 and 7 days)", () => {
  it.each([
    [180, "ok"],
    [30, "ok"],
    [29.9, "lt_30_days"],
    [14, "lt_30_days"],
    [13.9, "lt_14_days"],
    [10, "lt_14_days"],
    [7, "lt_14_days"],
    [6.9, "lt_7_days"],
    [0.01, "lt_7_days"],
    [0, "expired"],
    [-3, "expired"],
  ] as const)("%s days left → %s", (days, status) => {
    expect(credentialStatus(inDays(days), now)).toBe(status);
  });
});
