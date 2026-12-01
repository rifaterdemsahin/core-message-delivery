#!/usr/bin/env bash
# Deploy to Fly.io. The Fly API token is read from Azure Key Vault at deploy
# time and never written to disk or committed.
set -euo pipefail

VAULT="${VAULT:-dp-kv-deliverypilot}"
SECRET="${SECRET:-FLY-API-TOKEN}"
APP="${APP:-core-message-delivery}"

cd "$(dirname "$0")"

echo "Fetching ${SECRET} from Azure Key Vault ${VAULT}..."
FLY_API_TOKEN="$(az keyvault secret show --vault-name "$VAULT" --name "$SECRET" --query value -o tsv)"
export FLY_API_TOKEN

# Feedback read key lives in Key Vault; it is synced to Fly as a secret.
FB_SECRET="${FB_SECRET:-core-message-delivery-feedback-key}"
FEEDBACK_READ_KEY="$(az keyvault secret show --vault-name "$VAULT" --name "$FB_SECRET" --query value -o tsv)"

if ! fly status --app "$APP" >/dev/null 2>&1; then
  fly apps create "$APP"
fi

[[ "$(fly volumes list --app "$APP" 2>/dev/null)" == *feedback_data* ]] || \
  fly volumes create feedback_data --app "$APP" --region lhr --size 1 --yes
# Azure Blob Storage for comments + feedback (container URL + container SAS live in Key Vault).
BLOB_URL="$(az keyvault secret show --vault-name "$VAULT" --name core-message-delivery-storage-url --query value -o tsv 2>/dev/null || true)"
BLOB_SAS="$(az keyvault secret show --vault-name "$VAULT" --name core-message-delivery-storage-sas --query value -o tsv 2>/dev/null || true)"
{
  echo "FEEDBACK_READ_KEY=$FEEDBACK_READ_KEY"
  if [[ -n "$BLOB_URL" && -n "$BLOB_SAS" ]]; then
    echo "AZURE_BLOB_URL=$BLOB_URL"
    echo "AZURE_BLOB_SAS=$BLOB_SAS"
  else
    echo "Azure storage secrets not found in Key Vault; using the Fly volume." >&2
  fi
} | fly secrets import --app "$APP" --stage

fly deploy --app "$APP" --remote-only --ha=false
echo "Live: https://${APP}.fly.dev"
