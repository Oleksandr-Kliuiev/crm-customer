import sharedEn from "@crm/ui/messages/en.json" with { type: "json" };
import sharedNb from "@crm/ui/messages/nb.json" with { type: "json" };
import { catalogParityProblems, sharedNamespaces } from "@crm/ui/catalog-parity";
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json" with { type: "json" };
import nb from "../../messages/nb.json" with { type: "json" };

describe("public messages", () => {
  it("nb and en have the same keys, no empty values and the same ICU arguments", () => {
    expect(catalogParityProblems({ nb, en })).toEqual([]);
  });

  it("do not redefine shared namespaces (they are merged shallowly)", () => {
    expect(sharedNamespaces(nb, { ...sharedNb, ...sharedEn })).toEqual([]);
    expect(sharedNamespaces(en, { ...sharedNb, ...sharedEn })).toEqual([]);
  });
});
