import { readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { readOpsStatus } from "@crm/core/platform";
import { withClient } from "@crm/db/testing";
import { EICAR, TEST_MARKERS } from "@crm/integrations/scanner";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FilesHarness, startFilesHarness } from "./support/files.ts";

// S1.3 §6 check 8 on the worker: files.scan against the clamd TCP stub with real volumes. Heuristic findings, a
// stream whose hash differs, a magic-byte mismatch and stale signatures never end as `clean`.

const PDF = (body: string) => Buffer.from(`%PDF-1.7\n${body}\n%%EOF\n`);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
const STREAM_MAX = 64 * 1024;

let h: FilesHarness;

beforeAll(async () => {
  h = await startFilesHarness({ streamMaxLength: STREAM_MAX });
});

afterAll(async () => {
  await h.stop();
});

const files = (dir: string) => readdirSync(dir).filter((name) => !name.startsWith("."));

describe("files.scan", () => {
  it("enqueues the scan at ingest and moves a clean file inbox → quarantine → files", async () => {
    const doc = await h.ingest("Søknad.pdf", PDF("clean"));
    const jobs = await withClient(h.db.urls.admin, (client) =>
      client.query<{ key: string }>("select key from graphile_worker.jobs where task_identifier = 'files.scan'"),
    );
    expect(jobs.rows.map((row) => row.key)).toContain(`files.scan:${doc.id}`);
    expect(files(h.dirs.inboxPublic)).toEqual([doc.id]);

    await h.run("files.scan", { documentId: doc.id });
    const state = await h.document(doc.id);
    expect(state).toMatchObject({
      status: "clean",
      storage_path: `files/files/${doc.id}`,
      scanned_sha256: doc.sha256,
      content_type: "application/pdf",
      failure_reason: null,
    });
    expect(state.scanned_at).toBeInstanceOf(Date);
    expect(files(h.dirs.inboxPublic)).toEqual([]);
    expect(files(h.dirs.quarantine)).toEqual([]);
    expect(files(path.join(h.dirs.files, "files"))).toContain(doc.id);
    expect((await readOpsStatus(h.worker.db, "scanner"))?.value).toMatchObject({ status: "ok", maxSignatureAgeHours: 72 });
  });

  it("marks EICAR infected and keeps it in quarantine", async () => {
    const doc = await h.ingest("virus.pdf", PDF(EICAR));
    await h.run("files.scan", { documentId: doc.id });
    expect(await h.document(doc.id)).toMatchObject({
      status: "infected",
      storage_path: `quarantine/${doc.id}`,
      scan_signature: "Eicar-Test-Signature",
    });
    expect(files(h.dirs.quarantine)).toContain(doc.id);
  });

  it.each([
    [TEST_MARKERS.limits, "limits_exceeded", "Heuristics.Limits.Exceeded.MaxRecursion"],
    [TEST_MARKERS.encrypted, "encrypted", "Heuristics.Encrypted.Zip"],
    [TEST_MARKERS.macros, "ole2_macros", "Heuristics.OLE2.ContainsMacros"],
  ])("fails a file clamd could not inspect (%s)", async (marker, reason, signature) => {
    const doc = await h.ingest("archive.zip", Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from(marker)]));
    await h.run("files.scan", { documentId: doc.id });
    expect(await h.document(doc.id)).toMatchObject({
      status: "failed",
      failure_reason: reason,
      scan_signature: signature,
      storage_path: `quarantine/${doc.id}`,
    });
  });

  it("fails a magic-byte mismatch without asking clamd", async () => {
    const doc = await h.ingest("report.pdf", PNG);
    const scans = h.clamd.scans;
    await h.run("files.scan", { documentId: doc.id });
    expect(await h.document(doc.id)).toMatchObject({ status: "failed", failure_reason: "type_mismatch" });
    expect(h.clamd.scans).toBe(scans);
  });

  it("fails when the inbox file no longer matches the hash recorded at ingest", async () => {
    const doc = await h.ingest("changed.pdf", PDF("original"));
    writeFileSync(path.join(h.dirs.inboxPublic, doc.id), PDF("tampered"));
    await h.run("files.scan", { documentId: doc.id });
    expect(await h.document(doc.id)).toMatchObject({ status: "failed", failure_reason: "hash_mismatch" });
  });

  it("fails when the bytes streamed to clamd hash differently, even though clamd says OK", async () => {
    const doc = await h.ingest("swapped.pdf", PDF("original"));
    await h.storage.move({ zone: "inbox-public", key: doc.id }, { zone: "quarantine", key: doc.id });
    writeFileSync(path.join(h.dirs.quarantine, doc.id), PDF("swapped!"));
    await withClient(h.db.urls.admin, (client) =>
      client.query("update documents set storage_path = $2 where id = $1", [doc.id, `quarantine/${doc.id}`]),
    );
    const scans = h.clamd.scans;
    await h.run("files.scan", { documentId: doc.id });
    expect(h.clamd.scans).toBe(scans + 1);
    expect(await h.document(doc.id)).toMatchObject({ status: "failed", failure_reason: "hash_mismatch", scanned_sha256: null });
    expect(files(path.join(h.dirs.files, "files"))).not.toContain(doc.id);
  });

  it("fails a file larger than clamd's StreamMaxLength", async () => {
    const doc = await h.ingest("big.pdf", PDF("x".repeat(STREAM_MAX + 1)));
    await h.run("files.scan", { documentId: doc.id });
    expect(await h.document(doc.id)).toMatchObject({ status: "failed", failure_reason: "too_large" });
  });

  it("keeps files pending while signatures are stale, then scans them once fresh", async () => {
    const doc = await h.ingest("later.pdf", PDF("stale"));
    h.clamd.signatureDate = new Date(Date.now() - 73 * 60 * 60 * 1000);
    try {
      await h.run("files.scan", { documentId: doc.id });
      const state = await h.document(doc.id);
      expect(state).toMatchObject({ status: "pending", scan_attempts: 0, storage_path: `quarantine/${doc.id}` });
      expect(state.next_scan_at.getTime()).toBeGreaterThan(Date.now());
      expect((await readOpsStatus(h.worker.db, "scanner"))?.value).toMatchObject({ status: "stale" });
    } finally {
      h.clamd.signatureDate = new Date();
    }
    await h.makeDue(doc.id);
    await h.run("files.scan");
    expect(await h.document(doc.id)).toMatchObject({ status: "clean" });
  });

  it("retries with backoff while clamd is down and scans once it is back", async () => {
    const doc = await h.ingest("retry.pdf", PDF("retry"));
    h.clamd.down = true;
    try {
      await h.run("files.scan", { documentId: doc.id });
      const state = await h.document(doc.id);
      expect(state).toMatchObject({ status: "pending", scan_attempts: 1 });
      expect(state.next_scan_at.getTime()).toBeGreaterThan(Date.now() + 4 * 60_000);
      expect((await readOpsStatus(h.worker.db, "scanner"))?.value).toMatchObject({ status: "unavailable" });
      // Not due yet: the sweep leaves it alone.
      await h.run("files.scan");
      expect(await h.document(doc.id)).toMatchObject({ scan_attempts: 1 });
    } finally {
      h.clamd.down = false;
    }
    await h.makeDue(doc.id);
    await h.run("files.scan");
    expect(await h.document(doc.id)).toMatchObject({ status: "clean", scan_attempts: 1 });
  });

  it("fails after the last attempt while clamd stays unavailable", async () => {
    const doc = await h.ingest("never.pdf", PDF("never"));
    await withClient(h.db.urls.admin, (client) => client.query("update documents set scan_attempts = 9 where id = $1", [doc.id]));
    h.clamd.down = true;
    try {
      await h.run("files.scan", { documentId: doc.id });
    } finally {
      h.clamd.down = false;
    }
    expect(await h.document(doc.id)).toMatchObject({ status: "failed", failure_reason: "scanner_unavailable" });
  });

  it("fails a file that disappeared from its inbox", async () => {
    const doc = await h.ingest("gone.pdf", PDF("gone"));
    await h.storage.remove({ zone: "inbox-public", key: doc.id });
    await h.run("files.scan", { documentId: doc.id });
    expect(await h.document(doc.id)).toMatchObject({ status: "failed", failure_reason: "unreadable" });
  });

  it("scans again a file that reached files/ before a crash left storage_path on quarantine", async () => {
    const doc = await h.ingest("crash.pdf", PDF("crash"));
    const quarantine = { zone: "quarantine", key: doc.id } as const;
    await h.storage.move({ zone: "inbox-public", key: doc.id }, quarantine);
    await withClient(h.db.urls.admin, (client) =>
      client.query("update documents set storage_path = $2 where id = $1", [doc.id, `quarantine/${doc.id}`]),
    );
    await h.storage.move(quarantine, { zone: "files", area: "files", key: doc.id });

    await h.run("files.scan", { documentId: doc.id });
    expect(await h.document(doc.id)).toMatchObject({ status: "clean", storage_path: `files/files/${doc.id}` });
    expect(files(h.dirs.quarantine)).not.toContain(doc.id);
  });

  it("never lets the database mark a file clean without the matching scanned hash", async () => {
    const doc = await h.ingest("direct.pdf", PDF("direct"));
    await expect(
      withClient(h.db.urls.worker, (client) =>
        client.query("update documents set status = 'clean', scanned_at = now() where id = $1", [doc.id]),
      ),
    ).rejects.toThrow(/documents_clean_scanned/);
  });
});
