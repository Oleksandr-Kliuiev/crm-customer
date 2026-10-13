import { createServer, type Server, type Socket } from "node:net";
import { markerReply } from "./fake.ts";

/**
 * TCP stub of the clamd protocol for contract and integration tests (S1.3 §6 check 8): `zVERSION` and `zINSTREAM`
 * with length-prefixed chunks, the size-limit reply and connection close, NUL-terminated replies. Verdicts follow
 * the markers of `fake.ts`. Real clamd is exercised only on the stack (check 16).
 */
export interface ClamdStubOptions {
  /** StreamMaxLength; more bytes → `INSTREAM size limit exceeded. ERROR` and the connection is closed. */
  readonly streamMaxLength?: number;
  /** Build time of the signature database reported by `zVERSION`; null → no database loaded. */
  readonly signatureDate?: Date | null;
}

export interface ClamdStub {
  readonly host: string;
  readonly port: number;
  /** Number of completed INSTREAM scans. */
  readonly scans: number;
  signatureDate: Date | null;
  /** While true, connections are accepted and dropped without a reply (clamd restarting). */
  down: boolean;
  stop(): Promise<void>;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** C `asctime` in UTC, as clamd prints it: `Mon Oct  5 07:47:21 2026`. */
export function asctime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, " ");
  const time = `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
  return `${DAYS[date.getUTCDay()] ?? ""} ${MONTHS[date.getUTCMonth()] ?? ""} ${day} ${time} ${String(date.getUTCFullYear())}`;
}

export async function startClamdStub(options: ClamdStubOptions = {}): Promise<ClamdStub> {
  const streamMaxLength = options.streamMaxLength ?? 1024 * 1024;
  const sockets = new Set<Socket>();
  const state = { scans: 0, signatureDate: options.signatureDate === undefined ? new Date() : options.signatureDate, down: false };

  const reply = (socket: Socket, text: string) => {
    socket.end(`${text}\0`);
  };

  const server: Server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => undefined);
    if (state.down) {
      socket.destroy();
      return;
    }
    let buffer = Buffer.alloc(0);
    let command: string | null = null;
    const body: Buffer[] = [];
    let total = 0;
    let finished = false;
    socket.on("data", (chunk: Buffer) => {
      if (finished) return;
      buffer = Buffer.concat([buffer, chunk]);
      if (command === null) {
        const end = buffer.indexOf(0);
        if (end === -1) return;
        command = buffer.subarray(0, end).toString("utf8");
        buffer = buffer.subarray(end + 1);
        if (command === "zVERSION") {
          finished = true;
          const date = state.signatureDate;
          reply(socket, date === null ? "ClamAV 1.4.3" : `ClamAV 1.4.3/27795/${asctime(date)}`);
          return;
        }
        if (command !== "zINSTREAM") {
          finished = true;
          reply(socket, "UNKNOWN COMMAND");
          return;
        }
      }
      while (buffer.length >= 4) {
        const length = buffer.readUInt32BE(0);
        if (length === 0) {
          finished = true;
          state.scans += 1;
          reply(socket, markerReply(Buffer.concat(body)));
          return;
        }
        if (total + length > streamMaxLength) {
          finished = true;
          reply(socket, "INSTREAM size limit exceeded. ERROR");
          return;
        }
        if (buffer.length < 4 + length) return;
        body.push(buffer.subarray(4, 4 + length));
        total += length;
        buffer = buffer.subarray(4 + length);
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("clamd stub: no TCP address");

  return {
    host: "127.0.0.1",
    port: address.port,
    get scans() {
      return state.scans;
    },
    get signatureDate() {
      return state.signatureDate;
    },
    set signatureDate(value: Date | null) {
      state.signatureDate = value;
    },
    get down() {
      return state.down;
    },
    set down(value: boolean) {
      state.down = value;
    },
    stop() {
      for (const socket of sockets) socket.destroy();
      return new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    },
  };
}
