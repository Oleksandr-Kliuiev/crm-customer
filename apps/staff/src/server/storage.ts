// Fails the build if a client component imports this module (volume paths stay on the server).
import "server-only";
import { LocalVolumeStorage, type StoragePort } from "@crm/integrations/storage";
import { getConfig } from "./config.ts";

let storage: StoragePort | null | undefined;

/**
 * Staff's zones (D20, S1-contracts §5): `files` read-only (downloads) and `inbox-staff` (uploads, S2). Null locally
 * without STORAGE_* — downloads then answer 404.
 */
export function getStorage(): StoragePort | null {
  if (storage !== undefined) return storage;
  const config = getConfig().storage;
  storage =
    config === null
      ? null
      : new LocalVolumeStorage({
          roots: { files: config.filesDir, "inbox-staff": config.inboxDir },
          readOnly: ["files"],
        });
  return storage;
}
