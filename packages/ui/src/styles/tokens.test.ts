import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");

function declarations(block: string): string[] {
  return block
    .split(";")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("--"));
}

function blockAfter(marker: string): string {
  const start = css.indexOf(marker);
  if (start === -1) throw new Error(`missing ${marker}`);
  const open = start + marker.length;
  return css.slice(open, css.indexOf("}", open));
}

describe("theme tokens", () => {
  it("apply the same dark tokens for `.dark` and for the system preference without `.light`", () => {
    const explicit = declarations(blockAfter("\n.dark {"));
    const system = declarations(blockAfter(":root:not(.light) {"));
    expect(explicit.length).toBeGreaterThan(10);
    expect(system).toEqual(explicit);
  });

  it("define every light token in dark mode too", () => {
    const names = (decls: string[]) => decls.map((decl) => decl.slice(0, decl.indexOf(":")));
    const light = names(declarations(blockAfter(":root {"))).filter((name) => name !== "--radius");
    expect(names(declarations(blockAfter("\n.dark {")))).toEqual(light);
  });
});
