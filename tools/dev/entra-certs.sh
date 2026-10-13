#!/usr/bin/env bash
# Create self-signed certificates for the LOCAL mock Entra ID (crm-staff sign-in, crm-worker Graph), D24.
# Never upload them to a real registration: real keys are created on the server (docs/ops/entra-app-registration.md).
# Usage: tools/dev/entra-certs.sh [output-dir] [days]   (default: .data/entra, 180 days)
# Writes <dir>/crm-staff.{crt,key} and <dir>/crm-worker.{crt,key}; keys are PKCS#8 RSA 3072, mode 0600.
# Existing files are kept (delete them to rotate). Nothing secret is printed.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DIR="${1:-$ROOT/.data/entra}"
DAYS="${2:-180}"
[[ "$DAYS" =~ ^[0-9]+$ ]] || { echo "days must be a number" >&2; exit 2; }

mkdir -p "$DIR"
chmod 700 "$DIR"
umask 077
for name in crm-staff crm-worker; do
  key="$DIR/$name.key"
  crt="$DIR/$name.crt"
  if [[ -f "$key" && -f "$crt" ]]; then
    echo "kept    $crt"
    continue
  fi
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out "$key" 2>/dev/null
  openssl req -new -x509 -key "$key" -out "$crt" -days "$DAYS" -subj "/CN=$name (local mock)" 2>/dev/null
  echo "created $crt (valid $DAYS days)"
done
echo "Use them in .env as described in .env.example (ENTRA_CLIENT_CERT_FILE, ENTRA_WORKER_CERT_FILE, ...)."
