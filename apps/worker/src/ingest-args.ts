import { parseArgs } from "node:util";
import type { InboxZone } from "@crm/integrations/storage";

export interface IngestArgs {
  readonly zone: InboxZone;
  readonly name: string;
}

const ZONES: readonly InboxZone[] = ["inbox-public", "inbox-staff"];

export const INGEST_USAGE = "usage: files-ingest --zone=inbox-public|inbox-staff --name=<file name> - < file";

/** `--zone=<inbox> --name=<file name> -` (the content always comes from stdin). Throws with the usage text. */
export function parseIngestArgs(argv: readonly string[]): IngestArgs {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      options: { zone: { type: "string" }, name: { type: "string" } },
      allowPositionals: true,
      strict: true,
    });
  } catch {
    throw new Error(INGEST_USAGE);
  }
  const { zone, name } = parsed.values;
  const zoneOk = ZONES.find((candidate) => candidate === zone);
  if (zoneOk === undefined || name === undefined || parsed.positionals.join(" ") !== "-") throw new Error(INGEST_USAGE);
  return { zone: zoneOk, name };
}
