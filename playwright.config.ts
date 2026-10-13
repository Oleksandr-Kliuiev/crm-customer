import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against the built standalone servers (the same `server.js` the Docker images run). `pnpm test:e2e` builds both
 * apps first. Staff runs with its own stack (apps/staff/e2e/support/serve.ts: PostgreSQL in Testcontainers and the
 * mock Entra ID), public via tools/e2e/serve.ts. Ports differ from `pnpm dev` (3000/3001/3900).
 */
const STAFF_PORT = 3100;
const PUBLIC_PORT = 3101;
const MOCK_ENTRA_PORT = 3102;
const CI = (process.env["CI"] ?? "") !== "";

export default defineConfig({
  testMatch: ["apps/*/e2e/**/*.spec.ts", "apps/staff/e2e/auth.setup.ts"],
  fullyParallel: true,
  forbidOnly: CI,
  retries: 0,
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    // Norwegian browser by default; tests that need English say so explicitly.
    locale: "nb-NO",
    trace: "retain-on-failure",
  },
  projects: [
    // Signs in each persona once through the mock Entra ID and stores the browser state (apps/staff/e2e/auth.setup.ts).
    { name: "staff-setup", testMatch: "apps/staff/e2e/auth.setup.ts", use: { baseURL: `http://localhost:${String(STAFF_PORT)}` } },
    {
      name: "staff",
      testMatch: "apps/staff/e2e/**/*.spec.ts",
      dependencies: ["staff-setup"],
      use: { baseURL: `http://localhost:${String(STAFF_PORT)}` },
    },
    {
      name: "public",
      testMatch: "apps/public/e2e/**/*.spec.ts",
      use: { baseURL: `http://localhost:${String(PUBLIC_PORT)}` },
    },
  ],
  webServer: [
    {
      command: `node apps/staff/e2e/support/serve.ts ${String(STAFF_PORT)} ${String(MOCK_ENTRA_PORT)}`,
      url: `http://localhost:${String(STAFF_PORT)}/api/healthz`,
      reuseExistingServer: !CI,
      // Pulling and migrating PostgreSQL comes first.
      timeout: 180_000,
      stdout: "pipe",
    },
    {
      command: `node tools/e2e/serve.ts public ${String(PUBLIC_PORT)}`,
      url: `http://localhost:${String(PUBLIC_PORT)}/api/healthz`,
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
  ],
});
