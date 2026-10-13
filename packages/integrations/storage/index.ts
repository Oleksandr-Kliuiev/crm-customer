// File storage on server volumes (D20): zones inbox-public / inbox-staff / quarantine / files behind StoragePort.
// `LocalVolumeStorage` is the only real adapter (Docker volumes in the stack, `.data/` with `pnpm dev`).
export {
  assertStorageRef,
  type ByteSource,
  FILES_AREAS,
  type FilesArea,
  formatStorageRef,
  type InboxZone,
  isSha256Hex,
  isStorageError,
  type MoveOptions,
  type OpenedObject,
  parseStorageRef,
  STORAGE_ERROR_CODES,
  STORAGE_KEY,
  STORAGE_ZONES,
  type StorageErrorCode,
  StorageError,
  type StorageLocation,
  type StoragePort,
  type StorageRef,
  type StorageZone,
  type StoredObject,
  type WriteOptions,
} from "./port.ts";
export { LocalVolumeStorage, type LocalVolumeStorageOptions } from "./adapter.ts";
export { FakeStorage } from "./fake.ts";
