import { sql } from "drizzle-orm";
import type { PiiModuleRegistry } from "../pii.ts";

/**
 * PII registry of platform files: `documents.original_name` (an uploaded name often names the applicant). The
 * subject is the document itself until S2 links documents to applicants and contacts; erasure deletes the row.
 * The file is removed by `deleteDocument` (it needs the storage port), which privacy calls for retention.
 */
export const documentsPii: PiiModuleRegistry = {
  module: "platform",
  subjectType: "document",
  tables: { documents: { original_name: "delete" } },
  async exportSubject(db, subjectId) {
    const result = await db.execute(sql`
      select id, original_name, content_type, size_bytes, status, created_at from documents where id = ${subjectId}`);
    return result.rows.length === 0 ? {} : { documents: result.rows };
  },
  async eraseSubject(tx, subjectId) {
    const result = await tx.execute<{ id: string }>(sql`delete from documents where id = ${subjectId} returning id`);
    return { module: "platform", erased: result.rows.length > 0, rows: { documents: result.rows.length } };
  },
};
