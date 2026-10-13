import { getTableColumns } from "drizzle-orm";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { isPiiColumn, pii } from "./pii.ts";

describe("pii()", () => {
  it("marks exactly the wrapped columns of a built table", () => {
    const table = pgTable("people", { id: uuid("id").primaryKey(), name: pii(text("name").notNull()), note: text("note") });
    const marked = Object.entries(getTableColumns(table))
      .filter(([, column]) => isPiiColumn(column))
      .map(([key]) => key);
    expect(marked).toEqual(["name"]);
  });

  it("rejects values that are not column builders", () => {
    expect(() => pii({} as never)).toThrow(TypeError);
  });
});
