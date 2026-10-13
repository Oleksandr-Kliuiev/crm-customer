import { CertificateError, type ClientCertificate, loadClientCertificate } from "@crm/integrations/entra";
import type { ConfigIssue } from "../errors.ts";
import {
  type AppEnv,
  ENTRA_AUTHORITY,
  GRAPH_BASE_URL,
  type GraphAdapterKind,
  PLACEHOLDER_AUTH_SECRET_PREFIX,
  staffAuthEnvSchema,
  workerEnvSchema,
} from "./schema.ts";
import type { Env, SecretFileReader } from "./secrets.ts";
import { parseInto } from "./parse.ts";

/**
 * How an app authenticates to Entra ID (D24): a certificate (`private_key_jwt`) everywhere, or — only with
 * APP_ENV=local, for the mock or a short-lived test registration — a client secret.
 */
export type EntraClientCredential =
  | { readonly kind: "certificate"; readonly certificate: ClientCertificate }
  | { readonly kind: "secret"; readonly clientSecret: string };

export interface StaffAuthConfig {
  readonly secret: string;
  readonly url: string;
  readonly tenantId: string;
  readonly clientId: string;
  readonly credential: EntraClientCredential;
  /** Without the tenant segment: Entra ID, or the local mock OIDC provider (APP_ENV=local only). */
  readonly authority: string;
}

export type WorkerGraphConfig =
  | { readonly adapter: "fake" }
  | {
      readonly adapter: "entra";
      readonly tenantId: string;
      /** `crm-staff`: whose app role assignments `roles.sync` reads. */
      readonly staffClientId: string;
      /** `crm-worker`: the app-only registration the worker signs in as. */
      readonly workerClientId: string;
      readonly certificate: ClientCertificate;
      readonly authority: string;
      readonly graphBaseUrl: string;
    };

export const CLIENT_SECRET_VARIABLE = "ENTRA_CLIENT_SECRET";

function isSet(value: string | undefined): boolean {
  return value !== undefined && value.trim() !== "";
}

function certificateIssue(code: CertificateError["code"], certVariable: string, keyVariable: string): ConfigIssue {
  if (code === "invalid_certificate") return { variable: certVariable, message: "is not a PEM X.509 certificate" };
  if (code === "key_mismatch") {
    return { variable: `${certVariable}, ${keyVariable}`, message: "the key does not belong to the certificate" };
  }
  const messages: Record<string, string> = {
    invalid_key: "is not a PEM private key",
    key_not_pkcs8: "must be a PKCS#8 key (openssl genpkey)",
    key_not_rsa: "must be an RSA key",
    key_too_small: "must be an RSA key of at least 3072 bits",
  };
  return { variable: keyVariable, message: messages[code] ?? "is invalid" };
}

/**
 * Reads a certificate and key pair given only as files (there is no value form). Returns null when neither file is
 * set, undefined after reporting an issue. Messages never contain paths or file contents.
 */
export function readCertificate(
  env: Env,
  certVariable: string,
  keyVariable: string,
  issues: ConfigIssue[],
  readFile: SecretFileReader,
): ClientCertificate | null | undefined {
  const certFile = env[certVariable];
  const keyFile = env[keyVariable];
  if (!isSet(certFile) && !isSet(keyFile)) return null;
  if (!isSet(certFile) || !isSet(keyFile)) {
    issues.push({ variable: isSet(certFile) ? keyVariable : certVariable, message: `is required with ${isSet(certFile) ? certVariable : keyVariable}` });
    return undefined;
  }
  const contents: string[] = [];
  for (const [variable, file] of [
    [certVariable, certFile],
    [keyVariable, keyFile],
  ] as const) {
    try {
      contents.push(readFile((file ?? "").trim()));
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      issues.push({ variable, message: `cannot be read (${typeof code === "string" && /^[A-Z0-9_]+$/.test(code) ? code : "read error"})` });
    }
  }
  const [certificatePem, privateKeyPem] = contents;
  if (certificatePem === undefined || privateKeyPem === undefined) return undefined;
  try {
    return loadClientCertificate({ certificatePem, privateKeyPem });
  } catch (error) {
    if (!(error instanceof CertificateError)) throw error;
    issues.push(certificateIssue(error.code, certVariable, keyVariable));
    return undefined;
  }
}

function authorityFor(appEnv: AppEnv, value: string | undefined, issues: ConfigIssue[]): string | undefined {
  const authority = value ?? ENTRA_AUTHORITY;
  // Invariant 8: a test sign-in provider exists only locally; test and prod always use Entra ID.
  if (appEnv !== "local" && authority !== ENTRA_AUTHORITY) {
    issues.push({ variable: "ENTRA_AUTHORITY", message: `must be unset or ${ENTRA_AUTHORITY} outside APP_ENV=local` });
    return undefined;
  }
  return authority;
}

/**
 * Staff sign-in (S1.3 §5): Better Auth secret and URL, tenant, `crm-staff` client id and exactly one credential —
 * the certificate (`ENTRA_CLIENT_CERT_FILE` + `ENTRA_CLIENT_KEY_FILE`) or, with APP_ENV=local only, the client secret.
 * `rawEnv` is the environment before secret resolution (to see `ENTRA_CLIENT_SECRET_FILE` outside local).
 */
export function resolveStaffAuth(
  appEnv: AppEnv,
  env: Env,
  rawEnv: Env,
  issues: ConfigIssue[],
  readFile: SecretFileReader,
): StaffAuthConfig | null | undefined {
  const parsed = parseInto(staffAuthEnvSchema, env, issues);
  const certificate = readCertificate(env, "ENTRA_CLIENT_CERT_FILE", "ENTRA_CLIENT_KEY_FILE", issues, readFile);
  if (parsed === undefined || certificate === undefined) return undefined;
  const secretGiven = isSet(rawEnv[CLIENT_SECRET_VARIABLE]) || isSet(rawEnv[`${CLIENT_SECRET_VARIABLE}_FILE`]);
  if (appEnv !== "local" && secretGiven) {
    issues.push({
      variable: CLIENT_SECRET_VARIABLE,
      message: "is only allowed with APP_ENV=local; use ENTRA_CLIENT_CERT_FILE and ENTRA_CLIENT_KEY_FILE",
    });
    return undefined;
  }
  if (certificate !== null && parsed.ENTRA_CLIENT_SECRET !== undefined) {
    issues.push({ variable: `${CLIENT_SECRET_VARIABLE}, ENTRA_CLIENT_CERT_FILE`, message: "set either the secret or the certificate, not both" });
    return undefined;
  }
  const values = {
    BETTER_AUTH_SECRET: parsed.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: parsed.BETTER_AUTH_URL,
    ENTRA_TENANT_ID: parsed.ENTRA_TENANT_ID,
    ENTRA_CLIENT_ID: parsed.ENTRA_CLIENT_ID,
  };
  const missing = Object.entries(values)
    .filter(([, value]) => value === undefined)
    .map(([name]) => name);
  const credentialMissing = certificate === null && parsed.ENTRA_CLIENT_SECRET === undefined;
  if (credentialMissing) {
    missing.push(appEnv === "local" ? "ENTRA_CLIENT_CERT_FILE (or ENTRA_CLIENT_SECRET)" : "ENTRA_CLIENT_CERT_FILE, ENTRA_CLIENT_KEY_FILE");
  }
  if (appEnv === "local" && missing.length === Object.keys(values).length + 1) return null;
  if (missing.length > 0) {
    const scope = appEnv === "local" ? "is required once any auth variable is set" : "is required";
    issues.push({ variable: missing.join(", "), message: scope });
    return undefined;
  }
  if (appEnv !== "local" && values.BETTER_AUTH_URL?.startsWith("https://") !== true) {
    issues.push({ variable: "BETTER_AUTH_URL", message: "must use https outside APP_ENV=local" });
    return undefined;
  }
  const authority = authorityFor(appEnv, parsed.ENTRA_AUTHORITY, issues);
  if (authority === undefined) return undefined;
  if (appEnv !== "local" && (values.BETTER_AUTH_SECRET ?? "").startsWith(PLACEHOLDER_AUTH_SECRET_PREFIX)) {
    issues.push({ variable: "BETTER_AUTH_SECRET", message: "must not be a .env.example placeholder" });
    return undefined;
  }
  return {
    authority,
    secret: values.BETTER_AUTH_SECRET ?? "",
    url: values.BETTER_AUTH_URL ?? "",
    tenantId: values.ENTRA_TENANT_ID ?? "",
    clientId: values.ENTRA_CLIENT_ID ?? "",
    credential:
      certificate === null
        ? { kind: "secret", clientSecret: parsed.ENTRA_CLIENT_SECRET ?? "" }
        : { kind: "certificate", certificate },
  };
}

/**
 * Worker Graph access (S1.3 §5). `fake` only locally. `entra` needs the tenant, both client ids and the `crm-worker`
 * certificate; locally, when none of the worker-only variables (both client ids, certificate and key) is set, the
 * result is null (roles.sync then fails with a clear error) — the shared ENTRA_TENANT_ID alone does not count.
 */
export function resolveWorkerGraph(
  appEnv: AppEnv,
  env: Env,
  issues: ConfigIssue[],
  readFile: SecretFileReader,
): WorkerGraphConfig | null | undefined {
  const parsed = parseInto(workerEnvSchema, env, issues);
  const certificate = readCertificate(env, "ENTRA_WORKER_CERT_FILE", "ENTRA_WORKER_KEY_FILE", issues, readFile);
  if (parsed === undefined || certificate === undefined) return undefined;
  const adapter: GraphAdapterKind = parsed.GRAPH_ADAPTER;
  if (adapter === "fake") {
    if (appEnv === "local") return { adapter };
    issues.push({ variable: "GRAPH_ADAPTER", message: "fake is only allowed with APP_ENV=local" });
    return undefined;
  }
  const values = {
    ENTRA_TENANT_ID: parsed.ENTRA_TENANT_ID,
    ENTRA_STAFF_CLIENT_ID: parsed.ENTRA_STAFF_CLIENT_ID,
    ENTRA_WORKER_CLIENT_ID: parsed.ENTRA_WORKER_CLIENT_ID,
  };
  const missing = Object.entries(values)
    .filter(([, value]) => value === undefined)
    .map(([name]) => name);
  if (certificate === null) missing.push("ENTRA_WORKER_CERT_FILE, ENTRA_WORKER_KEY_FILE");
  // ENTRA_TENANT_ID is shared with staff sign-in in the root .env, so only worker-only variables decide
  // whether Graph is configured locally at all.
  const workerOnlyUnset =
    values.ENTRA_STAFF_CLIENT_ID === undefined && values.ENTRA_WORKER_CLIENT_ID === undefined && certificate === null;
  if (appEnv === "local" && workerOnlyUnset) return null;
  if (missing.length > 0) {
    issues.push({ variable: missing.join(", "), message: "is required for GRAPH_ADAPTER=entra" });
    return undefined;
  }
  const authority = authorityFor(appEnv, parsed.ENTRA_AUTHORITY, issues);
  const graphBaseUrl = parsed.GRAPH_BASE_URL ?? GRAPH_BASE_URL;
  if (appEnv !== "local" && graphBaseUrl !== GRAPH_BASE_URL) {
    issues.push({ variable: "GRAPH_BASE_URL", message: `must be unset or ${GRAPH_BASE_URL} outside APP_ENV=local` });
    return undefined;
  }
  if (authority === undefined || certificate === null) return undefined;
  return {
    adapter,
    tenantId: values.ENTRA_TENANT_ID ?? "",
    staffClientId: values.ENTRA_STAFF_CLIENT_ID ?? "",
    workerClientId: values.ENTRA_WORKER_CLIENT_ID ?? "",
    certificate,
    authority,
    graphBaseUrl,
  };
}
