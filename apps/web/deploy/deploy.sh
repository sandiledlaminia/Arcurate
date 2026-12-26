#!/usr/bin/env bash
# deploy/deploy.sh
# Builds the app on this computer and puts it online. If the new version cannot
# start, Google keeps the old one running.
. "$(dirname "$0")/common.sh"

# The version's name is its commit, so you can always see which code is online.
[ -z "$(git status --porcelain -- . ':!*.code-workspace')" ] || stop "commit your changes in apps/web first."
VERSION="$(git rev-parse --short=12 HEAD)"

for secret in arcurate-database-url arcurate-storage-secret arcurate-resend-key; do
  has_value "$secret" || stop "$secret is not saved yet. Run deploy/setup.sh, then deploy/database.sh."
done

ONLINE="$(google run services describe "$SERVICE" --region="$REGION" \
  --format='value(spec.template.spec.containers[0].image)' 2>/dev/null || true)"
ONLINE="${ONLINE##*:}"
if [ -n "$ONLINE" ] && ! git diff --quiet "$ONLINE" HEAD -- server/db/migrations; then
  read -rp "The database tables changed. Have you run deploy/database.sh? (yes/no) " answer
  [ "$answer" = yes ] || stop "run deploy/database.sh first."
fi

echo "Building $VERSION..."
docker build --platform=linux/amd64 -t "$IMAGES:$VERSION" \
  --build-arg NEXT_PUBLIC_APP_ENV=live \
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY="$FIREBASE_API_KEY" \
  --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="$PROJECT_ID.firebaseapp.com" \
  --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID="$PROJECT_ID" \
  --build-arg NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="$PROJECT_ID.firebasestorage.app" \
  --build-arg NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="$FIREBASE_MESSAGING_SENDER_ID" \
  --build-arg NEXT_PUBLIC_FIREBASE_APP_ID="$FIREBASE_APP_ID" .

echo "Uploading..."
gcloud auth print-access-token | # a password that stops working after an hour
  docker login -u oauth2accesstoken --password-stdin "https://$REGION-docker.pkg.dev" >/dev/null
docker push --quiet "$IMAGES:$VERSION"

echo "Starting it online..."
# 0 copies when nobody is using it, 2 at most, so the bill cannot run away.
# The probe opens a page, which only works once the app's own checks have passed.
# It looks every second: visitors wait for it whenever the app has been asleep.
google run deploy "$SERVICE" --region="$REGION" --image="$IMAGES:$VERSION" \
  --service-account="$ACCOUNT" --allow-unauthenticated \
  --min-instances=0 --max-instances=2 --concurrency=40 --timeout=60 \
  --cpu=1 --memory=512Mi --cpu-throttling --cpu-boost \
  --startup-probe=httpGet.path=/login,httpGet.port=8080,timeoutSeconds=1,periodSeconds=1,failureThreshold=60 \
  --set-env-vars="^|^APP_ENV=live|FIREBASE_PROJECT_ID=$PROJECT_ID|APP_URL=$APP_URL|EMAIL_FROM=$EMAIL_FROM|STORAGE_ENDPOINT=$STORAGE_ENDPOINT|STORAGE_BUCKET=$STORAGE_BUCKET|STORAGE_ACCESS_KEY_ID=$STORAGE_ACCESS_KEY_ID" \
  --set-secrets=DATABASE_URL=arcurate-database-url:latest,STORAGE_SECRET_ACCESS_KEY=arcurate-storage-secret:latest,RESEND_API_KEY=arcurate-resend-key:latest

URL="$(google run services describe "$SERVICE" --region="$REGION" --format='value(status.url)')"
check() {
  local got; got="$(curl -s -o /dev/null -m 60 -w '%{http_code}' "$URL$1" || true)"
  [ "$got" = "$2" ] || stop "$URL$1 answered $got instead of $2. See 'Going back' in docs/HOSTING.md."
  echo "ok   $1"
}
check /login 200
check /api/v1/me 401 # signed out, so it must refuse
echo "Version $VERSION is online at $URL"
