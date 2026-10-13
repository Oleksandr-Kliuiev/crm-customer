import { type ChildProcess, execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import path from "node:path";
import { promisify } from "node:util";

/**
 * Test-only helpers (`@crm/web/testing`): build a Next.js app with `output: "standalone"` and run the same
 * `server.js` the Docker image runs, so header and probe tests exercise the production server.
 */
const execFileAsync = promisify(execFile);
const START_TIMEOUT_MS = 60_000;

/** Variables a child Node process needs besides the app configuration. */
function baseEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const key of ["PATH", "HOME", "TMPDIR", "LANG", "TZ"]) {
    const value = process.env[key];
    if (value !== undefined) env[key] = value;
  }
  return env;
}

/** A free TCP port on 127.0.0.1 (released before returning; fine for tests). */
export async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close(() => {
        resolve(port);
      });
    });
  });
}

/** Runs `next build` for the app in `appDir` (the app's package directory). */
export async function buildNextApp(appDir: string): Promise<void> {
  const nextBin = createRequire(path.join(appDir, "package.json")).resolve("next/dist/bin/next");
  await execFileAsync(process.execPath, [nextBin, "build"], {
    cwd: appDir,
    env: { ...baseEnv(), NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
    maxBuffer: 32 * 1024 * 1024,
  });
}

export interface RunningNextServer {
  readonly origin: string;
  /** Combined stdout/stderr so far, for assertion messages. */
  output(): string;
  stop(): Promise<void>;
}

async function waitUntilLive(origin: string, child: ChildProcess, output: () => string): Promise<void> {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`next server exited with code ${String(child.exitCode)}:\n${output()}`);
    }
    try {
      const response = await fetch(`${origin}/api/healthz`);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`next server did not become live in time:\n${output()}`);
}

/**
 * Starts `.next/standalone/<app path>/server.js` with only `env` (plus PATH/HOME), the way the container does.
 * The root `.env` is not read by the standalone server.
 */
export async function startStandaloneServer(
  appDir: string,
  env: Readonly<Record<string, string | undefined>>,
  options: { readonly port?: number } = {},
): Promise<RunningNextServer> {
  const monorepoRoot = path.resolve(appDir, "../..");
  const serverJs = path.join(appDir, ".next/standalone", path.relative(monorepoRoot, appDir), "server.js");
  if (!existsSync(serverJs)) throw new Error(`standalone server not found; run buildNextApp first: ${serverJs}`);
  const port = options.port ?? (await freePort());
  const origin = `http://localhost:${String(port)}`;
  const child = spawn(process.execPath, [serverJs], {
    cwd: path.dirname(serverJs),
    env: {
      ...baseEnv(),
      ...env,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      PORT: String(port),
      // Next.js 16.4 standalone with HOSTNAME=127.0.0.1 treats its own locale rewrite (/ → /nb) as external
      // and loops; containers use 0.0.0.0, tests stay on the loopback name.
      HOSTNAME: "localhost",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let buffer = "";
  const append = (chunk: Buffer) => {
    buffer = (buffer + chunk.toString("utf8")).slice(-20_000);
  };
  child.stdout.on("data", append);
  child.stderr.on("data", append);
  const output = () => buffer;
  const exited = new Promise<void>((resolve) => {
    child.once("exit", () => {
      resolve();
    });
  });

  const server: RunningNextServer = {
    origin,
    output,
    async stop() {
      if (child.exitCode === null) child.kill("SIGTERM");
      await exited;
    },
  };
  try {
    await waitUntilLive(origin, child, output);
  } catch (error) {
    await server.stop();
    throw error;
  }
  return server;
}
