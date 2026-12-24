#!/usr/bin/env bash
# Run once: deploy/setup.sh
# Prepares the Google project. Running it again is safe, and is also how you
# replace a leaked key.
. "$(dirname "$0")/common.sh"

echo "Turning on the Google services we need. This can take a minute..."
google services enable run.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com iam.googleapis.com

echo "Making a private place for the app's containers..."
google artifacts repositories describe arcurate --location="$REGION" >/dev/null 2>&1 ||
  google artifacts repositories create arcurate --location="$REGION" --repository-format=docker
# Old containers cost money to keep. The newest five stay, for going back.
google artifacts repositories set-cleanup-policies arcurate --location="$REGION" \
  --policy=deploy/cleanup-policy.json --no-dry-run >/dev/null

echo "Making an account for the app, which may only look up sign-ins..."
google iam service-accounts describe "$ACCOUNT" >/dev/null 2>&1 ||
  google iam service-accounts create arcurate-app --display-name="Arcurate app"
for attempt in 1 2 3 4 5 6; do # a new account takes a moment to appear everywhere
  google projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:$ACCOUNT" \
    --role=roles/firebaseauth.viewer --condition=None >/dev/null 2>&1 && break
  [ "$attempt" != 6 ] || stop "could not give the app's account its permission. Run this script again."
  sleep 5
done

ask_secret() {
  local value hint=""
  if has_value "$1"; then hint=" (Enter keeps the saved one)"; fi
  read -rsp "$2$hint: " value; echo
  value="$(printf %s "$value" | tr -d '[:space:]')"
  if [ -n "$value" ]; then printf %s "$value" | save_secret "$1"
  elif [ -z "$hint" ]; then stop "a value is needed."; fi
}
echo "Now paste two secrets from your password manager. Nothing shows while you paste."
ask_secret arcurate-storage-secret "R2 secret access key"
ask_secret arcurate-resend-key "Resend key (arcurate-live-app)"

echo "Done. Next: deploy/database.sh"
