import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTestCertificate } from "@crm/integrations/entra/testing";
import { afterAll, describe, expect, it } from "vitest";
import { ConfigError } from "../errors.ts";
import { type Env, loadConfig } from "./load.ts";
import { EXAMPLE_AUTH_SECRET, PLACEHOLDER_AUTH_SECRET_PREFIX } from "./schema.ts";
import { STACK_FILES_ENV } from "./test-env.ts";

const localBase: Env = { APP_ENV: "local" };

/** Outside local, secrets come only from files; tests point `_FILE` at real temporary files. */
const secretDir = mkdtempSync(join(tmpdir(), "crm-config-"));
afterAll(() => {
  rmSync(secretDir, { recursive: true, force: true });
});

function secretFile(name: string, content: string): string {
  const path = join(secretDir, name);
  writeFileSync(path, content);
  return path;
}

const prodBase: Env = {
  ...STACK_FILES_ENV,
  APP_ENV: "prod",
  DATABASE_URL_STAFF_FILE: secretFile("db-staff", "postgres://crm_staff:pw@postgres:5432/crm\n"),
  DATABASE_URL_PUBLIC_FILE: secretFile("db-public", "postgres://crm_public:pw@postgres:5432/crm\n"),
  DATABASE_URL_WORKER_FILE: secretFile("db-worker", "postgres://crm_worker:pw@postgres:5432/crm\n"),
};

const staffAuth: Env = {
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "https://crm.example.no",
  ENTRA_TENANT_ID: "00000000-0000-0000-0000-000000000001",
  ENTRA_CLIENT_ID: "00000000-0000-0000-0000-000000000002",
  ENTRA_CLIENT_SECRET: "placeholder-secret-value",
};

const staffCertificate = createTestCertificate().writeTo(secretDir, "crm-staff");

/** Staff auth outside local: secrets as files, the `crm-staff` certificate instead of a client secret. */
const staffAuthFiles: Env = {
  BETTER_AUTH_SECRET_FILE: secretFile("auth-secret", `${"x".repeat(32)}\n`),
  BETTER_AUTH_URL: "https://crm.example.no",
  ENTRA_TENANT_ID: "00000000-0000-0000-0000-000000000001",
  ENTRA_CLIENT_ID: "00000000-0000-0000-0000-000000000002",
  ENTRA_CLIENT_CERT_FILE: staffCertificate.certFile,
  ENTRA_CLIENT_KEY_FILE: staffCertificate.keyFile,
};

function issuesOf(fn: () => unknown): string[] {
  try {
    fn();
  } catch (error) {
    if (error instanceof ConfigError) return error.issues.map((issue) => issue.variable);
    throw error;
  }
  throw new Error("expected ConfigError");
}

describe("loadConfig", () => {
  it("loads a local worker config with the per-app database URL and pool size", () => {
    const config = loadConfig("worker", {
      ...localBase,
      DATABASE_URL_WORKER: "postgres://crm_worker:pw@localhost:5432/crm",
    });
    expect(config).toMatchObject({
      app: "worker",
      appEnv: "local",
      logLevel: "info",
      database: { url: "postgres://crm_worker:pw@localhost:5432/crm", poolMax: 4 },
    });
    expect(Object.isFrozen(config)).toBe(true);
  });

  it("reads secrets from files outside local", () => {
    const config = loadConfig("staff", { ...prodBase, ...staffAuthFiles });
    expect(config.database).toEqual({ url: "postgres://crm_staff:pw@postgres:5432/crm", poolMax: 5 });
    expect(config.auth).toMatchObject({ secret: "x".repeat(32), credential: { kind: "certificate" } });
    expect(config.auth?.tenantId).toBe("00000000-0000-0000-0000-000000000001");
  });

  it("rejects secrets given as values outside local, without echoing them", () => {
    const env = { ...prodBase, ...staffAuthFiles, DATABASE_URL_STAFF_FILE: "", DATABASE_URL_STAFF: "postgres://u:p@h/db" };
    expect(issuesOf(() => loadConfig("staff", env))).toEqual(["DATABASE_URL_STAFF"]);
    expect(() => loadConfig("staff", env)).toThrow(/must be given as DATABASE_URL_STAFF_FILE/);
    expect(() => loadConfig("staff", env)).not.toThrow(/u:p@h/);
  });

  it("does not read another app's database URL", () => {
    const env = { ...localBase, DATABASE_URL_STAFF: "postgres://u:p@h/db" };
    expect(issuesOf(() => loadConfig("public", { ...env, PUBLIC_FRAME_ANCESTORS: "'self'" }))).toEqual([
      "DATABASE_URL_PUBLIC",
    ]);
  });

  it("ignores other apps' secrets, even plaintext ones outside local", () => {
    const env = { ...prodBase, DATABASE_URL_STAFF: "postgres://u:p@h/db", PUBLIC_FRAME_ANCESTORS: "'self'" };
    expect(loadConfig("public", env).database.poolMax).toBe(3);
  });

  it("reports every invalid variable at once without echoing values", () => {
    const secretLike = "postgres-password-should-not-leak";
    try {
      loadConfig("staff", { APP_ENV: "staging", LOG_LEVEL: "loud", DATABASE_URL_STAFF: secretLike });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      const configError = error as ConfigError;
      expect(configError.issues.map((issue) => issue.variable)).toEqual(
        expect.arrayContaining(["APP_ENV", "LOG_LEVEL", "DATABASE_URL_STAFF"]),
      );
      expect(configError.message).not.toContain(secretLike);
      expect(configError.message).not.toContain("staging");
    }
  });

  it("allows staff without Entra locally but requires all auth variables once one is set", () => {
    const env = { ...localBase, DATABASE_URL_STAFF: "postgres://u:p@localhost/crm" };
    expect(loadConfig("staff", env).auth).toBeNull();
    expect(issuesOf(() => loadConfig("staff", { ...env, ENTRA_TENANT_ID: staffAuth["ENTRA_TENANT_ID"] }))).toEqual([
      "BETTER_AUTH_SECRET, BETTER_AUTH_URL, ENTRA_CLIENT_ID, ENTRA_CLIENT_CERT_FILE (or ENTRA_CLIENT_SECRET)",
    ]);
  });

  it.each(["test", "prod"])("requires staff auth with https when APP_ENV=%s", (appEnv) => {
    expect(issuesOf(() => loadConfig("staff", { ...prodBase, APP_ENV: appEnv }))).toHaveLength(1);
    const httpAuth = { ...prodBase, ...staffAuthFiles, APP_ENV: appEnv, BETTER_AUTH_URL: "http://crm.example.no" };
    expect(issuesOf(() => loadConfig("staff", httpAuth))).toEqual(["BETTER_AUTH_URL"]);
  });

  it("signs in through Entra ID unless a local mock authority is configured", () => {
    expect(loadConfig("staff", { ...prodBase, ...staffAuthFiles }).auth?.authority).toBe(
      "https://login.microsoftonline.com",
    );
    const local = { ...localBase, DATABASE_URL_STAFF: "postgres://u:p@localhost/crm", ...staffAuth };
    const mock = { ...local, ENTRA_AUTHORITY: "http://localhost:3900/" };
    expect(loadConfig("staff", mock).auth?.authority).toBe("http://localhost:3900");
  });

  // Invariant 8: the test sign-in provider is off in prod (and in the temporary staging environment).
  it.each(["test", "prod"])("rejects the mock sign-in provider and the example secret with APP_ENV=%s", (appEnv) => {
    const env = { ...prodBase, ...staffAuthFiles, APP_ENV: appEnv };
    expect(issuesOf(() => loadConfig("staff", { ...env, ENTRA_AUTHORITY: "http://localhost:3900" }))).toEqual([
      "ENTRA_AUTHORITY",
    ]);
    const exampleSecret = { ...env, BETTER_AUTH_SECRET_FILE: secretFile("example-secret", EXAMPLE_AUTH_SECRET) };
    expect(issuesOf(() => loadConfig("staff", exampleSecret))).toEqual(["BETTER_AUTH_SECRET"]);
  });

  // Every placeholder ever committed (the current one and the superseded S1.2 value) carries the prefix.
  it.each([EXAMPLE_AUTH_SECRET, `${PLACEHOLDER_AUTH_SECRET_PREFIX}superseded-placeholder-0000`])(
    "rejects the committed placeholder secret %s outside local",
    (placeholder) => {
      const env = { ...prodBase, ...staffAuthFiles, BETTER_AUTH_SECRET_FILE: secretFile("placeholder", placeholder) };
      expect(issuesOf(() => loadConfig("staff", env))).toEqual(["BETTER_AUTH_SECRET"]);
    },
  );

  it("keeps the placeholder prefix on the example secret", () => {
    expect(EXAMPLE_AUTH_SECRET.startsWith(PLACEHOLDER_AUTH_SECRET_PREFIX)).toBe(true);
  });

  it("uses the fake Graph adapter only locally", () => {
    const local = { ...localBase, DATABASE_URL_WORKER: "postgres://w:pw@localhost/crm" };
    expect(loadConfig("worker", local).graph).toBeNull();
    expect(loadConfig("worker", { ...local, ENTRA_TENANT_ID: "6f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f" }).graph).toBeNull();
    expect(issuesOf(() => loadConfig("worker", { ...local, ENTRA_WORKER_CLIENT_ID: "9d2f4b6a-1c3e-4a5b-8d7f-2e4c6a8b0d1f" }))).toEqual([
      "ENTRA_TENANT_ID, ENTRA_STAFF_CLIENT_ID, ENTRA_WORKER_CERT_FILE, ENTRA_WORKER_KEY_FILE",
    ]);
    expect(loadConfig("worker", { ...local, GRAPH_ADAPTER: "fake" }).graph).toEqual({ adapter: "fake" });
    expect(issuesOf(() => loadConfig("worker", { ...prodBase, GRAPH_ADAPTER: "fake" }))).toEqual(["GRAPH_ADAPTER"]);
  });

  it("rejects a short auth secret", () => {
    const env = { ...prodBase, ...staffAuthFiles, BETTER_AUTH_SECRET_FILE: secretFile("short", "short") };
    expect(issuesOf(() => loadConfig("staff", env))).toEqual(["BETTER_AUTH_SECRET"]);
  });

  it("treats empty strings as unset", () => {
    const config = loadConfig("migrate", {
      APP_ENV: "local",
      LOG_LEVEL: "",
      DATABASE_URL_MIGRATE: "postgres://migrate:pw@localhost/crm",
      DATABASE_URL_MIGRATE_FILE: " ",
    });
    expect(config).toMatchObject({ app: "migrate", logLevel: "info" });
  });

  describe("public frame ancestors", () => {
    const publicEnv = { ...localBase, DATABASE_URL_PUBLIC: "postgres://p:pw@localhost/crm" };

    it("parses a list of origins", () => {
      const config = loadConfig("public", {
        ...publicEnv,
        PUBLIC_FRAME_ANCESTORS: "https://www.example.no, https://*.squarespace.com self",
      });
      expect(config.frameAncestors).toEqual(["https://www.example.no", "https://*.squarespace.com", "'self'"]);
    });

    it("is required for the public app", () => {
      expect(issuesOf(() => loadConfig("public", publicEnv))).toEqual(["PUBLIC_FRAME_ANCESTORS"]);
    });

    it.each([
      ["directive injection", "https://a.no; script-src *"],
      ["a path", "https://a.no/page"],
      ["a wildcard source", "*"],
      ["'none' mixed with origins", "'none' https://a.no"],
    ])("rejects %s", (_label, value) => {
      expect(issuesOf(() => loadConfig("public", { ...publicEnv, PUBLIC_FRAME_ANCESTORS: value }))).toEqual([
        "PUBLIC_FRAME_ANCESTORS",
      ]);
    });

    it("requires https outside local", () => {
      const env = { ...prodBase, PUBLIC_FRAME_ANCESTORS: "http://www.example.no" };
      expect(issuesOf(() => loadConfig("public", env))).toEqual(["PUBLIC_FRAME_ANCESTORS"]);
    });
  });
});
