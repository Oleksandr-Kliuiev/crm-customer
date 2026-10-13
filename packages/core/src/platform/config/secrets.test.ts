import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ConfigError, type ConfigIssue } from "../errors.ts";
import { requireSecrets, resolveSecrets, withoutFailedSecrets } from "./secrets.ts";

const dir = mkdtempSync(join(tmpdir(), "crm-secrets-"));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

const SECRET_VALUE = "s3cr3t-value-that-must-not-leak";

function file(name: string, content: string): string {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
}

function resolve(env: Record<string, string>, appEnv: "local" | "test" | "prod" = "prod") {
  const issues: ConfigIssue[] = [];
  const result = resolveSecrets(env, ["TOKEN"], appEnv, issues);
  return { ...result, issues };
}

describe("resolveSecrets", () => {
  it("reads <NAME>_FILE and drops only the trailing newline", () => {
    const { env, issues } = resolve({ TOKEN_FILE: file("token", `  ${SECRET_VALUE} \n\n`) });
    expect(issues).toEqual([]);
    expect(env["TOKEN"]).toBe(`  ${SECRET_VALUE} `);
  });

  it("accepts the value itself only with APP_ENV=local", () => {
    expect(resolve({ TOKEN: SECRET_VALUE }, "local").env["TOKEN"]).toBe(SECRET_VALUE);
    for (const appEnv of ["test", "prod"] as const) {
      const { issues, failed } = resolve({ TOKEN: SECRET_VALUE }, appEnv);
      expect(issues).toEqual([{ variable: "TOKEN", message: "must be given as TOKEN_FILE outside APP_ENV=local" }]);
      expect(failed.has("TOKEN")).toBe(true);
    }
  });

  it("refuses both forms at once, also locally", () => {
    const { issues } = resolve({ TOKEN: SECRET_VALUE, TOKEN_FILE: file("both", SECRET_VALUE) }, "local");
    expect(issues.map((issue) => issue.variable)).toEqual(["TOKEN, TOKEN_FILE"]);
    expect(JSON.stringify(issues)).not.toContain(SECRET_VALUE);
  });

  it("reports an unreadable file by variable and error code only (no path, no content)", () => {
    const missing = join(dir, "secret-path-marker", "missing");
    const { env, issues, failed } = resolve({ TOKEN_FILE: missing });
    expect(issues).toEqual([{ variable: "TOKEN_FILE", message: "cannot be read (ENOENT)" }]);
    expect(JSON.stringify(issues)).not.toContain("secret-path-marker");
    expect(env["TOKEN"]).toBeUndefined();
    expect(failed.has("TOKEN")).toBe(true);
  });

  it("does not leak the content of a file that is not a valid secret", () => {
    const { issues } = resolve({ TOKEN_FILE: dir });
    expect(issues).toEqual([{ variable: "TOKEN_FILE", message: "cannot be read (EISDIR)" }]);
    expect(resolve({ TOKEN_FILE: file("empty", "\n") }).issues).toEqual([
      { variable: "TOKEN_FILE", message: "names an empty file" },
    ]);
  });

  it("treats empty values as unset", () => {
    const { env, issues } = resolve({ TOKEN: " ", TOKEN_FILE: "" });
    expect(issues).toEqual([]);
    expect(env["TOKEN"]).toBe(" ");
  });

  it("keeps a reported secret out of later issues", () => {
    const later = [
      { variable: "TOKEN, OTHER", message: "is required" },
      { variable: "TOKEN", message: "is required" },
    ];
    expect(withoutFailedSecrets(later, new Set(["TOKEN"]))).toEqual([{ variable: "OTHER", message: "is required" }]);
  });
});

describe("requireSecrets", () => {
  it("returns the resolved environment", () => {
    const env = requireSecrets("migrate", { APP_ENV: "local", TOKEN_FILE: file("ok", "abc\n") }, ["TOKEN"]);
    expect(env["TOKEN"]).toBe("abc");
  });

  it("throws ConfigError and treats an unknown APP_ENV as non-local", () => {
    const run = () => requireSecrets("migrate", { APP_ENV: "staging", TOKEN: SECRET_VALUE }, ["TOKEN"]);
    expect(run).toThrow(ConfigError);
    expect(run).not.toThrow(SECRET_VALUE);
  });
});
