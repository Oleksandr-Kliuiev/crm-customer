import { describe, expect, it } from "vitest";
import { createFingerprint } from "./fingerprint.ts";

describe("session fingerprint", () => {
  const fingerprint = createFingerprint("x".repeat(32));

  it("is a keyed, stable hex HMAC and never the raw value", () => {
    const hash = fingerprint("203.0.113.7");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(fingerprint("203.0.113.7")).toBe(hash);
    expect(fingerprint("203.0.113.8")).not.toBe(hash);
    expect(createFingerprint("y".repeat(32))("203.0.113.7")).not.toBe(hash);
  });

  it("keeps missing values missing", () => {
    expect(fingerprint(undefined)).toBeNull();
    expect(fingerprint(null)).toBeNull();
    expect(fingerprint("")).toBeNull();
  });
});
