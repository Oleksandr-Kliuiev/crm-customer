import path from "node:path";
import { z } from "zod";
import type { ConfigIssue } from "../errors.ts";
import { parseInto } from "./parse.ts";
import { type AppEnv, optionalText } from "./schema.ts";
import type { Env } from "./secrets.ts";

/**
 * Storage volumes and the scanner (S1.3 §5, D20, D21). Every app sees only its own zones: public its inbox, staff
 * its inbox and `files` (read-only), the worker all inboxes, `quarantine` and `files`. A zone has one variable name
 * in every app (`STORAGE_INBOX_PUBLIC_DIR`, ... instead of a per-app `STORAGE_INBOX_DIR`), so one local `.env`
 * serves all apps; in the stack each container gets only its own. Outside APP_ENV=local all of
 * an app's directories are required and must be absolute; locally they are all-or-none (none: uploads are off) and
 * may be relative to the process directory.
 */
export interface StaffStorageConfig {
  /** `inbox-staff`. */
  readonly inboxDir: string;
  /** `files` (mounted read-only in the stack). */
  readonly filesDir: string;
}

export interface PublicStorageConfig {
  /** `inbox-public`. */
  readonly inboxDir: string;
}

export interface WorkerStorageConfig {
  readonly inboxPublicDir: string;
  readonly inboxStaffDir: string;
  readonly quarantineDir: string;
  readonly filesDir: string;
}

export interface StorageConfigByApp {
  staff: StaffStorageConfig;
  public: PublicStorageConfig;
  worker: WorkerStorageConfig;
}

export const SCANNER_ADAPTERS = ["clamd", "fake"] as const;
export type ScannerAdapterKind = (typeof SCANNER_ADAPTERS)[number];

/** Signatures older than this stop scans (files stay `pending`, `checks.sh` alerts): D21. */
export const DEFAULT_MAX_SIGNATURE_AGE_HOURS = 72;
export const DEFAULT_CLAMD_PORT = 3310;

export type ScannerConfig =
  | { readonly adapter: "fake"; readonly maxSignatureAgeHours: number }
  | { readonly adapter: "clamd"; readonly host: string; readonly port: number; readonly maxSignatureAgeHours: number };

/** Variable → config field per app; order is the order of issues. */
const STORAGE_VARIABLES = {
  staff: { STORAGE_INBOX_STAFF_DIR: "inboxDir", STORAGE_FILES_DIR: "filesDir" },
  public: { STORAGE_INBOX_PUBLIC_DIR: "inboxDir" },
  worker: {
    STORAGE_INBOX_PUBLIC_DIR: "inboxPublicDir",
    STORAGE_INBOX_STAFF_DIR: "inboxStaffDir",
    STORAGE_QUARANTINE_DIR: "quarantineDir",
    STORAGE_FILES_DIR: "filesDir",
  },
} as const satisfies Record<keyof StorageConfigByApp, Record<string, string>>;

function isSet(value: string | undefined): value is string {
  return value !== undefined && value.trim() !== "";
}

export function resolveStorage<A extends keyof StorageConfigByApp>(
  app: A,
  appEnv: AppEnv,
  env: Env,
  issues: ConfigIssue[],
): StorageConfigByApp[A] | null {
  const variables: Readonly<Record<string, string>> = STORAGE_VARIABLES[app];
  const names = Object.keys(variables);
  const given = names.filter((name) => isSet(env[name]));
  if (appEnv === "local" && given.length === 0) return null;
  const before = issues.length;
  const config: Record<string, string> = {};
  for (const name of names) {
    const raw = env[name]?.trim() ?? "";
    if (raw === "") {
      issues.push({
        variable: name,
        message: appEnv === "local" ? `is required together with ${given.join(", ")}` : "is required",
      });
      continue;
    }
    if (appEnv !== "local" && !path.isAbsolute(raw)) {
      issues.push({ variable: name, message: "must be an absolute path" });
      continue;
    }
    // Kept as given: locally a relative path resolves against the process directory in every fs call. Resolving it
    // here (path.resolve) would make Next.js output tracing copy the whole app directory into the standalone build.
    config[variables[name] ?? name] = raw;
  }
  const directories = Object.values(config);
  if (issues.length === before && new Set(directories).size !== directories.length) {
    issues.push({ variable: names.join(", "), message: "must be different directories (one volume per zone)" });
  }
  return issues.length === before ? (Object.freeze(config) as unknown as StorageConfigByApp[A]) : null;
}

/** A decimal integer within bounds (env values are strings). */
function wholeNumber(message: string, min: number, max: number) {
  return z
    .string()
    .regex(/^\d+$/, message)
    .transform(Number)
    .pipe(z.number().min(min, message).max(max, message));
}

const scannerEnvSchema = z.object({
  SCANNER_ADAPTER: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.enum(SCANNER_ADAPTERS, { error: `must be one of: ${SCANNER_ADAPTERS.join(", ")}` }).optional(),
  ),
  CLAMD_HOST: optionalText,
  CLAMD_PORT: optionalText.pipe(wholeNumber("must be a port number", 1, 65_535).optional()),
  SCANNER_MAX_SIGNATURE_AGE_HOURS: optionalText.pipe(
    wholeNumber("must be a whole number of hours", 0, 24 * 365).optional(),
  ),
});

/**
 * Worker only. `clamd` (default) needs CLAMD_HOST; `fake` (in-process, fresh signatures) only with APP_ENV=local.
 * Locally, with neither SCANNER_ADAPTER nor CLAMD_HOST set, there is no scanner (`files.scan` leaves files pending).
 */
export function resolveScanner(appEnv: AppEnv, env: Env, issues: ConfigIssue[]): ScannerConfig | null {
  const parsed = parseInto(scannerEnvSchema, env, issues);
  if (parsed === undefined) return null;
  const maxSignatureAgeHours = parsed.SCANNER_MAX_SIGNATURE_AGE_HOURS ?? DEFAULT_MAX_SIGNATURE_AGE_HOURS;
  if (parsed.SCANNER_ADAPTER === "fake") {
    if (appEnv !== "local") {
      issues.push({ variable: "SCANNER_ADAPTER", message: "fake is allowed only with APP_ENV=local" });
      return null;
    }
    return { adapter: "fake", maxSignatureAgeHours };
  }
  if (parsed.CLAMD_HOST === undefined) {
    if (appEnv === "local" && parsed.SCANNER_ADAPTER === undefined) return null;
    issues.push({ variable: "CLAMD_HOST", message: "is required for SCANNER_ADAPTER=clamd" });
    return null;
  }
  return {
    adapter: "clamd",
    host: parsed.CLAMD_HOST,
    port: parsed.CLAMD_PORT ?? DEFAULT_CLAMD_PORT,
    maxSignatureAgeHours,
  };
}

