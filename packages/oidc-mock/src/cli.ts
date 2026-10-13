import { readFileSync } from "node:fs";
import { callbackUrl } from "./callback.ts";
import type { MockClientOptions } from "./clients.ts";
import { startMockOidc } from "./server.ts";

/**
 * `pnpm dev` and local-stack entry. Uses the variables staff and worker use, so both sides agree:
 * - sign-in client `ENTRA_CLIENT_ID` with `ENTRA_CLIENT_SECRET` (or `_FILE`) or the certificate `ENTRA_CLIENT_CERT_FILE`
 *   (only the certificate is read, never a key);
 * - optional app-only client `ENTRA_WORKER_CLIENT_ID` with the certificate `ENTRA_WORKER_CERT_FILE`;
 * - address: `ENTRA_AUTHORITY` (local http URL; issuer = listen address), or `OIDC_MOCK_ISSUER_URL` (public issuer
 *   behind Caddy, e.g. https://oidc.localhost) with `OIDC_MOCK_LISTEN_HOST` (default 0.0.0.0) and
 *   `OIDC_MOCK_PORT` (default 3900).
 * Refuses to start outside APP_ENV=local.
 */
function optional(name: string): string | undefined {
  const value = process.env[name]?.trim() ?? "";
  return value === "" ? undefined : value;
}

function required(name: string): string {
  const value = optional(name);
  if (value === undefined) throw new Error(`oidc-mock: ${name} is required`);
  return value;
}

function fileContent(name: string): string | undefined {
  const file = optional(name);
  return file === undefined ? undefined : readFileSync(file, "utf8").replace(/(\r?\n)+$/, "");
}

if (process.env["APP_ENV"] !== "local") throw new Error("oidc-mock: runs only with APP_ENV=local");

const certificate = fileContent("ENTRA_CLIENT_CERT_FILE");
const secret = certificate === undefined ? (optional("ENTRA_CLIENT_SECRET") ?? fileContent("ENTRA_CLIENT_SECRET_FILE")) : undefined;
if (certificate === undefined && secret === undefined) {
  throw new Error("oidc-mock: set ENTRA_CLIENT_CERT_FILE or ENTRA_CLIENT_SECRET for the sign-in client");
}
const clients: MockClientOptions[] = [];
const workerId = optional("ENTRA_WORKER_CLIENT_ID");
const workerCertificate = fileContent("ENTRA_WORKER_CERT_FILE");
if (workerId !== undefined && workerCertificate !== undefined) {
  clients.push({ clientId: workerId, certificatePem: workerCertificate, grants: ["client_credentials"] });
}

const publicUrl = optional("OIDC_MOCK_ISSUER_URL");
let address: { host: string; port: number; listenHost?: string; publicUrl?: string };
if (publicUrl === undefined) {
  const authority = new URL(required("ENTRA_AUTHORITY"));
  if (authority.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(authority.hostname)) {
    throw new Error("oidc-mock: ENTRA_AUTHORITY must be a local http URL, e.g. http://localhost:3900");
  }
  address = { host: authority.hostname, port: Number(authority.port || "80") };
} else {
  address = {
    host: new URL(publicUrl).hostname,
    port: Number(optional("OIDC_MOCK_PORT") ?? "3900"),
    listenHost: optional("OIDC_MOCK_LISTEN_HOST") ?? "0.0.0.0",
    publicUrl,
  };
}

const mock = await startMockOidc({
  ...address,
  tenantId: required("ENTRA_TENANT_ID"),
  clientId: required("ENTRA_CLIENT_ID"),
  ...(certificate === undefined ? {} : { clientCertificatePem: certificate }),
  ...(secret === undefined ? {} : { clientSecret: secret }),
  clients,
  redirectUris: [callbackUrl(required("BETTER_AUTH_URL"))],
});
const auth = certificate === undefined ? "client secret" : "private_key_jwt";
process.stdout.write(`oidc-mock: issuer ${mock.issuer} (sign-in: ${auth}; app-only clients: ${String(clients.length)})\n`);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void mock.stop().then(() => process.exit(0));
  });
}
