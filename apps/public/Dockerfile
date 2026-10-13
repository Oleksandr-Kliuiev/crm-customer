# syntax=docker/dockerfile:1@sha256:4edf897a3ffa55b89f906fc8cc78afdb3f1834cc9c7083565e611a8a7d5fe99e
# apps/public image: Next.js standalone server, non-root. Build from the repository root:
#   docker build -f apps/public/Dockerfile -t crm-public .
# Configuration comes from the environment at run time (S1-foundation §5); the image contains no .env.
ARG NODE_IMAGE=node:24.21.0-alpine3.24@sha256:ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1

FROM ${NODE_IMAGE} AS pnpm
ENV CI=true NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@11.11.0 && npm cache clean --force
WORKDIR /repo

FROM pnpm AS build
COPY . .
# The base image is the Node runtime: `--no-runtime` skips the devEngines Node download (package.json pins it for
# developers only). `pnpm fetch` cannot skip it, so the store lives in a BuildKit cache mount instead of a layer.
RUN --mount=type=cache,id=crm-pnpm-store,target=/pnpm/store \
  pnpm install --frozen-lockfile --no-runtime --store-dir /pnpm/store --filter "@crm/public..."
RUN pnpm --filter @crm/public run build

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3001
# Listen on all interfaces inside the container. Next.js 16.4 standalone with HOSTNAME=127.0.0.1 treats its own
# locale rewrite (/ → /nb) as external and loops, so the platform must not override this with a specific address.
ENV HOSTNAME=0.0.0.0
WORKDIR /app
# Files stay owned by root and read-only for the runtime user.
COPY --from=build /repo/apps/public/.next/standalone ./
COPY --from=build /repo/apps/public/.next/static ./apps/public/.next/static
# `node` (uid 1000) from the base image; numeric so runAsNonRoot checks can verify it.
USER 1000:1000
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "apps/public/server.js"]
