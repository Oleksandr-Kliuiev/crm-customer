/** Node.js-only startup work, imported from instrumentation.ts behind the NEXT_RUNTIME guard (keeps it out of Edge). */
export async function registerNode(): Promise<void> {
  const { getConfig } = await import("./server/config.ts");
  try {
    getConfig();
  } catch (error) {
    // Next.js would keep serving 500s; exit instead so the container is restarted and the failure is visible.
    const { createLogger } = await import("@crm/core/platform");
    createLogger({ level: "info", service: "public" }).fatal("config.invalid", { error });
    process.exit(1);
  }
}
