import { readFileSync } from "node:fs";
import { ConfigError, type ConfigIssue } from "../errors.ts";
import { APP_ENVS, type AppEnv } from "./schema.ts";

export type Env = Readonly<Record<string, string | undefined>>;

/** Reads a secret file as UTF-8; injectable for tests. */
export type SecretFileReader = (path: string) => string;

export const readUtf8: SecretFileReader = (path) => readFileSync(path, "utf8");

export interface ResolvedSecrets {
  /** `env` with every listed secret taken from its `<NAME>_FILE` when that form is used. */
  readonly env: Env;
  /** Secrets whose problem is already reported; later checks must not report them again. */
  readonly failed: ReadonlySet<string>;
}

function isSet(value: string | undefined): value is string {
  return value !== undefined && value.trim() !== "";
}

function errorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^[A-Z0-9_]+$/.test(code) ? code : "read error";
}

/**
 * Resolves secret variables (S1.3 §5, AGENTS invariant 4): `<NAME>_FILE` names a file whose content (without the
 * trailing newline) is the value. Both forms at once is an error; outside APP_ENV=local the value itself is refused.
 * Issues name variables only: never the value, the file content or the path.
 */
export function resolveSecrets(
  env: Env,
  names: readonly string[],
  appEnv: AppEnv,
  issues: ConfigIssue[],
  readFile: SecretFileReader = readUtf8,
): ResolvedSecrets {
  const resolved: Record<string, string | undefined> = { ...env };
  const failed = new Set<string>();
  for (const name of names) {
    const fileVariable = `${name}_FILE`;
    const value = env[name];
    const file = env[fileVariable];
    if (isSet(value) && isSet(file)) {
      issues.push({ variable: `${name}, ${fileVariable}`, message: "set either the value or the file, not both" });
      failed.add(name);
      continue;
    }
    if (isSet(value)) {
      if (appEnv !== "local") {
        issues.push({ variable: name, message: `must be given as ${fileVariable} outside APP_ENV=local` });
        failed.add(name);
      }
      continue;
    }
    if (!isSet(file)) continue;
    let content: string;
    try {
      content = readFile(file.trim()).replace(/(\r?\n)+$/, "");
    } catch (error) {
      issues.push({ variable: fileVariable, message: `cannot be read (${errorCode(error)})` });
      failed.add(name);
      resolved[name] = undefined;
      continue;
    }
    if (content.trim() === "") {
      issues.push({ variable: fileVariable, message: "names an empty file" });
      failed.add(name);
      resolved[name] = undefined;
      continue;
    }
    resolved[name] = content;
  }
  return { env: resolved, failed };
}

/**
 * Removes failed secrets from issues raised after `resolveSecrets` (e.g. "is required"), so each problem is
 * reported once. Pass only the later issues, not the ones `resolveSecrets` added.
 */
export function withoutFailedSecrets(issues: readonly ConfigIssue[], failed: ReadonlySet<string>): ConfigIssue[] {
  const output: ConfigIssue[] = [];
  for (const issue of issues) {
    const remaining = issue.variable.split(", ").filter((variable) => !failed.has(variable));
    if (remaining.length > 0) output.push({ ...issue, variable: remaining.join(", ") });
  }
  return output;
}

/**
 * Resolves `names` for code that reads the environment directly (the local role bootstrap) and throws ConfigError
 * listing every problem. An APP_ENV other than a known one is treated as non-local, so the value form is refused.
 */
export function requireSecrets(
  service: string,
  env: Env,
  names: readonly string[],
  readFile: SecretFileReader = readUtf8,
): Env {
  const issues: ConfigIssue[] = [];
  const declared = env["APP_ENV"];
  const appEnv: AppEnv = APP_ENVS.find((value) => value === declared) ?? "prod";
  const resolved = resolveSecrets(env, names, appEnv, issues, readFile);
  if (issues.length > 0) throw new ConfigError(service, issues);
  return resolved.env;
}
