import { cpSync } from "node:fs";
import path from "node:path";
import { startTestDatabase } from "@crm/db/testing";
import { DEV_CLIENT_ID, DEV_TENANT_ID } from "@crm/integrations/graph/dev-directory";
import { callbackUrl, startMockOidc } from "@crm/oidc-mock";
import { startStandaloneServer } from "@crm/web/testing";
import { E2E_PERSONAS } from "./personas.ts";

/**
 * E2E stack for apps/staff (playwright.config.ts → webServer): a migrated PostgreSQL 18 (Testcontainers), the mock
 * Entra ID provider with the E2E personas, and the built standalone server configured from `.env.example` plus these
 * two. Nothing touches a developer's `.env` or local database. Usage: `node apps/staff/e2e/support/serve.ts <port>
 * <mock-port>`; stops everything on SIGINT/SIGTERM.
 */
const [port = "", mockPort = ""] = process.argv.slice(2);
if (!/^\d+$/.test(port) || !/^\d+$/.test(mockPort)) {
  process.stderr.write("usage: node apps/staff/e2e/support/serve.ts <port> <mock-port>\n");
  process.exit(2);
}

const appDir = path.resolve(import.meta.dirname, "../..");
// Like the Docker image: the standalone server serves `.next/static` from next to `server.js`.
cpSync(path.join(appDir, ".next/static"), path.join(appDir, ".next/standalone/apps/staff/.next/static"), {
  recursive: true,
});
const origin = `http://localhost:${port}`;
const db = await startTestDatabase();
const clientSecret = db.env["ENTRA_CLIENT_SECRET"] ?? "";
const mock = await startMockOidc({
  port: Number(mockPort),
  tenantId: DEV_TENANT_ID,
  clientId: DEV_CLIENT_ID,
  clientSecret,
  redirectUris: [callbackUrl(origin)],
  personas: E2E_PERSONAS,
});
const server = await startStandaloneServer(
  appDir,
  { ...db.env, LOG_LEVEL: "warn", BETTER_AUTH_URL: origin, ENTRA_AUTHORITY: mock.authority },
  { port: Number(port) },
).catch(async (error: unknown) => {
  await mock.stop();
  await db.stop();
  throw error;
});
process.stdout.write(`e2e: staff ${server.origin}, mock Entra ID ${mock.issuer}\n`);

let stopping = false;
async function stop(): Promise<void> {
  if (stopping) return;
  stopping = true;
  await server.stop();
  await mock.stop();
  await db.stop();
  process.exit(0);
}
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void stop();
  });
}
