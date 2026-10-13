import { describe, expect, it } from "vitest";
import { negotiateLocale } from "./negotiate.ts";

describe("negotiateLocale", () => {
  it.each<[string | null, string]>([
    [null, "nb"],
    ["", "nb"],
    ["en-US,en;q=0.9", "en"],
    ["nb-NO,nb;q=0.9,en;q=0.8", "nb"],
    ["nn-NO", "nb"],
    ["no", "nb"],
    ["de-DE,de;q=0.9,en;q=0.5", "en"],
    ["de-DE,fr;q=0.8", "nb"],
    ["en;q=0.4,nb;q=0.6", "nb"],
    ["en;q=0,nb;q=0", "nb"],
    ["*", "nb"],
  ])("%s → %s", (header, expected) => {
    expect(negotiateLocale(header)).toBe(expected);
  });
});
