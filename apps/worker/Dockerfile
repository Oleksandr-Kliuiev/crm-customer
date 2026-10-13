# syntax=docker/dockerfile:1@sha256:4edf897a3ffa55b89f906fc8cc78afdb3f1834cc9c7083565e611a8a7d5fe99e
# apps/worker image: Graphile Worker on Node 24 (TypeScript sources run directly via type stripping), non-root.
# Build from the repository root:
#   docker build -f apps/worker/Dockerfile -t crm-worker .
# The same image runs migrations (the `migrate` service of the stack, S1.3): node packages/db/src/migrate/cli.ts
ARG NODE_IMAGE=node:24.21.0-alpine3.24@sha256:ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1

FROM ${NODE_IMAGE} AS pnpm
ENV CI=true
RUN npm install --global pnpm@11.11.0 && npm cache clean --force
WORKDIR /repo

FROM pnpm AS build
# Download every locked production package into the store: this layer is reused until the lockfile changes.
# The devEngines Node runtime is a devDependency, so `--prod` never downloads it; the base image is the runtime.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch --prod
COPY . .
# Production dependencies of the worker and its workspace packages only. `pnpm fetch` also links the other apps'
# packages (Next.js, ...) into node_modules, so start from an empty one. Workspace packages stay outside
# node_modules (symlinked), because Node does not strip types from files under node_modules.
RUN rm -rf node_modules && pnpm install --frozen-lockfile --offline --prod --no-runtime --filter "@crm/worker..."
# Drop what the worker never loads: other apps, UI packages, the mock sign-in provider, tests and test helpers.
RUN rm -rf apps/staff apps/public packages/ui packages/web packages/config packages/oidc-mock tools \
  && find apps packages -type d \( -name __int__ -o -name test -o -name testing \) -prune -exec rm -rf {} + \
  && find apps packages -name "*.test.ts" -delete

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
WORKDIR /app
# Files stay owned by root and read-only for the runtime user.
COPY --from=build /repo ./
# `node` (uid 1000) from the base image; numeric so runAsNonRoot checks can verify it.
USER 1000:1000
# No HTTP endpoint: liveness is the process itself (SIGTERM drains running jobs within 25 s).
STOPSIGNAL SIGTERM
CMD ["node", "apps/worker/src/main.ts"]
