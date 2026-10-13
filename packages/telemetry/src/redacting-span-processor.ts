import { type AttributeValue, REDACTED, redactSpanName, redactTelemetryAttributes } from "@crm/core/platform";
import { SpanStatusCode } from "@opentelemetry/api";
import type { Span, SpanProcessor, TimedEvent } from "@opentelemetry/sdk-trace-base";

type MutableAttributes = Record<string, AttributeValue | undefined>;

/**
 * Removes tokens and personal data before any exporter sees the span (S1-contracts §7, AGENTS invariant 5):
 * - URL attributes lose query strings, fragments and token path segments (`/t/<token>`);
 * - span names that embed a URL (Next.js `fetch GET <url>`) are redacted the same way;
 * - exception events keep only the error type and stack frames; the message becomes `[redacted]`;
 * - the error status message is cleared (Next.js copies `error.message` into it).
 * Runs in `onEnding`, while the span is still mutable, so it covers everything added during the span's life.
 */
export class RedactingSpanProcessor implements SpanProcessor {
  onStart(): void {
    // Attributes are complete only when the span ends.
  }

  onEnding(span: Span): void {
    // The SDK types attributes as readonly, but they are a plain object until the span has ended.
    redactInPlace(span.attributes);
    const name = redactSpanName(span.name);
    if (name !== span.name) span.updateName(name);
    for (const event of span.events) redactEvent(event);
    if (span.status.code === SpanStatusCode.ERROR && span.status.message !== undefined) {
      span.setStatus({ code: SpanStatusCode.ERROR });
    }
  }

  onEnd(): void {
    // Nothing to do: redaction already happened in onEnding.
  }

  forceFlush(): Promise<void> {
    return Promise.resolve();
  }

  shutdown(): Promise<void> {
    return Promise.resolve();
  }
}

/** The SDK exposes attributes as a readonly view of a plain object; deleting keys is the only way to drop them. */
export function redactInPlace(attributes: MutableAttributes): void {
  const redacted = redactTelemetryAttributes(attributes);
  for (const key of Object.keys(attributes)) {
    if (Object.hasOwn(redacted, key)) attributes[key] = redacted[key];
    else Reflect.deleteProperty(attributes, key);
  }
}

const EXCEPTION_EVENT = "exception";
const EXCEPTION_MESSAGE = "exception.message";
const EXCEPTION_STACKTRACE = "exception.stacktrace";

/** Stack frames only: the first line(s) of a stack trace repeat the message, which may embed user data. */
export function stackFramesOnly(stack: string): string {
  return stack
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("at "))
    .join("\n");
}

/**
 * Exception events keep `exception.type` and stack frames. The message is replaced rather than removed:
 * Application Insights exception telemetry expects one.
 */
export function redactEvent(event: TimedEvent): void {
  const attributes = event.attributes as MutableAttributes | undefined;
  if (attributes === undefined) return;
  redactInPlace(attributes);
  if (event.name !== EXCEPTION_EVENT) return;
  if (attributes[EXCEPTION_MESSAGE] !== undefined) attributes[EXCEPTION_MESSAGE] = REDACTED;
  const stack = attributes[EXCEPTION_STACKTRACE];
  if (typeof stack === "string") attributes[EXCEPTION_STACKTRACE] = stackFramesOnly(stack);
}
