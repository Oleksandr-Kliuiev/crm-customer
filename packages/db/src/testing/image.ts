/**
 * The PostgreSQL image and cluster settings shared by docker-compose.yml (`pnpm dev`), Testcontainers and
 * tools/ci/image-smoke.sh (which reads both from docker-compose.yml); `image.test.ts` keeps them identical.
 * Official Debian image (glibc and ICU as in prod; Alpine differs), pinned by digest so a re-pushed tag cannot change
 * what CI tests with. Bump tag and digest together. The crm-postgres image of the stack (S1.3 step 4) builds on it.
 */
export const POSTGRES_IMAGE =
  "postgres:18.6-trixie@sha256:74935e72241653ca55e0414067e6d8763aceb8a810eb51b452253ec3dcfc4336";

/**
 * initdb settings: UTF-8, ICU collation nb-NO (Norwegian sort order, design-system §8) with a neutral C.UTF-8 libc
 * locale, SCRAM for TCP connections.
 */
export const POSTGRES_INITDB_ARGS =
  "--encoding=UTF8 --locale=C.UTF-8 --locale-provider=icu --icu-locale=nb-NO --auth-host=scram-sha-256";
