import { type ApplicationCredentials, GraphError, type GraphDirectoryPort } from "@crm/integrations/graph";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { writeOpsStatus } from "../platform/index.ts";

/** An Entra app registration whose credentials are watched (D24: `crm-staff` and `crm-worker`). */
export interface EntraRegistration {
  readonly name: "crm-staff" | "crm-worker";
  readonly appId: string;
}

/** Ordered from good to bad; the row's overall status is the worst one. */
export const CREDENTIAL_STATUSES = ["ok", "lt_30_days", "lt_14_days", "lt_7_days", "expired", "error"] as const;
export type CredentialStatus = (typeof CREDENTIAL_STATUSES)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Warning thresholds of docs/ops/entra-app-registration.md §6 (30, 14 and 7 days). */
export function credentialStatus(endDateTime: Date, now: Date): CredentialStatus {
  const left = endDateTime.getTime() - now.getTime();
  if (left <= 0) return "expired";
  if (left < 7 * DAY_MS) return "lt_7_days";
  if (left < 14 * DAY_MS) return "lt_14_days";
  if (left < 30 * DAY_MS) return "lt_30_days";
  return "ok";
}

function worst(statuses: readonly CredentialStatus[]): CredentialStatus {
  return statuses.reduce<CredentialStatus>(
    (current, next) => (CREDENTIAL_STATUSES.indexOf(next) > CREDENTIAL_STATUSES.indexOf(current) ? next : current),
    "ok",
  );
}

export interface RegistrationReport {
  readonly name: EntraRegistration["name"];
  readonly appId: string;
  readonly status: CredentialStatus;
  /** The credential that expires first decides: during a rotation the old certificate keeps warning until removed. */
  readonly earliestEndDateTime: string | null;
  readonly daysLeft: number | null;
  readonly certificates: number;
  readonly secrets: number;
  /** GraphError code, `no_credentials` or null. */
  readonly error: string | null;
}

export interface CredentialsReport {
  readonly status: CredentialStatus;
  readonly checkedAt: string;
  readonly registrations: readonly RegistrationReport[];
  /** Set when there was nothing to check (no Graph adapter or no registrations configured). */
  readonly error: string | null;
}

function report(registration: EntraRegistration, result: ApplicationCredentials, now: Date): RegistrationReport {
  const base = {
    ...registration,
    certificates: result.credentials.filter((item) => item.kind === "certificate").length,
    secrets: result.credentials.filter((item) => item.kind === "secret").length,
  };
  const earliest = result.credentials.reduce<Date | null>(
    (current, item) => (current === null || item.endDateTime < current ? item.endDateTime : current),
    null,
  );
  if (earliest === null) {
    return { ...base, status: "error", earliestEndDateTime: null, daysLeft: null, error: "no_credentials" };
  }
  return {
    ...base,
    status: credentialStatus(earliest, now),
    earliestEndDateTime: earliest.toISOString(),
    daysLeft: Math.floor((earliest.getTime() - now.getTime()) / DAY_MS),
    error: null,
  };
}

/**
 * `entra.credentials.check` (S1.3 step 2): reads `keyCredentials`/`passwordCredentials` of both registrations through
 * Graph and writes the `entra_credentials` row of `ops_status` (read by the stack checks). Graph failures are recorded
 * per registration; the first one is rethrown after the row is written, so the job is retried.
 */
export async function checkEntraCredentials(
  db: NodePgDatabase,
  graph: GraphDirectoryPort | null,
  registrations: readonly EntraRegistration[],
  now = new Date(),
): Promise<CredentialsReport> {
  const checkedAt = now.toISOString();
  if (graph === null || registrations.length === 0) {
    const error = graph === null ? "graph_not_configured" : "no_registrations";
    const empty: CredentialsReport = { status: "error", checkedAt, registrations: [], error };
    await writeOpsStatus(db, "entra_credentials", { ...empty }, now);
    return empty;
  }
  const reports: RegistrationReport[] = [];
  let failure: GraphError | null = null;
  for (const registration of registrations) {
    try {
      reports.push(report(registration, await graph.getApplicationCredentials(registration.appId), now));
    } catch (error) {
      if (!(error instanceof GraphError)) throw error;
      failure ??= error;
      reports.push({
        ...registration,
        status: "error",
        earliestEndDateTime: null,
        daysLeft: null,
        certificates: 0,
        secrets: 0,
        error: error.code,
      });
    }
  }
  const result: CredentialsReport = {
    status: worst(reports.map((item) => item.status)),
    checkedAt,
    registrations: reports,
    error: null,
  };
  await writeOpsStatus(db, "entra_credentials", { ...result }, now);
  if (failure !== null) throw failure;
  return result;
}
