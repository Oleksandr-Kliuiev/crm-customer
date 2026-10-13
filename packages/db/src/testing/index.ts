// Test-only helpers (`@crm/db/testing`): never imported by application code. testcontainers is a dev dependency.
export { exampleEnv } from "./env.ts";
export { POSTGRES_IMAGE, POSTGRES_INITDB_ARGS } from "./image.ts";
export { startTestDatabase, type TestDatabase, withClient } from "./postgres.ts";
