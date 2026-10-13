import { existsSync } from "node:fs";
import path from "node:path";
import { apiSecurityHeaders, staticSecurityHeaders } from "@crm/web/security";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const monorepoRoot = path.join(import.meta.dirname, "../..");

// Local development reads the shared root .env (also used by docker compose and the worker). In containers the
// variables come from the platform and no file exists, so this is a no-op there.
// Variables already set in the environment win over the file.
const rootEnvFile = path.join(monorepoRoot, ".env");
if (existsSync(rootEnvFile)) process.loadEnvFile(rootEnvFile);

const nextConfig: NextConfig = {
  output: "standalone",
  // Trace workspace packages from the monorepo root into the standalone bundle.
  outputFileTracingRoot: monorepoRoot,
  turbopack: { root: monorepoRoot },
  poweredByHeader: false,
  // Server-rendered localized 404 for unmatched URLs (src/app/global-not-found.tsx): the root layout lives under
  // the dynamic `[locale]` segment, so a `[locale]/not-found.tsx` alone is only rendered after hydration.
  experimental: { globalNotFound: true },
  reactStrictMode: true,
  transpilePackages: ["@crm/core", "@crm/db", "@crm/telemetry", "@crm/ui", "@crm/web"],
  serverExternalPackages: ["@azure/monitor-opentelemetry", "pg"],
  headers() {
    return Promise.resolve([
      { source: "/:path*", headers: staticSecurityHeaders("public") },
      { source: "/api/:path*", headers: apiSecurityHeaders() },
    ]);
  },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
