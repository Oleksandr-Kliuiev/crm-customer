// Local stand-in for Microsoft Entra ID sign-in. Development, integration tests and E2E only; never deployed
// (no Dockerfile copies it, and the staff config rejects a non-Entra authority outside APP_ENV=local).
export { type MockOidc, type MockOidcOptions, startMockOidc } from "./server.ts";
export { type ClaimOverrides } from "./tokens.ts";
export { callbackUrl } from "./callback.ts";
