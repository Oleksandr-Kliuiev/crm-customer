import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ClientCertificatePem } from "./certificate.ts";

export interface TestCertificate extends ClientCertificatePem {
  /** Writes both PEMs into `directory` (`<name>.crt`, `<name>.key`, mode 0600) and returns the paths. */
  writeTo(directory: string, name: string): { readonly certFile: string; readonly keyFile: string };
}

/**
 * Self-signed certificate with a fresh RSA key for tests and the local mock (never for a real registration):
 * the same `openssl` commands as `tools/dev/entra-certs.sh`. Requires `openssl` on PATH (macOS, CI runners).
 */
export function createTestCertificate(options: { readonly days?: number; readonly bits?: number } = {}): TestCertificate {
  const directory = mkdtempSync(path.join(tmpdir(), "crm-entra-cert-"));
  try {
    const keyFile = path.join(directory, "client.key");
    const certFile = path.join(directory, "client.crt");
    const bits = String(options.bits ?? 3072);
    execFileSync("openssl", ["genpkey", "-algorithm", "RSA", "-pkeyopt", `rsa_keygen_bits:${bits}`, "-out", keyFile], {
      stdio: "ignore",
    });
    execFileSync(
      "openssl",
      ["req", "-new", "-x509", "-key", keyFile, "-out", certFile, "-days", String(options.days ?? 30), "-subj", "/CN=crm-test"],
      { stdio: "ignore" },
    );
    const certificatePem = readFileSync(certFile, "utf8");
    const privateKeyPem = readFileSync(keyFile, "utf8");
    return {
      certificatePem,
      privateKeyPem,
      writeTo(target, name) {
        const files = { certFile: path.join(target, `${name}.crt`), keyFile: path.join(target, `${name}.key`) };
        writeFileSync(files.certFile, certificatePem, { mode: 0o600 });
        writeFileSync(files.keyFile, privateKeyPem, { mode: 0o600 });
        return files;
      },
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
