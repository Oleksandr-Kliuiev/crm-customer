import { describe, expect, it } from "vitest";
import { apiSecurityHeaders, downloadSecurityHeaders, staticSecurityHeaders } from "./headers.ts";

const asMap = (entries: { key: string; value: string }[]) => new Map(entries.map((e) => [e.key.toLowerCase(), e.value]));

describe("staticSecurityHeaders", () => {
  it.each(["staff", "public"] as const)("%s gets nosniff, referrer and permissions policies but no HSTS", (app) => {
    const headers = asMap(staticSecurityHeaders(app));
    expect(headers.has("strict-transport-security")).toBe(false);
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(headers.get("permissions-policy")).toContain("camera=()");
    expect(headers.has("content-security-policy")).toBe(false);
  });

  it("forbids framing and indexing of staff only", () => {
    expect(asMap(staticSecurityHeaders("staff")).get("x-frame-options")).toBe("DENY");
    expect(asMap(staticSecurityHeaders("staff")).get("x-robots-tag")).toContain("noindex");
    expect(asMap(staticSecurityHeaders("public")).has("x-frame-options")).toBe(false);
  });

  it("API responses are not cacheable and carry a deny-all CSP", () => {
    const headers = asMap(apiSecurityHeaders());
    expect(headers.get("cache-control")).toBe("no-store");
    expect(headers.get("content-security-policy")).toContain("default-src 'none'");
  });

  it("file downloads are sandboxed, never sniffed and kept out of every cache", () => {
    const headers = asMap(downloadSecurityHeaders());
    expect(headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("cache-control")).toBe("private, no-store");
  });
});
