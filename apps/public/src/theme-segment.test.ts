import { resolveThemePreference } from "@crm/ui/theme-preference";
import { describe, expect, it } from "vitest";
import { themedPathname, themeQuery } from "./theme-segment.ts";

describe("themedPathname", () => {
  it.each<[string, string | null, string]>([
    ["/nb", null, "/nb/system"],
    ["/en-GB", "dark", "/en-GB/dark"],
    ["/en-GB/t/a.b.c", "light", "/en-GB/light/t/a.b.c"],
    ["/nb/", "dark", "/nb/dark/"],
    ["/nb/x", "DARK", "/nb/system/x"],
    ["/nb/x", "../admin", "/nb/system/x"],
  ])("%s ?theme=%s → %s", (pathname, theme, expected) => {
    expect(themedPathname(pathname, resolveThemePreference(theme))).toBe(expected);
  });
});

describe("themeQuery", () => {
  it("keeps only explicit themes", () => {
    expect(themeQuery("system")).toEqual({});
    expect(themeQuery("dark")).toEqual({ theme: "dark" });
  });
});
