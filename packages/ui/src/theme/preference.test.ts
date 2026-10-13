import { describe, expect, it } from "vitest";
import { isThemePreference, resolveThemePreference, themeViewport } from "./preference.ts";

describe("theme preference", () => {
  it("accepts only light, dark and system", () => {
    expect(["light", "dark", "system"].every(isThemePreference)).toBe(true);
    expect([null, "", "Dark", "auto", 1].some(isThemePreference)).toBe(false);
  });

  it.each<[string | null | undefined, string]>([
    ["dark", "dark"],
    ["light", "light"],
    ["system", "system"],
    [undefined, "system"],
    [null, "system"],
    ["purple", "system"],
    ["dark;x", "system"],
  ])("resolves %s to %s", (value, expected) => {
    expect(resolveThemePreference(value)).toBe(expected);
  });

  it("gives the browser the colour scheme of the rendered theme", () => {
    expect(themeViewport("dark")).toEqual({ colorScheme: "dark", themeColor: "#0a0a0a" });
    expect(themeViewport("light")).toEqual({ colorScheme: "light", themeColor: "#ffffff" });
    expect(themeViewport("system").colorScheme).toBe("light dark");
  });
});
