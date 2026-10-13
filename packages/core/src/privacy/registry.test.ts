import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { isPiiColumn } from "../platform/index.ts";
import { PII_REGISTRIES, registeredPiiColumns } from "./registry.ts";

// S1-contracts §1.3: every column marked with pii() in any module's schema.ts is in a PII registry, and vice versa.

const CORE_SRC = path.resolve(import.meta.dirname, "..");

async function allTables(): Promise<PgTable[]> {
  const schemaFiles = readdirSync(CORE_SRC, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(CORE_SRC, entry.name, "schema.ts"))
    .filter((file) => readdirSync(path.dirname(file)).includes("schema.ts"));
  const tables: PgTable[] = [];
  for (const file of schemaFiles) {
    const exports = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
    for (const value of Object.values(exports)) if (is(value, PgTable)) tables.push(value);
  }
  return tables;
}

describe("PII registry", () => {
  it("covers exactly the columns marked with pii()", async () => {
    const tables = await allTables();
    expect(tables.length).toBeGreaterThanOrEqual(7);
    const marked = tables
      .flatMap((table) => {
        const config = getTableConfig(table);
        return config.columns.filter((column) => isPiiColumn(column)).map((column) => `${config.name}.${column.name}`);
      })
      .sort();
    expect(marked.length).toBeGreaterThan(0);
    expect(registeredPiiColumns()).toEqual(marked);
  });

  it("names each module once and uses only known erasure actions", () => {
    const modules = PII_REGISTRIES.map((registry) => registry.module);
    expect(new Set(modules).size).toBe(modules.length);
    for (const registry of PII_REGISTRIES) {
      for (const columns of Object.values(registry.tables)) {
        for (const action of Object.values(columns)) expect(["delete", "anonymize"]).toContain(action);
      }
    }
  });

  it("registers the identity fields of S1-contracts §1.1 and the uploaded file names (S1.3 step 3)", () => {
    expect(registeredPiiColumns()).toEqual([
      "documents.original_name",
      "sessions.ip_hash",
      "sessions.user_agent_hash",
      "users.display_name",
      "users.email",
    ]);
  });
});
