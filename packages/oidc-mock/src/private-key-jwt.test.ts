import { randomUUID } from "node:crypto";
import {
  certificateThumbprintS256,
  CLIENT_ASSERTION_TYPE,
  ClientCredentialsTokenSource,
  createClientAssertionSigner,
  loadClientCertificate,
} from "@crm/integrations/entra";
import { createTestCertificate, type TestCertificate } from "@crm/integrations/entra/testing";
import { importPKCS8, SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type MockOidc, startMockOidc } from "./server.ts";
import { pkceChallenge } from "./tokens.ts";

const WORKER_ID = "9d2f4b6a-1c3e-4a5b-8d7f-2e4c6a8b0d1f";
const REDIRECT = "http://localhost:3000/api/auth/callback/microsoft";
let staffCert: TestCertificate;
let workerCert: TestCertificate;
let foreignCert: TestCertificate;
let mock: MockOidc;

beforeAll(async () => {
  [staffCert, workerCert, foreignCert] = [createTestCertificate(), createTestCertificate(), createTestCertificate()];
  mock = await startMockOidc({
    clientCertificatePem: staffCert.certificatePem,
    clients: [{ clientId: WORKER_ID, certificatePem: workerCert.certificatePem, grants: ["client_credentials"] }],
    redirectUris: [REDIRECT],
  });
});
afterAll(async () => {
  await mock.stop();
});

interface AssertionShape {
  readonly key?: TestCertificate;
  readonly thumbprintOf?: TestCertificate;
  readonly alg?: "PS256" | "RS256";
  readonly aud?: string;
  readonly iat?: number;
  readonly exp?: number;
  readonly jti?: string;
}

/** Hand-made assertion, to break exactly one property at a time. */
async function assertion(clientId: string, shape: AssertionShape = {}): Promise<string> {
  const alg = shape.alg ?? "PS256";
  const now = shape.iat ?? Math.floor(Date.now() / 1000);
  const key = await importPKCS8((shape.key ?? workerCert).privateKeyPem, alg);
  return new SignJWT({ jti: shape.jti ?? randomUUID() })
    .setProtectedHeader({ alg, typ: "JWT", "x5t#S256": certificateThumbprintS256((shape.thumbprintOf ?? shape.key ?? workerCert).certificatePem) })
    .setIssuer(clientId)
    .setSubject(clientId)
    .setAudience(shape.aud ?? mock.tokenEndpoint)
    .setIssuedAt(now)
    .setNotBefore(now)
    .setExpirationTime(shape.exp ?? now + 300)
    .sign(key);
}

function tokenRequest(fields: Record<string, string>): Promise<Response> {
  return fetch(mock.tokenEndpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });
}

function clientCredentials(clientAssertion: string, extra: Record<string, string> = {}): Promise<Response> {
  return tokenRequest({
    grant_type: "client_credentials",
    client_id: WORKER_ID,
    scope: "https://graph.microsoft.com/.default",
    client_assertion_type: CLIENT_ASSERTION_TYPE,
    client_assertion: clientAssertion,
    ...extra,
  });
}

async function rejection(response: Response): Promise<string> {
  expect(response.status).toBe(401);
  return ((await response.json()) as { error_description: string }).error_description;
}

describe("mock Entra ID: private_key_jwt", () => {
  it("accepts the project's own signer for client credentials (crm-worker)", async () => {
    const tokens = new ClientCredentialsTokenSource({
      authority: mock.authority,
      tenantId: mock.tenantId,
      clientId: WORKER_ID,
      sign: createClientAssertionSigner(loadClientCertificate(workerCert)),
    });
    expect(tokens.tokenEndpoint).toBe(mock.tokenEndpoint);
    expect(await tokens.getToken()).toMatch(/^ey/);
  });

  it("rejects a foreign certificate, wrong audience, expiry, long lifetime, RS256 and a replayed jti", async () => {
    expect(await rejection(await clientCredentials(await assertion(WORKER_ID, { key: foreignCert })))).toMatch(/x5t#S256/);
    const forged = await assertion(WORKER_ID, { key: foreignCert, thumbprintOf: workerCert });
    expect(await rejection(await clientCredentials(forged))).toMatch(/SIGNATURE/);
    const wrongAud = await assertion(WORKER_ID, { aud: `${mock.authority}/other/oauth2/v2.0/token` });
    expect(await rejection(await clientCredentials(wrongAud))).toMatch(/ aud\)/);
    const past = Math.floor(Date.now() / 1000) - 900;
    expect(await rejection(await clientCredentials(await assertion(WORKER_ID, { iat: past, exp: past + 300 })))).toMatch(
      /EXPIRED/,
    );
    const long = await assertion(WORKER_ID, { exp: Math.floor(Date.now() / 1000) + 3600 });
    expect(await rejection(await clientCredentials(long))).toMatch(/10 minutes/);
    expect(await rejection(await clientCredentials(await assertion(WORKER_ID, { alg: "RS256" })))).toMatch(/PS256/);
    const once = await assertion(WORKER_ID, { jti: "same-jti" });
    expect((await clientCredentials(once)).status).toBe(200);
    const again = await assertion(WORKER_ID, { jti: "same-jti" });
    expect(await rejection(await clientCredentials(again))).toMatch(/jti/);
  });

  it("rejects a client secret for a client with a certificate, alone or next to an assertion", async () => {
    const secretOnly = await tokenRequest({
      grant_type: "client_credentials",
      client_id: WORKER_ID,
      client_secret: "anything",
      scope: "https://graph.microsoft.com/.default",
    });
    expect(await rejection(secretOnly)).toMatch(/certificate/);
    expect(await rejection(await clientCredentials(await assertion(WORKER_ID), { client_secret: "x" }))).toMatch(/secret/);
  });

  it("allows only the registered grant per client", async () => {
    const response = await tokenRequest({
      grant_type: "client_credentials",
      client_id: mock.clientId,
      scope: "https://graph.microsoft.com/.default",
      client_assertion_type: CLIENT_ASSERTION_TYPE,
      client_assertion: await assertion(mock.clientId, { key: staffCert }),
    });
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toBe("unauthorized_client");
  });

  it("completes the authorization code flow of crm-staff with private_key_jwt", async () => {
    const verifier = "v".repeat(64);
    const authorize = new URL(`${mock.authority}/${mock.tenantId}/oauth2/v2.0/authorize`);
    for (const [name, value] of Object.entries({
      client_id: mock.clientId,
      response_type: "code",
      redirect_uri: REDIRECT,
      scope: "openid profile email",
      code_challenge: pkceChallenge(verifier),
      code_challenge_method: "S256",
      mock_persona: "admin",
    })) {
      authorize.searchParams.set(name, value);
    }
    const redirect = await fetch(authorize, { redirect: "manual" });
    const code = new URL(redirect.headers.get("location") ?? "").searchParams.get("code") ?? "";
    const sign = createClientAssertionSigner(loadClientCertificate(staffCert));
    const response = await tokenRequest({
      grant_type: "authorization_code",
      client_id: mock.clientId,
      code,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
      client_assertion_type: CLIENT_ASSERTION_TYPE,
      client_assertion: await sign({ clientId: mock.clientId, tokenEndpoint: mock.tokenEndpoint }),
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as { id_token?: string }).id_token).toMatch(/^ey/);
  });
});
