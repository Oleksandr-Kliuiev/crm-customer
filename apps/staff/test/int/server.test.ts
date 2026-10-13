import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { startTestDatabase, type TestDatabase, withClient } from "@crm/db/testing";
import { DEV_CLIENT_ID, DEV_TENANT_ID, devPersona } from "@crm/integrations/graph/dev-directory";
import { callbackUrl, type MockOidc, startMockOidc } from "@crm/oidc-mock";
import {
  buildNextApp,
  cspNonce,
  freePort,
  htmlAttributes,
  inlineHeadScripts,
  type RunningNextServer,
  scriptsWithoutNonce,
  scriptTags,
  startStandaloneServer,
} from "@crm/web/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import en from "../../messages/en.json" with { type: "json" };
import nb from "../../messages/nb.json" with { type: "json" };
import { CookieJar } from "./support/auth-harness.ts";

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

function get(pathname: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${server.origin}${pathname}`, { redirect: "manual", headers });
}

async function attributes(pathname: string, headers: Record<string, string> = {}): Promise<Record<string, string>> {
  return htmlAttributes(await (await get(pathname, headers)).text());
}

describe("staff pages", () => {
  it("can never be framed and get a fresh CSP nonce per request", async () => {
    const first = await get("/sign-in");
    const second = await get("/sign-in");
    expect(first.status, server.output()).toBe(200);
    const csp = first.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(csp).not.toContain("unsafe-eval");
    expect(first.headers.get("x-frame-options")).toBe("DENY");
    expect(first.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(first.headers.get("x-content-type-options")).toBe("nosniff");
    // HSTS belongs to the TLS edge only (Caddy, D19).
    expect(first.headers.has("strict-transport-security")).toBe(false);
    expect(cspNonce(second)).not.toBe(cspNonce(first));
  });

  it("render nb, the system theme and comfortable density by default", async () => {
    expect(await attributes("/sign-in")).toMatchObject({ lang: "nb", "data-theme": "system", "data-density": "comfortable" });
  });

  it("render lang, data-theme and data-density from the preference cookies on the server", async () => {
    const cookie = "crm_locale=en; crm_theme=dark; crm_density=compact";
    expect(await attributes("/sign-in", { cookie })).toMatchObject({
      lang: "en-GB",
      "data-theme": "dark",
      "data-density": "compact",
    });
    expect(await attributes("/sign-in", { cookie: "crm_locale=nb; crm_theme=light" })).toMatchObject({
      lang: "nb",
      "data-theme": "light",
    });
  });

  it("whitelist cookie values and fall back to Accept-Language, then nb", async () => {
    const invalid = { cookie: "crm_locale=de; crm_theme=purple; crm_density=huge" };
    expect(await attributes("/sign-in", invalid)).toMatchObject({
      lang: "nb",
      "data-theme": "system",
      "data-density": "comfortable",
    });
    expect(await attributes("/sign-in", { "accept-language": "en-US,en;q=0.9" })).toMatchObject({ lang: "en-GB" });
    expect(await attributes("/sign-in", { "accept-language": "en-US", cookie: "crm_locale=nb" })).toMatchObject({ lang: "nb" });
  });

  it.each(["/sign-in", "/unknown"])("%s: every script carries the header nonce; no theme script or storage", async (url) => {
    const response = await get(url, { cookie: "crm_theme=dark" });
    const nonce = cspNonce(response) ?? "";
    const html = await response.text();
    expect(nonce).not.toBe("");
    expect(scriptTags(html).length).toBeGreaterThan(0);
    expect(scriptsWithoutNonce(html, nonce)).toEqual([]);
    expect(inlineHeadScripts(html)).toEqual([]);
    expect(html).not.toContain("localStorage");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it.each(["/t/a.b.c", "/en/x.y", "/nb/eyJhbGciOi.eyJzdWIiOi.c2ln"])("%s (dotted path) still gets the page CSP", async (url) => {
    const response = await get(url);
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
  });

  it("renders the localized 404 on the server", async () => {
    const response = await get("/en/unknown", { cookie: "crm_locale=en; crm_theme=dark" });
    expect(response.status).toBe(404);
    const html = await response.text();
    expect(htmlAttributes(html)).toMatchObject({ lang: "en-GB", "data-theme": "dark" });
    expect(html).toContain(en.notFound.title);
    expect(await attributes("/unknown")).toMatchObject({ lang: "nb" });
  });
});

describe("staff sign-in guard", () => {
  it.each([
    ["/", "/sign-in"],
    ["/jury", "/sign-in?next=%2Fjury"],
    ["/admin/audit?action=identity.sign_in", "/sign-in?next=%2Fadmin%2Faudit%3Faction%3Didentity.sign_in"],
    ["/no-access", "/sign-in?next=%2Fno-access"],
  ])("%s redirects to the sign-in page without a session, keeping the return path", async (url, location) => {
    const response = await get(url, { "x-crm-return-path": "//evil.test/" });
    expect(response.status, server.output()).toBe(307);
    expect(new URL(response.headers.get("location") ?? "", server.origin).pathname).toBe("/sign-in");
    const target = response.headers.get("location") ?? "";
    expect(target.endsWith(location), target).toBe(true);
  });

  it("serves only the sign-in, callback and sign-out endpoints of Better Auth", async () => {
    const blocked = await fetch(`${server.origin}/api/auth/update-user`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: server.origin },
      body: JSON.stringify({ roles: ["Admin"] }),
    });
    expect(blocked.status).toBe(404);
    const start = await fetch(`${server.origin}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ provider: "microsoft", callbackURL: "/" }),
    });
    expect(start.status, server.output()).toBe(200);
    const { url } = (await start.json()) as { url: string };
    const authorize = new URL(url);
    expect(authorize.pathname).toMatch(/\/oauth2\/v2\.0\/authorize$/);
    expect(authorize.searchParams.get("scope")).toBe("openid profile email");
    expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");
  });
});

describe("sign-in through the mock Entra ID on the standalone server", () => {
  let mock: MockOidc;
  let app: RunningNextServer;
  const storageDir = mkdtempSync(path.join(tmpdir(), "crm-staff-files-"));

  beforeAll(async () => {
    const port = await freePort();
    const origin = `http://localhost:${String(port)}`;
    mock = await startMockOidc({
      clientSecret: "flow-client-secret",
      redirectUris: [callbackUrl(origin)],
      tenantId: DEV_TENANT_ID,
      clientId: DEV_CLIENT_ID,
    });
    const env = {
      ...db.env,
      BETTER_AUTH_URL: origin,
      ENTRA_AUTHORITY: mock.authority,
      ENTRA_CLIENT_SECRET: "flow-client-secret",
      STORAGE_INBOX_STAFF_DIR: path.join(storageDir, "inbox-staff"),
      STORAGE_FILES_DIR: path.join(storageDir, "files"),
    };
    app = await startStandaloneServer(appDir, env, { port });
  });

  afterAll(async () => {
    await app.stop();
    await mock.stop();
    rmSync(storageDir, { recursive: true, force: true });
  });

  async function signInAs(persona: string): Promise<CookieJar> {
    const jar = new CookieJar();
    const start = await fetch(`${app.origin}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: app.origin },
      body: JSON.stringify({ provider: "microsoft", callbackURL: "/" }),
    });
    expect(start.status, app.output()).toBe(200);
    jar.store(start);
    const authorize = new URL(((await start.json()) as { url: string }).url);
    authorize.searchParams.set("mock_persona", persona);
    const provider = await fetch(authorize, { redirect: "manual" });
    const callback = await fetch(provider.headers.get("location") ?? "", {
      redirect: "manual",
      headers: { cookie: jar.header() },
    });
    expect(callback.status, app.output()).toBe(302);
    expect(callback.headers.get("location")).toBe("/");
    jar.store(callback);
    return jar;
  }

  function page(pathname: string, jar: CookieJar): Promise<Response> {
    return fetch(`${app.origin}${pathname}`, { redirect: "manual", headers: { cookie: jar.header() } });
  }

  it("lets an Advisor into I dag but not into the jury area", async () => {
    const jar = await signInAs("advisor");
    const today = await page("/", jar);
    expect(today.status, app.output()).toBe(200);
    const html = await today.text();
    expect(html).toContain(nb.home.title);
    expect(html).toContain(devPersona("advisor").name);
    expect(html).toContain(`aria-label="${nb.shell.nav.label}"`);
    const jury = await page("/jury", jar);
    expect(jury.status).toBe(307);
    expect(jury.headers.get("location")).toBe("/no-access?action=jury.assignments.view");
    expect((await page("/no-access?action=jury.assignments.view", jar)).status).toBe(200);
  });

  it("serves the admin pages to an Admin and sends an Advisor to the no-access page", async () => {
    const admin = await signInAs("admin");
    const users = await page("/admin/users", admin);
    expect(users.status, app.output()).toBe(200);
    expect(await users.text()).toContain(devPersona("admin").name);
    const audit = await page("/admin/audit?action=identity.sign_in&pageSize=25", admin);
    expect(audit.status, app.output()).toBe(200);
    expect(await audit.text()).toContain(nb.admin.audit.actions.identity_sign_in);
    const advisor = await signInAs("advisor");
    for (const [url, action] of [
      ["/admin/users", "admin.users.view"],
      ["/admin/audit", "admin.audit.view"],
    ] as const) {
      const denied = await page(url, advisor);
      expect(denied.status).toBe(307);
      expect(denied.headers.get("location")).toBe(`/no-access?action=${action}`);
    }
  });

  it("serves clean documents to an Admin only, as attachments with the download headers (S1.3 §6 check 8)", async () => {
    const content = Buffer.from("%PDF-1.7\nclean\n");
    const sha = createHash("sha256").update(content).digest("hex");
    const [clean, pending, failed, tampered] = ["0199a1b2-c3d4-7e5f-8a9b-000000000001", "0199a1b2-c3d4-7e5f-8a9b-000000000002", "0199a1b2-c3d4-7e5f-8a9b-000000000003", "0199a1b2-c3d4-7e5f-8a9b-000000000004"];
    mkdirSync(path.join(storageDir, "files", "files"), { recursive: true });
    writeFileSync(path.join(storageDir, "files", "files", clean), content);
    // Same size, other bytes: changed on disk after the scan.
    writeFileSync(path.join(storageDir, "files", "files", tampered), Buffer.from("%PDF-1.7\nevil!\n"));
    await withClient(db.urls.admin, async (client) => {
      const insert = `insert into documents (id, storage_path, source, sha256, size_bytes, content_type, original_name, status,
          scanned_sha256, scanned_at, failure_reason) values ($1, $2, 'inbox-staff', $3, $4, $5, $6, $7, $8, $9, $10)`;
      await client.query(insert, [clean, `files/files/${clean}`, sha, content.length, "application/pdf", "Søknad.pdf", "clean", sha, new Date(), null]);
      await client.query(insert, [tampered, `files/files/${tampered}`, sha, content.length, "application/pdf", "c.pdf", "clean", sha, new Date(), null]);
      await client.query(insert, [pending, `quarantine/${pending}`, sha, content.length, null, "a.pdf", "pending", null, null, null]);
      await client.query(insert, [failed, `quarantine/${failed}`, sha, content.length, null, "b.pdf", "failed", null, null, "encrypted"]);
    });
    const expectDownloadHeaders = (response: Response) => {
      expect(response.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.has("strict-transport-security")).toBe(false);
    };
    const anonymous = await page(`/api/documents/${clean}`, new CookieJar());
    expect(anonymous.status).toBe(401);
    expectDownloadHeaders(anonymous);

    const admin = await signInAs("admin");
    const download = await page(`/api/documents/${clean}`, admin);
    expect(download.status, app.output()).toBe(200);
    expectDownloadHeaders(download);
    expect(download.headers.get("content-disposition")).toBe("attachment; filename=\"S_knad.pdf\"; filename*=UTF-8''S%C3%B8knad.pdf");
    expect(createHash("sha256").update(Buffer.from(await download.arrayBuffer())).digest("hex")).toBe(sha);
    const scanning = await page(`/api/documents/${pending}`, admin);
    expect(scanning.status).toBe(409);
    expectDownloadHeaders(scanning);
    for (const id of [failed, tampered, "0199a1b2-c3d4-7e5f-8a9b-000000000009", "not-a-uuid"]) {
      expect((await page(`/api/documents/${id}`, admin)).status, id).toBe(404);
    }

    const advisor = await signInAs("advisor");
    const forbidden = await page(`/api/documents/${clean}`, advisor);
    expect(forbidden.status).toBe(403);
    expectDownloadHeaders(forbidden);
  });

  it("starts a jury-only guest on Mine vurderinger", async () => {
    const jar = await signInAs("jury");
    const today = await page("/", jar);
    expect(today.status).toBe(307);
    expect(today.headers.get("location")).toBe("/jury");
    const jury = await page("/jury", jar);
    expect(jury.status).toBe(200);
    expect(await jury.text()).toContain(nb.jury.title);
    // The workspace layout itself refuses jury guests, whatever page below it is requested.
    for (const url of ["/admin", "/admin/users", "/admin/audit", "/does-not-exist-yet"]) {
      const response = await page(url, jar);
      expect([307, 404], url).toContain(response.status);
      // The rendered workspace sidebar, not the message catalogue that every page carries.
      expect(await response.text(), url).not.toContain(`aria-label="${nb.shell.nav.label}"`);
    }
  });

  it("sends a user without roles to the no-access page", async () => {
    const jar = await signInAs("no-role");
    const today = await page("/", jar);
    expect(today.headers.get("location")).toBe("/no-access?action=workspace.enter");
    expect(await (await page("/no-access", jar)).text()).toContain(nb.noAccess.noRoles);
  });

  it("ends the session on sign-out", async () => {
    const jar = await signInAs("viewer");
    const signOut = await fetch(`${app.origin}/api/auth/sign-out`, {
      method: "POST",
      // Same request as the sign-out button.
      headers: { cookie: jar.header(), origin: app.origin, "content-type": "application/json" },
      body: "{}",
    });
    expect(signOut.status).toBe(200);
    const after = await page("/", jar);
    expect(after.status).toBe(307);
    expect(after.headers.get("location")).toMatch(/\/sign-in$/);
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
