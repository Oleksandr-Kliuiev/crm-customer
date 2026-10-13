import { sql } from "drizzle-orm";
import type { PiiModuleRegistry } from "../pii.ts";

/**
 * PII registry of platform files: `documents.original_name` (an uploaded name often names the applicant) and the
 * file itself. The subject is the document until S2 links documents to applicants and contacts. Erasure deletes
 * the row and, in the same transaction, enqueues `files.delete` with the id and storage path, which removes every
 * copy of the file (the hook has no storage port). Enqueueing uses `graphile_worker.add_job`, so erasure runs as
 * the worker (conventions §7); any other role fails the transaction and nothing is erased.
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
    const result = await tx.execute<{ id: string; storage_path: string }>(
      sql`delete from documents where id = ${subjectId} returning id, storage_path`,
    );
    for (const row of result.rows) {
      await tx.execute(sql`
        select graphile_worker.add_job(
          'files.delete', json_build_object('documentId', ${row.id}::text, 'storagePath', ${row.storage_path}::text),
          job_key => ${`files.delete:${row.id}`})`);
    }
    return { module: "platform", erased: result.rows.length > 0, rows: { documents: result.rows.length } };
  },
};
