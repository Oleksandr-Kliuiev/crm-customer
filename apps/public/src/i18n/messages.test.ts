import sharedEn from "@crm/ui/messages/en.json" with { type: "json" };
import sharedNb from "@crm/ui/messages/nb.json" with { type: "json" };
import { collectKeys } from "@crm/ui/message-keys";
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json" with { type: "json" };
import nb from "../../messages/nb.json" with { type: "json" };

describe("public messages", () => {
  it("nb and en define exactly the same keys", () => {
    expect(collectKeys(en)).toEqual(collectKeys(nb));
  });

  it("do not redefine shared namespaces (they are merged shallowly)", () => {
    const shared = new Set([...Object.keys(sharedNb), ...Object.keys(sharedEn)]);
    expect(Object.keys(nb).filter((namespace) => shared.has(namespace))).toEqual([]);
  });
});
