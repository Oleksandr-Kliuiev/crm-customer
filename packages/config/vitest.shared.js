/**
 * Shared Vitest settings. The root vitest.config.ts composes them into the `unit`, `integration`
 * and `context-budget` projects; packages and apps reuse them if they need a local config.
 */

/** Files never collected by any Vitest project. */
export const commonExclude = [
  "**/node_modules/**",
  "**/dist/**",
  "**/.next/**",
  "**/coverage/**",
  "**/e2e/**",
];

/** Integration tests: module `__int__/` folders and app-level `test/int/` folders. */
export const integrationInclude = ["packages/**/__int__/**/*.test.{ts,tsx}", "apps/*/test/int/**/*.test.{ts,tsx}"];

/**
 * Unit tests sit next to the code they test. `.tsx` component tests are collected too; they opt into a DOM per
 * file with `// @vitest-environment happy-dom` once the first one arrives (tools/test-collection.test.ts guards
 * that every test file belongs to a project).
 */
export const unitInclude = ["packages/**/*.test.{ts,tsx}", "apps/**/*.test.{ts,tsx}"];
export const unitExclude = [...commonExclude, "**/__int__/**", "apps/*/test/int/**"];

/** Repository checks (context budget, test collection, module graph). */
export const toolsInclude = ["tools/**/*.test.ts"];

/** Settings every project shares. */
export const baseTestOptions = {
  environment: "node",
  restoreMocks: true,
  unstubEnvs: true,
  unstubGlobals: true,
};

/** Integration tests start containers, so they get longer timeouts and run files sequentially. */
export const integrationTestOptions = {
  ...baseTestOptions,
  testTimeout: 60_000,
  hookTimeout: 180_000,
  fileParallelism: false,
};
