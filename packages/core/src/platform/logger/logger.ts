import { getCorrelationId } from "./correlation.ts";
import { isLevelEnabled, type LogLevel } from "./levels.ts";
import { sanitizeFields, sanitizeValue } from "./sanitize.ts";

/** Structured fields: identifiers, counts, codes. Personal data is redacted by key and by pattern. */
export type LogFields = Readonly<Record<string, unknown>>;
type EmitLevel = Exclude<LogLevel, "silent">;

export interface Logger {
  trace(event: string, fields?: LogFields): void;
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
  fatal(event: string, fields?: LogFields): void;
  /** A logger whose lines all carry `bindings` (e.g. `{ module: "queue" }`). */
  child(bindings: LogFields): Logger;
  isEnabled(level: EmitLevel): boolean;
}

export interface LoggerOptions {
  readonly level: LogLevel;
  /** App name: staff, public, worker, migrate. */
  readonly service: string;
  /** Destination for JSON lines; stdout by default. */
  readonly sink?: (line: string) => void;
  readonly now?: () => Date;
}

const RESERVED = new Set(["time", "level", "service", "event", "correlationId"]);

function writeStdout(line: string): void {
  process.stdout.write(`${line}\n`);
}

function build(options: LoggerOptions, bindings: Record<string, unknown>): Logger {
  const sink = options.sink ?? writeStdout;
  const now = options.now ?? (() => new Date());

  function emit(level: EmitLevel, event: string, fields: LogFields | undefined): void {
    if (!isLevelEnabled(options.level, level)) return;
    const record: Record<string, unknown> = {
      time: now().toISOString(),
      level,
      service: options.service,
      event: sanitizeValue(event),
    };
    const correlationId = getCorrelationId();
    if (correlationId !== undefined) record["correlationId"] = correlationId;
    const extra = fields === undefined ? bindings : { ...bindings, ...sanitizeFields(fields) };
    for (const [key, value] of Object.entries(extra)) {
      if (!RESERVED.has(key)) record[key] = value;
    }
    try {
      sink(JSON.stringify(record));
    } catch {
      sink(JSON.stringify({ time: record["time"], level, service: options.service, event: "log.serialize_failed" }));
    }
  }

  return {
    trace: (event, fields) => { emit("trace", event, fields); },
    debug: (event, fields) => { emit("debug", event, fields); },
    info: (event, fields) => { emit("info", event, fields); },
    warn: (event, fields) => { emit("warn", event, fields); },
    error: (event, fields) => { emit("error", event, fields); },
    fatal: (event, fields) => { emit("fatal", event, fields); },
    child: (extra) => build(options, { ...bindings, ...sanitizeFields(extra) }),
    isEnabled: (level) => isLevelEnabled(options.level, level),
  };
}

/** JSON-lines logger with correlation ids and PII redaction (conventions §5). */
export function createLogger(options: LoggerOptions): Logger {
  return build(options, {});
}
