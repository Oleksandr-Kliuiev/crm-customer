import { createConnection, type Socket } from "node:net";
import {
  parseScanReply,
  parseVersionReply,
  type ScannerPort,
  ScannerError,
  type ScannerVersion,
  type ScanVerdict,
} from "./port.ts";

export interface ClamdScannerOptions {
  readonly host: string;
  readonly port: number;
  /** Connection attempt limit; a refused or slow connection is `unavailable` (the file stays pending). */
  readonly connectTimeoutMs?: number;
  /** Idle limit while streaming or waiting for the verdict (large archives take a while). */
  readonly timeoutMs?: number;
  /** INSTREAM chunk size; must stay below clamd's StreamMaxLength. */
  readonly chunkBytes?: number;
}

const DEFAULTS = { connectTimeoutMs: 5_000, timeoutMs: 120_000, chunkBytes: 64 * 1024 };

/** An error thrown by the caller's source; it is rethrown unchanged instead of being reported as a scanner error. */
class SourceFailure extends Error {
  override readonly name = "SourceFailure";
  readonly source: unknown;

  constructor(source: unknown) {
    super("scan source failed");
    this.source = source;
  }
}

function send(socket: Socket, data: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.write(data, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

/** The first NUL-terminated reply, or whatever arrived before clamd closed the connection. */
function collectReply(socket: Socket): Promise<string> {
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    let failure: unknown;
    let settled = false;
    const text = () => {
      const data = Buffer.concat(parts);
      const end = data.indexOf(0);
      return (end === -1 ? data : data.subarray(0, end)).toString("utf8");
    };
    socket.on("data", (chunk: Buffer) => {
      parts.push(chunk);
      if (!settled && chunk.includes(0)) {
        settled = true;
        resolve(text());
      }
    });
    socket.on("error", (error) => {
      failure = error;
    });
    socket.on("close", () => {
      if (settled) return;
      settled = true;
      const received = text();
      if (received.length > 0) resolve(received);
      else if (failure instanceof ScannerError) reject(failure);
      else reject(new ScannerError("unavailable", { cause: failure }));
    });
  });
}

/**
 * clamd over TCP (D21): `zVERSION` for the signature date, `zINSTREAM` with length-prefixed chunks for scans. The
 * scan network (`scan`) is reachable only from the worker.
 */
export class ClamdScanner implements ScannerPort {
  readonly #options: Required<ClamdScannerOptions>;

  constructor(options: ClamdScannerOptions) {
    this.#options = { ...DEFAULTS, ...options };
    if (this.#options.chunkBytes < 1 || this.#options.chunkBytes > 0xffffffff) {
      throw new RangeError("ClamdScanner: chunkBytes out of range");
    }
  }

  #connect(): Promise<Socket> {
    const { host, port, connectTimeoutMs } = this.#options;
    return new Promise((resolve, reject) => {
      const socket = createConnection({ host, port });
      const onError = (error: Error) => {
        clearTimeout(timer);
        socket.destroy();
        reject(new ScannerError("unavailable", { cause: error }));
      };
      const timer = setTimeout(() => {
        onError(new Error("connect timeout"));
      }, connectTimeoutMs);
      socket.once("error", onError);
      socket.once("connect", () => {
        clearTimeout(timer);
        socket.off("error", onError);
        resolve(socket);
      });
    });
  }

  /** Sends a command and returns the reply; write errors are ignored when clamd already answered (size limit). */
  async #exchange(write: (socket: Socket, answered: () => boolean) => Promise<void>): Promise<string> {
    const socket = await this.#connect();
    socket.setTimeout(this.#options.timeoutMs, () => socket.destroy(new ScannerError("timeout")));
    let answered = false;
    const reply = collectReply(socket).finally(() => {
      answered = true;
    });
    try {
      await write(socket, () => answered);
    } catch (error) {
      if (error instanceof SourceFailure) {
        socket.destroy();
        reply.catch(() => undefined);
        throw error.source instanceof Error ? error.source : new Error("scan source failed", { cause: error.source });
      }
      // EPIPE / ECONNRESET: clamd closed the connection; its reply (if any) decides below.
    }
    try {
      return await reply;
    } finally {
      socket.destroy();
    }
  }

  async version(): Promise<ScannerVersion> {
    const reply = await this.#exchange((socket) => send(socket, Buffer.from("zVERSION\0")));
    return parseVersionReply(reply);
  }

  async scan(source: AsyncIterable<Uint8Array>): Promise<ScanVerdict> {
    const { chunkBytes } = this.#options;
    const reply = await this.#exchange(async (socket, answered) => {
      await send(socket, Buffer.from("zINSTREAM\0"));
      const iterator = source[Symbol.asyncIterator]();
      try {
        for (;;) {
          let next: IteratorResult<Uint8Array>;
          try {
            next = await iterator.next();
          } catch (error) {
            throw new SourceFailure(error);
          }
          if (next.done === true) break;
          for (let offset = 0; offset < next.value.length; offset += chunkBytes) {
            if (answered()) return;
            const part = next.value.subarray(offset, offset + chunkBytes);
            const header = Buffer.alloc(4);
            header.writeUInt32BE(part.length);
            await send(socket, Buffer.concat([header, part]));
          }
        }
      } finally {
        await iterator.return?.();
      }
      if (!answered()) await send(socket, Buffer.alloc(4));
    });
    return parseScanReply(reply);
  }
}
