// Local stand-in for Microsoft Entra ID sign-in and the Graph reads of the worker. Development, integration tests
// and E2E only; never deployed (no production image copies it, and the configuration rejects a non-Entra authority
// or Graph URL outside APP_ENV=local).
export { type MockOidc, type MockOidcOptions, startMockOidc } from "./server.ts";
export { type MockClientOptions, type MockGrant } from "./clients.ts";
export { type GraphFailure } from "./graph-stub.ts";
export { type ClaimOverrides } from "./tokens.ts";
export { callbackUrl } from "./callback.ts";
