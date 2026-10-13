import { spawn } from "node:child_process";
import { cpSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

/**
 * Starts the built standalone server of apps/<app> for Playwright (`playwright.config.ts` → webServer), the way the
 * Docker image runs it: `.next/static` copied next to `server.js`, configuration only from the environment.
 * The committed `.env.example` supplies a complete local configuration (placeholders, no secrets); pages do not
 * touch the database, so none needs to run. Usage: `node tools/e2e/serve.ts public <port>`. Staff needs a database
 * and the mock Entra ID and has its own starter: apps/staff/e2e/support/serve.ts.
 */
const ROOT = path.resolve(import.meta.dirname, "../..");
const [app = "", port = ""] = process.argv.slice(2);
if (app !== "public" || !/^\d+$/.test(port)) {
  console.error("usage: node tools/e2e/serve.ts public <port>");
  process.exit(2);
}

const appDir = path.join(ROOT, "apps", app);
const standaloneAppDir = path.join(appDir, ".next/standalone/apps", app);
const serverJs = path.join(standaloneAppDir, "server.js");
if (!existsSync(serverJs)) {
  console.error(`missing ${serverJs}: run \`pnpm --filter @crm/${app} build\` first`);
  process.exit(1);
}
cpSync(path.join(appDir, ".next/static"), path.join(standaloneAppDir, ".next/static"), { recursive: true });

const env: Record<string, string> = {};
for (const key of ["PATH", "HOME", "TMPDIR", "LANG", "TZ"]) {
  const value = process.env[key];
  if (value !== undefined) env[key] = value;
}
const child = spawn(process.execPath, [serverJs], {
  cwd: standaloneAppDir,
  stdio: "inherit",
  env: {
    ...env,
    ...parseEnv(readFileSync(path.join(ROOT, ".env.example"), "utf8")),
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    PORT: port,
    // See packages/web/src/testing/next-server.ts: the loopback name, not 127.0.0.1.
    HOSTNAME: "localhost",
  },
});
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    child.kill(signal);
  });
}
child.on("exit", (code) => {
  process.exit(code ?? 0);
});
