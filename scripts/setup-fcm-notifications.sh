#!/usr/bin/env bash
# Active les notifications FCM côté backend STORE-ALL (app SPIRIT-LIVRAISON).
#
# Usage:
#   ./scripts/setup-fcm-notifications.sh /chemin/vers/firebase-adminsdk.json
#
# Le fichier JSON vient de Firebase Console → store-all-d7bb4 → Paramètres projet
# → Comptes de service → Générer une nouvelle clé privée (Admin SDK).
# Ce n'est PAS google-services.json (celui-ci est déjà dans l'APK).

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT/.env}"
SRC_JSON="${1:-}"
DEST_JSON="/var/secrets/sucre/firebase-adminsdk-store-all-d7bb4.json"
PROJECT_ID="store-all-d7bb4"

if [[ -z "$SRC_JSON" ]]; then
  echo "Usage: $0 /chemin/vers/firebase-adminsdk.json" >&2
  exit 1
fi
if [[ ! -f "$SRC_JSON" ]]; then
  echo "Fichier introuvable: $SRC_JSON" >&2
  exit 1
fi

mkdir -p "$(dirname "$DEST_JSON")"
cp "$SRC_JSON" "$DEST_JSON"
chmod 600 "$DEST_JSON"
echo "✓ JSON copié vers $DEST_JSON"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Fichier .env introuvable: $ENV_FILE" >&2
  exit 1
fi

# Active ou met à jour les variables FCM dans .env
touch "$ENV_FILE"
if grep -q '^# *FCM_ENABLED=' "$ENV_FILE" 2>/dev/null; then
  sed -i 's/^# *FCM_ENABLED=.*/FCM_ENABLED=true/' "$ENV_FILE"
elif ! grep -q '^FCM_ENABLED=' "$ENV_FILE" 2>/dev/null; then
  echo "FCM_ENABLED=true" >> "$ENV_FILE"
else
  sed -i 's/^FCM_ENABLED=.*/FCM_ENABLED=true/' "$ENV_FILE"
fi

set_env() {
  local key="$1" val="$2"
  if grep -q "^# *${key}=" "$ENV_FILE" 2>/dev/null; then
    sed -i "s|^# *${key}=.*|${key}=${val}|" "$ENV_FILE"
  elif grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${val}|" "$ENV_FILE"
  else
    echo "${key}=${val}" >> "$ENV_FILE"
  fi
}

set_env "FCM_SERVICE_ACCOUNT_PATH" "$DEST_JSON"
set_env "FCM_PROJECT_ID" "$PROJECT_ID"

echo "✓ .env mis à jour (FCM_ENABLED=true)"

echo ""
echo "Redémarrez le backend :"
echo "  cd $ROOT && ./STORE-ALL/scripts/store-all-dev-bg.sh down && ./STORE-ALL/scripts/store-all-dev-bg.sh --no-setup"
echo ""
echo "Vérifiez dans les logs : [NOTIF] channel=FCM status=READY"
echo "Puis reconnectez-vous dans l'APK (admin ou livreur) pour enregistrer le token."
