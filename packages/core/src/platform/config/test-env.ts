import type { Env } from "./secrets.ts";

/** Storage and scanner variables of the stack (absolute container paths), for config tests outside APP_ENV=local. */
export const STACK_FILES_ENV: Env = {
  STORAGE_INBOX_PUBLIC_DIR: "/srv/inbox-public",
  STORAGE_INBOX_STAFF_DIR: "/srv/inbox-staff",
  STORAGE_QUARANTINE_DIR: "/srv/quarantine",
  STORAGE_FILES_DIR: "/srv/files",
  CLAMD_HOST: "clamd",
};
