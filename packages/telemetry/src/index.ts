// OpenTelemetry → Application Insights for staff, public and worker. Import lazily: it loads the full SDK.
export { RedactingSpanProcessor, redactInPlace } from "./redacting-span-processor.ts";
export { startTelemetry, type StopTelemetry, type TelemetryOptions } from "./start.ts";
