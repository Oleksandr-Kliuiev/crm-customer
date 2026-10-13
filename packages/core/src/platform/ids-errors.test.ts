import { describe, expect, it } from "vitest";
import { DomainError, isDomainError } from "./errors.ts";
import { isUuid, isUuidV7, uuidv7 } from "./ids.ts";

describe("uuidv7", () => {
  it("generates valid, unique, time-ordered v7 ids", () => {
    const ids = Array.from({ length: 1000 }, () => uuidv7());
    expect(ids.every(isUuidV7)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(ids);
  });

  it("distinguishes UUID versions", () => {
    expect(isUuid("6f1c2f9e-3a0b-4c4e-9d4b-2f7a0d9b1e11")).toBe(true);
    expect(isUuidV7("6f1c2f9e-3a0b-4c4e-9d4b-2f7a0d9b1e11")).toBe(false);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid(42)).toBe(false);
  });
});

describe("DomainError", () => {
  it("carries a code, frozen details and a cause", () => {
    const cause = new Error("low level");
    const error = new DomainError("not_found", "Organization not found", { details: { organizationId: "x" }, cause });
    expect(error).toBeInstanceOf(Error);
    expect(isDomainError(error)).toBe(true);
    expect(error.name).toBe("DomainError");
    expect(error.code).toBe("not_found");
    expect(Object.isFrozen(error.details)).toBe(true);
    expect(error.cause).toBe(cause);
  });

  it("supports module-specific codes", () => {
    const error = new DomainError<"booking_slot_taken">("booking_slot_taken", "Slot taken");
    expect(error.code).toBe("booking_slot_taken");
    expect(isDomainError(new Error("plain"))).toBe(false);
  });
});
