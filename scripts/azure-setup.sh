#!/usr/bin/env bash
# Sätter upp allt i Azure/Entra och GitHub för Lagappen i ett svep. Kan köras om – det som redan finns återanvänds.
#
#   1. App-registrering i Entra ID (SPA, redirect-URI:er, Graph-behörigheter, administratörsmedgivande)
#   2. Azure Static Web App (gratisnivå) som appen publiceras till
#   3. GitHub: secret AZURE_STATIC_WEB_APPS_API_TOKEN och variablerna VITE_* (om gh är inloggad)
#   4. Teams-paketet teams/build/THH-Lagappen.zip
#
# Kör från repots rotmapp i Azure Cloud Shell (Bash) eller lokalt med az och gh installerade:
#   bash scripts/azure-setup.sh
# Kontot måste vara global administratör i tenanten och ha en Azure-prenumeration.
set -euo pipefail

APP_NAME="${APP_NAME:-THH Lagappen}"
SWA_NAME="${SWA_NAME:-thh-lagappen}"
RG="${RG:-rg-thh-lagappen}"
LOCATION="${LOCATION:-westeurope}"
SP_SITE="${SP_SITE:-thhteam16.sharepoint.com:/sites/TyresHanvikenHockey}"
REPO="${REPO:-thh-hockey/team16-lagappen}"
GRAPH=00000003-0000-0000-c000-000000000000

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

step "Konto"
az account show --query "{konto:user.name, prenumeration:name, tenant:tenantId}" -o table
TENANT_ID=$(az account show --query tenantId -o tsv)

step "Azure Static Web App ($SWA_NAME)"
az provider register --namespace Microsoft.Web --wait >/dev/null
az group create -n "$RG" -l "$LOCATION" -o none
if ! az staticwebapp show -n "$SWA_NAME" -g "$RG" -o none 2>/dev/null; then
  az staticwebapp create -n "$SWA_NAME" -g "$RG" -l "$LOCATION" --sku Free -o none
fi
HOST=$(az staticwebapp show -n "$SWA_NAME" -g "$RG" --query defaultHostname -o tsv)
SWA_TOKEN=$(az staticwebapp secrets list -n "$SWA_NAME" -g "$RG" --query properties.apiKey -o tsv)
echo "Adress: https://$HOST/"

step "App-registrering i Entra ID ($APP_NAME)"
APP_ID=$(az ad app list --display-name "$APP_NAME" --query "[0].appId" -o tsv)
if [ -z "$APP_ID" ]; then
  APP_ID=$(az ad app create --display-name "$APP_NAME" --sign-in-audience AzureADMyOrg --query appId -o tsv)
fi
OBJ_ID=$(az ad app show --id "$APP_ID" --query id -o tsv)
az rest --method PATCH --uri "https://graph.microsoft.com/v1.0/applications/$OBJ_ID" \
  --headers "Content-Type=application/json" \
  --body "{\"spa\":{\"redirectUris\":[\"https://$HOST/\",\"brk-multihub://$HOST\",\"http://localhost:5173/\"]}}" -o none

scope() { az ad sp show --id $GRAPH --query "oauth2PermissionScopes[?value=='$1'].id | [0]" -o tsv; }
az ad app permission add --id "$APP_ID" --api $GRAPH \
  --api-permissions "$(scope User.Read)=Scope" "$(scope Sites.ReadWrite.All)=Scope" "$(scope Mail.Send)=Scope" -o none || true
az ad sp show --id "$APP_ID" -o none 2>/dev/null || az ad sp create --id "$APP_ID" -o none
sleep 10 # medgivandet behöver att tjänsteobjektet hunnit skapas
az ad app permission admin-consent --id "$APP_ID"
echo "Client ID: $APP_ID"

step "GitHub ($REPO)"
if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  gh secret set AZURE_STATIC_WEB_APPS_API_TOKEN -R "$REPO" --body "$SWA_TOKEN"
  gh variable set VITE_TENANT_ID -R "$REPO" --body "$TENANT_ID"
  gh variable set VITE_CLIENT_ID -R "$REPO" --body "$APP_ID"
  gh variable set VITE_SP_SITE -R "$REPO" --body "$SP_SITE"
  echo "Secret och variabler är satta."
  GH_DONE=1
else
  echo "gh är inte inloggad (kör 'gh auth login' och sedan skriptet igen) – eller lägg in för hand under"
  echo "GitHub → $REPO → Settings → Secrets and variables → Actions:"
  echo "  Secret   AZURE_STATIC_WEB_APPS_API_TOKEN = (kör: az staticwebapp secrets list -n $SWA_NAME -g $RG --query properties.apiKey -o tsv)"
  echo "  Variable VITE_TENANT_ID = $TENANT_ID"
  echo "  Variable VITE_CLIENT_ID = $APP_ID"
  echo "  Variable VITE_SP_SITE   = $SP_SITE"
  GH_DONE=0
fi

step "Lokal .env.local och Teams-paket"
printf 'VITE_TENANT_ID=%s\nVITE_CLIENT_ID=%s\nVITE_SP_SITE=%s\n' "$TENANT_ID" "$APP_ID" "$SP_SITE" > .env.local
APP_URL="https://$HOST/" node scripts/teams-package.mjs

step "Klart"
echo "Appens adress:  https://$HOST/"
[ "$GH_DONE" = 1 ] && echo "Publiceringen körs vid nästa push till main (eller: gh workflow run azure-static-web-apps.yml -R $REPO)."
echo "Teams-paket:    teams/build/THH-Lagappen.zip – ladda ner det (Cloud Shell: Hantera filer → Ladda ned)"
echo "                och ladda upp i Teams administrationscenter → Teams-appar → Hantera appar → Ladda upp ny app."
