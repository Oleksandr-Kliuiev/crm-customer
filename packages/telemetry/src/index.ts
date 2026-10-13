// OpenTelemetry helpers. No exporter is wired yet: traces are off until OTLP export is needed (D26, S1.3 §4).
// Whatever exporter comes later must run spans through RedactingSpanProcessor first (AGENTS invariant 5).
export { RedactingSpanProcessor, redactInPlace } from "./redacting-span-processor.ts";
