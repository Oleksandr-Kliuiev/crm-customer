import type { z } from "zod";
import type { ConfigIssue } from "../errors.ts";
import type { Env } from "./secrets.ts";

/** Parses `env` with `schema`; on failure records one issue per problem (variable name and message only). */
export function parseInto<T>(schema: z.ZodType<T>, env: Env, issues: ConfigIssue[]): T | undefined {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    issues.push({ variable: String(issue.path[0] ?? "(env)"), message: issue.message });
  }
  return undefined;
}
