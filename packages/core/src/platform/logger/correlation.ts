import { AsyncLocalStorage } from "node:async_hooks";
import { uuidv7 } from "../ids.ts";

/** Header used to propagate the correlation id between apps and to clients. */
export const CORRELATION_HEADER = "x-correlation-id";

const SAFE_ID = /^[A-Za-z0-9._:-]{8,128}$/;
const storage = new AsyncLocalStorage<string>();

/** Runs `fn` with the given correlation id bound to every log line written inside it. */
export function runWithCorrelationId<T>(correlationId: string, fn: () => T): T {
  return storage.run(correlationId, fn);
}

export function getCorrelationId(): string | undefined {
  return storage.getStore();
}

/**
 * Accepts an incoming correlation id only when it is a short opaque token; anything else
 * (free text, possibly personal data) is replaced with a fresh id.
 */
export function correlationIdFrom(incoming: string | null | undefined): string {
  return typeof incoming === "string" && SAFE_ID.test(incoming) ? incoming : uuidv7();
}
