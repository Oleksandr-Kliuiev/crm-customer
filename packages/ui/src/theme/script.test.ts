import { describe, expect, it } from "vitest";
import { isThemePreference, THEME_STORAGE_KEY } from "./preference.ts";
import { THEME_BOOT_SCRIPT } from "./script.ts";

interface FakeRoot {
  classes: Set<string>;
  colorScheme: string;
}

const THROWS = Symbol("storage throws");
type Stored = string | null | typeof THROWS;

/** Runs the boot script against a minimal fake browser: storage value (or a throwing storage) and system theme. */
function boot(stored: Stored, systemDark: boolean): FakeRoot {
  const root: FakeRoot = { classes: new Set(), colorScheme: "" };
  const documentElement = {
    classList: {
      toggle: (name: string, force: boolean) => (force ? root.classes.add(name) : root.classes.delete(name)),
    },
    style: {
      set colorScheme(value: string) {
        root.colorScheme = value;
      },
    },
  };
  const localStorage = {
    getItem: (key: string) => {
      if (stored === THROWS) throw new Error("SecurityError");
      return key === THEME_STORAGE_KEY ? stored : null;
    },
  };
  const window = { matchMedia: (query: string) => ({ matches: systemDark && query.includes("dark") }) };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the script is a constant from this package.
  const run = new Function("window", "document", "localStorage", THEME_BOOT_SCRIPT) as (...args: unknown[]) => void;
  run(window, { documentElement }, localStorage);
  return root;
}

describe("THEME_BOOT_SCRIPT", () => {
  it.each<[Stored, boolean, "dark" | "light"]>([
    ["dark", false, "dark"],
    ["light", true, "light"],
    [null, true, "dark"],
    [null, false, "light"],
    ["purple", true, "dark"],
    [THROWS, true, "dark"],
    [THROWS, false, "light"],
  ])("stored %s with system dark=%s → %s", (stored, systemDark, expected) => {
    const root = boot(stored, systemDark);
    expect([...root.classes]).toEqual([expected]);
    expect(root.colorScheme).toBe(expected);
  });
});

describe("isThemePreference", () => {
  it("accepts only light, dark and system", () => {
    expect(["light", "dark", "system"].every(isThemePreference)).toBe(true);
    expect([null, "", "Dark", "auto", 1].some(isThemePreference)).toBe(false);
  });
});
