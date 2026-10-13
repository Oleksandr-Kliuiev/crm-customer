// Fails the build if a client component imports this module (secrets and pools stay on the server).
import "server-only";
import { createDb, type DatabaseHandle } from "@crm/db";
import { getConfig, getLogger } from "./config.ts";

// Survives dev hot reloads, so edits do not leak pools (S1-contracts §6: public pool 3).
const holder = globalThis as typeof globalThis & { __crmPublicDb?: DatabaseHandle };

/** The public app's database handle (role app_public via DATABASE_URL_PUBLIC locally). Created on first use. */
export function getDatabase(): DatabaseHandle {
  holder.__crmPublicDb ??= createDb(getConfig().database, { applicationName: "crm-public", logger: getLogger() });
  return holder.__crmPublicDb;
}
