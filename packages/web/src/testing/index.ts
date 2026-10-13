// Test-only helpers (`@crm/web/testing`): never imported by application code.
export { buildNextApp, freePort, type RunningNextServer, startStandaloneServer } from "./next-server.ts";
export { cspNonce, hasThemeBootInHead, scriptsWithoutNonce, scriptTags } from "./page-checks.ts";
