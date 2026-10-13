import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConfigError } from "@crm/core/platform";
import { describe, expect, it } from "vitest";
import { planLocalBootstrap } from "./plan.ts";

const url = (user: string, password = "dev-pw", host = "127.0.0.1", db = "crm") =>
  `postgres://${user}:${password}@${host}:5433/${db}`;

const localEnv = {
  APP_ENV: "local",
  DATABASE_URL_ADMIN: url("postgres"),
  DATABASE_URL_STAFF: url("crm_staff"),
  DATABASE_URL_PUBLIC: url("crm_public"),
  DATABASE_URL_WORKER: url("crm_worker"),
  DATABASE_URL_MIGRATE: url("crm_migrate"),
};

function issuesOf(env: Record<string, string>): string[] {
  try {
    planLocalBootstrap(env);
  } catch (error) {
    if (error instanceof ConfigError) return error.issues.map((issue) => issue.variable);
    throw error;
  }
  return [];
}

describe("planLocalBootstrap", () => {
  it("maps each app URL to a LOGIN role and its group", () => {
    const plan = planLocalBootstrap(localEnv);
    expect(plan.database).toBe("crm");
    expect(plan.logins.map((spec) => [spec.app, spec.login, spec.group])).toEqual([
      ["staff", "crm_staff", "app_staff"],
      ["public", "crm_public", "app_public"],
      ["worker", "crm_worker", "app_worker"],
      ["migrate", "crm_migrate", "migrator"],
    ]);
    expect(plan.logins.every((spec) => spec.password === "dev-pw")).toBe(true);
  });

  it("refuses to run outside APP_ENV=local", () => {
    expect(issuesOf({ ...localEnv, APP_ENV: "test" })).toEqual(["APP_ENV"]);
  });

  it("requires loopback hosts, passwords and one database", () => {
    const issues = issuesOf({
      ...localEnv,
      DATABASE_URL_ADMIN: url("postgres", "pw", "db.example.com"),
      DATABASE_URL_STAFF: url("crm_staff", ""),
      DATABASE_URL_PUBLIC: url("crm_public", "pw", "localhost", "other"),
    });
    expect(issues).toEqual(["DATABASE_URL_ADMIN", "DATABASE_URL_STAFF"]);
    expect(issuesOf({ ...localEnv, DATABASE_URL_PUBLIC: url("crm_public", "pw", "localhost", "other") })).toEqual([
      "DATABASE_URL_PUBLIC",
    ]);
  });

  it("rejects reserved, unsafe and duplicate role names", () => {
    expect(issuesOf({ ...localEnv, DATABASE_URL_STAFF: url("postgres") })).toEqual(["DATABASE_URL_STAFF"]);
    expect(issuesOf({ ...localEnv, DATABASE_URL_STAFF: url("migrator") })).toEqual(["DATABASE_URL_STAFF"]);
    expect(issuesOf({ ...localEnv, DATABASE_URL_STAFF: url("Crm-Staff") })).toEqual(["DATABASE_URL_STAFF"]);
    expect(issuesOf({ ...localEnv, DATABASE_URL_PUBLIC: url("crm_staff") })).toEqual(["DATABASE_URL_PUBLIC"]);
  });

  it("never puts secret values into error messages", () => {
    const env = { ...localEnv, DATABASE_URL_STAFF: url("postgres", "top-secret-value") };
    expect(() => planLocalBootstrap(env)).toThrow(ConfigError);
    try {
      planLocalBootstrap(env);
    } catch (error) {
      expect(String(error)).not.toContain("top-secret-value");
    }
  });

  it("reports missing variables by name", () => {
    const missing = new Set(["DATABASE_URL_ADMIN", "DATABASE_URL_WORKER"]);
    const rest = Object.fromEntries(Object.entries(localEnv).filter(([name]) => !missing.has(name)));
    expect(issuesOf(rest)).toEqual(["DATABASE_URL_ADMIN", "DATABASE_URL_WORKER"]);
  });

  it("reads the URLs from <NAME>_FILE as well, but not both forms at once", () => {
    const dir = mkdtempSync(join(tmpdir(), "crm-bootstrap-"));
    try {
      const adminFile = join(dir, "admin");
      writeFileSync(adminFile, `${url("postgres", "file-pw")}\n`);
      const plan = planLocalBootstrap({ ...localEnv, DATABASE_URL_ADMIN: "", DATABASE_URL_ADMIN_FILE: adminFile });
      expect(plan.adminUrl).toBe(url("postgres", "file-pw"));
      expect(issuesOf({ ...localEnv, DATABASE_URL_ADMIN_FILE: adminFile })).toEqual([
        "DATABASE_URL_ADMIN, DATABASE_URL_ADMIN_FILE",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
