import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { createLogger, type DocumentForDownload } from "@crm/core/platform";
import { FakeStorage, type StorageRef } from "@crm/integrations/storage";
import { describe, expect, it } from "vitest";
import { contentDisposition, type DownloadDeps, serveDocument, withDownloadHeaders } from "./documents.ts";

// S1.3 §6 check 8 (download): headers, 409 while scanning, 404 for everything that must not be served, and a
// 404 when the file on disk no longer matches its hash, and a transfer that fails before its last bytes when the file
// changes while it is being served.

const ID = "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const CONTENT = Buffer.from("%PDF-1.7 clean file");
const SHA = createHash("sha256").update(CONTENT).digest("hex");
const ref: StorageRef = { zone: "files", area: "files", key: ID };

function cleanDoc(overrides: Partial<DocumentForDownload> = {}): DocumentForDownload {
  return {
    id: ID,
    status: "clean",
    storagePath: `files/files/${ID}`,
    sha256: SHA,
    scannedSha256: SHA,
    sizeBytes: CONTENT.length,
    contentType: "application/pdf",
    originalName: "Søknad «2026».pdf",
    ...overrides,
  };
}

async function setup(doc: DocumentForDownload | null, lines: string[] = []): Promise<DownloadDeps & { storage: FakeStorage }> {
  const storage = new FakeStorage();
  await storage.write(ref, [CONTENT]);
  const logger = createLogger({ level: "info", service: "test", sink: (line) => lines.push(line) });
  return { storage, logger, find: (id) => Promise.resolve(id === ID ? doc : null) };
}

function expectDownloadHeaders(response: Response): void {
  expect(response.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
}

describe("serveDocument", () => {
  it("streams a clean file as an attachment with the download headers", async () => {
    const response = await serveDocument(await setup(cleanDoc()), ID);
    expect(response.status).toBe(200);
    expectDownloadHeaders(response);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-length")).toBe(String(CONTENT.length));
    expect(response.headers.get("content-disposition")).toBe(
      "attachment; filename=\"S_knad _2026_.pdf\"; filename*=UTF-8''S%C3%B8knad%20%C2%AB2026%C2%BB.pdf",
    );
    expect(Buffer.from(await response.arrayBuffer()).equals(CONTENT)).toBe(true);
  });

  it("answers 409 while the file is being scanned", async () => {
    const response = await serveDocument(await setup(cleanDoc({ status: "pending", scannedSha256: null })), ID);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "scanning" });
    expectDownloadHeaders(response);
  });

  it.each([
    ["infected", cleanDoc({ status: "infected" })],
    ["failed", cleanDoc({ status: "failed" })],
    ["clean with another scanned hash", cleanDoc({ scannedSha256: "0".repeat(64) })],
    ["clean but outside files/", cleanDoc({ storagePath: `quarantine/${ID}` })],
    ["clean with another size", cleanDoc({ sizeBytes: CONTENT.length + 1 })],
    ["unknown", null],
  ])("answers 404 for a document that is %s", async (_case, doc) => {
    const response = await serveDocument(await setup(doc), ID);
    expect(response.status).toBe(404);
    expectDownloadHeaders(response);
  });

  it("answers 404 for ids that are not UUIDs, a missing file and missing storage", async () => {
    const deps = await setup(cleanDoc());
    expect((await serveDocument(deps, "../../etc/passwd")).status).toBe(404);
    expect((await serveDocument({ ...deps, storage: null }, ID)).status).toBe(404);
    await deps.storage.remove(ref);
    expect((await serveDocument(deps, ID)).status).toBe(404);
  });

  it("answers 404 when a same-size file on disk does not match the scanned hash", async () => {
    const lines: string[] = [];
    const deps = await setup(cleanDoc(), lines);
    deps.storage.corrupt(ref, Buffer.from("%PDF-1.7 evil  file"));
    const response = await serveDocument(deps, ID);
    expect(response.status).toBe(404);
    expectDownloadHeaders(response);
    expect(lines.some((line) => line.includes("documents.download.hash_mismatch"))).toBe(true);
    expect(lines.join("\n")).not.toContain("Søknad");
  });

  it("never sends the last bytes of a file that changes after the pre-check", async () => {
    const lines: string[] = [];
    const deps = await setup(cleanDoc(), lines);
    const tampered = [Buffer.from("%PDF-1.7 "), Buffer.from("evil  file")];
    let opens = 0;
    const original = deps.storage.open.bind(deps.storage);
    deps.storage.open = async (target: StorageRef) => {
      opens += 1;
      return opens === 1 ? original(target) : { size: CONTENT.length, stream: Readable.from(tampered) };
    };
    const response = await serveDocument(deps, ID);
    expect(response.status).toBe(200);
    const body = response.body;
    if (body === null) throw new Error("no body");
    const reader = body.getReader();
    let received = 0;
    await expect(
      (async () => {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return;
          received += value.length;
        }
      })(),
    ).rejects.toThrow("document integrity check failed");
    expect(received).toBe(tampered[0]?.length);
    expect(received).toBeLessThan(CONTENT.length);
    expect(lines.some((line) => line.includes("documents.download.hash_mismatch"))).toBe(true);
  });
});

describe("download headers", () => {
  it("are added to the guard's 401/403 responses", async () => {
    const response = withDownloadHeaders(Response.json({ error: "forbidden" }, { status: 403 }));
    expect(response.status).toBe(403);
    expectDownloadHeaders(response);
    expect(await response.json()).toEqual({ error: "forbidden" });
  });

  it("fall back to an ASCII name and keep quotes out of filename", () => {
    expect(contentDisposition('a"b\\c.pdf')).toBe("attachment; filename=\"a_b_c.pdf\"; filename*=UTF-8''a%22b%5Cc.pdf");
    expect(contentDisposition("ÆØÅ")).toMatch(/^attachment; filename="___"; filename\*=UTF-8''%C3%86%C3%98%C3%85$/);
  });
});
