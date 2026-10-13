import { describe, expect, it } from "vitest";
import en from "../../messages/en.json" with { type: "json" };
import nb from "../../messages/nb.json" with { type: "json" };
import { catalogParityProblems, icuArguments } from "./catalog-parity.ts";

describe("shared UI messages", () => {
  it("nb and en have the same keys, no empty values and the same ICU arguments", () => {
    expect(catalogParityProblems({ nb, en })).toEqual([]);
  });
});

describe("catalogParityProblems", () => {
  it("reports missing keys, empty values and differing ICU arguments", () => {
    const problems = catalogParityProblems({
      nb: { a: { b: "Hei {name}" }, c: "x", d: "{count, plural, one {# sak} other {# saker}}" },
      en: { a: { b: "Hi {user}" }, c: " ", e: "y" },
    });
    expect(problems).toEqual([
      "ICU arguments differ for a.b",
      "en: empty or non-string c",
      "en: missing d",
      "nb: missing e",
    ]);
  });

  it("reads plural, select and tag arguments", () => {
    expect(icuArguments("{count, plural, =0 {Ingen} one {# sak} other {# saker}} for <b>{name}</b>")).toEqual([
      "<b>",
      "count",
      "name",
    ]);
  });
});
