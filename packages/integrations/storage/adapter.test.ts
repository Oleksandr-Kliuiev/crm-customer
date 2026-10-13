import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LocalVolumeStorage } from "./adapter.ts";
import { FakeStorage } from "./fake.ts";
import { formatStorageRef, parseStorageRef, type StoragePort, type StorageRef, type StorageZone } from "./port.ts";

// S1.3 §6 check 8: moves between zones verify SHA-256; keys are server UUIDs only; signed/ is create-only.

const KEY = "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const OTHER = "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c";
const sha = (data: string) => createHash("sha256").update(data).digest("hex");

function chunks(...parts: string[]): Buffer[] {
  return parts.map((part) => Buffer.from(part));
}

async function readAll(storage: StoragePort, ref: StorageRef): Promise<string> {
  const opened = await storage.open(ref);
  const parts: Buffer[] = [];
  for await (const chunk of opened.stream as AsyncIterable<Buffer>) parts.push(chunk);
  return Buffer.concat(parts).toString();
}

describe("storage references", () => {
  it("round-trip zone and files-area references", () => {
    expect(formatStorageRef({ zone: "quarantine", key: KEY })).toBe(`quarantine/${KEY}`);
    expect(formatStorageRef({ zone: "files", area: "signed", key: KEY })).toBe(`files/signed/${KEY}`);
    expect(parseStorageRef(`files/files/${KEY}`)).toEqual({ zone: "files", area: "files", key: KEY });
    expect(parseStorageRef(`inbox-public/${KEY}`)).toEqual({ zone: "inbox-public", key: KEY });
  });

  it.each([
    "../etc/passwd",
    `quarantine/../${KEY}`,
    `files/${KEY}`,
    `files/other/${KEY}`,
    `inbox-public/${KEY.toUpperCase()}`,
    `quarantine/${KEY}/x`,
    `unknown/${KEY}`,
    "quarantine/report.pdf",
  ])("rejects %s", (value) => {
    expect(() => parseStorageRef(value)).toThrow(expect.objectContaining({ code: "invalid_ref" }));
  });
});

describe("LocalVolumeStorage", () => {
  let base: string;
  let roots: Record<StorageZone, string>;
  let storage: LocalVolumeStorage;

  beforeEach(() => {
    base = mkdtempSync(path.join(tmpdir(), "crm-storage-"));
    roots = {
      "inbox-public": path.join(base, "inbox-public"),
      "inbox-staff": path.join(base, "inbox-staff"),
      quarantine: path.join(base, "quarantine"),
      files: path.join(base, "files"),
    };
    storage = new LocalVolumeStorage({ roots });
  });

  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  it("writes atomically and returns the SHA-256 and size", async () => {
    const ref: StorageRef = { zone: "inbox-public", key: KEY };
    expect(await storage.write(ref, chunks("hello ", "world"))).toEqual({ sha256: sha("hello world"), size: 11 });
    expect(readFileSync(path.join(roots["inbox-public"], KEY), "utf8")).toBe("hello world");
    expect(readdirSync(path.join(roots["inbox-public"], ".tmp"))).toEqual([]);
    expect(await readAll(storage, ref)).toBe("hello world");
    expect(Buffer.from(await storage.readHead(ref, 5)).toString()).toBe("hello");
  });

  it("refuses more than maxBytes and leaves no partial file", async () => {
    const ref: StorageRef = { zone: "inbox-staff", key: KEY };
    await expect(storage.write(ref, chunks("12345", "6"), { maxBytes: 5 })).rejects.toMatchObject({ code: "too_large" });
    expect(await storage.stat(ref)).toBeNull();
    expect(readdirSync(path.join(roots["inbox-staff"], ".tmp"))).toEqual([]);
  });

  it("moves between zones with SHA-256 verification and removes the source", async () => {
    const from: StorageRef = { zone: "inbox-public", key: KEY };
    const to: StorageRef = { zone: "quarantine", key: KEY };
    await storage.write(from, chunks("payload"));
    expect(await storage.move(from, to, { expectedSha256: sha("payload") })).toEqual({ sha256: sha("payload"), size: 7 });
    expect(await storage.stat(from)).toBeNull();
    expect(await readAll(storage, to)).toBe("payload");
  });

  it("keeps the source and removes the copy when the source does not match the expected hash", async () => {
    const from: StorageRef = { zone: "quarantine", key: KEY };
    const to: StorageRef = { zone: "files", area: "files", key: KEY };
    await storage.write(from, chunks("tampered"));
    await expect(storage.move(from, to, { expectedSha256: sha("original") })).rejects.toMatchObject({
      code: "hash_mismatch",
    });
    expect(await readAll(storage, from)).toBe("tampered");
    expect(await storage.stat(to)).toBeNull();
  });

  it("creates signed objects only once", async () => {
    const ref: StorageRef = { zone: "files", area: "signed", key: KEY };
    await storage.write(ref, chunks("first"));
    await expect(storage.write(ref, chunks("second"))).rejects.toMatchObject({ code: "exists" });
    expect(await readAll(storage, ref)).toBe("first");
  });

  it("enforces read-only and unmounted zones", async () => {
    const staff = new LocalVolumeStorage({ roots: { files: roots.files, "inbox-staff": roots["inbox-staff"] }, readOnly: ["files"] });
    const ref: StorageRef = { zone: "files", area: "files", key: KEY };
    await expect(staff.write(ref, chunks("x"))).rejects.toMatchObject({ code: "read_only" });
    await expect(staff.remove(ref)).rejects.toMatchObject({ code: "read_only" });
    await expect(staff.open({ zone: "quarantine", key: KEY })).rejects.toMatchObject({ code: "zone_unavailable" });
    await expect(staff.open(ref)).rejects.toMatchObject({ code: "not_found" });
    expect(() => new LocalVolumeStorage({ roots: { files: " " } })).toThrow(TypeError);
  });

  it("rejects keys that are not server UUIDs before touching the disk", async () => {
    const bad = { zone: "quarantine", key: "../escape" } as StorageRef;
    await expect(storage.write(bad, chunks("x"))).rejects.toMatchObject({ code: "invalid_ref" });
    await expect(storage.open(bad)).rejects.toMatchObject({ code: "invalid_ref" });
  });

  it("lists objects older than a cutoff and removes them", async () => {
    const old: StorageRef = { zone: "files", area: "exports", key: KEY };
    const fresh: StorageRef = { zone: "files", area: "exports", key: OTHER };
    await storage.write(old, chunks("old"));
    await storage.write(fresh, chunks("fresh"));
    const past = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    utimesSync(path.join(roots.files, "exports", KEY), past, past);
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    expect(await storage.listOlderThan({ zone: "files", area: "exports" }, cutoff)).toEqual([old]);
    expect(await storage.remove(old)).toBe(true);
    expect(await storage.remove(old)).toBe(false);
    expect(await storage.listOlderThan({ zone: "quarantine" }, cutoff)).toEqual([]);
  });
});

describe("FakeStorage", () => {
  it("follows the same rules as the local adapter", async () => {
    const storage = new FakeStorage({ zones: ["quarantine", "files"] });
    const from: StorageRef = { zone: "quarantine", key: KEY };
    await storage.write(from, chunks("abc"));
    await expect(storage.write({ zone: "inbox-public", key: KEY }, chunks("x"))).rejects.toMatchObject({
      code: "zone_unavailable",
    });
    storage.corrupt(from);
    await expect(
      storage.move(from, { zone: "files", area: "files", key: KEY }, { expectedSha256: sha("abc") }),
    ).rejects.toMatchObject({ code: "hash_mismatch" });
    expect(storage.keys()).toEqual([`quarantine/${KEY}`]);
  });
});
