import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTestCertificate } from "@crm/integrations/entra/testing";
import { afterAll, describe, expect, it } from "vitest";
import { ConfigError } from "../errors.ts";
import { type Env, loadConfig } from "./load.ts";
import { STACK_FILES_ENV } from "./test-env.ts";

// S1.3 §6 check 3 (Entra parts): certificates only as files, client secret only with APP_ENV=local.
const dir = mkdtempSync(join(tmpdir(), "crm-entra-config-"));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

function file(name: string, content: string): string {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
}

const staff = createTestCertificate();
const staffFiles = staff.writeTo(dir, "crm-staff");
const worker = createTestCertificate();
const workerFiles = worker.writeTo(dir, "crm-worker");
const PLAINTEXT_SECRET = "plaintext-client-secret-must-not-leak";

const staffCert: Env = { ENTRA_CLIENT_CERT_FILE: staffFiles.certFile, ENTRA_CLIENT_KEY_FILE: staffFiles.keyFile };
const staffCommon: Env = {
  BETTER_AUTH_URL: "https://crm.example.no",
  ENTRA_TENANT_ID: "00000000-0000-0000-0000-000000000001",
  ENTRA_CLIENT_ID: "00000000-0000-0000-0000-000000000002",
};
const localStaff: Env = {
  APP_ENV: "local",
  DATABASE_URL_STAFF: "postgres://s:pw@localhost/crm",
  BETTER_AUTH_SECRET: "x".repeat(32),
  ...staffCommon,
};
const prodStaff: Env = {
  ...STACK_FILES_ENV,
  APP_ENV: "prod",
  DATABASE_URL_STAFF_FILE: file("db-staff", "postgres://s:pw@postgres/crm"),
  BETTER_AUTH_SECRET_FILE: file("auth", "y".repeat(48)),
  ...staffCommon,
};

function failure(fn: () => unknown): ConfigError {
  try {
    fn();
  } catch (error) {
    if (error instanceof ConfigError) return error;
    throw error;
  }
  throw new Error("expected ConfigError");
}

function variables(fn: () => unknown): string[] {
  return failure(fn).issues.map((issue) => issue.variable);
}

describe("staff Entra credential", () => {
  it("uses the certificate from files, in every environment", () => {
    for (const env of [{ ...localStaff, ...staffCert }, { ...prodStaff, ...staffCert }]) {
      const credential = loadConfig("staff", env).auth?.credential;
      expect(credential?.kind).toBe("certificate");
      expect(credential?.kind === "certificate" && credential.certificate.thumbprintS256).toMatch(/^[\w-]{43}$/);
    }
  });

  it("accepts a client secret only with APP_ENV=local", () => {
    expect(loadConfig("staff", { ...localStaff, ENTRA_CLIENT_SECRET: "local" }).auth?.credential).toEqual({
      kind: "secret",
      clientSecret: "local",
    });
    for (const secret of [
      { ENTRA_CLIENT_SECRET: PLAINTEXT_SECRET },
      { ENTRA_CLIENT_SECRET_FILE: file("client-secret", PLAINTEXT_SECRET) },
    ]) {
      for (const appEnv of ["test", "prod"]) {
        const error = failure(() => loadConfig("staff", { ...prodStaff, ...staffCert, ...secret, APP_ENV: appEnv }));
        expect(error.issues).toEqual([
          {
            variable: "ENTRA_CLIENT_SECRET",
            message: "is only allowed with APP_ENV=local; use ENTRA_CLIENT_CERT_FILE and ENTRA_CLIENT_KEY_FILE",
          },
        ]);
        expect(error.message).not.toContain(PLAINTEXT_SECRET);
      }
    }
  });

  it("requires the certificate outside local", () => {
    expect(variables(() => loadConfig("staff", prodStaff))).toEqual(["ENTRA_CLIENT_CERT_FILE, ENTRA_CLIENT_KEY_FILE"]);
    const certOnly = { ...prodStaff, ENTRA_CLIENT_CERT_FILE: staffFiles.certFile };
    expect(variables(() => loadConfig("staff", certOnly))).toEqual(["ENTRA_CLIENT_KEY_FILE"]);
  });

  it("refuses a secret and a certificate together", () => {
    const env = { ...localStaff, ...staffCert, ENTRA_CLIENT_SECRET: "local" };
    expect(variables(() => loadConfig("staff", env))).toEqual(["ENTRA_CLIENT_SECRET, ENTRA_CLIENT_CERT_FILE"]);
  });

  it("reports unreadable and invalid files without paths or contents", () => {
    const missing = join(dir, "no-such-dir", "secret-path.key");
    const unreadable = failure(() => loadConfig("staff", { ...prodStaff, ...staffCert, ENTRA_CLIENT_KEY_FILE: missing }));
    expect(unreadable.issues).toEqual([{ variable: "ENTRA_CLIENT_KEY_FILE", message: "cannot be read (ENOENT)" }]);
    expect(unreadable.message).not.toContain("secret-path");

    const pemBody = "MIIEvQIBADANBgkqhkiG9w0BAQEFAASC-not-a-key";
    const broken = file("broken.key", `-----BEGIN PRIVATE KEY-----\n${pemBody}\n-----END PRIVATE KEY-----\n`);
    const invalid = failure(() => loadConfig("staff", { ...prodStaff, ...staffCert, ENTRA_CLIENT_KEY_FILE: broken }));
    expect(invalid.issues).toEqual([{ variable: "ENTRA_CLIENT_KEY_FILE", message: "is not a PEM private key" }]);
    expect(invalid.message).not.toContain(pemBody);

    const otherKey = { ...prodStaff, ...staffCert, ENTRA_CLIENT_KEY_FILE: workerFiles.keyFile };
    expect(variables(() => loadConfig("staff", otherKey))).toEqual(["ENTRA_CLIENT_CERT_FILE, ENTRA_CLIENT_KEY_FILE"]);
    const notCert = { ...prodStaff, ...staffCert, ENTRA_CLIENT_CERT_FILE: file("x.crt", "not a certificate") };
    expect(variables(() => loadConfig("staff", notCert))).toEqual(["ENTRA_CLIENT_CERT_FILE"]);
  });
});

describe("worker Graph credential", () => {
  const workerEnv: Env = {
    ...STACK_FILES_ENV,
    APP_ENV: "prod",
    DATABASE_URL_WORKER_FILE: file("db-worker", "postgres://w:pw@postgres/crm"),
    ENTRA_TENANT_ID: "00000000-0000-0000-0000-000000000001",
    ENTRA_STAFF_CLIENT_ID: "00000000-0000-0000-0000-000000000002",
    ENTRA_WORKER_CLIENT_ID: "00000000-0000-0000-0000-000000000003",
    ENTRA_WORKER_CERT_FILE: workerFiles.certFile,
    ENTRA_WORKER_KEY_FILE: workerFiles.keyFile,
  };

  it("configures the entra adapter with the crm-worker certificate and the real endpoints", () => {
    expect(loadConfig("worker", workerEnv).graph).toMatchObject({
      adapter: "entra",
      staffClientId: "00000000-0000-0000-0000-000000000002",
      workerClientId: "00000000-0000-0000-0000-000000000003",
      authority: "https://login.microsoftonline.com",
      graphBaseUrl: "https://graph.microsoft.com",
    });
  });

  it("requires every entra variable outside local, and all-or-nothing locally", () => {
    const noCert = { ...workerEnv, ENTRA_WORKER_CERT_FILE: "", ENTRA_WORKER_KEY_FILE: "" };
    expect(variables(() => loadConfig("worker", noCert))).toEqual(["ENTRA_WORKER_CERT_FILE, ENTRA_WORKER_KEY_FILE"]);
    const local = { APP_ENV: "local", DATABASE_URL_WORKER: "postgres://w:pw@localhost/crm" };
    expect(loadConfig("worker", local).graph).toBeNull();
    expect(variables(() => loadConfig("worker", { ...local, ENTRA_WORKER_CLIENT_ID: workerEnv["ENTRA_WORKER_CLIENT_ID"] }))).toEqual([
      "ENTRA_TENANT_ID, ENTRA_STAFF_CLIENT_ID, ENTRA_WORKER_CERT_FILE, ENTRA_WORKER_KEY_FILE",
    ]);
  });

  it("lets only APP_ENV=local point the authority and Graph at the mock", () => {
    const mock = { ENTRA_AUTHORITY: "http://localhost:3900", GRAPH_BASE_URL: "http://localhost:3900/graph" };
    const localGraph = loadConfig("worker", {
      ...workerEnv,
      ...mock,
      APP_ENV: "local",
      DATABASE_URL_WORKER_FILE: "",
      DATABASE_URL_WORKER: "postgres://w:pw@localhost/crm",
    }).graph;
    expect(localGraph).toMatchObject({ authority: mock.ENTRA_AUTHORITY, graphBaseUrl: mock.GRAPH_BASE_URL });
    expect(variables(() => loadConfig("worker", { ...workerEnv, ...mock }))).toEqual(["ENTRA_AUTHORITY", "GRAPH_BASE_URL"]);
  });
});
