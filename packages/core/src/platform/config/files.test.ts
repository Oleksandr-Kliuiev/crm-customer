import { describe, expect, it } from "vitest";
import { ConfigError } from "../errors.ts";
import { type Env, loadConfig } from "./load.ts";
import { STACK_FILES_ENV } from "./test-env.ts";

// S1.3 §5: storage zones per app and the worker's scanner.

const local: Env = {
  APP_ENV: "local",
  DATABASE_URL_STAFF: "postgres://s:pw@localhost/crm",
  DATABASE_URL_PUBLIC: "postgres://p:pw@localhost/crm",
  DATABASE_URL_WORKER: "postgres://w:pw@localhost/crm",
  PUBLIC_FRAME_ANCESTORS: "'self'",
};

function variables(fn: () => unknown): string[] {
  try {
    fn();
  } catch (error) {
    if (error instanceof ConfigError) return error.issues.map((issue) => issue.variable);
    throw error;
  }
  throw new Error("expected ConfigError");
}

describe("storage configuration", () => {
  it("gives each app only its own zones", () => {
    const env = { ...local, ...STACK_FILES_ENV };
    expect(loadConfig("staff", env).storage).toEqual({ inboxDir: "/srv/inbox-staff", filesDir: "/srv/files" });
    expect(loadConfig("public", env).storage).toEqual({ inboxDir: "/srv/inbox-public" });
    expect(loadConfig("worker", env).storage).toEqual({
      inboxPublicDir: "/srv/inbox-public",
      inboxStaffDir: "/srv/inbox-staff",
      quarantineDir: "/srv/quarantine",
      filesDir: "/srv/files",
    });
  });

  it("is off locally when unset, all-or-none when partly set, and keeps relative paths", () => {
    expect(loadConfig("worker", local).storage).toBeNull();
    expect(variables(() => loadConfig("staff", { ...local, STORAGE_FILES_DIR: "/srv/files" }))).toEqual([
      "STORAGE_INBOX_STAFF_DIR",
    ]);
    const relative = loadConfig("staff", { ...local, STORAGE_INBOX_STAFF_DIR: "data/in", STORAGE_FILES_DIR: "data/files" });
    expect(relative.storage?.filesDir).toBe("data/files");
  });

  it("requires absolute, distinct directories outside local", () => {
    const prod = { ...STACK_FILES_ENV, APP_ENV: "prod", DATABASE_URL_WORKER_FILE: "" };
    const issues = (env: Env) => variables(() => loadConfig("worker", env)).filter((name) => name.startsWith("STORAGE"));
    expect(issues({ ...prod, STORAGE_QUARANTINE_DIR: "" })).toEqual(["STORAGE_QUARANTINE_DIR"]);
    expect(issues({ ...prod, STORAGE_FILES_DIR: "files" })).toEqual(["STORAGE_FILES_DIR"]);
    expect(issues({ ...prod, STORAGE_QUARANTINE_DIR: "/srv/files" })).toEqual([
      "STORAGE_INBOX_PUBLIC_DIR, STORAGE_INBOX_STAFF_DIR, STORAGE_QUARANTINE_DIR, STORAGE_FILES_DIR",
    ]);
  });
});

describe("scanner configuration", () => {
  it("defaults to clamd on port 3310 with a 72 h signature limit", () => {
    expect(loadConfig("worker", { ...local, CLAMD_HOST: "clamd" }).scanner).toEqual({
      adapter: "clamd",
      host: "clamd",
      port: 3310,
      maxSignatureAgeHours: 72,
    });
    expect(
      loadConfig("worker", { ...local, CLAMD_HOST: "clamd", CLAMD_PORT: "3311", SCANNER_MAX_SIGNATURE_AGE_HOURS: "0" })
        .scanner,
    ).toMatchObject({ port: 3311, maxSignatureAgeHours: 0 });
  });

  it("allows the fake only locally and needs CLAMD_HOST for clamd", () => {
    expect(loadConfig("worker", { ...local, SCANNER_ADAPTER: "fake" }).scanner).toEqual({
      adapter: "fake",
      maxSignatureAgeHours: 72,
    });
    expect(loadConfig("worker", local).scanner).toBeNull();
    expect(variables(() => loadConfig("worker", { ...local, SCANNER_ADAPTER: "clamd" }))).toEqual(["CLAMD_HOST"]);
    const prod = { ...STACK_FILES_ENV, APP_ENV: "prod" };
    const scannerIssues = (env: Env) =>
      variables(() => loadConfig("worker", env)).filter((name) => name.startsWith("SCANNER") || name.startsWith("CLAMD"));
    expect(scannerIssues({ ...prod, SCANNER_ADAPTER: "fake" })).toEqual(["SCANNER_ADAPTER"]);
    expect(scannerIssues({ ...prod, CLAMD_HOST: "" })).toEqual(["CLAMD_HOST"]);
    expect(scannerIssues({ ...prod, CLAMD_PORT: "70000", SCANNER_MAX_SIGNATURE_AGE_HOURS: "-1" })).toEqual([
      "CLAMD_PORT",
      "SCANNER_MAX_SIGNATURE_AGE_HOURS",
    ]);
  });
});
