import { createLogger } from "@crm/core/platform";
import type pg from "pg";
import { describe, expect, it } from "vitest";
import { createReadyzHandler, healthz } from "./handlers.ts";

const lines: string[] = [];
const logger = createLogger({ level: "info", service: "test", sink: (line) => lines.push(line) });
const request = () => new Request("http://localhost/api/readyz");

function fakePool(query: () => Promise<unknown>): pg.Pool {
  return { query } as unknown as pg.Pool;
}

describe("probe handlers", () => {
  it("healthz answers 200 with a bare status and no caching", async () => {
    const response = healthz();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("readyz answers 200 when the ping succeeds", async () => {
    const handler = createReadyzHandler({ getPool: () => fakePool(() => Promise.resolve({ rows: [] })), logger });
    const response = await handler(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("x-correlation-id")).toBeTruthy();
  });

  it("readyz answers 503 without details when the database is down", async () => {
    const handler = createReadyzHandler({
      getPool: () => fakePool(() => Promise.reject(new Error("connect ECONNREFUSED 127.0.0.1:5433"))),
      logger,
    });
    const response = await handler(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable" });
  });

  it("readyz answers 503 when the ping hangs past the timeout", async () => {
    const handler = createReadyzHandler({
      getPool: () => fakePool(() => new Promise(() => undefined)),
      logger,
      timeoutMs: 20,
    });
    expect((await handler(request())).status).toBe(503);
  });

  it("readyz answers 503 and logs when the pool cannot be created", async () => {
    lines.length = 0;
    const handler = createReadyzHandler({
      getPool: () => {
        throw new Error("bad config");
      },
      logger,
    });
    expect((await handler(request())).status).toBe(503);
    expect(lines.some((line) => line.includes("readiness.check_failed"))).toBe(true);
  });

  it("readyz shares one in-flight ping between concurrent probes and reuses the result while cached", async () => {
    let pings = 0;
    let release: () => void = () => undefined;
    let clock = 0;
    const handler = createReadyzHandler({
      getPool: () =>
        fakePool(() => {
          pings += 1;
          return new Promise((resolve) => {
            release = () => {
              resolve({ rows: [] });
            };
          });
        }),
      logger,
      cacheMs: 1_000,
      now: () => clock,
    });
    const pending = Array.from({ length: 20 }, () => handler(request()));
    await Promise.resolve();
    release();
    const statuses = (await Promise.all(pending)).map((response) => response.status);
    expect(statuses.every((status) => status === 200)).toBe(true);
    expect(pings).toBe(1);

    clock = 999;
    expect((await handler(request())).status).toBe(200);
    expect(pings).toBe(1);

    clock = 1_000;
    const next = handler(request());
    await Promise.resolve();
    release();
    expect((await next).status).toBe(200);
    expect(pings).toBe(2);
  });
});
