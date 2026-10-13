import { type AccessTokenSource, TokenError } from "../entra/index.ts";
import { GraphError } from "./port.ts";

export const GRAPH_BASE_URL = "https://graph.microsoft.com";

export interface GraphHttpOptions {
  readonly tokens: AccessTokenSource & { invalidate?(): void };
  /** Graph origin; anything other than GRAPH_BASE_URL is accepted by the config only with APP_ENV=local. */
  readonly baseUrl?: string;
  readonly fetch?: typeof fetch;
  readonly sleep?: (ms: number) => Promise<void>;
  /** Retries after 429/503 per request (default 3). */
  readonly maxRetries?: number;
  /** Upper bound for one wait (default 60 s): a longer Retry-After is clamped, the job's own retry takes over later. */
  readonly maxRetryAfterMs?: number;
  readonly timeoutMs?: number;
}

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** `Retry-After` in seconds or as an HTTP date; null when absent or unreadable. */
export function retryAfterMs(header: string | null, now = Date.now()): number | null {
  if (header === null || header.trim() === "") return null;
  if (/^\d+$/.test(header.trim())) return Number(header.trim()) * 1000;
  const date = Date.parse(header);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

function statusCode(status: number): GraphError["code"] {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 429) return "throttled";
  return status >= 500 ? "unavailable" : "invalid_response";
}

/**
 * Minimal Graph HTTP client: bearer token from the token source, retries 429/503 after `Retry-After` (exponential
 * backoff when absent), maps every failure to GraphError. Response bodies are never logged or put into errors.
 */
export class GraphHttp {
  readonly baseUrl: string;
  readonly #options: GraphHttpOptions;
  readonly #fetch: typeof fetch;
  readonly #sleep: (ms: number) => Promise<void>;

  constructor(options: GraphHttpOptions) {
    this.#options = options;
    this.baseUrl = (options.baseUrl ?? GRAPH_BASE_URL).replace(/\/+$/, "");
    this.#fetch = options.fetch ?? fetch;
    this.#sleep = options.sleep ?? defaultSleep;
  }

  /** `path` is relative to `${baseUrl}/v1.0`; absolute URLs (`@odata.nextLink`) must stay on the Graph origin. */
  async getJson(pathOrUrl: string, operation: string): Promise<unknown> {
    const url = pathOrUrl.startsWith("/") ? `${this.baseUrl}/v1.0${pathOrUrl}` : pathOrUrl;
    if (!url.startsWith(`${this.baseUrl}/`)) throw new GraphError("invalid_response", operation);
    const maxRetries = this.#options.maxRetries ?? 3;
    for (let attempt = 0; ; attempt += 1) {
      const response = await this.#send(url, operation);
      if (response.ok) {
        try {
          const body: unknown = await response.json();
          return body;
        } catch (error) {
          throw new GraphError("invalid_response", operation, { cause: error });
        }
      }
      await response.body?.cancel();
      const retryable = response.status === 429 || response.status === 503;
      if (retryable && attempt < maxRetries) {
        const wait = retryAfterMs(response.headers.get("retry-after")) ?? 1000 * 2 ** attempt;
        await this.#sleep(Math.min(wait, this.#options.maxRetryAfterMs ?? 60_000));
        continue;
      }
      if (response.status === 401) this.#options.tokens.invalidate?.();
      throw new GraphError(statusCode(response.status), operation);
    }
  }

  async #send(url: string, operation: string): Promise<Response> {
    let token: string;
    try {
      token = await this.#options.tokens.getToken();
    } catch (error) {
      const code = error instanceof TokenError && error.code === "rejected" ? "unauthorized" : "unavailable";
      throw new GraphError(code, operation, { cause: error });
    }
    try {
      return await this.#fetch(url, {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" },
        signal: AbortSignal.timeout(this.#options.timeoutMs ?? 30_000),
      });
    } catch (error) {
      throw new GraphError("unavailable", operation, { cause: error });
    }
  }
}
