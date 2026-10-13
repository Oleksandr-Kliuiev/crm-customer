import { readdirSync, utimesSync } from "node:fs";
import path from "node:path";
import { deleteDocument, documentsPii, readOpsStatus } from "@crm/core/platform";
import { exportSubject } from "@crm/core/privacy";
import { withClient } from "@crm/db/testing";
import { EICAR } from "@crm/integrations/scanner";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FilesHarness, startFilesHarness } from "./support/files.ts";

// S1.3 step 3: grants of documents (S1-contracts §2), retention of rejected uploads and exports, the deletion hook,
// the PII registry and the worker heartbeat.

const PDF = (body: string) => Buffer.from(`%PDF-1.7\n${body}\n`);

let h: FilesHarness;

beforeAll(async () => {
  h = await startFilesHarness();
});

afterAll(async () => {
  await h.stop();
});

const files = (dir: string) => readdirSync(dir).filter((name) => !name.startsWith("."));

describe("documents grants", () => {
  it("let staff read but not write documents, and give public nothing", async () => {
    const doc = await h.ingest("read-only.pdf", PDF("grants"));
    const rows = await withClient(h.db.urls.staff, (client) =>
      client.query<{ id: string }>("select id from documents where id = $1", [doc.id]),
    );
    expect(rows.rows).toEqual([{ id: doc.id }]);
    await expect(
      withClient(h.db.urls.staff, (client) => client.query("update documents set status = 'failed' where id = $1", [doc.id])),
    ).rejects.toThrow(/permission denied/);
    await expect(withClient(h.db.urls.staff, (client) => client.query("delete from documents"))).rejects.toThrow(
      /permission denied/,
    );
    // app_public has no USAGE on schema public at all, so the table is not even visible.
    await expect(withClient(h.db.urls.public, (client) => client.query("select 1 from documents"))).rejects.toThrow(
      /permission denied|does not exist/,
    );
  });
});

describe("retention of files", () => {
  it("deletes infected and failed uploads after files.quarantine and expired exports after 7 days", async () => {
    const infected = await h.ingest("virus.pdf", PDF(EICAR));
    await h.run("files.scan", { documentId: infected.id });
    const clean = await h.ingest("keep.pdf", PDF("keep"));
    await h.run("files.scan", { documentId: clean.id });
    const fresh = await h.ingest("fresh.pdf", PDF(EICAR));
    await h.run("files.scan", { documentId: fresh.id });
    await withClient(h.db.urls.admin, (client) =>
      client.query("update documents set updated_at = now() - interval '31 days' where id = any($1)", [
        [infected.id, clean.id],
      ]),
    );
    const oldExport = { zone: "files", area: "exports", key: "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b" } as const;
    const newExport = { ...oldExport, key: "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c" };
    await h.storage.write(oldExport, [Buffer.from("export")]);
    await h.storage.write(newExport, [Buffer.from("export")]);
    const past = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    utimesSync(path.join(h.dirs.files, "exports", oldExport.key), past, past);

    await h.run("privacy.retention");

    const remaining = await withClient(h.db.urls.admin, (client) =>
      client.query<{ id: string }>("select id from documents where id = any($1) order by id", [
        [infected.id, clean.id, fresh.id],
      ]),
    );
    expect(remaining.rows.map((row) => row.id)).toEqual([clean.id, fresh.id].sort());
    expect(files(h.dirs.quarantine)).not.toContain(infected.id);
    expect(files(h.dirs.quarantine)).toContain(fresh.id);
    expect(files(path.join(h.dirs.files, "exports"))).toEqual([newExport.key]);
  });

  it("deletes a document's file and row through the deletion hook", async () => {
    const doc = await h.ingest("erase.pdf", PDF("erase"));
    await h.run("files.scan", { documentId: doc.id });
    expect(await deleteDocument(h.worker.db, h.storage, doc.id)).toBe(true);
    expect(files(path.join(h.dirs.files, "files"))).not.toContain(doc.id);
    expect(await deleteDocument(h.worker.db, h.storage, doc.id)).toBe(false);
  });
});

describe("documents PII registry", () => {
  it("exports and erases the original name by document id", async () => {
    const doc = await h.ingest("Kari Nordmann CV.pdf", PDF("cv"));
    const exported = await exportSubject(h.worker.db, "document", doc.id);
    expect(exported).toMatchObject({ platform: { documents: [{ id: doc.id, original_name: "Kari Nordmann CV.pdf" }] } });
    const report = await h.worker.db.transaction((tx) => documentsPii.eraseSubject(tx, doc.id, { correlationId: "t" }));
    expect(report).toEqual({ module: "platform", erased: true, rows: { documents: 1 } });
    expect(await exportSubject(h.worker.db, "document", doc.id)).toEqual({ platform: {} });

    // The file goes with the row: erasure enqueues files.delete, which removes every copy.
    const jobs = await withClient(h.db.urls.admin, (client) =>
      client.query<{ payload: unknown }>("select payload from graphile_worker._private_jobs where key = $1", [`files.delete:${doc.id}`]),
    );
    expect(jobs.rows).toEqual([{ payload: { documentId: doc.id, storagePath: `inbox-public/${doc.id}` } }]);
    expect(files(h.dirs.inboxPublic)).toContain(doc.id);
    await h.run("files.delete", jobs.rows[0]?.payload);
    expect(files(h.dirs.inboxPublic)).not.toContain(doc.id);
  });
});

describe("platform.heartbeat", () => {
  it("writes ops_status.worker_heartbeat", async () => {
    await h.run("platform.heartbeat");
    const row = await readOpsStatus(h.worker.db, "worker_heartbeat");
    expect(row?.value).toMatchObject({ jobId: "1" });
    expect(Date.now() - new Date(String(row?.value["beatAt"])).getTime()).toBeLessThan(60_000);
  });
});
