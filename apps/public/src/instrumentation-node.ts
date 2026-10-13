/** Node.js-only startup work, imported from instrumentation.ts behind the NEXT_RUNTIME guard (keeps it out of Edge). */
export async function registerNode(): Promise<void> {
  const { getConfig, getLogger } = await import("./server/config.ts");
  let config: ReturnType<typeof getConfig>;
  try {
    config = getConfig();
  } catch (error) {
    // Next.js would keep serving 500s; exit instead so the platform shows a failed revision (fail fast).
    const { createLogger } = await import("@crm/core/platform");
    createLogger({ level: "info", service: "public" }).fatal("config.invalid", { error });
    process.exit(1);
  }
  if (config.appInsightsConnectionString !== null) {
    const { startTelemetry } = await import("@crm/telemetry");
    await startTelemetry({ serviceName: "crm-public", connectionString: config.appInsightsConnectionString });
    getLogger().info("telemetry.started");
  }
}
