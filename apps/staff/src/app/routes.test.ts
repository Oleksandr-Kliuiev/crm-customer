import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  entryPoints,
  hasUseServerDirective,
  isDataFree,
  METADATA_ROUTE_FILE,
  metadataEntryPoints,
  parse,
  parseCode,
  ROUTE_FILE,
  unguarded,
  walk,
} from "../../test/support/route-guard.ts";

/**
 * Invariant 1 and backlog item 2: every page, layout, template, route handler and server action of apps/staff calls
 * `requireUser()` (or `requireUserFor` / `requireApiUser`, which build on it) unless it is on the allowlist of
 * S1-contracts §5. Metadata exports (generateMetadata, generateViewport) either call the guard or are data-free.
 * Server actions live only in `actions.ts` files.
 */
const APP_DIR = import.meta.dirname;
const SRC_DIR = path.dirname(APP_DIR);

/** Route files that run without a session, with the reason (S1-contracts §5). */
const ALLOWLIST: Readonly<Record<string, string>> = {
  "layout.tsx": "root document: <html> attributes and message provider only, no data; wraps the sign-in page",
  "api/healthz/route.ts": "liveness probe, status only",
  "api/readyz/route.ts": "readiness probe, status only",
  "api/auth/[...all]/route.ts": "Better Auth: OIDC state, PKCE, issuer and signature checks",
  "sign-in/page.tsx": "sign-in page, no data",
};

const appFiles = walk(APP_DIR).map((file) => path.relative(APP_DIR, file).split(path.sep).join("/"));
const routeFiles = appFiles.filter((file) => ROUTE_FILE.test(path.posix.basename(file)));
const pageFiles = routeFiles.filter((file) => !/(^|\/)route\.[jt]sx?$/.test(file));
const actionFiles = walk(SRC_DIR).filter((file) => path.basename(file) === "actions.ts");

describe("staff route guard (invariant 1)", () => {
  it("finds the route files", () => {
    expect(routeFiles).toEqual(expect.arrayContaining(["(staff)/page.tsx", "api/auth/[...all]/route.ts"]));
  });

  it("guards file downloads like any other handler (S1-contracts §5: not on the allowlist)", () => {
    expect(routeFiles).toContain("api/documents/[id]/route.ts");
    expect(ALLOWLIST).not.toHaveProperty(["api/documents/[id]/route.ts"]);
    const entries = entryPoints(parse(path.join(APP_DIR, "api/documents/[id]/route.ts")), "route");
    expect(entries.map((entry) => entry.name)).toEqual(["GET"]);
    expect(unguarded(entries)).toEqual([]);
  });

  it("keeps the allowlist free of stale entries", () => {
    expect(Object.keys(ALLOWLIST).filter((file) => !appFiles.includes(file))).toEqual([]);
  });

  it("has no metadata route handlers (sitemap, robots, manifest, generated images) outside the allowlist", () => {
    const offenders = appFiles.filter((file) => METADATA_ROUTE_FILE.test(path.posix.basename(file)));
    expect(offenders.filter((file) => !(file in ALLOWLIST))).toEqual([]);
  });

  it.each(routeFiles.filter((file) => !(file in ALLOWLIST)))("%s calls requireUser in every entry point", (file) => {
    const source = parse(path.join(APP_DIR, file));
    const kind = /(^|\/)route\.[jt]sx?$/.test(file) ? "route" : "component";
    const entries = entryPoints(source, kind);
    expect(entries.length, `${file} exports no ${kind} entry point`).toBeGreaterThan(0);
    expect(unguarded(entries)).toEqual([]);
  });

  it.each(pageFiles)("%s: metadata exports call requireUser or read no data", (file) => {
    const entries = metadataEntryPoints(parse(path.join(APP_DIR, file)));
    const offenders = entries.filter((entry) => unguarded([entry]).length > 0 && !(entry.node !== null && isDataFree(entry.node)));
    expect(offenders.map((entry) => entry.name)).toEqual([]);
  });

  it("declares server actions only in actions.ts files", () => {
    const offenders = walk(SRC_DIR)
      .filter((file) => path.basename(file) !== "actions.ts" && hasUseServerDirective(parse(file)))
      .map((file) => path.relative(SRC_DIR, file));
    expect(offenders).toEqual([]);
  });

  it.each(actionFiles.map((file) => path.relative(SRC_DIR, file)))("%s: every export calls requireUser", (file) => {
    const entries = entryPoints(parse(path.join(SRC_DIR, file)), "actions");
    expect(entries.length, `${file} exports no action`).toBeGreaterThan(0);
    expect(unguarded(entries)).toEqual([]);
  });
});

describe("guard detection", () => {
  const unguardedIn = (code: string, kind: "component" | "route" | "actions") =>
    unguarded(entryPoints(parseCode("x.tsx", code), kind));

  it("accepts a page that calls the guard and rejects one that only imports it", () => {
    expect(unguardedIn("export default async function P() { await requireUser(); return null; }", "component")).toEqual(
      [],
    );
    expect(unguardedIn("import { requireUser } from 'x'; export default function P() { return null; }", "component")).toEqual(
      ["default"],
    );
  });

  it("follows `export default name` and `export { fn as default }`", () => {
    expect(unguardedIn("function P() { return null; } export default P;", "component")).toEqual(["default"]);
    expect(unguardedIn("async function P() { await requireUser(); } export { P as default };", "component")).toEqual([]);
  });

  it("checks actions exported through `export { fn }`, `export default` and re-exports", () => {
    const code = `"use server"; async function revoke(id) { return id; } export { revoke };
      export const other = async () => { await requireUser(); };`;
    expect(unguardedIn(code, "actions")).toEqual(["revoke"]);
    expect(unguardedIn("async function a() {} export default a;", "actions")).toEqual(["default"]);
    expect(unguardedIn("export { a } from './elsewhere';", "actions")).toEqual(["re-export"]);
    expect(unguardedIn("export * from './elsewhere';", "actions")).toEqual(["export *"]);
  });

  it("checks route handlers exported under an alias or by destructuring", () => {
    expect(unguardedIn("function handle() { return new Response(); } export { handle as GET };", "route")).toEqual([
      "GET",
    ]);
    expect(unguardedIn("export const { GET, POST } = toHandler();", "route")).toEqual(["{ GET, POST }"]);
  });

  it("recognises every route file extension Next.js serves and the metadata routes", () => {
    for (const name of ["page.ts", "page.jsx", "page.js", "page.mdx", "layout.ts", "route.tsx", "route.js"]) {
      expect(ROUTE_FILE.test(name), name).toBe(true);
    }
    for (const name of ["sitemap.ts", "robots.js", "manifest.ts", "icon.tsx", "opengraph-image.tsx", "icon2.tsx"]) {
      expect(METADATA_ROUTE_FILE.test(name), name).toBe(true);
    }
    expect(ROUTE_FILE.test("page-header.tsx")).toBe(false);
  });

  it("treats metadata that only translates as data-free and anything else as needing the guard", () => {
    const metadata = (code: string) => {
      const [entry] = metadataEntryPoints(parseCode("x.tsx", code));
      return entry === undefined || entry.node === null ? null : isDataFree(entry.node);
    };
    expect(
      metadata("export async function generateMetadata() { const t = await getTranslations('a'); return { title: t('x') }; }"),
    ).toBe(true);
    expect(
      metadata("export async function generateMetadata() { const u = await getDatabase().query(); return { title: u }; }"),
    ).toBe(false);
  });
});
