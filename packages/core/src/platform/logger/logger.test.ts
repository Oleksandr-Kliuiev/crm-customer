import { describe, expect, it } from "vitest";
import { ConfigError, DomainError } from "../errors.ts";
import { correlationIdFrom, runWithCorrelationId } from "./correlation.ts";
import { createLogger, type LoggerOptions } from "./logger.ts";
import { REDACTED } from "./sanitize.ts";

function capture(options: Partial<LoggerOptions> = {}) {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger({
    level: "info",
    service: "worker",
    now: () => new Date("2026-10-13T10:00:00.000Z"),
    sink: (line) => lines.push(JSON.parse(line) as Record<string, unknown>),
    ...options,
  });
  return { logger, lines };
}

describe("logger", () => {
  it("writes one JSON line with time, level, service and event", () => {
    const { logger, lines } = capture();
    logger.info("job.completed", { jobId: 42, task: "platform.ping" });
    expect(lines).toEqual([
      {
        time: "2026-10-13T10:00:00.000Z",
        level: "info",
        service: "worker",
        event: "job.completed",
        jobId: 42,
        task: "platform.ping",
      },
    ]);
  });

  it("respects the level threshold", () => {
    const { logger, lines } = capture({ level: "warn" });
    logger.info("skipped");
    logger.warn("kept");
    expect(lines.map((line) => line["event"])).toEqual(["kept"]);
    expect(logger.isEnabled("debug")).toBe(false);
  });

  it("is silent at level silent", () => {
    const { logger, lines } = capture({ level: "silent" });
    logger.fatal("nothing");
    expect(lines).toEqual([]);
  });

  it("adds the correlation id of the current async context", async () => {
    const { logger, lines } = capture();
    await runWithCorrelationId("req-12345678", async () => {
      await Promise.resolve();
      logger.info("inside");
    });
    logger.info("outside");
    expect(lines[0]?.["correlationId"]).toBe("req-12345678");
    expect(lines[1]).not.toHaveProperty("correlationId");
  });

  it("redacts personal data and secrets by key and by pattern", () => {
    const { logger, lines } = capture();
    logger.info("submission.received", {
      submissionId: "0199f0a0-0000-7000-8000-000000000001",
      email: "ola@example.no",
      name: "Ola Nordmann",
      nested: { phoneNumber: "+47 900 00 000", accessToken: "abc", count: 3 },
      note: "contact me",
      reason: "sent by kari@example.no",
      url: "https://skjema.example.no/t/abcdefghijklmnopqrstuvwxyz123456?email=a@b.no",
    });
    expect(lines[0]).toMatchObject({
      submissionId: "0199f0a0-0000-7000-8000-000000000001",
      email: REDACTED,
      name: REDACTED,
      nested: { phoneNumber: REDACTED, accessToken: REDACTED, count: 3 },
      note: REDACTED,
      reason: REDACTED,
      url: "https://skjema.example.no/t/[redacted]",
    });
    expect(JSON.stringify(lines)).not.toMatch(/Ola|ola@|kari@|900 00/);
  });

  it("does not let fields override reserved keys", () => {
    const { logger, lines } = capture();
    logger.info("real", { level: "fatal", event: "fake", service: "other", correlationId: "spoof" });
    expect(lines[0]).toMatchObject({ level: "info", event: "real", service: "worker" });
    expect(lines[0]).not.toHaveProperty("correlationId");
  });

  it("serializes unexpected errors without their message", () => {
    const { logger, lines } = capture();
    logger.error("db.failed", { error: new Error('duplicate key (email)=(ola@example.no)') });
    const error = lines[0]?.["error"] as Record<string, unknown>;
    expect(error["type"]).toBe("Error");
    expect(error).not.toHaveProperty("message");
    expect(String(error["stack"])).toMatch(/^at /);
    expect(JSON.stringify(lines)).not.toContain("ola@example.no");
  });

  it("keeps code and message of domain and config errors", () => {
    const { logger, lines } = capture();
    const cause = new ConfigError("staff", [{ variable: "APP_ENV", message: "is required" }]);
    logger.warn("denied", { error: new DomainError("forbidden", "Role cannot open admin pages", { cause }) });
    expect(lines[0]?.["error"]).toMatchObject({
      type: "DomainError",
      code: "forbidden",
      message: "Role cannot open admin pages",
      cause: { type: "ConfigError", message: "Invalid configuration for staff: APP_ENV is required" },
    });
  });

  it("child loggers carry bindings", () => {
    const { logger, lines } = capture();
    logger.child({ module: "queue" }).info("enqueued", { jobId: 1 });
    expect(lines[0]).toMatchObject({ module: "queue", jobId: 1 });
  });
});

describe("correlationIdFrom", () => {
  it("keeps a safe incoming id", () => {
    expect(correlationIdFrom("0199f0a0-abcd-7000-8000-000000000001")).toBe("0199f0a0-abcd-7000-8000-000000000001");
  });

  it.each([null, undefined, "", "short", "ola@example.no please call", "x".repeat(200)])(
    "replaces unsafe input %#",
    (incoming) => {
      const id = correlationIdFrom(incoming);
      expect(id).not.toBe(incoming);
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
    },
  );
});
