import { createLogger, enqueueScanAsWorker, ingestDocument, isDomainError, loadConfig } from "@crm/core/platform";
import { createDb } from "@crm/db";
import { parseIngestArgs } from "./ingest-args.ts";
import { createStorage } from "./modules.ts";

/**
 * Stack check CLI (S1.3 step 3): ingests stdin through the whole upload path — inbox, `documents` row (`pending`),
 * `files.scan` job — as the worker's role. Used by `scan-check.sh` and the stack E2E:
 *   docker compose exec -T worker node src/files-ingest.ts --zone=inbox-public --name=test.pdf - < test.pdf
 * Prints `{"documentId": ...}` on stdout; logs (ids only) go to stderr.
 */
const logger = createLogger({ level: "info", service: "worker", sink: (line) => process.stderr.write(`${line}\n`) });

async function main(): Promise<number> {
  let args;
  try {
    args = parseIngestArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    return 2;
  }
  const config = loadConfig("worker");
  const storage = createStorage(config.storage);
  if (storage === null) {
    logger.error("files.ingest.not_configured");
    return 1;
  }
  const database = createDb({ ...config.database, poolMax: 1 }, { applicationName: "crm-worker-ingest", logger });
  try {
    const document = await ingestDocument(
      { db: database.db, storage, enqueue: enqueueScanAsWorker },
      { zone: args.zone, originalName: args.name, content: process.stdin },
    );
    process.stdout.write(`${JSON.stringify({ documentId: document.id, sha256: document.sha256, size: document.size })}\n`);
    return 0;
  } catch (error) {
    logger.error("files.ingest.failed", { error, code: isDomainError(error) ? error.code : null });
    return 1;
  } finally {
    await database.close();
  }
}

process.exitCode = await main();
