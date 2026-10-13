import { createRemoteJWKSet, decodeJwt, jwtVerify } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type MockOidc, startMockOidc } from "./server.ts";
import { pkceChallenge } from "./tokens.ts";

const REDIRECT = "http://localhost:3000/api/auth/callback/microsoft";
const VERIFIER = "v".repeat(64);
let mock: MockOidc;

beforeAll(async () => {
  mock = await startMockOidc({ clientSecret: "mock-secret", redirectUris: [REDIRECT] });
});
afterAll(async () => {
  await mock.stop();
});

function authorizeUrl(extra: Record<string, string> = {}): string {
  const url = new URL(`${mock.authority}/${mock.tenantId}/oauth2/v2.0/authorize`);
  const params = {
    client_id: mock.clientId,
    response_type: "code",
    redirect_uri: REDIRECT,
    scope: "openid profile email",
    state: "s1",
    code_challenge: pkceChallenge(VERIFIER),
    code_challenge_method: "S256",
    ...extra,
  };
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  return url.toString();
}

async function codeFor(persona: string): Promise<string> {
  const response = await fetch(authorizeUrl({ mock_persona: persona }), { redirect: "manual" });
  expect(response.status).toBe(302);
  const location = new URL(response.headers.get("location") ?? "");
  expect(location.searchParams.get("state")).toBe("s1");
  return location.searchParams.get("code") ?? "";
}

function exchange(code: string, overrides: Record<string, string> = {}): Promise<Response> {
  return fetch(`${mock.authority}/${mock.tenantId}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: mock.clientId,
      client_secret: "mock-secret",
      code,
      redirect_uri: REDIRECT,
      code_verifier: VERIFIER,
      ...overrides,
    }),
  });
}

describe("mock Entra ID provider", () => {
  it("shows an account picker with a link per persona", async () => {
    const html = await (await fetch(authorizeUrl())).text();
    expect(html).toContain("Ada Administrator");
    expect(html).toContain("mock_persona=jury");
  });

  it("issues an Entra-shaped, verifiable ID token for the authorization code", async () => {
    const response = await exchange(await codeFor("jury"));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { id_token: string; scope: string; refresh_token?: string };
    expect(body.scope).toBe("openid profile email");
    expect(body.refresh_token).toBeUndefined();
    const jwks = createRemoteJWKSet(new URL(`${mock.authority}/${mock.tenantId}/discovery/v2.0/keys`));
    const { payload } = await jwtVerify(body.id_token, jwks, { issuer: mock.issuer, audience: mock.clientId });
    expect(payload).toMatchObject({
      oid: "a0000000-0000-4000-8000-000000000004",
      tid: mock.tenantId,
      preferred_username: "jonas.jury@partner-dev.test",
      roles: ["Jury"],
      acct: 1,
      ver: "2.0",
    });
    expect(payload).not.toHaveProperty("email");
  });

  it("applies claim overrides per persona", async () => {
    mock.setClaims("viewer", { roles: undefined, tid: "00000000-0000-4000-8000-000000000000" });
    const body = (await (await exchange(await codeFor("viewer"))).json()) as { id_token: string };
    const claims = decodeJwt(body.id_token);
    expect(claims).not.toHaveProperty("roles");
    expect(claims["tid"]).toBe("00000000-0000-4000-8000-000000000000");
  });

  it("enforces PKCE, single use codes, client authentication and registered redirect URIs", async () => {
    expect((await exchange(await codeFor("admin"), { code_verifier: "w".repeat(64) })).status).toBe(400);
    const code = await codeFor("admin");
    expect((await exchange(code, { client_secret: "wrong" })).status).toBe(401);
    expect((await exchange(code)).status).toBe(200);
    expect((await exchange(code)).status).toBe(400);
    const other = await fetch(authorizeUrl({ redirect_uri: "http://evil.test/cb", mock_persona: "admin" }), {
      redirect: "manual",
    });
    expect(other.status).toBe(400);
  });

  it("separates the public issuer (behind Caddy) from the listen address", async () => {
    const behindProxy = await startMockOidc({
      clientSecret: "x",
      redirectUris: [],
      publicUrl: "https://oidc.localhost/",
      listenHost: "127.0.0.1",
    });
    try {
      const url = `http://127.0.0.1:${String(behindProxy.port)}/${behindProxy.tenantId}/v2.0/.well-known/openid-configuration`;
      const discovery = (await (await fetch(url)).json()) as { issuer: string; token_endpoint: string };
      expect(discovery.issuer).toBe(`https://oidc.localhost/${behindProxy.tenantId}/v2.0`);
      expect(discovery.token_endpoint).toBe(`https://oidc.localhost/${behindProxy.tenantId}/oauth2/v2.0/token`);
      expect(behindProxy.graphBaseUrl).toBe("https://oidc.localhost/graph");
    } finally {
      await behindProxy.stop();
    }
  });
});
