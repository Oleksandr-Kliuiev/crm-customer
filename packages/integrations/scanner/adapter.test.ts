import { createServer } from "node:net";
import { Readable } from "node:stream";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ClamdScanner } from "./adapter.ts";
import { EICAR, FakeScanner, TEST_MARKERS } from "./fake.ts";
import { parseScanReply, parseVersionReply, unscannableReason } from "./port.ts";
import { asctime, type ClamdStub, startClamdStub } from "./testing.ts";

// Contract tests of the clamd adapter against the TCP protocol stub (S1.3 §6 check 8; real clamd: check 16).

function bytes(...parts: (string | Buffer)[]): AsyncIterable<Uint8Array> {
  return Readable.from(parts.map((part) => (typeof part === "string" ? Buffer.from(part) : part)));
}

let stub: ClamdStub;
let scanner: ClamdScanner;

beforeAll(async () => {
  stub = await startClamdStub({ streamMaxLength: 256 * 1024 });
  scanner = new ClamdScanner({ host: stub.host, port: stub.port, chunkBytes: 16 * 1024 });
});

afterAll(async () => {
  await stub.stop();
});

describe("ClamdScanner (zINSTREAM)", () => {
  it("returns ok for a clean stream sent in several chunks", async () => {
    const before = stub.scans;
    expect(await scanner.scan(bytes("%PDF-1.7\n", Buffer.alloc(40_000, 0x41)))).toEqual({ result: "ok" });
    expect(stub.scans).toBe(before + 1);
  });

  it("returns the signature for EICAR and for heuristic findings", async () => {
    expect(await scanner.scan(bytes("prefix ", EICAR))).toEqual({ result: "found", signature: "Eicar-Test-Signature" });
    expect(await scanner.scan(bytes(TEST_MARKERS.limits))).toEqual({
      result: "found",
      signature: "Heuristics.Limits.Exceeded.MaxRecursion",
    });
    expect(await scanner.scan(bytes(TEST_MARKERS.encrypted))).toEqual({
      result: "found",
      signature: "Heuristics.Encrypted.Zip",
    });
  });

  it("reports the size limit when the stream exceeds StreamMaxLength", async () => {
    await expect(scanner.scan(bytes(Buffer.alloc(600 * 1024, 0x42)))).rejects.toMatchObject({ code: "size_limit" });
  });

  it("reports clamd errors and an unreachable or silent clamd", async () => {
    await expect(scanner.scan(bytes(TEST_MARKERS.error))).rejects.toMatchObject({ code: "scan_error" });
    stub.down = true;
    try {
      await expect(scanner.scan(bytes("x"))).rejects.toMatchObject({ code: "unavailable" });
    } finally {
      stub.down = false;
    }
    const closed = new ClamdScanner({ host: "127.0.0.1", port: 1, connectTimeoutMs: 1_000 });
    await expect(closed.version()).rejects.toMatchObject({ code: "unavailable" });
  });

  it("times out when clamd never answers", async () => {
    const silent = createServer(() => undefined);
    await new Promise<void>((resolve) => silent.listen(0, "127.0.0.1", resolve));
    const address = silent.address();
    if (address === null || typeof address === "string") throw new Error("no address");
    try {
      const slow = new ClamdScanner({ host: "127.0.0.1", port: address.port, timeoutMs: 200 });
      await expect(slow.scan(bytes("x"))).rejects.toMatchObject({ code: "timeout" });
    } finally {
      silent.close();
    }
  });

  it("propagates errors of the source unchanged", async () => {
    const failure = new Error("disk read failed");
    async function* broken(): AsyncIterable<Uint8Array> {
      yield await Promise.resolve(Buffer.from("start"));
      throw failure;
    }
    await expect(scanner.scan(broken())).rejects.toBe(failure);
  });

  it("reads the signature database date from zVERSION", async () => {
    const date = new Date(Date.UTC(2026, 9, 5, 7, 47, 21));
    stub.signatureDate = date;
    expect(await scanner.version()).toEqual({ engine: "ClamAV 1.4.3", signatureVersion: 27795, signatureDate: date });
    stub.signatureDate = null;
    expect(await scanner.version()).toEqual({ engine: "ClamAV 1.4.3", signatureVersion: null, signatureDate: null });
    stub.signatureDate = new Date();
  });
});

describe("clamd replies", () => {
  it("accept only an explicit OK as clean", () => {
    expect(parseScanReply("stream: OK")).toEqual({ result: "ok" });
    expect(() => parseScanReply("")).toThrow(expect.objectContaining({ code: "protocol" }));
    expect(() => parseScanReply("stream: OK maybe")).toThrow(expect.objectContaining({ code: "protocol" }));
    expect(() => parseScanReply("INSTREAM size limit exceeded. ERROR")).toThrow(
      expect.objectContaining({ code: "size_limit" }),
    );
  });

  it("classify findings that mean 'not inspected' as unscannable", () => {
    expect(unscannableReason("Heuristics.Limits.Exceeded.MaxFileSize")).toBe("limits_exceeded");
    expect(unscannableReason("Heuristics.Encrypted.PDF")).toBe("encrypted");
    expect(unscannableReason("Broken.Executable")).toBe("broken_executable");
    expect(unscannableReason("Heuristics.OLE2.ContainsMacros")).toBe("ole2_macros");
    expect(unscannableReason("Eicar-Test-Signature")).toBeNull();
    expect(unscannableReason("Win.Trojan.Heuristics.Encrypted")).toBeNull();
  });

  it("parse padded asctime dates and reject garbage", () => {
    const date = new Date(Date.UTC(2026, 9, 5, 7, 47, 21));
    expect(asctime(date)).toBe("Mon Oct  5 07:47:21 2026");
    expect(parseVersionReply(`ClamAV 1.4.3/27795/${asctime(date)}`).signatureDate).toEqual(date);
    expect(parseVersionReply("ClamAV 1.4.3/27795/not a date").signatureDate).toBeNull();
    expect(() => parseVersionReply("hello")).toThrow(expect.objectContaining({ code: "protocol" }));
  });
});

describe("FakeScanner", () => {
  it("answers by the same markers", async () => {
    const fake = new FakeScanner();
    expect(await fake.scan(bytes("clean"))).toEqual({ result: "ok" });
    expect(await fake.scan(bytes(EICAR))).toEqual({ result: "found", signature: "Eicar-Test-Signature" });
    await expect(fake.scan(bytes(TEST_MARKERS.error))).rejects.toMatchObject({ code: "scan_error" });
  });
});
