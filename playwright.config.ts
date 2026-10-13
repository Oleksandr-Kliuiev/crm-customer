import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against the built standalone servers (the same `server.js` the Docker images run), started by
 * tools/e2e/serve.ts. `pnpm test:e2e` builds both apps first. Ports differ from `pnpm dev` (3000/3001).
 */
const STAFF_PORT = 3100;
const PUBLIC_PORT = 3101;
const CI = (process.env["CI"] ?? "") !== "";

export default defineConfig({
  testMatch: "apps/*/e2e/**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    // Norwegian browser by default; tests that need English say so explicitly.
    locale: "nb-NO",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "staff", testMatch: "apps/staff/e2e/**/*.spec.ts", use: { baseURL: `http://localhost:${String(STAFF_PORT)}` } },
    {
      name: "public",
      testMatch: "apps/public/e2e/**/*.spec.ts",
      use: { baseURL: `http://localhost:${String(PUBLIC_PORT)}` },
    },
  ],
  webServer: [
    {
      command: `node tools/e2e/serve.ts staff ${String(STAFF_PORT)}`,
      url: `http://localhost:${String(STAFF_PORT)}/api/healthz`,
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
    {
      command: `node tools/e2e/serve.ts public ${String(PUBLIC_PORT)}`,
      url: `http://localhost:${String(PUBLIC_PORT)}/api/healthz`,
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
  ],
});
