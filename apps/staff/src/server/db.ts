// Fails the build if a client component imports this module (secrets and pools stay on the server).
import "server-only";
import { createDb, type DatabaseHandle } from "@crm/db";
import { getConfig, getLogger } from "./config.ts";

// Survives dev hot reloads, so edits do not leak pools (S1-contracts §6: staff pool 5).
const holder = globalThis as typeof globalThis & { __crmStaffDb?: DatabaseHandle };

/** The staff app's database handle (role app_staff via DATABASE_URL_STAFF locally). Created on first use. */
export function getDatabase(): DatabaseHandle {
  holder.__crmStaffDb ??= createDb(getConfig().database, { applicationName: "crm-staff", logger: getLogger() });
  return holder.__crmStaffDb;
}
