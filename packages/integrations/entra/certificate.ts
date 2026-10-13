import { createHash, createPrivateKey, type KeyObject, X509Certificate } from "node:crypto";

/**
 * Client certificate of an Entra ID app registration (D24): the X.509 certificate uploaded to the registration and
 * its private key, both PEM. The key is PKCS#8 (`openssl genpkey`), RSA of at least 3072 bits (architecture §6.4).
 */
export interface ClientCertificatePem {
  readonly certificatePem: string;
  readonly privateKeyPem: string;
}

export interface ClientCertificate {
  /** `x5t#S256`: SHA-256 of the DER certificate, base64url (how Entra finds the uploaded certificate). */
  readonly thumbprintS256: string;
  readonly privateKeyPem: string;
  readonly notAfter: Date;
}

export const MIN_RSA_KEY_BITS = 3072;

export const CERTIFICATE_ERROR_CODES = [
  "invalid_certificate",
  "invalid_key",
  "key_not_pkcs8",
  "key_not_rsa",
  "key_too_small",
  "key_mismatch",
] as const;
export type CertificateErrorCode = (typeof CERTIFICATE_ERROR_CODES)[number];

/** The message is the code only: never PEM content, paths or certificate subjects. */
export class CertificateError extends Error {
  override readonly name = "CertificateError";
  readonly code: CertificateErrorCode;

  constructor(code: CertificateErrorCode) {
    super(code);
    this.code = code;
  }
}

/** SHA-256 thumbprint of a PEM certificate as Entra's `x5t#S256` header carries it. */
export function certificateThumbprintS256(certificatePem: string): string {
  return createHash("sha256").update(parseCertificate(certificatePem).raw).digest("base64url");
}

function parseCertificate(pem: string): X509Certificate {
  try {
    return new X509Certificate(pem);
  } catch {
    throw new CertificateError("invalid_certificate");
  }
}

function parseKey(pem: string): KeyObject {
  if (!/-----BEGIN PRIVATE KEY-----/.test(pem)) {
    // PKCS#1 (`BEGIN RSA PRIVATE KEY`) and encrypted keys are refused: jose's importPKCS8 reads PKCS#8 only.
    throw new CertificateError(/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(pem) ? "key_not_pkcs8" : "invalid_key");
  }
  try {
    return createPrivateKey({ key: pem, format: "pem" });
  } catch {
    throw new CertificateError("invalid_key");
  }
}

/**
 * Validates a certificate and its key: parsable PEM, PKCS#8 RSA key of at least 3072 bits that belongs to the
 * certificate. Throws CertificateError. Expiry is not checked here: an expired certificate is reported by
 * `entra.credentials.check` and refused by Entra, while the app still starts.
 */
export function loadClientCertificate(pem: ClientCertificatePem): ClientCertificate {
  const certificate = parseCertificate(pem.certificatePem);
  const key = parseKey(pem.privateKeyPem);
  if (key.asymmetricKeyType !== "rsa") throw new CertificateError("key_not_rsa");
  if ((key.asymmetricKeyDetails?.modulusLength ?? 0) < MIN_RSA_KEY_BITS) throw new CertificateError("key_too_small");
  if (!certificate.checkPrivateKey(key)) throw new CertificateError("key_mismatch");
  return {
    thumbprintS256: createHash("sha256").update(certificate.raw).digest("base64url"),
    privateKeyPem: pem.privateKeyPem,
    notAfter: certificate.validToDate,
  };
}
