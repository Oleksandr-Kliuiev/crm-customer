// Microsoft Entra ID app credentials (D24): certificate loading, the `private_key_jwt` client assertion signer used
// by staff sign-in (Better Auth `clientAssertion`) and the worker's client credentials token source for Graph.
export {
  CERTIFICATE_ERROR_CODES,
  type CertificateErrorCode,
  CertificateError,
  certificateThumbprintS256,
  type ClientCertificate,
  type ClientCertificatePem,
  loadClientCertificate,
  MIN_RSA_KEY_BITS,
} from "./certificate.ts";
export {
  ASSERTION_LIFETIME_SECONDS,
  CLIENT_ASSERTION_TYPE,
  type ClientAssertionRequest,
  type ClientAssertionSigner,
  createClientAssertionSigner,
} from "./client-assertion.ts";
export {
  type AccessTokenSource,
  type ClientCredentialsOptions,
  ClientCredentialsTokenSource,
  GRAPH_SCOPE,
  TOKEN_ERROR_CODES,
  TOKEN_REFRESH_MARGIN_MS,
  type TokenErrorCode,
  TokenError,
} from "./token-source.ts";
