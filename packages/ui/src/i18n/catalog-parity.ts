import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";

/**
 * Message catalog checks for tests (design-system §10.2); never imported by application code. Used by the parity
 * test of every catalog (`packages/ui/messages`, `apps/<app>/messages`).
 */

/** Every leaf of a messages object as `[dot path, value]`. */
export function collectEntries(messages: unknown, prefix = ""): [string, unknown][] {
  if (typeof messages !== "object" || messages === null) return [[prefix, messages]];
  return Object.entries(messages).flatMap(([key, value]) =>
    collectEntries(value, prefix === "" ? key : `${prefix}.${key}`),
  );
}

function collectArguments(elements: readonly MessageFormatElement[], names: Set<string>): void {
  for (const element of elements) {
    switch (element.type) {
      case TYPE.argument:
      case TYPE.number:
      case TYPE.date:
      case TYPE.time:
        names.add(element.value);
        break;
      case TYPE.select:
      case TYPE.plural:
        names.add(element.value);
        for (const option of Object.values(element.options)) collectArguments(option.value, names);
        break;
      case TYPE.tag:
        names.add(`<${element.value}>`);
        collectArguments(element.children, names);
        break;
      case TYPE.literal:
      case TYPE.pound:
        break;
    }
  }
}

/** Sorted ICU argument names of a message (`{count, plural, …}` → `count`); rich-text tags count as `<tag>`. */
export function icuArguments(message: string): string[] {
  const names = new Set<string>();
  collectArguments(parse(message), names);
  return [...names].sort();
}

/**
 * Catalog parity: the same keys, non-empty string values and the same ICU arguments in each catalog. Returns
 * human-readable problems; an empty list means the catalogs agree.
 */
export function catalogParityProblems(catalogs: Readonly<Record<string, unknown>>): string[] {
  const problems: string[] = [];
  const entries = Object.entries(catalogs).map(([name, messages]) => [name, new Map(collectEntries(messages))] as const);
  const allKeys = new Set(entries.flatMap(([, map]) => [...map.keys()]));
  for (const key of [...allKeys].sort()) {
    const present: string[] = [];
    for (const [name, map] of entries) {
      const value = map.get(key);
      if (value === undefined) problems.push(`${name}: missing ${key}`);
      else if (typeof value !== "string" || value.trim() === "") problems.push(`${name}: empty or non-string ${key}`);
      else present.push(value);
    }
    if (new Set(present.map((value) => icuArguments(value).join(","))).size > 1) {
      problems.push(`ICU arguments differ for ${key}`);
    }
  }
  return problems;
}

/** Top-level namespaces defined by both catalogs; apps must not redefine shared ones (messages merge shallowly). */
export function sharedNamespaces(own: object, shared: object): string[] {
  return Object.keys(own).filter((namespace) => Object.hasOwn(shared, namespace));
}
