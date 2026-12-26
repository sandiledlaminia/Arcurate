#!/usr/bin/env bash
# deploy/email-links.sh          sign-in emails open our own page
# deploy/email-links.sh undo     back to Google's page
# Changes one Firebase setting: the page that "confirm your email" and "reset
# your password" links open. Our page must be online first.
. "$(dirname "$0")/common.sh"

PAGE="$APP_URL/email-link"
if [ "${1:-}" = undo ]; then PAGE="https://$PROJECT_ID.firebaseapp.com/__/auth/action"
elif [ $# != 0 ]; then stop "use no words, or: undo"
else
  got="$(curl -s -o /dev/null -m 60 -w '%{http_code}' "$PAGE" || true)"
  [ "$got" = 200 ] || stop "$PAGE is not online yet. Run deploy/deploy.sh first."
fi

SETTINGS="https://identitytoolkit.googleapis.com/admin/v2/projects/$PROJECT_ID/config"
# The password for Google goes in through a pipe, so no other program can see it.
reply="$(gcloud auth print-access-token | sed 's/^/Authorization: Bearer /' |
  curl -s -m 60 -X PATCH "$SETTINGS?updateMask=notification.sendEmail.callbackUri" \
    -H @- -H "x-goog-user-project: $PROJECT_ID" -H "Content-Type: application/json" \
    -d "{\"notification\":{\"sendEmail\":{\"callbackUri\":\"$PAGE\"}}}")"
# Shows only the address or the problem. The full reply also holds email settings.
printf %s "$reply" | PAGE="$PAGE" node -e '
  const reply = JSON.parse(require("fs").readFileSync(0, "utf8"));
  if (reply.error) { console.error(`Stopped: Google refused: ${reply.error.message}`); process.exit(1); }
  const now = reply.notification?.sendEmail?.callbackUri;
  if (now !== process.env.PAGE) { console.error(`Stopped: the links still open ${now}`); process.exit(1); }
  console.log(`Done. Links in new sign-in emails open ${now}`);'
