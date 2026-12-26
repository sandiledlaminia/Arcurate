#!/usr/bin/env bash
# deploy/storage.sh
# Tests the live app's file storage with one tiny made-up file. Paste a new R2
# secret to test it first: it is only saved if every check passes.
. "$(dirname "$0")/common.sh"
SECRET=arcurate-storage-secret

read -rsp "R2 secret access key (nothing shows while you paste; Enter tests the saved one): " pasted; echo
pasted="$(printf %s "$pasted" | tr -d '[:space:]')"
if [ -n "$pasted" ]; then
  [[ "$pasted" =~ ^[0-9a-f]{64}$ ]] ||
    stop "that is not a secret access key. It has 64 characters, only 0-9 and a-f. Cloudflare's \"Token value\" is a different thing."
  STORAGE_SECRET_ACCESS_KEY="$pasted"
else
  has_value "$SECRET" || stop "nothing is saved yet."
  STORAGE_SECRET_ACCESS_KEY="$(google secrets versions access latest --secret="$SECRET")"
fi
export STORAGE_SECRET_ACCESS_KEY

npx tsx server/files/check-storage.ts .env.live "$APP_URL" ||
  stop "nothing was changed. See \"Uploads do not work\" in docs/HOSTING.md."

if [ -n "$pasted" ]; then
  printf %s "$pasted" | save_secret "$SECRET"
  echo "Saved. The live app uses it after the next deploy/deploy.sh"
fi
