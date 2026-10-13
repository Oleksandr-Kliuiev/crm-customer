import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import type { Env } from "@crm/core/platform";

const ENV_EXAMPLE = fileURLToPath(new URL("../../../../.env.example", import.meta.url));

/**
 * The committed `.env.example` as an environment object: a complete, valid local configuration for every app.
 * Integration tests start from it and override only what they test (database URLs, frame ancestors, ...),
 * so tests never depend on a developer's `.env`.
 */
export function exampleEnv(overrides: Readonly<Record<string, string>> = {}): Env {
  const parsed = parseEnv(readFileSync(ENV_EXAMPLE, "utf8"));
  return { ...parsed, ...overrides };
}
