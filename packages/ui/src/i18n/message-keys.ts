/** Flattens a messages object into sorted dot paths; used by message parity tests in every app. */
export function collectKeys(messages: unknown, prefix = ""): string[] {
  if (typeof messages !== "object" || messages === null) return [prefix];
  const keys = Object.entries(messages).flatMap(([key, value]) =>
    collectKeys(value, prefix === "" ? key : `${prefix}.${key}`),
  );
  return keys.sort();
}
