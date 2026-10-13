#!/usr/bin/env bash
# Smoke test for a built image (CI job `images`, also runnable locally after `docker build`):
#   tools/ci/image-smoke.sh <staff|public|worker> [image]
# Proves the image runs its real entrypoint as a non-root user:
# - staff/public: the server starts from .env.example values and /api/healthz answers 200;
# - worker: migrations run from the same image against the docker-compose.yml PostgreSQL (image and initdb arguments
#   taken from there, then checked: major 18, ICU nb-NO), then the worker starts and stays up.
set -euo pipefail

APP="${1:?usage: image-smoke.sh <staff|public|worker> [image]}"
IMAGE="${2:-crm-${APP}:ci}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WORK="$(mktemp -d)"
NAME="crm-smoke-${APP}-$$"
PG="${NAME}-pg"
PG_IMAGE="$(sed -n 's/^ *image: *\(postgres:.*\)$/\1/p' "${ROOT}/docker-compose.yml" | head -n 1)"
PG_INITDB_ARGS="$(sed -n 's/^ *POSTGRES_INITDB_ARGS: *//p' "${ROOT}/docker-compose.yml" | head -n 1)"

cleanup() {
  docker rm -f "${NAME}" "${PG}" >/dev/null 2>&1 || true
  rm -rf "${WORK}"
}
trap cleanup EXIT

fail() {
  echo "image-smoke(${APP}): $*" >&2
  docker logs "${NAME}" 2>&1 | tail -n 40 >&2 || true
  exit 1
}

# 1. The image's default user is not root (an empty result means the image did not run at all).
uid="$(docker run --rm --entrypoint id "${IMAGE}" -u)"
[[ -n "${uid}" && "${uid}" != "0" ]] || fail "expected a non-root uid, got '${uid}'"

# Env file from .env.example (comments and blank lines dropped). The worker containers share PostgreSQL's network
# namespace, so the loopback URLs the local bootstrap insists on stay valid (port 5432 inside the namespace).
grep -Ev '^\s*(#|$)' "${ROOT}/.env.example" | sed "s#@127.0.0.1:5433/#@127.0.0.1:5432/#" >"${WORK}/env"
password="$(sed -n 's/^POSTGRES_PASSWORD=//p' "${WORK}/env")"

assert_process_not_root() {
  local users
  users="$(docker top "${NAME}" -o pid,user | tail -n +2 | awk '{print $2}' | sort -u)"
  [[ -n "${users}" ]] || fail "no processes running"
  if grep -qx root <<<"${users}"; then fail "a process runs as root"; fi
}

if [[ "${APP}" == "staff" || "${APP}" == "public" ]]; then
  port=3000
  [[ "${APP}" == "public" ]] && port=3001
  docker run -d --name "${NAME}" --env-file "${WORK}/env" -p "127.0.0.1::${port}" "${IMAGE}" >/dev/null
  host_port="$(docker port "${NAME}" "${port}/tcp" | head -n 1 | sed 's/.*://')"
  for _ in $(seq 1 60); do
    if curl -fsS "http://127.0.0.1:${host_port}/api/healthz" >/dev/null 2>&1; then
      assert_process_not_root
      echo "image-smoke(${APP}): healthz 200, uid ${uid}"
      exit 0
    fi
    [[ "$(docker inspect -f '{{.State.Running}}' "${NAME}")" == "true" ]] || fail "container exited"
    sleep 1
  done
  fail "healthz did not answer in 60 s"
fi

[[ "${APP}" == "worker" ]] || fail "unknown app"
docker run -d --name "${PG}" -e POSTGRES_DB=crm -e POSTGRES_USER=postgres \
  -e "POSTGRES_PASSWORD=${password}" -e "POSTGRES_INITDB_ARGS=${PG_INITDB_ARGS}" "${PG_IMAGE}" >/dev/null
for _ in $(seq 1 60); do
  docker exec "${PG}" pg_isready -U postgres -d crm -h 127.0.0.1 >/dev/null 2>&1 && break
  sleep 1
done
docker run --rm --network "container:${PG}" --env-file "${WORK}/env" "${IMAGE}" node packages/db/src/migrate/cli.ts \
  || fail "migrations failed"
cluster="$(docker exec "${PG}" psql -U postgres -d crm -Atc \
  "select current_setting('server_version_num')::int / 10000, datlocprovider, datlocale, pg_encoding_to_char(encoding)
   from pg_database where datname = 'crm'")"
[[ "${cluster}" == "18|i|nb-NO|UTF8" ]] || fail "unexpected cluster settings '${cluster}' (want 18|i|nb-NO|UTF8)"
docker run -d --name "${NAME}" --network "container:${PG}" --env-file "${WORK}/env" "${IMAGE}" >/dev/null
for _ in $(seq 1 30); do
  if docker logs "${NAME}" 2>&1 | grep -q '"event":"worker.started"'; then
    sleep 3
    [[ "$(docker inspect -f '{{.State.Running}}' "${NAME}")" == "true" ]] || fail "worker exited after start"
    assert_process_not_root
    docker stop -t 30 "${NAME}" >/dev/null
    [[ "$(docker inspect -f '{{.State.ExitCode}}' "${NAME}")" == "0" ]] || fail "worker did not stop cleanly"
    echo "image-smoke(worker): migrated, started, stopped cleanly, uid ${uid}"
    exit 0
  fi
  [[ "$(docker inspect -f '{{.State.Running}}' "${NAME}")" == "true" ]] || fail "worker exited"
  sleep 1
done
fail "worker did not log worker.started in 30 s"
