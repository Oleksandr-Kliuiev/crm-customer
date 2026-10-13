import { RedactingSpanProcessor } from "./redacting-span-processor.ts";

export interface TelemetryOptions {
  /** Cloud role name in Application Insights: crm-staff, crm-public, crm-worker. */
  readonly serviceName: string;
  readonly connectionString: string;
}

export type StopTelemetry = () => Promise<void>;

const PROBE_PATHS = new Set(["/api/healthz", "/api/readyz"]);

/**
 * Starts OpenTelemetry with the Azure Monitor exporter. Call it only when
 * APPLICATIONINSIGHTS_CONNECTION_STRING is set (conventions §1: telemetry is off without it), and as early as
 * possible so instrumentations patch `http` and `pg` before first use.
 */
export async function startTelemetry(options: TelemetryOptions): Promise<StopTelemetry> {
  process.env["OTEL_SERVICE_NAME"] ??= options.serviceName;
  const { shutdownAzureMonitor, useAzureMonitor } = await import("@azure/monitor-opentelemetry");
  // Probe traffic is frequent and carries no signal; keep it out of traces.
  const http = {
    enabled: true,
    ignoreIncomingRequestHook: (request: { url?: string }) => PROBE_PATHS.has((request.url ?? "").split("?")[0] ?? ""),
  };
  useAzureMonitor({
    azureMonitorExporterOptions: { connectionString: options.connectionString },
    spanProcessors: [new RedactingSpanProcessor()],
    enableLiveMetrics: false,
    instrumentationOptions: {
      http,
      postgreSql: { enabled: true },
      azureSdk: { enabled: true },
      mongoDb: { enabled: false },
      mySql: { enabled: false },
      redis: { enabled: false },
      redis4: { enabled: false },
      bunyan: { enabled: false },
      winston: { enabled: false },
      console: { enabled: false },
    },
  });
  return shutdownAzureMonitor;
}
