import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  createLogger,
  enqueueScanAsWorker,
  type IngestedDocument,
  ingestDocument,
  loadConfig,
  type WorkerConfig,
} from "@crm/core/platform";
import { createDb, type DatabaseHandle } from "@crm/db";
import { startTestDatabase, type TestDatabase, withClient } from "@crm/db/testing";
import { type ClamdStub, startClamdStub } from "@crm/integrations/scanner/testing";
import type { InboxZone, StoragePort } from "@crm/integrations/storage";
import type { JobHelpers, TaskList } from "graphile-worker";
import { createPorts, moduleJobs } from "../../../src/modules.ts";
import { buildTaskList } from "../../../src/tasks.ts";

/** Worker with real volumes (temporary directories), the clamd TCP stub and a migrated PostgreSQL (S1.3 step 3). */
export interface FilesHarness {
  readonly db: TestDatabase;
  readonly worker: DatabaseHandle;
  readonly clamd: ClamdStub;
  readonly storage: StoragePort;
  readonly config: WorkerConfig;
  readonly dirs: { readonly root: string; readonly quarantine: string; readonly files: string; readonly inboxPublic: string };
  run(task: string, payload?: unknown): Promise<void>;
  ingest(name: string, content: Buffer | string, zone?: InboxZone): Promise<IngestedDocument>;
  document(id: string): Promise<DocumentState>;
  /** Makes a pending document due now (skips backoff and leases). */
  makeDue(id: string): Promise<void>;
  stop(): Promise<void>;
}

export interface DocumentState {
  readonly status: string;
  readonly storage_path: string;
  readonly sha256: string;
  readonly scanned_sha256: string | null;
  readonly scanned_at: Date | null;
  readonly failure_reason: string | null;
  readonly scan_signature: string | null;
  readonly content_type: string | null;
  readonly scan_attempts: number;
  readonly next_scan_at: Date;
}

const helpers = { job: { id: "1", attempts: 1, max_attempts: 3 } } as unknown as JobHelpers;

export async function startFilesHarness(options: { readonly streamMaxLength?: number } = {}): Promise<FilesHarness> {
  const root = mkdtempSync(path.join(tmpdir(), "crm-files-"));
  const dirs = {
    root,
    inboxPublic: path.join(root, "inbox-public"),
    inboxStaff: path.join(root, "inbox-staff"),
    quarantine: path.join(root, "quarantine"),
    files: path.join(root, "files"),
  };
  const [db, clamd] = await Promise.all([
    startTestDatabase(),
    startClamdStub(options.streamMaxLength === undefined ? {} : { streamMaxLength: options.streamMaxLength }),
  ]);
  const config = loadConfig("worker", {
    ...db.env,
    STORAGE_INBOX_PUBLIC_DIR: dirs.inboxPublic,
    STORAGE_INBOX_STAFF_DIR: dirs.inboxStaff,
    STORAGE_QUARANTINE_DIR: dirs.quarantine,
    STORAGE_FILES_DIR: dirs.files,
    SCANNER_ADAPTER: "clamd",
    CLAMD_HOST: clamd.host,
    CLAMD_PORT: String(clamd.port),
  });
  const logger = createLogger({ level: "silent", service: "worker" });
  const worker = createDb({ url: db.urls.worker, poolMax: 2 }, { applicationName: "crm-int-files", logger });
  const ports = createPorts(config);
  if (ports.storage === null) throw new Error("storage not configured");
  const storage = ports.storage;
  const tasks: TaskList = buildTaskList(moduleJobs(config), { logger, db: worker.db, ports });

  return {
    db,
    worker,
    clamd,
    storage,
    config,
    dirs,
    async run(task, payload = {}) {
      const handler = tasks[task];
      if (handler === undefined) throw new Error(`${task} is not registered`);
      await handler(payload, helpers);
    },
    ingest(name, content, zone = "inbox-public") {
      const bytes = typeof content === "string" ? Buffer.from(content) : content;
      return ingestDocument(
        { db: worker.db, storage, enqueue: enqueueScanAsWorker },
        { zone, originalName: name, content: [bytes] },
      );
    },
    document(id) {
      return withClient(db.urls.admin, async (client) => {
        const result = await client.query<DocumentState>("select * from documents where id = $1", [id]);
        const [row] = result.rows;
        if (row === undefined) throw new Error("document missing");
        return row;
      });
    },
    async makeDue(id) {
      await withClient(db.urls.admin, (client) =>
        client.query("update documents set next_scan_at = now() - interval '1 minute' where id = $1", [id]),
      );
    },
    async stop() {
      await worker.close();
      await clamd.stop();
      await db.stop();
      rmSync(root, { recursive: true, force: true });
    },
  };
}
