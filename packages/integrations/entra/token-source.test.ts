import { describe, expect, it } from "vitest";
import { CLIENT_ASSERTION_TYPE } from "./client-assertion.ts";
import { ClientCredentialsTokenSource, GRAPH_SCOPE, TokenError } from "./token-source.ts";

function source(replies: Response[], clock: { now: number }) {
  const forms: URLSearchParams[] = [];
  const urls: string[] = [];
  const tokens = new ClientCredentialsTokenSource({
    authority: "https://login.example.test/",
    tenantId: "tenant-1",
    clientId: "worker-1",
    sign: ({ clientId, tokenEndpoint }) => Promise.resolve(`assertion:${clientId}:${tokenEndpoint}`),
    now: () => clock.now,
    fetch: ((url: string, init: RequestInit) => {
      urls.push(url);
      forms.push(new URLSearchParams(init.body as URLSearchParams));
      return Promise.resolve(replies.shift() ?? new Response(null, { status: 500 }));
    }) as typeof fetch,
  });
  return { tokens, forms, urls };
}

const ok = (token: string, expiresIn = 3600) =>
  new Response(JSON.stringify({ token_type: "Bearer", access_token: token, expires_in: expiresIn }), { status: 200 });

describe("ClientCredentialsTokenSource", () => {
  it("requests a Graph token with a client assertion and caches it until 5 minutes before expiry", async () => {
    const clock = { now: 1_000_000 };
    const { tokens, forms, urls } = source([ok("a"), ok("b")], clock);
    const [first, concurrent] = await Promise.all([tokens.getToken(), tokens.getToken()]);
    expect([first, concurrent]).toEqual(["a", "a"]);
    expect(urls).toEqual(["https://login.example.test/tenant-1/oauth2/v2.0/token"]);
    expect(Object.fromEntries(forms[0] ?? [])).toEqual({
      grant_type: "client_credentials",
      client_id: "worker-1",
      scope: GRAPH_SCOPE,
      client_assertion_type: CLIENT_ASSERTION_TYPE,
      client_assertion: "assertion:worker-1:https://login.example.test/tenant-1/oauth2/v2.0/token",
    });
    expect(forms[0]?.has("client_secret")).toBe(false);
    clock.now += 54 * 60 * 1000;
    expect(await tokens.getToken()).toBe("a");
    clock.now += 2 * 60 * 1000;
    expect(await tokens.getToken()).toBe("b");
  });

  it("reports rejected credentials, outages and malformed answers as TokenError without bodies", async () => {
    const clock = { now: 0 };
    const body = JSON.stringify({ error: "invalid_client", error_description: "AADSTS700027 secret detail" });
    const cases = [
      [new Response(body, { status: 401 }), "rejected"],
      [new Response(null, { status: 503 }), "unavailable"],
      [new Response("{}", { status: 200 }), "invalid_response"],
    ] as const;
    for (const [reply, code] of cases) {
      const error = (await source([reply], clock).tokens.getToken().catch((e: unknown) => e)) as TokenError;
      expect(error).toBeInstanceOf(TokenError);
      expect(error.code).toBe(code);
      expect(error.message).not.toContain("AADSTS");
    }
  });
});
