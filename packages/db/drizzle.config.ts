import { defineConfig } from "drizzle-kit";

// Used only for `drizzle-kit generate`; migrations are applied by `pnpm db:migrate` (src/migrate/run.ts),
// which runs them as `migrator`. Module tables live in packages/core/src/<module>/schema.ts (from S1.2).
export default defineConfig({
  dialect: "postgresql",
  schema: "../core/src/*/schema.ts",
  out: "./migrations",
  migrations: { schema: "drizzle", table: "__drizzle_migrations" },
  breakpoints: true,
});
