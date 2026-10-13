#!/usr/bin/env bash
# Switch the local .env from the mock OIDC provider to a real Microsoft Entra ID TEST registration (never prod: the
# test registration has a localhost redirect URI and short-lived credentials — backlog 47).
#   tools/dev/use-entra.sh <tenant-id> <client-id>                        client secret (asked for, hidden input)
#   tools/dev/use-entra.sh <tenant-id> <client-id> --cert <crt> <key>     certificate (private_key_jwt, as in prod)
# The certificate must be uploaded to the registration; the key is PKCS#8 RSA >= 3072 bits (openssl genpkey).
# Keeps a backup of the previous .env and never prints the secret. Revert to the mock: cp .env.mock-backup .env
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="$ROOT/.env"
BACKUP="$ROOT/.env.mock-backup"
GUID='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'

usage() { sed -n '4,5p' "${BASH_SOURCE[0]}" | sed 's/^#   //' >&2; exit 2; }
[[ $# -eq 2 || $# -eq 5 ]] || usage
TENANT_ID="$1"
CLIENT_ID="$2"
[[ "$TENANT_ID" =~ $GUID && "$CLIENT_ID" =~ $GUID ]] || { echo "tenant and client id must be GUIDs" >&2; exit 2; }
MODE=secret
CERT_FILE=""
KEY_FILE=""
if [[ $# -eq 5 ]]; then
  [[ "$3" == "--cert" ]] || usage
  MODE=cert
  CERT_FILE="$(cd "$(dirname "$4")" && pwd)/$(basename "$4")"
  KEY_FILE="$(cd "$(dirname "$5")" && pwd)/$(basename "$5")"
  [[ -r "$CERT_FILE" && -r "$KEY_FILE" ]] || { echo "certificate or key file is not readable" >&2; exit 1; }
fi

[[ -f "$ENV_FILE" ]] || { echo "No .env in $ROOT (copy .env.example first)"; exit 1; }

SECRET=""
if [[ "$MODE" == secret ]]; then
  printf 'Paste the Entra client secret VALUE and press Enter (input is hidden): '
  IFS= read -rs SECRET
  echo
  [[ -n "$SECRET" ]] || { echo "Empty secret, nothing changed."; exit 1; }
fi

[[ -f "$BACKUP" ]] || cp "$ENV_FILE" "$BACKUP"
chmod 600 "$BACKUP"

# The secret is passed through the environment of a single child process, not argv, so it never appears in ps output.
CRM_ENTRA_SECRET="$SECRET" python3 -I - "$ENV_FILE" "$MODE" "$TENANT_ID" "$CLIENT_ID" "$CERT_FILE" "$KEY_FILE" <<'PY'
import os, sys
path, mode, tenant, client, cert, key = sys.argv[1:7]
values = {"ENTRA_TENANT_ID": tenant, "ENTRA_CLIENT_ID": client}
if mode == "cert":
    values.update({"ENTRA_CLIENT_CERT_FILE": cert, "ENTRA_CLIENT_KEY_FILE": key})
    disable = {"ENTRA_AUTHORITY", "ENTRA_CLIENT_SECRET", "ENTRA_CLIENT_SECRET_FILE"}
else:
    values["ENTRA_CLIENT_SECRET"] = os.environ["CRM_ENTRA_SECRET"]
    disable = {"ENTRA_AUTHORITY", "ENTRA_CLIENT_SECRET_FILE", "ENTRA_CLIENT_CERT_FILE", "ENTRA_CLIENT_KEY_FILE"}
seen, out = set(), []
for line in open(path, encoding="utf-8"):
    key_name = line.split("=", 1)[0].strip()
    if "=" in line and not line.lstrip().startswith("#"):
        if key_name in values:
            out.append(f"{key_name}={values[key_name]}\n"); seen.add(key_name); continue
        if key_name in disable:
            out.append(f"# {key_name} disabled: real Entra ID (see tools/dev/use-entra.sh)\n# " + line); continue
    out.append(line)
for key_name, value in values.items():
    if key_name not in seen:
        out.append(f"{key_name}={value}\n")
with open(path, "w", encoding="utf-8") as f:
    f.writelines(out)
os.chmod(path, 0o600)
PY
unset SECRET

echo "Done: .env now points to Entra tenant $TENANT_ID, app $CLIENT_ID ($MODE; values not shown)."
echo "Backup of the previous .env: .env.mock-backup. Restart the staff dev server to apply."
