/**
 * Context budget: active source, test and stylesheet files must stay within 700 lines
 * (AGENTS.md "Размер и границы"). Generated and vendored files are excluded.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const LINE_LIMIT = 700;

const BUDGETED_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".css",
  ".scss",
]);

/** Generated or third-party paths that are never edited by hand. */
const EXCLUDED = [
  /(^|\/)node_modules\//,
  /(^|\/)\.next\//,
  /(^|\/)dist\//,
  /(^|\/)coverage\//,
  /(^|\/)migrations\/meta\//,
  /(^|\/)next-env\.d\.ts$/,
];

const WALK_SKIP = new Set(["node_modules", ".git", ".next", "dist", "coverage", ".turbo"]);

export interface BudgetViolation {
  readonly file: string;
  readonly lines: number;
}

export function countLines(content: string): number {
  if (content === "") return 0;
  const newlines = content.split("\n").length - 1;
  return content.endsWith("\n") ? newlines : newlines + 1;
}

export function isBudgeted(relativePath: string): boolean {
  const posix = relativePath.split(path.sep).join("/");
  return BUDGETED_EXTENSIONS.has(path.extname(posix)) && !EXCLUDED.some((pattern) => pattern.test(posix));
}

function gitFiles(root: string): string[] | null {
  try {
    const inside = execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    if (inside.trim() !== "true") return null;
    // Tracked files plus new files that are not ignored, so the budget applies before the first commit.
    const output = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    return output.split("\0").filter((file) => file !== "");
  } catch {
    return null;
  }
}

function walkFiles(root: string, relative = ""): string[] {
  const entries = readdirSync(path.join(root, relative), { withFileTypes: true });
  return entries.flatMap((entry) => {
    const child = relative === "" ? entry.name : `${relative}/${entry.name}`;
    if (entry.isDirectory()) return WALK_SKIP.has(entry.name) ? [] : walkFiles(root, child);
    return entry.isFile() ? [child] : [];
  });
}

/** Git-visible files (tracked and new, not ignored) in a work tree, otherwise a directory walk. */
export function listRepoFiles(root: string): string[] {
  return gitFiles(root) ?? walkFiles(root);
}

/** Files under `root` subject to the budget. */
export function listBudgetedFiles(root: string): string[] {
  return listRepoFiles(root).filter(isBudgeted).sort();
}

export function findViolations(root: string, limit = LINE_LIMIT): BudgetViolation[] {
  const violations: BudgetViolation[] = [];
  for (const file of listBudgetedFiles(root)) {
    let content: string;
    try {
      content = readFileSync(path.join(root, file), "utf8");
    } catch {
      continue; // Deleted in the work tree but still in the index.
    }
    const lines = countLines(content);
    if (lines > limit) violations.push({ file, lines });
  }
  return violations;
}

export function formatViolations(violations: readonly BudgetViolation[], limit = LINE_LIMIT): string {
  return violations.map((violation) => `${violation.file}: ${violation.lines} lines (limit ${limit})`).join("\n");
}
