# Shared by the other scripts. It reads .env.live and checks it. Do not run it.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

stop() { echo "Stopped: $*" >&2; exit 1; }

[ -f .env.live ] || stop "copy deploy/live.env.example to .env.live and fill it in."
. ./.env.live

for name in PROJECT_ID REGION FIREBASE_API_KEY FIREBASE_MESSAGING_SENDER_ID FIREBASE_APP_ID \
  STORAGE_ENDPOINT STORAGE_BUCKET STORAGE_ACCESS_KEY_ID APP_URL EMAIL_FROM; do
  [ -n "${!name:-}" ] || stop "$name is empty in .env.live."
done
case "$STORAGE_ENDPOINT" in *YOUR_ACCOUNT_ID*) stop "put your Cloudflare account ID in STORAGE_ENDPOINT." ;; esac
# The old project still serves the mobile app. Nothing here may touch it.
[ "$PROJECT_ID" != "ebox-d9faa" ] || stop "ebox-d9faa is the old project. Use the new one."
command -v gcloud >/dev/null || stop "gcloud is not installed. See docs/HOSTING.md."

SERVICE=arcurate-web
ACCOUNT="arcurate-app@$PROJECT_ID.iam.gserviceaccount.com"
IMAGES="$REGION-docker.pkg.dev/$PROJECT_ID/arcurate/web"

# Every command names the project, so gcloud's own default is never used.
google() { gcloud --project="$PROJECT_ID" --quiet "$@"; }

has_value() { google secrets versions describe latest --secret="$1" >/dev/null 2>&1; }

# save_secret NAME: stores what it reads, and lets only the app open it.
save_secret() {
  google secrets describe "$1" >/dev/null 2>&1 ||
    google secrets create "$1" --replication-policy=user-managed --locations="$REGION"
  google secrets versions add "$1" --data-file=-
  google secrets add-iam-policy-binding "$1" --member="serviceAccount:$ACCOUNT" \
    --role=roles/secretmanager.secretAccessor >/dev/null
}
