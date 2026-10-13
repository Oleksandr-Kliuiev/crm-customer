import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { link, mkdir, open, readdir, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import {
  assertStorageRef,
  type ByteSource,
  type MoveOptions,
  type OpenedObject,
  STORAGE_KEY,
  type StorageLocation,
  type StoragePort,
  type StorageRef,
  StorageError,
  type StorageZone,
  type StoredObject,
  type WriteOptions,
} from "./port.ts";

export interface LocalVolumeStorageOptions {
  /**
   * Directory per zone this process mounts (absolute in the stack; relative paths resolve against the process
   * directory, as with `pnpm dev`); other zones fail with `zone_unavailable`.
   */
  readonly roots: Readonly<Partial<Record<StorageZone, string>>>;
  /** Zones mounted read-only (staff reads `files`): writes, moves and removals fail with `read_only`. */
  readonly readOnly?: readonly StorageZone[];
}

/** Temporary files live inside the zone (same filesystem), so the final rename is atomic. */
const TMP_DIR = ".tmp";

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined;
}

async function syncDirectory(directory: string): Promise<void> {
  const handle = await open(directory, "r");
  try {
    await handle.sync();
  } catch (error) {
    // Some filesystems (and Windows) refuse fsync on directories; the file itself is already synced.
    if (!["EINVAL", "EPERM", "EISDIR", "ENOTSUP"].includes(errorCode(error) ?? "")) throw error;
  } finally {
    await handle.close();
  }
}

async function hashFile(file: string): Promise<StoredObject> {
  const hash = createHash("sha256");
  let size = 0;
  for await (const chunk of createReadStream(file) as AsyncIterable<Buffer>) {
    hash.update(chunk);
    size += chunk.length;
  }
  return { sha256: hash.digest("hex"), size };
}

/**
 * Storage on local volumes (Docker volumes in the stack, `.data/` with `pnpm dev`). Writes go to a temporary file,
 * are fsynced and atomically renamed; objects in `files/signed/` are created with a hard link, which fails instead
 * of replacing an existing object (create-only, like `O_EXCL`).
 */
export class LocalVolumeStorage implements StoragePort {
  readonly #roots: Readonly<Partial<Record<StorageZone, string>>>;
  readonly #readOnly: ReadonlySet<StorageZone>;

  constructor(options: LocalVolumeStorageOptions) {
    for (const root of Object.values(options.roots)) {
      if (root.trim() === "") throw new TypeError("LocalVolumeStorage: zone roots must not be empty");
    }
    this.#roots = { ...options.roots };
    this.#readOnly = new Set(options.readOnly ?? []);
  }

  #root(zone: StorageZone): string {
    const root = this.#roots[zone];
    if (root === undefined) throw new StorageError("zone_unavailable");
    return root;
  }

  #directory(location: StorageLocation): string {
    const root = this.#root(location.zone);
    return location.zone === "files" ? path.join(root, location.area) : root;
  }

  #path(ref: StorageRef): string {
    assertStorageRef(ref);
    return path.join(this.#directory(ref), ref.key);
  }

  #writable(ref: StorageRef): string {
    const file = this.#path(ref);
    if (this.#readOnly.has(ref.zone)) throw new StorageError("read_only");
    return file;
  }

  async write(ref: StorageRef, source: ByteSource, options: WriteOptions = {}): Promise<StoredObject> {
    const file = this.#writable(ref);
    const directory = path.dirname(file);
    const tmpDirectory = path.join(this.#root(ref.zone), TMP_DIR);
    await mkdir(directory, { recursive: true });
    await mkdir(tmpDirectory, { recursive: true });
    const temp = path.join(tmpDirectory, `${ref.key}.${randomUUID()}.part`);
    const handle = await open(temp, "wx", 0o640);
    let committed = false;
    try {
      const hash = createHash("sha256");
      let size = 0;
      for await (const chunk of source) {
        size += chunk.length;
        if (options.maxBytes !== undefined && size > options.maxBytes) throw new StorageError("too_large");
        hash.update(chunk);
        await handle.write(chunk);
      }
      await handle.sync();
      await handle.close();
      if (ref.zone === "files" && ref.area === "signed") {
        try {
          await link(temp, file);
        } catch (error) {
          if (errorCode(error) === "EEXIST") throw new StorageError("exists", { cause: error });
          throw error;
        }
        await unlink(temp);
      } else {
        await rename(temp, file);
      }
      committed = true;
      await syncDirectory(directory);
      return { sha256: hash.digest("hex"), size };
    } finally {
      if (!committed) {
        await handle.close().catch(() => undefined);
        await unlink(temp).catch(() => undefined);
      }
    }
  }

  async open(ref: StorageRef): Promise<OpenedObject> {
    const file = this.#path(ref);
    const info = await this.stat(ref);
    if (info === null) throw new StorageError("not_found");
    return { size: info.size, stream: createReadStream(file) };
  }

  async readHead(ref: StorageRef, bytes: number): Promise<Uint8Array> {
    const file = this.#path(ref);
    let handle;
    try {
      handle = await open(file, "r");
    } catch (error) {
      if (errorCode(error) === "ENOENT") throw new StorageError("not_found", { cause: error });
      throw error;
    }
    try {
      const buffer = Buffer.alloc(bytes);
      const { bytesRead } = await handle.read(buffer, 0, bytes, 0);
      return buffer.subarray(0, bytesRead);
    } finally {
      await handle.close();
    }
  }

  async stat(ref: StorageRef): Promise<{ readonly size: number; readonly modifiedAt: Date } | null> {
    const file = this.#path(ref);
    try {
      const info = await stat(file);
      return info.isFile() ? { size: info.size, modifiedAt: info.mtime } : null;
    } catch (error) {
      if (errorCode(error) === "ENOENT") return null;
      throw error;
    }
  }

  async move(from: StorageRef, to: StorageRef, options: MoveOptions = {}): Promise<StoredObject> {
    const source = this.#writable(from);
    const target = this.#writable(to);
    const opened = await this.open(from);
    let written: StoredObject;
    try {
      written = await this.write(to, opened.stream);
    } finally {
      opened.stream.destroy();
    }
    try {
      if (options.expectedSha256 !== undefined && written.sha256 !== options.expectedSha256) {
        throw new StorageError("hash_mismatch");
      }
      // Re-read the copy from disk: the hash must match what was read from the source.
      const copy = await hashFile(target);
      if (copy.sha256 !== written.sha256 || copy.size !== written.size) throw new StorageError("hash_mismatch");
    } catch (error) {
      await unlink(target).catch(() => undefined);
      throw error;
    }
    await unlink(source);
    await syncDirectory(path.dirname(source));
    return written;
  }

  async remove(ref: StorageRef): Promise<boolean> {
    const file = this.#writable(ref);
    try {
      await unlink(file);
    } catch (error) {
      if (errorCode(error) === "ENOENT") return false;
      throw error;
    }
    await syncDirectory(path.dirname(file));
    return true;
  }

  async listOlderThan(location: StorageLocation, before: Date): Promise<StorageRef[]> {
    const directory = this.#directory(location);
    let names: string[];
    try {
      names = await readdir(directory);
    } catch (error) {
      if (errorCode(error) === "ENOENT") return [];
      throw error;
    }
    const refs: StorageRef[] = [];
    for (const key of names.filter((name) => STORAGE_KEY.test(name)).sort()) {
      const ref: StorageRef = { ...location, key };
      const info = await this.stat(ref);
      if (info !== null && info.modifiedAt.getTime() < before.getTime()) refs.push(ref);
    }
    return refs;
  }
}
