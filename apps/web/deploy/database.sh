#!/usr/bin/env bash
# deploy/database.sh                          brings the live database up to date
# deploy/database.sh training <company ID>    marks a company as a training company
# It asks for the owner's address each time, because the owner can change
# everything. The app itself only ever gets the limited arcurate_app user.
. "$(dirname "$0")/common.sh"
[ $# = 0 ] || { [ "$1" = training ] && [ $# = 2 ]; } || stop "use no words, or: training <company ID>"

# Node.js gives up on an address after a quarter of a second, but reaching Europe
# from Southern Africa takes longer. Wait up to 5 seconds instead.
export NODE_OPTIONS="--network-family-autoselection-attempt-timeout=5000"

read -rsp "Neon connection string (nothing shows while you paste): " OWNER_URL; echo
export OWNER_URL
# Uses the direct address, and always checks that the database is really ours.
MIGRATION_DATABASE_URL="$(node -e '
  try {
    const url = new URL(process.env.OWNER_URL.trim());
    if (!/^postgres(ql)?:$/.test(url.protocol) || !url.password) throw 0;
    url.hostname = url.hostname.replace("-pooler.", ".");
    url.search = "?sslmode=verify-full";
    console.log(url.href);
  } catch { process.exit(1); }')" || stop "that is not a full connection string. It starts with postgresql://"
export MIGRATION_DATABASE_URL

if [ "${1:-}" = training ]; then
  npx tsx server/db/scripts/training.ts "$2"
  exit
fi

SECRET=arcurate-database-url
if has_value "$SECRET"; then
  DATABASE_URL="$(google secrets versions access latest --secret="$SECRET")"
  export DATABASE_URL
  npx tsx server/db/scripts/migrate.ts
else
  # First time: make up a strong password for the app. Nobody needs to know it.
  DATABASE_URL="$(APP_PASSWORD="$(openssl rand -hex 32)" node -e '
    const url = new URL(process.env.MIGRATION_DATABASE_URL);
    url.username = "arcurate_app";
    url.password = process.env.APP_PASSWORD;
    // Neon shares connections between app copies through its "pooler" address.
    if (url.hostname.endsWith(".neon.tech")) url.hostname = url.hostname.replace(".", "-pooler.");
    console.log(url.href);')"
  export DATABASE_URL
  # Saved first: if the next step stops halfway, the password is not lost.
  printf %s "$DATABASE_URL" | save_secret "$SECRET"
  npx tsx server/db/scripts/migrate.ts
fi
echo "Next: deploy/deploy.sh"
