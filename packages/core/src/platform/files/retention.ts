import type { StoragePort } from "@crm/integrations/storage";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { deleteDocument, listRejectedDocumentIds } from "./documents.ts";

/**
 * Retention category `files.quarantine`: `infected` and `failed` documents (file and row) untouched since `cutoff`.
 * Returns the number of deleted documents.
 */
export async function purgeRejectedDocuments(db: NodePgDatabase, storage: StoragePort, cutoff: Date): Promise<number> {
  let deleted = 0;
  for (const id of await listRejectedDocumentIds(db, cutoff)) {
    if (await deleteDocument(db, storage, id)) deleted += 1;
  }
  return deleted;
}

/** Retention category `files.exports`: files in `files/exports/` last modified before `cutoff`. */
export async function purgeExports(storage: StoragePort, cutoff: Date): Promise<number> {
  let deleted = 0;
  for (const ref of await storage.listOlderThan({ zone: "files", area: "exports" }, cutoff)) {
    if (await storage.remove(ref)) deleted += 1;
  }
  return deleted;
}
