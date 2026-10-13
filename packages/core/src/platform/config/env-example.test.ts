import { readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { describe, expect, it } from "vitest";
import { loadConfig } from "./load.ts";
import { APP_NAMES, PLACEHOLDER_AUTH_SECRET_PREFIX } from "./schema.ts";

const envExample = path.resolve(import.meta.dirname, "../../../../../.env.example");

describe(".env.example", () => {
  const env = parseEnv(readFileSync(envExample, "utf8"));

  it.each(APP_NAMES)("is a valid local configuration for %s", (app) => {
    const config = loadConfig(app, env);
    expect(config).toMatchObject({ app, appEnv: "local" });
    expect(config.database.url).toMatch(/^postgres:\/\/crm_/);
  });

  it("commits an auth secret placeholder that is rejected outside local", () => {
    expect(env["BETTER_AUTH_SECRET"]?.startsWith(PLACEHOLDER_AUTH_SECRET_PREFIX)).toBe(true);
  });
});
