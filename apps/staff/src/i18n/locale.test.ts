import { INTL_LOCALES } from "@crm/ui/locales";
import { describe, expect, it } from "vitest";
import { resolveStaffLocale } from "./locale.ts";

describe("resolveStaffLocale", () => {
  it("prefers the crm_locale cookie over Accept-Language", () => {
    expect(resolveStaffLocale("nb", "en-GB,en;q=0.9")).toBe("nb");
    expect(resolveStaffLocale("en", "nb-NO")).toBe("en");
  });

  it("ignores unknown cookie values and falls back to Accept-Language, then nb", () => {
    expect(resolveStaffLocale("de", "en-US")).toBe("en");
    expect(resolveStaffLocale("en-GB", null)).toBe("nb");
    expect(resolveStaffLocale(undefined, "sv-SE")).toBe("nb");
  });

  it("puts the signed-in user's stored language first", () => {
    expect(resolveStaffLocale("nb", "nb-NO", "en")).toBe("en");
    expect(resolveStaffLocale("en", "en-GB", "nb")).toBe("nb");
    expect(resolveStaffLocale("en", null, null)).toBe("en");
  });

  it("renders English as en-GB", () => {
    expect(INTL_LOCALES[resolveStaffLocale("en", null)]).toBe("en-GB");
  });
});
