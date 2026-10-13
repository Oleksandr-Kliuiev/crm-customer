import { describe, expect, it } from "vitest";
import { INGEST_USAGE, parseIngestArgs } from "./ingest-args.ts";

describe("files-ingest arguments", () => {
  it("takes an inbox zone, a file name and stdin", () => {
    expect(parseIngestArgs(["--zone=inbox-public", "--name=Søknad.pdf", "-"])).toEqual({
      zone: "inbox-public",
      name: "Søknad.pdf",
    });
  });

  it.each([
    [["--zone=quarantine", "--name=a.pdf", "-"]],
    [["--zone=inbox-staff", "-"]],
    [["--zone=inbox-staff", "--name=a.pdf"]],
    [["--zone=inbox-staff", "--name=a.pdf", "/etc/passwd"]],
    [["--zone=inbox-staff", "--name=a.pdf", "--force", "-"]],
  ])("refuses %j with the usage text", (argv) => {
    expect(() => parseIngestArgs(argv)).toThrow(INGEST_USAGE);
  });
});
