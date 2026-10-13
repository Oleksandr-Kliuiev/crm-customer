import { describe, expect, it } from "vitest";
import en from "../../messages/en.json" with { type: "json" };
import nb from "../../messages/nb.json" with { type: "json" };
import { collectKeys } from "./message-keys.ts";

describe("shared UI messages", () => {
  it("nb and en define exactly the same keys", () => {
    expect(collectKeys(en)).toEqual(collectKeys(nb));
  });
});
