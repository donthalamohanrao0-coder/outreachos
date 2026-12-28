#!/bin/sh
# End-to-end tests against LOCAL Supabase only. Resets the local database.
# Needs: supabase start. Gmail is replaced by a fake server inside the tests.
set -e
cd "$(dirname "$0")/.."
eval "$(supabase status -o env 2>/dev/null | grep -E '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY)=')"
case "$API_URL" in http://127.0.0.1:*) ;; *) echo "Local Supabase is not running"; exit 1;; esac
supabase db reset >/dev/null 2>&1

export NEXT_PUBLIC_SUPABASE_URL="$API_URL" NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$PUBLISHABLE_KEY" SUPABASE_SECRET_KEY="$SECRET_KEY" AUTO_RUN_TASKS=false
cat > e2e/functions.env <<ENV
CRON_SECRET=local-test-secret
GOOGLE_CLIENT_ID=fake
GOOGLE_CLIENT_SECRET=fake
GMAIL_REFRESH_TOKEN=fake
GOOGLE_TOKEN_URL=http://host.docker.internal:54999/token
GMAIL_API_URL=http://host.docker.internal:54999/gmail
ENV
supabase functions serve --env-file e2e/functions.env >e2e/functions.log 2>&1 &
FUNCTIONS=$!
trap 'kill $FUNCTIONS 2>/dev/null; rm -f e2e/functions.env' EXIT
npm run build >e2e/build.log 2>&1 || { tail -30 e2e/build.log; exit 1; }
npx playwright test "$@"
