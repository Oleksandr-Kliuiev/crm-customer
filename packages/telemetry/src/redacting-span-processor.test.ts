import { REDACTED } from "@crm/core/platform";
import { type Span, SpanStatusCode } from "@opentelemetry/api";
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  type ReadableSpan,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import { describe, expect, it } from "vitest";
import { RedactingSpanProcessor, redactInPlace } from "./redacting-span-processor.ts";

const PII = /ola\.nordmann@example\.no|99887766/;

function exportOne(build: (span: Span) => void): ReadableSpan {
  const exporter = new InMemorySpanExporter();
  const provider = new BasicTracerProvider({
    spanProcessors: [new RedactingSpanProcessor(), new SimpleSpanProcessor(exporter)],
  });
  const span = provider.getTracer("test").startSpan("fetch GET https://api.example.no/t/abc?sig=secret&x=1");
  build(span);
  span.end();
  const [exported] = exporter.getFinishedSpans();
  if (exported === undefined) throw new Error("no span exported");
  return exported;
}

describe("redactInPlace", () => {
  it("masks token segments, drops query attributes and keeps the same object", () => {
    const attributes: Record<string, string | number | undefined> = {
      "url.full": "https://skjema.example.no/t/eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig?email=a@b.no",
      "url.path": "/unsubscribe/abcdefghijklmnopqrstuvwxyz123456",
      "url.query": "email=a@b.no",
      "http.response.status_code": 200,
    };
    const same = attributes;
    redactInPlace(attributes);
    expect(attributes).toBe(same);
    expect(attributes["url.full"]).toBe("https://skjema.example.no/t/[redacted]");
    expect(attributes["url.path"]).toBe("/unsubscribe/[redacted]");
    expect("url.query" in attributes).toBe(false);
    expect(attributes["http.response.status_code"]).toBe(200);
  });
});

describe("RedactingSpanProcessor", () => {
  it("strips messages from exception events and the error status, keeping type and frames", () => {
    const error = new Error("Duplicate key for ola.nordmann@example.no, phone 99887766");
    const span = exportOne((live) => {
      live.recordException(error);
      live.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
    });
    const exception = span.events.find((event) => event.name === "exception");
    expect(exception?.attributes?.["exception.type"]).toBe("Error");
    expect(exception?.attributes?.["exception.message"]).toBe(REDACTED);
    const stack = String(exception?.attributes?.["exception.stacktrace"]);
    expect(stack.startsWith("at ")).toBe(true);
    expect(span.status).toEqual({ code: SpanStatusCode.ERROR });
    expect(JSON.stringify({ events: span.events, status: span.status, name: span.name })).not.toMatch(PII);
  });

  it("redacts URLs in the span name and drops the user agent", () => {
    const span = exportOne((live) => {
      live.setAttribute("next.span_name", "fetch GET https://api.example.no/t/abc?sig=secret&x=1");
      live.setAttribute("user_agent.original", "Mozilla/5.0");
    });
    expect(span.name).toBe("fetch GET https://api.example.no/t/[redacted]");
    expect(span.attributes["next.span_name"]).toBe(span.name);
    expect("user_agent.original" in span.attributes).toBe(false);
  });
});
