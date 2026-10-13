// Public API of @crm/db: per-app Drizzle clients and role names. Migrations run through `pnpm db:migrate`.
export {
  createDb,
  createPool,
  type Database,
  type DatabaseHandle,
  type EntraTokenProvider,
  pingDatabase,
  type PoolOptions,
} from "./client.ts";
export { GROUP_ROLE, MIGRATOR_ROLE } from "./roles.ts";
