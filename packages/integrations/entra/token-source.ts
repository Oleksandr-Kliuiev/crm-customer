import { CLIENT_ASSERTION_TYPE, type ClientAssertionSigner } from "./client-assertion.ts";

/** Microsoft Graph app-only scope (the resource identifier, also when a local Graph stub serves the calls). */
export const GRAPH_SCOPE = "https://graph.microsoft.com/.default";

/** Tokens are renewed this long before they expire (S1.3 step 2). */
export const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000;

const TOKEN_TIMEOUT_MS = 15_000;

export const TOKEN_ERROR_CODES = ["unavailable", "rejected", "invalid_response"] as const;
export type TokenErrorCode = (typeof TOKEN_ERROR_CODES)[number];

/** Failure to obtain an app-only token. The message carries the code and HTTP status only, never response bodies. */
export class TokenError extends Error {
  override readonly name = "TokenError";
  readonly code: TokenErrorCode;
  readonly status: number | null;

  constructor(code: TokenErrorCode, status: number | null, options: { cause?: unknown } = {}) {
    super(`entra token request failed: ${code}${status === null ? "" : ` (${String(status)})`}`, options);
    this.code = code;
    this.status = status;
  }
}

export interface AccessTokenSource {
  getToken(): Promise<string>;
}

export interface ClientCredentialsOptions {
  /** Entra ID authority without the tenant segment (`https://login.microsoftonline.com`, or the local mock). */
  readonly authority: string;
  readonly tenantId: string;
  readonly clientId: string;
  readonly sign: ClientAssertionSigner;
  readonly scope?: string;
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
}

interface CachedToken {
  readonly value: string;
  readonly renewAt: number;
}

/**
 * OAuth 2.0 client credentials with a certificate (`private_key_jwt`) for the `crm-worker` registration. The token
 * is cached until five minutes before it expires; concurrent callers share one request.
 */
export class ClientCredentialsTokenSource implements AccessTokenSource {
  readonly tokenEndpoint: string;
  readonly #options: ClientCredentialsOptions;
  readonly #fetch: typeof fetch;
  readonly #now: () => number;
  #cached: CachedToken | null = null;
  #pending: Promise<string> | null = null;

  constructor(options: ClientCredentialsOptions) {
    this.#options = options;
    this.#fetch = options.fetch ?? fetch;
    this.#now = options.now ?? Date.now;
    this.tokenEndpoint = `${options.authority.replace(/\/+$/, "")}/${options.tenantId}/oauth2/v2.0/token`;
  }

  getToken(): Promise<string> {
    if (this.#cached !== null && this.#now() < this.#cached.renewAt) return Promise.resolve(this.#cached.value);
    this.#pending ??= this.#request().finally(() => {
      this.#pending = null;
    });
    return this.#pending;
  }

  /** Drops the cached token (after the resource server rejected it with 401). */
  invalidate(): void {
    this.#cached = null;
  }

  async #request(): Promise<string> {
    const { clientId } = this.#options;
    const assertion = await this.#options.sign({ clientId, tokenEndpoint: this.tokenEndpoint });
    let response: Response;
    try {
      response = await this.#fetch(this.tokenEndpoint, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
        body: new URLSearchParams({
          grant_type: "client_credentials",
          client_id: clientId,
          scope: this.#options.scope ?? GRAPH_SCOPE,
          client_assertion_type: CLIENT_ASSERTION_TYPE,
          client_assertion: assertion,
        }),
        signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
      });
    } catch (error) {
      throw new TokenError("unavailable", null, { cause: error });
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new TokenError(response.status >= 500 || response.status === 429 ? "unavailable" : "rejected", response.status);
    }
    const body = (await response.json().catch(() => null)) as { access_token?: unknown; expires_in?: unknown } | null;
    const token = body?.access_token;
    const expiresIn = Number(body?.expires_in);
    if (typeof token !== "string" || token === "" || !Number.isFinite(expiresIn) || expiresIn <= 0) {
      throw new TokenError("invalid_response", response.status);
    }
    this.#cached = { value: token, renewAt: this.#now() + expiresIn * 1000 - TOKEN_REFRESH_MARGIN_MS };
    return token;
  }
}
