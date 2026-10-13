/**
 * Typed errors. A DomainError carries a stable machine-readable code that UI maps to a localized text;
 * its message is developer-facing and must never contain personal data or secrets.
 */
export const DOMAIN_ERROR_CODES = [
  "unauthenticated",
  "forbidden",
  "not_found",
  "conflict",
  "validation_failed",
  "precondition_failed",
  "rate_limited",
] as const;

export type DomainErrorCode = (typeof DOMAIN_ERROR_CODES)[number];

/** Identifiers only (ids, counts, enum values) — never free text from users. */
export type DomainErrorDetails = Readonly<Record<string, string | number | boolean | null>>;

export class DomainError<Code extends string = DomainErrorCode> extends Error {
  override readonly name = "DomainError";
  readonly code: Code;
  readonly details: DomainErrorDetails;

  constructor(code: Code, message: string, options: { details?: DomainErrorDetails; cause?: unknown } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.code = code;
    this.details = Object.freeze({ ...options.details });
  }
}

export function isDomainError(error: unknown): error is DomainError<string> {
  return error instanceof DomainError;
}

export interface ConfigIssue {
  readonly variable: string;
  readonly message: string;
}

/** Thrown at startup when the environment is invalid. Lists variable names, never their values. */
export class ConfigError extends Error {
  override readonly name = "ConfigError";
  readonly issues: readonly ConfigIssue[];

  constructor(app: string, issues: readonly ConfigIssue[]) {
    const summary = issues.map((issue) => `${issue.variable} ${issue.message}`).join("; ");
    super(`Invalid configuration for ${app}: ${summary}`);
    this.issues = Object.freeze([...issues]);
  }
}
