import path from "node:path";
import { startTestDatabase, type TestDatabase, withClient } from "@crm/db/testing";
import {
  buildNextApp,
  cspNonce,
  htmlAttributes,
  inlineHeadScripts,
  type RunningNextServer,
  scriptsWithoutNonce,
  scriptTags,
  startStandaloneServer,
} from "@crm/web/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import en from "../../messages/en.json" with { type: "json" };

// The production standalone server of apps/public: framing limited to PUBLIC_FRAME_ANCESTORS, nonce CSP on every
// page, server-rendered 404 and probes against a real database connected as crm_public.

const appDir = path.resolve(import.meta.dirname, "../..");
const FRAME_ANCESTORS = "self https://forms.example.no, https://*.example.com";
const EXPECTED_FRAME_ANCESTORS = "frame-ancestors 'self' https://forms.example.no https://*.example.com";
let db: TestDatabase;
let server: RunningNextServer;

beforeAll(async () => {
  [db] = await Promise.all([startTestDatabase(), buildNextApp(appDir)]);
  server = await startStandaloneServer(appDir, { ...db.env, PUBLIC_FRAME_ANCESTORS: FRAME_ANCESTORS });
});

afterAll(async () => {
  await server.stop();
  await db.stop();
});

function get(pathname: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${server.origin}${pathname}`, { redirect: "manual", headers });
}

async function attributes(pathname: string): Promise<Record<string, string>> {
  const response = await get(pathname);
  expect(response.status, server.output()).toBe(200);
  return htmlAttributes(await response.text());
}

function frameAncestors(response: Response): string[] {
  const csp = response.headers.get("content-security-policy") ?? "";
  return csp
    .split(";")
    .map((directive) => directive.trim())
    .filter((directive) => directive.startsWith("frame-ancestors"));
}

describe("public pages", () => {
  it("may be framed only by PUBLIC_FRAME_ANCESTORS", async () => {
    const response = await get("/nb");
    expect(response.status, server.output()).toBe(200);
    const csp = response.headers.get("content-security-policy") ?? "";
    expect(frameAncestors(response)).toEqual([EXPECTED_FRAME_ANCESTORS]);
    expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(csp).not.toContain("unsafe-eval");
    // Embeddable by design: the legacy X-Frame-Options would block allowed parents.
    expect(response.headers.get("x-frame-options")).toBeNull();
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    // HSTS belongs to the TLS edge only (Caddy, D19).
    expect(response.headers.has("strict-transport-security")).toBe(false);
  });

  it("chooses the language by URL: /nb and /en (en-GB); a bare / goes by Accept-Language, without cookies", async () => {
    expect(await attributes("/nb")).toMatchObject({ lang: "nb", "data-theme": "system" });
    expect(await attributes("/en")).toMatchObject({ lang: "en-GB", "data-theme": "system" });
    const english = await get("/", { "accept-language": "en-US,en;q=0.9" });
    expect(english.status).toBe(307);
    expect(new URL(english.headers.get("location") ?? "", server.origin).pathname).toBe("/en");
    const norwegian = await get("/?theme=dark");
    expect(new URL(norwegian.headers.get("location") ?? "", server.origin).pathname).toBe("/nb");
    expect(new URL(norwegian.headers.get("location") ?? "", server.origin).search).toBe("?theme=dark");
    for (const response of [english, norwegian, await get("/nb"), await get("/en/unknown")]) {
      expect(response.headers.get("set-cookie")).toBeNull();
    }
  });

  it("takes the theme from ?theme through the internal [theme] segment, whitelisted", async () => {
    expect(await attributes("/en?theme=dark")).toMatchObject({ lang: "en-GB", "data-theme": "dark" });
    expect(await attributes("/nb?theme=light")).toMatchObject({ lang: "nb", "data-theme": "light" });
    expect(await attributes("/nb?theme=purple")).toMatchObject({ "data-theme": "system" });
    // The internal segment is not reachable from outside: /nb/dark is just an unknown page.
    expect((await get("/nb/dark")).status).toBe(404);
  });

  it.each(["/nb", "/en?theme=dark", "/en/unknown"])("%s: every script carries the header nonce; no theme script", async (url) => {
    const response = await get(url);
    const nonce = cspNonce(response) ?? "";
    const html = await response.text();
    expect(nonce).not.toBe("");
    expect(scriptTags(html).length).toBeGreaterThan(0);
    expect(scriptsWithoutNonce(html, nonce)).toEqual([]);
    expect(inlineHeadScripts(html)).toEqual([]);
    expect(html).not.toContain("localStorage");
  });

  it.each(["/t/a.b.c", "/en/x.y", "/nb/t/eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl"])(
    "%s (dotted path) still gets the page CSP and frame-ancestors",
    async (url) => {
      expect(frameAncestors(await get(url))).toEqual([EXPECTED_FRAME_ANCESTORS]);
    },
  );

  it("renders the localized, themed 404 on the server (expired or invalid links)", async () => {
    const response = await get("/en/t/a.b.c?theme=dark");
    expect(response.status).toBe(404);
    const html = await response.text();
    expect(htmlAttributes(html)).toMatchObject({ lang: "en-GB", "data-theme": "dark" });
    expect(html).toContain(en.notFound.title);
    const norwegian = await get("/nb/unknown");
    expect(norwegian.status).toBe(404);
    expect(htmlAttributes(await norwegian.text())).toMatchObject({ lang: "nb", "data-theme": "system" });
  });
});

describe("public probes", () => {
  it("healthz is 200 and never touches the database", async () => {
    const health = await get("/api/healthz");
    expect(health.status).toBe(200);
    expect(health.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  });

  it("readyz is 200 as crm_public with the database and 503 within 5 s once it is unreachable", async () => {
    const ready = await get("/api/readyz");
    expect(ready.status, server.output()).toBe(200);
    expect(await ready.json()).toEqual({ status: "ok" });
    expect(ready.headers.get("cache-control")).toBe("no-store");
    const users = await withClient(db.urls.admin, async (admin) => {
      const result = await admin.query<{ usename: string }>(
        "select distinct usename from pg_stat_activity where application_name = 'crm-public'",
      );
      return result.rows.map((row) => row.usename);
    });
    expect(users).toEqual(["crm_public"]);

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
    expect((await get("/api/healthz")).status).toBe(200);
  });
});

describe("public startup", () => {
  it("exits with config.invalid instead of serving when configuration is incomplete", async () => {
    await expect(startStandaloneServer(appDir, { APP_ENV: "prod" })).rejects.toThrow(/config\.invalid/);
  });
});
