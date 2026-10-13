import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import {
  formatStorageRef,
  type ByteSource,
  type MoveOptions,
  type OpenedObject,
  parseStorageRef,
  type StorageLocation,
  type StoragePort,
  type StorageRef,
  StorageError,
  type StorageZone,
  type StoredObject,
  type WriteOptions,
} from "./port.ts";

/** Runs synchronous work as a promise, so validation errors reject instead of throwing synchronously. */
function settle<T>(work: () => T): Promise<T> {
  try {
    return Promise.resolve(work());
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error("storage failure", { cause: error }));
  }
}

interface Entry {
  readonly bytes: Buffer;
  modifiedAt: Date;
}

/**
 * In-memory storage for unit tests (conventions §8), with the same reference validation, zone availability and
 * read-only rules as the local adapter. `corrupt` flips stored bytes to exercise the SHA-256 checks.
 */
export class FakeStorage implements StoragePort {
  readonly #objects = new Map<string, Entry>();
  readonly #zones: ReadonlySet<StorageZone> | null;
  readonly #readOnly: ReadonlySet<StorageZone>;
  #now: () => Date;

  constructor(options: { zones?: readonly StorageZone[]; readOnly?: readonly StorageZone[]; now?: () => Date } = {}) {
    this.#zones = options.zones === undefined ? null : new Set(options.zones);
    this.#readOnly = new Set(options.readOnly ?? []);
    this.#now = options.now ?? (() => new Date());
  }

  #key(ref: StorageRef): string {
    const key = formatStorageRef(ref);
    if (this.#zones !== null && !this.#zones.has(ref.zone)) throw new StorageError("zone_unavailable");
    return key;
  }

  #writableKey(ref: StorageRef): string {
    const key = this.#key(ref);
    if (this.#readOnly.has(ref.zone)) throw new StorageError("read_only");
    return key;
  }

  /** Stored object paths (`formatStorageRef`), sorted. */
  keys(): string[] {
    return [...this.#objects.keys()].sort();
  }

  has(ref: StorageRef): boolean {
    return this.#objects.has(formatStorageRef(ref));
  }

  /** Replaces the stored bytes (the hash recorded elsewhere no longer matches). */
  corrupt(ref: StorageRef, bytes: Uint8Array = Buffer.from("corrupted")): void {
    const key = formatStorageRef(ref);
    const entry = this.#objects.get(key);
    if (entry === undefined) throw new StorageError("not_found");
    this.#objects.set(key, { bytes: Buffer.from(bytes), modifiedAt: entry.modifiedAt });
  }

  touch(ref: StorageRef, modifiedAt: Date): void {
    const entry = this.#objects.get(formatStorageRef(ref));
    if (entry === undefined) throw new StorageError("not_found");
    entry.modifiedAt = modifiedAt;
  }

  async write(ref: StorageRef, source: ByteSource, options: WriteOptions = {}): Promise<StoredObject> {
    const key = this.#writableKey(ref);
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of source) {
      size += chunk.length;
      if (options.maxBytes !== undefined && size > options.maxBytes) throw new StorageError("too_large");
      chunks.push(Buffer.from(chunk));
    }
    if (ref.zone === "files" && ref.area === "signed" && this.#objects.has(key)) throw new StorageError("exists");
    const bytes = Buffer.concat(chunks);
    this.#objects.set(key, { bytes, modifiedAt: this.#now() });
    return { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length };
  }

  #entry(ref: StorageRef): Entry {
    const entry = this.#objects.get(this.#key(ref));
    if (entry === undefined) throw new StorageError("not_found");
    return entry;
  }

  open(ref: StorageRef): Promise<OpenedObject> {
    return settle(() => {
      const entry = this.#entry(ref);
      return { size: entry.bytes.length, stream: Readable.from([entry.bytes]) };
    });
  }

  readHead(ref: StorageRef, bytes: number): Promise<Uint8Array> {
    return settle(() => this.#entry(ref).bytes.subarray(0, bytes));
  }

  stat(ref: StorageRef): Promise<{ readonly size: number; readonly modifiedAt: Date } | null> {
    return settle(() => {
      const entry = this.#objects.get(this.#key(ref));
      return entry === undefined ? null : { size: entry.bytes.length, modifiedAt: entry.modifiedAt };
    });
  }

  move(from: StorageRef, to: StorageRef, options: MoveOptions = {}): Promise<StoredObject> {
    return settle(() => this.#move(from, to, options));
  }

  #move(from: StorageRef, to: StorageRef, options: MoveOptions): StoredObject {
    const source = this.#writableKey(from);
    const target = this.#writableKey(to);
    const entry = this.#objects.get(source);
    if (entry === undefined) throw new StorageError("not_found");
    const sha256 = createHash("sha256").update(entry.bytes).digest("hex");
    if (options.expectedSha256 !== undefined && sha256 !== options.expectedSha256) {
      throw new StorageError("hash_mismatch");
    }
    if (to.zone === "files" && to.area === "signed" && this.#objects.has(target)) throw new StorageError("exists");
    this.#objects.set(target, { bytes: entry.bytes, modifiedAt: this.#now() });
    this.#objects.delete(source);
    return { sha256, size: entry.bytes.length };
  }

  remove(ref: StorageRef): Promise<boolean> {
    return settle(() => this.#objects.delete(this.#writableKey(ref)));
  }

  listOlderThan(location: StorageLocation, before: Date): Promise<StorageRef[]> {
    if (this.#zones !== null && !this.#zones.has(location.zone)) return Promise.reject(new StorageError("zone_unavailable"));
    const prefix = location.zone === "files" ? `files/${location.area}/` : `${location.zone}/`;
    const refs = [...this.#objects.entries()]
      .filter(([key, entry]) => key.startsWith(prefix) && entry.modifiedAt.getTime() < before.getTime())
      .map(([key]) => parseStorageRef(key))
      .sort((a, b) => a.key.localeCompare(b.key));
    return Promise.resolve(refs);
  }
}
