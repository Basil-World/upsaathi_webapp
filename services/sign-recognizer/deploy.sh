#!/usr/bin/env bash
# One-command deploy of the sign recognizer to Google Cloud Run.
# Run it in Google Cloud Shell (https://shell.cloud.google.com), in the same Google Cloud
# project as the text-to-speech key:
#
#   cd upsaathi_webapp/services/sign-recognizer && ./deploy.sh
#
# It makes a random token, deploys, checks /health and prints the two values to set in
# Convex. The token is printed only in your own terminal; don't paste it in a chat.
set -euo pipefail

REGION="${REGION:-asia-south1}"
TOKEN="${SIGN_SERVICE_TOKEN:-$(openssl rand -hex 32)}"
PROJECT="${PROJECT:-$(gcloud config get-value project 2>/dev/null)}"
if [ -z "$PROJECT" ]; then read -r -p "Google Cloud project ID: " PROJECT; fi
gcloud config set project "$PROJECT" >/dev/null
echo "Token (copy it now, it is not shown again): $TOKEN"

gcloud run deploy sign-recognizer \
  --source . \
  --region "$REGION" \
  --memory 1Gi --cpu 1 \
  --min-instances "${MIN_INSTANCES:-0}" --max-instances 2 \
  --allow-unauthenticated \
  --set-env-vars "SIGN_SERVICE_TOKEN=$TOKEN"

URL="$(gcloud run services describe sign-recognizer --region "$REGION" --format 'value(status.url)')"
echo
echo "Checking $URL/health ..."
curl -fsS "$URL/health" && echo

cat <<MSG

Done. In the Convex dashboard -> intent-schnauzer-31 (dev) -> Settings -> Environment Variables, add:

  SIGN_SERVICE_URL   = $URL
  SIGN_SERVICE_TOKEN = $TOKEN

Then in the app: Devices -> Sign service -> Test.
MSG
