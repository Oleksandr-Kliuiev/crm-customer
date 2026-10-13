import path from "node:path";
import { startTestDatabase, type TestDatabase, withClient } from "@crm/db/testing";
import {
  buildNextApp,
  cspNonce,
  hasThemeBootInHead,
  type RunningNextServer,
  scriptsWithoutNonce,
  scriptTags,
  startStandaloneServer,
} from "@crm/web/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import en from "../../messages/en.json" with { type: "json" };

// The production standalone server of apps/staff: security headers (conventions §5) and probes (contracts §5).

const appDir = path.resolve(import.meta.dirname, "../..");
let db: TestDatabase;
let server: RunningNextServer;

beforeAll(async () => {
  [db] = await Promise.all([startTestDatabase(), buildNextApp(appDir)]);
  server = await startStandaloneServer(appDir, db.env);
});

afterAll(async () => {
  await server.stop();
  await db.stop();
});

function get(pathname: string): Promise<Response> {
  return fetch(`${server.origin}${pathname}`, { redirect: "manual" });
}

describe("staff pages", () => {
  it("can never be framed and get a fresh CSP nonce per request", async () => {
    const first = await get("/");
    const second = await get("/");
    expect(first.status, server.output()).toBe(200);
    const csp = first.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(csp).not.toContain("unsafe-eval");
    expect(first.headers.get("x-frame-options")).toBe("DENY");
    expect(first.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(first.headers.get("x-content-type-options")).toBe("nosniff");
    expect(first.headers.get("strict-transport-security")).toContain("max-age=");
    expect(cspNonce(second)).not.toBe(cspNonce(first));
  });

  it("serve Norwegian bokmål at / and English at /en", async () => {
    expect(await (await get("/")).text()).toMatch(/<html[^>]*lang="nb"/);
    expect(await (await get("/en")).text()).toMatch(/<html[^>]*lang="en"/);
  });

  it.each(["/", "/en", "/en/unknown"])("%s: every script carries the header nonce; theme boots in <head>", async (url) => {
    const response = await get(url);
    const nonce = cspNonce(response) ?? "";
    const html = await response.text();
    expect(nonce).not.toBe("");
    expect(scriptTags(html).length).toBeGreaterThan(0);
    expect(scriptsWithoutNonce(html, nonce)).toEqual([]);
    expect(hasThemeBootInHead(html, nonce)).toBe(true);
  });

  it.each(["/t/a.b.c", "/en/x.y", "/nb/eyJhbGciOi.eyJzdWIiOi.c2ln"])("%s (dotted path) still gets the page CSP", async (url) => {
    const response = await get(url);
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
  });

  it("renders the localized 404 on the server", async () => {
    const response = await get("/en/unknown");
    expect(response.status).toBe(404);
    const html = await response.text();
    expect(html).toMatch(/<html[^>]*lang="en"/);
    expect(html).toContain(en.notFound.title);
    expect(await (await get("/unknown")).text()).toMatch(/<html[^>]*lang="nb"/);
  });
});

describe("staff probes", () => {
  it("healthz is 200 without touching the database", async () => {
    const response = await get("/api/healthz");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("readyz is 200 as crm_staff with the database and 503 within 5 s once it is unreachable", async () => {
    const ready = await get("/api/readyz");
    expect(ready.status, server.output()).toBe(200);
    expect(await ready.json()).toEqual({ status: "ok" });
    const users = await withClient(db.urls.admin, async (admin) => {
      const result = await admin.query<{ usename: string }>(
        "select distinct usename from pg_stat_activity where application_name = 'crm-staff'",
      );
      return result.rows.map((row) => row.usename);
    });
    expect(users).toEqual(["crm_staff"]);

    await db.stop();
    const started = Date.now();
    let unavailable = await get("/api/readyz");
    // Probe results are cached for a moment (probe-flood protection), so poll.
    while (unavailable.status === 200 && Date.now() - started < 5_000) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      unavailable = await get("/api/readyz");
    }
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ status: "unavailable" });
    expect(Date.now() - started).toBeLessThan(5_000);
    expect((await get("/api/healthz")).status).toBe(200);
  });
});

describe("staff startup", () => {
  it("exits with config.invalid instead of serving when configuration is incomplete", async () => {
    await expect(startStandaloneServer(appDir, { APP_ENV: "prod" })).rejects.toThrow(/config\.invalid/);
  });
});
