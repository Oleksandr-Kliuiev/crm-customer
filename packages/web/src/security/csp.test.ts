import { describe, expect, it } from "vitest";
import { API_CSP, buildPageCsp, createNonce } from "./csp.ts";

function directives(csp: string): Map<string, string> {
  return new Map(
    csp.split(";").map((part) => {
      const [name = "", ...values] = part.trim().split(/\s+/);
      return [name, values.join(" ")];
    }),
  );
}

describe("buildPageCsp", () => {
  const base = { nonce: createNonce(), frameAncestors: ["'none'"], dev: false, upgradeInsecureRequests: true };

  it("allows scripts only with the request nonce and strict-dynamic", () => {
    const csp = directives(buildPageCsp(base));
    expect(csp.get("script-src")).toBe(`'self' 'nonce-${base.nonce}' 'strict-dynamic'`);
    expect(csp.get("object-src")).toBe("'none'");
    expect(csp.get("base-uri")).toBe("'self'");
    expect(csp.has("upgrade-insecure-requests")).toBe(true);
  });

  it("uses the given frame-ancestors (staff 'none', public from PUBLIC_FRAME_ANCESTORS)", () => {
    expect(directives(buildPageCsp(base)).get("frame-ancestors")).toBe("'none'");
    const embedded = buildPageCsp({ ...base, frameAncestors: ["'self'", "https://*.example.no"] });
    expect(directives(embedded).get("frame-ancestors")).toBe("'self' https://*.example.no");
  });

  it("adds unsafe-eval only in development and omits the upgrade directive locally", () => {
    const dev = directives(buildPageCsp({ ...base, dev: true, upgradeInsecureRequests: false }));
    expect(dev.get("script-src")).toContain("'unsafe-eval'");
    expect(dev.has("upgrade-insecure-requests")).toBe(false);
    expect(directives(buildPageCsp(base)).get("script-src")).not.toContain("unsafe-eval");
  });

  it("rejects malformed nonces and empty frame-ancestors", () => {
    expect(() => buildPageCsp({ ...base, nonce: "abc; script-src *" })).toThrow();
    expect(() => buildPageCsp({ ...base, frameAncestors: [] })).toThrow();
  });

  it("creates a different nonce every time", () => {
    const nonces = new Set(Array.from({ length: 50 }, () => createNonce()));
    expect(nonces.size).toBe(50);
  });

  it("denies everything for API responses", () => {
    const csp = directives(API_CSP);
    expect(csp.get("default-src")).toBe("'none'");
    expect(csp.get("frame-ancestors")).toBe("'none'");
  });
});
