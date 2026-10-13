import { describe, expect, it } from "vitest";
import { parseAuditQuery } from "./query.ts";
import { assertSafeDetails } from "./service.ts";

describe("assertSafeDetails", () => {
  it("accepts identifiers, codes, numbers, booleans and short code lists", () => {
    expect(() => { assertSafeDetails({
        sessionId: "0199c3a4-5b6c-7d8e-9f00-112233445566",
        action: "admin.audit.view",
        before: ["Advisor"],
        after: [],
        sessions: 2,
        guest: false,
        cutoff: "2024-10-13T00:00:00.000Z",
        restriction: null,
      }); },
    ).not.toThrow();
  });

  it.each([
    ["an e-mail address", { email: "ada@crm-dev.test" }],
    ["a full name", { name: "Ada Lovelace" }],
    ["a long free text", { note: "x".repeat(129) }],
    ["a list with a name", { names: ["Ada Lovelace"] }],
    ["an invalid key", { "bad key": "x" }],
    ["a non-finite number", { count: Number.NaN }],
  ])("rejects %s", (_label, details) => {
    expect(() => { assertSafeDetails(details); }).toThrow(/identifiers and codes only/);
  });
});

describe("parseAuditQuery", () => {
  it("defaults to the first page of 50 without filters", () => {
    expect(parseAuditQuery({})).toEqual({ page: 1, pageSize: 50 });
  });

  it("reads known filters and ignores malformed ones", () => {
    const actor = "0199c3a4-5b6c-7d8e-9f00-112233445566";
    const query = parseAuditQuery({
      action: "identity.sign_in",
      actorUserId: actor,
      targetType: "nonsense",
      targetId: "not-a-uuid",
      from: "2026-10-01",
      page: ["3", "4"],
      pageSize: "33",
    });
    expect(query).toEqual({
      action: "identity.sign_in",
      actorUserId: actor,
      from: new Date("2026-10-01"),
      page: 3,
      pageSize: 50,
    });
  });

  it("rejects unknown actions as no filter", () => {
    expect(parseAuditQuery({ action: "drop.table", page: "-1" })).toEqual({ page: 1, pageSize: 50 });
  });
});
