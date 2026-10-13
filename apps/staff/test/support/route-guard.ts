import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

/**
 * Static analysis behind the invariant-1 route test (apps/staff/src/app/routes.test.ts): which files Next.js turns
 * into request entry points, which exported functions it calls per request, and whether each calls a guard.
 */

/** Rendering conventions and route handlers in every extension Next.js accepts by default (no `pageExtensions`). */
export const ROUTE_FILE = /^(page|layout|template|default)\.(tsx|ts|jsx|js|mdx)$|^route\.(tsx|ts|jsx|js)$/;
/** Metadata route handlers (sitemap, robots, manifest, generated icons and images): code, so per-request entries. */
export const METADATA_ROUTE_FILE =
  /^(sitemap|robots|manifest|icon\d*|apple-icon\d*|opengraph-image\d*|twitter-image\d*)\.(tsx|ts|jsx|js)$/;
export const SOURCE_FILE = /\.(tsx|ts|jsx|js|mdx)$/;

export const GUARD_CALL = new Set(["requireUser", "requireUserFor", "requireApiUser"]);
const HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);
/** Per-request exports of pages and layouts besides the component. */
const METADATA_EXPORTS = new Set(["generateMetadata", "generateViewport", "generateImageMetadata", "generateSitemaps"]);
/**
 * Calls a metadata export may make without a guard: translations, the locale and device cookies. Anything else
 * (a database, a session, a fetch) needs `requireUser()` first.
 */
const DATA_FREE_CALLS = new Set(["getTranslations", "getLocale", "readDevicePreferences", "themeViewport"]);

export interface EntryPoint {
  readonly name: string;
  /** The function Next.js calls; null when the export cannot be resolved to a local function (always a failure). */
  readonly node: ts.Node | null;
}

export function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return SOURCE_FILE.test(entry.name) && !/\.test\.[jt]sx?$/.test(entry.name) ? [full] : [];
  });
}

export function parseCode(file: string, code: string): ts.SourceFile {
  return ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

export function parse(file: string): ts.SourceFile {
  return parseCode(file, readFileSync(file, "utf8"));
}

export function callsGuard(node: ts.Node): boolean {
  let found = false;
  const visit = (child: ts.Node): void => {
    if (found) return;
    if (ts.isCallExpression(child) && ts.isIdentifier(child.expression) && GUARD_CALL.has(child.expression.text)) {
      found = true;
      return;
    }
    ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
}

/** True when every call inside `node` is a data-free helper or a function bound locally (e.g. `t` from translations). */
export function isDataFree(node: ts.Node): boolean {
  const locals = new Set<string>();
  const calls: ts.CallExpression[] = [];
  const visit = (child: ts.Node): void => {
    if (ts.isVariableDeclaration(child) && ts.isIdentifier(child.name)) locals.add(child.name.text);
    if (ts.isVariableDeclaration(child) && ts.isObjectBindingPattern(child.name)) {
      for (const element of child.name.elements) if (ts.isIdentifier(element.name)) locals.add(element.name.text);
    }
    if (ts.isCallExpression(child)) calls.push(child);
    ts.forEachChild(child, visit);
  };
  visit(node);
  return calls.every(
    (call) =>
      ts.isIdentifier(call.expression) &&
      (DATA_FREE_CALLS.has(call.expression.text) || locals.has(call.expression.text)),
  );
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((modifier) => modifier.kind === kind);
}

/** Top-level functions and `const x = <function>` of the file, by local name. */
function localFunctions(source: ts.SourceFile): Map<string, ts.Node> {
  const found = new Map<string, ts.Node>();
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name !== undefined) found.set(statement.name.text, statement);
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name) && declaration.initializer !== undefined) {
          found.set(declaration.name.text, declaration.initializer);
        }
      }
    }
  }
  return found;
}

/**
 * Every runtime export of a module with the function it resolves to. Covers `export function`, `export const`,
 * `export default function`, `export default name`, `export { a, b as GET }`; re-exports (`export … from`),
 * `export *` and destructured exports resolve to null. Type-only exports are skipped.
 */
export function exportedBindings(source: ts.SourceFile): EntryPoint[] {
  const locals = localFunctions(source);
  const found: EntryPoint[] = [];
  for (const statement of source.statements) {
    if (ts.isExportDeclaration(statement)) {
      if (statement.isTypeOnly) continue;
      const clause = statement.exportClause;
      if (statement.moduleSpecifier !== undefined || clause === undefined || !ts.isNamedExports(clause)) {
        found.push({ name: clause !== undefined && ts.isNamedExports(clause) ? "re-export" : "export *", node: null });
        continue;
      }
      for (const element of clause.elements) {
        if (element.isTypeOnly) continue;
        const local = (element.propertyName ?? element.name).getText(source);
        found.push({ name: element.name.text, node: locals.get(local) ?? null });
      }
      continue;
    }
    if (ts.isExportAssignment(statement)) {
      const target = statement.expression;
      found.push({ name: "default", node: ts.isIdentifier(target) ? (locals.get(target.text) ?? null) : target });
      continue;
    }
    if (!hasModifier(statement, ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isFunctionDeclaration(statement)) {
      const isDefault = hasModifier(statement, ts.SyntaxKind.DefaultKeyword);
      found.push({ name: isDefault ? "default" : (statement.name?.text ?? "default"), node: statement });
    }
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) {
          found.push({ name: declaration.name.getText(source), node: null });
          continue;
        }
        found.push({ name: declaration.name.text, node: declaration.initializer ?? null });
      }
    }
  }
  return found;
}

/** Exports that Next.js calls per request, by kind of file. Route segment config (`dynamic`, …) is not a call. */
export function entryPoints(source: ts.SourceFile, kind: "component" | "route" | "actions"): EntryPoint[] {
  const all = exportedBindings(source);
  if (kind === "actions") return all;
  if (kind === "route") return all.filter((entry) => HTTP_METHODS.has(entry.name) || entry.node === null);
  return all.filter((entry) => entry.name === "default" || entry.node === null);
}

/** Per-request metadata exports (generateMetadata, generateViewport, …) of a page or layout. */
export function metadataEntryPoints(source: ts.SourceFile): EntryPoint[] {
  return exportedBindings(source).filter((entry) => METADATA_EXPORTS.has(entry.name));
}

export function unguarded(entries: readonly EntryPoint[]): string[] {
  return entries.filter((entry) => entry.node === null || !callsGuard(entry.node)).map((entry) => entry.name);
}

export function hasUseServerDirective(source: ts.SourceFile): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression) && node.expression.text === "use server") {
      found = true;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
