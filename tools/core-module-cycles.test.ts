import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Conventions §3: modules in packages/core/src import each other only through index.ts, and cycles are forbidden.
// The ESLint rule checks the import shape; this test checks the module graph is acyclic.

const CORE_SRC = path.resolve(import.meta.dirname, "../packages/core/src");
const IMPORT = /(?:import|export)\s[^"']*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__int__" ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".test.ts") ? [full] : [];
  });
}

function moduleOf(file: string): string | null {
  const relative = path.relative(CORE_SRC, file);
  if (relative.startsWith("..")) return null;
  const [module, ...rest] = relative.split(path.sep);
  return rest.length > 0 && module !== undefined ? module : null;
}

function coreModuleGraph(): Map<string, Set<string>> {
  const graph = new Map<string, Set<string>>();
  for (const file of sourceFiles(CORE_SRC)) {
    const from = moduleOf(file);
    if (from === null) continue;
    const edges = graph.get(from) ?? new Set<string>();
    graph.set(from, edges);
    for (const match of readFileSync(file, "utf8").matchAll(IMPORT)) {
      const specifier = match[1] ?? match[2] ?? "";
      const to = specifier.startsWith("@crm/core/")
        ? (specifier.split("/")[2] ?? null)
        : specifier.startsWith(".")
          ? moduleOf(path.resolve(path.dirname(file), specifier))
          : null;
      if (to !== null && to !== from) edges.add(to);
    }
  }
  return graph;
}

function findCycle(graph: ReadonlyMap<string, ReadonlySet<string>>): string[] | null {
  const state = new Map<string, "visiting" | "done">();
  const stack: string[] = [];
  const visit = (node: string): string[] | null => {
    if (state.get(node) === "done") return null;
    if (state.get(node) === "visiting") return [...stack.slice(stack.indexOf(node)), node];
    state.set(node, "visiting");
    stack.push(node);
    for (const next of graph.get(node) ?? []) {
      const cycle = visit(next);
      if (cycle !== null) return cycle;
    }
    stack.pop();
    state.set(node, "done");
    return null;
  };
  for (const node of graph.keys()) {
    const cycle = visit(node);
    if (cycle !== null) return cycle;
  }
  return null;
}

describe("core module graph", () => {
  it("detects a cycle in a synthetic graph", () => {
    const graph = new Map([
      ["a", new Set(["b"])],
      ["b", new Set(["c"])],
      ["c", new Set(["a"])],
    ]);
    expect(findCycle(graph)).toEqual(["a", "b", "c", "a"]);
    expect(findCycle(new Map([["a", new Set(["b"])]]))).toBeNull();
  });

  it("has no cycles between modules in packages/core/src", () => {
    const graph = coreModuleGraph();
    expect(graph.has("platform")).toBe(true);
    expect(findCycle(graph)).toBeNull();
  });
});
