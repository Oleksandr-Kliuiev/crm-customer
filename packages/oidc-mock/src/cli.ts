import { startMockOidc } from "./server.ts";
import { callbackUrl } from "./callback.ts";

/**
 * `pnpm dev` entry: serves the mock provider on the port of ENTRA_AUTHORITY with the tenant, client and redirect
 * URI from the root `.env` (the same values staff uses). Refuses to start outside APP_ENV=local.
 */
function required(name: string): string {
  const value = process.env[name]?.trim() ?? "";
  if (value === "") throw new Error(`oidc-mock: ${name} is required`);
  return value;
}

if (process.env["APP_ENV"] !== "local") throw new Error("oidc-mock: runs only with APP_ENV=local");
const authority = new URL(required("ENTRA_AUTHORITY"));
if (authority.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(authority.hostname)) {
  throw new Error("oidc-mock: ENTRA_AUTHORITY must be a local http URL, e.g. http://localhost:3900");
}
const mock = await startMockOidc({
  host: authority.hostname,
  port: Number(authority.port || "80"),
  tenantId: required("ENTRA_TENANT_ID"),
  clientId: required("ENTRA_CLIENT_ID"),
  clientSecret: required("ENTRA_CLIENT_SECRET"),
  redirectUris: [callbackUrl(required("BETTER_AUTH_URL"))],
});
process.stdout.write(`oidc-mock: issuer ${mock.issuer}\n`);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void mock.stop().then(() => process.exit(0));
  });
}
