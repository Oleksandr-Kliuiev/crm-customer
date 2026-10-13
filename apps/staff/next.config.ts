import { existsSync } from "node:fs";
import path from "node:path";
import { apiSecurityHeaders, downloadSecurityHeaders, staticSecurityHeaders } from "@crm/web/security";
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
  reactStrictMode: true,
  transpilePackages: ["@crm/core", "@crm/db", "@crm/integrations", "@crm/ui", "@crm/web"],
  serverExternalPackages: ["pg"],
  headers() {
    return Promise.resolve([
      { source: "/:path*", headers: staticSecurityHeaders("staff") },
      { source: "/api/:path*", headers: apiSecurityHeaders() },
      // After the /api rule: the last matching value wins (file downloads, S1.3 step 3).
      { source: "/api/documents/:path*", headers: downloadSecurityHeaders() },
    ]);
  },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
