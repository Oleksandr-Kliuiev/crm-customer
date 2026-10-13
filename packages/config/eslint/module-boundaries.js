/**
 * ESLint rule `crm/module-boundaries`.
 *
 * Domain modules live in `packages/core/src/<module>/`. Code outside a module may reach it only through
 * its public entry point (`<module>/index.ts`, exposed as `@crm/core/<module>`). The rule reports:
 * - relative imports from one core module into another module's internals;
 * - relative imports into `packages/core/src` from outside the core package;
 * - relative imports from one workspace package (`apps/<name>`, `packages/<name>`) into another one, which would
 *   bypass the target package's `exports`;
 * - deep package imports such as `@crm/core/<module>/<file>`.
 * Cycles between core modules are rejected by `tools/core-module-cycles.test.ts`.
 */
import path from "node:path";

const CORE_SRC = `${path.sep}packages${path.sep}core${path.sep}src${path.sep}`;
const CORE_PACKAGE = "@crm/core/";
const INDEX_NAMES = new Set(["", "index", "index.ts", "index.js"]);

/**
 * @param {string} absolutePath
 * @returns {{ module: string, rest: string } | null} location inside packages/core/src, or null when outside
 */
export function locateInCore(absolutePath) {
  const normalized = path.normalize(absolutePath);
  const at = normalized.lastIndexOf(CORE_SRC);
  if (at === -1) return null;
  const inside = normalized.slice(at + CORE_SRC.length).split(path.sep);
  if (inside.length < 2) return { module: "", rest: inside.join("/") };
  const [module = "", ...rest] = inside;
  return { module, rest: rest.join("/") };
}

const WORKSPACE_PACKAGE = /[\\/](apps|packages)[\\/]([^\\/]+)[\\/]/g;

/**
 * @param {string} absolutePath
 * @returns {string | null} workspace package root such as `apps/staff` or `packages/db`, or null outside them
 */
export function locatePackage(absolutePath) {
  let found = null;
  for (const match of path.normalize(absolutePath).matchAll(WORKSPACE_PACKAGE)) found = `${match[1]}/${match[2]}`;
  return found;
}

/**
 * @param {string} filename absolute path of the importing file
 * @param {string} specifier import source
 * @returns {string | null} message id of the violation, or null when the import is allowed
 */
export function checkImport(filename, specifier) {
  if (specifier.startsWith(CORE_PACKAGE)) {
    const subpath = specifier.slice(CORE_PACKAGE.length).split("/");
    return subpath.length > 1 && !INDEX_NAMES.has(subpath.slice(1).join("/")) ? "deepPackageImport" : null;
  }
  if (!specifier.startsWith(".")) return null;

  const resolved = path.resolve(path.dirname(filename), specifier);
  const sourcePackage = locatePackage(filename);
  const targetPackage = locatePackage(resolved);
  const target = locateInCore(resolved);
  const source = locateInCore(filename);
  if (sourcePackage !== null && targetPackage !== null && sourcePackage !== targetPackage) {
    return target === null ? "crossPackageRelative" : "outsideIntoCore";
  }
  if (target === null || target.module === "") return null;
  if (source === null) return "outsideIntoCore";
  if (source.module === target.module) return null;
  return INDEX_NAMES.has(target.rest) ? null : "crossModuleInternal";
}

/** @type {import("eslint").Rule.RuleModule} */
export const moduleBoundariesRule = {
  meta: {
    type: "problem",
    docs: { description: "Core modules are reachable only through their index.ts" },
    schema: [],
    messages: {
      crossModuleInternal:
        "Import '{{specifier}}' reaches into another module's internals; import its index.ts instead.",
      outsideIntoCore: "Import '{{specifier}}' bypasses the package boundary; use '@crm/core/<module>'.",
      crossPackageRelative:
        "Import '{{specifier}}' reaches into another workspace package; import it by name ('@crm/<package>').",
      deepPackageImport: "Import '{{specifier}}' is too deep; use '@crm/core/<module>' (its index.ts).",
    },
  },
  create(context) {
    /** @param {import("estree").Node | null | undefined} source */
    function check(source) {
      if (source?.type !== "Literal" || typeof source.value !== "string") return;
      const messageId = checkImport(context.filename, source.value);
      if (messageId !== null) context.report({ node: source, messageId, data: { specifier: source.value } });
    }
    return {
      ImportDeclaration: (node) => { check(node.source); },
      ExportNamedDeclaration: (node) => { check(node.source); },
      ExportAllDeclaration: (node) => { check(node.source); },
      ImportExpression: (node) => { check(node.source); },
    };
  },
};
