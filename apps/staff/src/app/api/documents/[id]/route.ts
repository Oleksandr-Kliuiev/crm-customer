import { findDocumentForDownload } from "@crm/core/platform";
import { getLogger } from "../../../../server/config.ts";
import { getDatabase } from "../../../../server/db.ts";
import { serveDocument, withDownloadHeaders } from "../../../../server/documents.ts";
import { requireApiUser } from "../../../../server/session.ts";
import { getStorage } from "../../../../server/storage.ts";

// File downloads (S1.3 step 3; not on the S1-contracts §5 allowlist): session + policy `documents.read`, then only
// clean files with a matching SHA-256, streamed as an attachment.
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const user = await requireApiUser("documents.read");
  if (user instanceof Response) return withDownloadHeaders(user);
  const { id } = await context.params;
  const { db } = getDatabase();
  return serveDocument({ find: (documentId) => findDocumentForDownload(db, documentId), storage: getStorage(), logger: getLogger() }, id);
}
