#!/usr/bin/env bash
# Switch the local .env from the mock OIDC provider to a real Microsoft Entra ID app registration.
# Asks for the client secret without echoing it, keeps a backup of the previous .env and never prints the secret.
# Usage: tools/dev/use-entra.sh [tenant-id] [client-id]
# Revert to the mock provider: cp .env.mock-backup .env
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="$ROOT/.env"
BACKUP="$ROOT/.env.mock-backup"
TENANT_ID="${1:-0d1a85ad-8071-4d43-bd29-602cebf92fe4}"
CLIENT_ID="${2:-8d7cb67e-6c05-42ca-88be-db81d1f1996a}"

[[ -f "$ENV_FILE" ]] || { echo "No .env in $ROOT (copy .env.example first)"; exit 1; }

printf 'Paste the Entra client secret VALUE and press Enter (input is hidden): '
IFS= read -rs SECRET
echo
[[ -n "$SECRET" ]] || { echo "Empty secret, nothing changed."; exit 1; }

[[ -f "$BACKUP" ]] || cp "$ENV_FILE" "$BACKUP"
chmod 600 "$BACKUP"

# The secret is passed through the environment of a single child process, not argv, so it never appears in ps output.
CRM_ENTRA_SECRET="$SECRET" python3 -I - "$ENV_FILE" "$TENANT_ID" "$CLIENT_ID" <<'PY'
import os, sys
path, tenant, client = sys.argv[1], sys.argv[2], sys.argv[3]
values = {"ENTRA_TENANT_ID": tenant, "ENTRA_CLIENT_ID": client, "ENTRA_CLIENT_SECRET": os.environ["CRM_ENTRA_SECRET"]}
seen, out = set(), []
for line in open(path, encoding="utf-8"):
    key = line.split("=", 1)[0].strip()
    if "=" in line and not line.lstrip().startswith("#"):
        if key in values:
            out.append(f"{key}={values[key]}\n"); seen.add(key); continue
        if key == "ENTRA_AUTHORITY":
            out.append("# ENTRA_AUTHORITY disabled: real Entra ID (see tools/dev/use-entra.sh)\n# " + line); continue
    out.append(line)
for key, value in values.items():
    if key not in seen:
        out.append(f"{key}={value}\n")
with open(path, "w", encoding="utf-8") as f:
    f.writelines(out)
os.chmod(path, 0o600)
PY
unset SECRET

echo "Done: .env now points to Entra tenant $TENANT_ID, app $CLIENT_ID (secret stored, not shown)."
echo "Backup of the previous .env: .env.mock-backup. Restart the staff dev server to apply."
