import { createHash, X509Certificate } from "node:crypto";
import { decodeProtectedHeader, importX509, jwtVerify } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { CertificateError, loadClientCertificate } from "./certificate.ts";
import { ASSERTION_LIFETIME_SECONDS, createClientAssertionSigner } from "./client-assertion.ts";
import { createTestCertificate, type TestCertificate } from "./testing.ts";

let cert: TestCertificate;
let other: TestCertificate;

beforeAll(() => {
  cert = createTestCertificate({ days: 20 });
  other = createTestCertificate();
});

function codeOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(CertificateError);
    expect((error as Error).message).not.toContain("BEGIN");
    return (error as CertificateError).code;
  }
  return "no error";
}

describe("loadClientCertificate", () => {
  it("computes the SHA-256 thumbprint and the expiry", () => {
    const loaded = loadClientCertificate(cert);
    const der = new X509Certificate(cert.certificatePem).raw;
    expect(loaded.thumbprintS256).toBe(createHash("sha256").update(der).digest("base64url"));
    const days = (loaded.notAfter.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(19);
    expect(days).toBeLessThanOrEqual(20);
  });

  it("refuses broken PEM, PKCS#1 keys, small keys and a key of another certificate", () => {
    expect(codeOf(() => loadClientCertificate({ ...cert, certificatePem: "garbage" }))).toBe("invalid_certificate");
    expect(codeOf(() => loadClientCertificate({ ...cert, privateKeyPem: "garbage" }))).toBe("invalid_key");
    const pkcs1 = "-----BEGIN RSA PRIVATE KEY-----\nAAAA\n-----END RSA PRIVATE KEY-----\n";
    expect(codeOf(() => loadClientCertificate({ ...cert, privateKeyPem: pkcs1 }))).toBe("key_not_pkcs8");
    expect(codeOf(() => loadClientCertificate({ ...cert, privateKeyPem: other.privateKeyPem }))).toBe("key_mismatch");
    const small = createTestCertificate({ bits: 2048 });
    expect(codeOf(() => loadClientCertificate(small))).toBe("key_too_small");
  });
});

describe("createClientAssertionSigner", () => {
  it("signs a PS256 assertion with x5t#S256 that verifies against the certificate", async () => {
    const loaded = loadClientCertificate(cert);
    const now = Date.UTC(2026, 9, 13, 12, 0, 0);
    const sign = createClientAssertionSigner(loaded, { now: () => now });
    const endpoint = "https://login.microsoftonline.com/tenant/oauth2/v2.0/token";
    const first = await sign({ clientId: "client-1", tokenEndpoint: endpoint });
    const second = await sign({ clientId: "client-1", tokenEndpoint: endpoint });
    expect(decodeProtectedHeader(first)).toEqual({ alg: "PS256", typ: "JWT", "x5t#S256": loaded.thumbprintS256 });
    const key = await importX509(cert.certificatePem, "PS256");
    const { payload } = await jwtVerify(first, key, {
      issuer: "client-1",
      subject: "client-1",
      audience: endpoint,
      currentDate: new Date(now),
    });
    expect(payload.exp).toBe((payload.iat ?? 0) + ASSERTION_LIFETIME_SECONDS);
    expect(payload.nbf).toBe(payload.iat);
    expect(ASSERTION_LIFETIME_SECONDS).toBeLessThanOrEqual(600);
    const { payload: again } = await jwtVerify(second, key, { currentDate: new Date(now) });
    expect(again.jti).not.toBe(payload.jti);
  });
});
