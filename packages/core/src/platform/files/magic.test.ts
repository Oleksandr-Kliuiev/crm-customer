import { describe, expect, it } from "vitest";
import { isDomainError } from "../errors.ts";
import { normalizeOriginalName } from "./ingest.ts";
import { checkFileType, detectMagic } from "./magic.ts";

// S1.3 §6 check 8: type by magic bytes against the allowlist; a mismatch never becomes clean.

const PDF = Buffer.from("%PDF-1.7\n%\xe2\xe3");
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([1, 2, 3, 4]), Buffer.from("WEBPVP8 ")]);
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 20, 0, 6, 0]);
const OLE2 = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const EXE = Buffer.from("MZ\x90\x00");

describe("magic bytes", () => {
  it("detects the allowed types", () => {
    expect([PDF, PNG, JPEG, WEBP, ZIP].map((head) => detectMagic(head))).toEqual(["pdf", "png", "jpeg", "webp", "zip"]);
    expect(detectMagic(OLE2)).toBeNull();
    expect(detectMagic(EXE)).toBeNull();
    expect(detectMagic(Buffer.from([0x50, 0x4b, 0x05, 0x06]))).toBeNull();
    expect(detectMagic(Buffer.alloc(0))).toBeNull();
  });

  it.each([
    [PDF, "Søknad 2026.PDF", "application/pdf"],
    [JPEG, "bilde.jpeg", "image/jpeg"],
    [ZIP, "budsjett.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    [ZIP, "vedlegg.zip", "application/zip"],
  ])("accepts matching content and extension (%#)", (head, name, contentType) => {
    expect(checkFileType(head, name)).toEqual({ ok: true, contentType });
  });

  it.each([
    [PNG, "report.pdf", "type_mismatch"],
    [PDF, "image.png", "type_mismatch"],
    [ZIP, "document.pdf", "type_mismatch"],
    [OLE2, "old.doc", "type_not_allowed"],
    [ZIP, "macro.docm", "type_not_allowed"],
    [EXE, "setup.exe", "type_not_allowed"],
    [PDF, "no-extension", "type_not_allowed"],
    [Buffer.from("plain text"), "notes.txt", "type_not_allowed"],
    [PDF, "constructor", "type_not_allowed"],
    [PDF, "x.__proto__", "type_not_allowed"],
  ])("refuses %#", (head, name, reason) => {
    expect(checkFileType(head, name)).toEqual({ ok: false, reason });
  });
});

describe("original file names", () => {
  it("normalizes to NFC and trims", () => {
    expect(normalizeOriginalName("  Søknad.pdf ")).toBe("Søknad.pdf");
    expect(normalizeOriginalName("Söknad.pdf")).toBe("Söknad.pdf");
  });

  it.each(["", "   ", "a/b.pdf", "..\\x.pdf", "..", "line\nbreak.pdf", "rtl‮fdp.exe", "x".repeat(256)])(
    "refuses %j",
    (name) => {
      let error: unknown;
      try {
        normalizeOriginalName(name);
      } catch (caught) {
        error = caught;
      }
      expect(isDomainError(error) && error.code === "validation_failed").toBe(true);
    },
  );
});
