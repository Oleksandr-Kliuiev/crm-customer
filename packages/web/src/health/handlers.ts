import { CORRELATION_HEADER, correlationIdFrom, type Logger, runWithCorrelationId } from "@crm/core/platform";
import { pingDatabase } from "@crm/db";
import type pg from "pg";

/**
 * Probe handlers for `/api/healthz` (liveness, no I/O) and `/api/readyz` (database ping).
 * Bodies carry only a status (S1-contracts §5): no versions, hosts or error details.
 */
export type ProbeStatus = "ok" | "unavailable";

const DEFAULT_TIMEOUT_MS = 2_000;
/** Probe results are reused this long, so a flood of readiness requests costs at most one ping per interval. */
const DEFAULT_CACHE_MS = 2_000;

function probeResponse(status: ProbeStatus, correlationId?: string): Response {
  const headers = new Headers({ "cache-control": "no-store" });
  if (correlationId !== undefined) headers.set(CORRELATION_HEADER, correlationId);
  return Response.json({ status }, { status: status === "ok" ? 200 : 503, headers });
}

export function healthz(): Response {
  return probeResponse("ok");
}

export interface ReadinessDeps {
  /** Lazily creates the app's pool; may throw when configuration is invalid. */
  readonly getPool: () => pg.Pool;
  readonly logger: Logger;
  readonly timeoutMs?: number;
  /** How long a result is reused; concurrent probes always share one in-flight ping. */
  readonly cacheMs?: number;
  readonly now?: () => number;
}

async function pingWithin(pool: pg.Pool, timeoutMs: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => {
      resolve(false);
    }, timeoutMs);
  });
  try {
    return await Promise.race([pingDatabase(pool, timeoutMs), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * `/api/readyz` handler. Probes are unauthenticated and the public pool is tiny (S1-contracts §6), so concurrent
 * requests share one in-flight ping and a result is cached for `cacheMs`: probe floods cannot exhaust the pool.
 */
export function createReadyzHandler(deps: ReadinessDeps): (request: Request) => Promise<Response> {
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cacheMs = deps.cacheMs ?? DEFAULT_CACHE_MS;
  const now = deps.now ?? Date.now;
  let cached: { readonly ready: boolean; readonly at: number } | undefined;
  let inflight: Promise<boolean> | undefined;

  async function ping(): Promise<boolean> {
    let ready = false;
    try {
      ready = await pingWithin(deps.getPool(), timeoutMs);
    } catch (error) {
      deps.logger.error("readiness.check_failed", { error });
    }
    if (!ready) deps.logger.warn("readiness.database_unavailable");
    cached = { ready, at: now() };
    return ready;
  }

  function check(): Promise<boolean> {
    if (cached !== undefined && now() - cached.at < cacheMs) return Promise.resolve(cached.ready);
    inflight ??= ping().finally(() => {
      inflight = undefined;
    });
    return inflight;
  }

  return (request) => {
    const correlationId = correlationIdFrom(request.headers.get(CORRELATION_HEADER));
    return runWithCorrelationId(correlationId, async () =>
      probeResponse((await check()) ? "ok" : "unavailable", correlationId),
    );
  };
}
