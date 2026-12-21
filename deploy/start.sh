#!/bin/sh
# Starts the background worker (texts, reminders, releasing unpaid payment holds)
# next to the web server. The worker restarts itself if it ever stops.
set -e
BIN=/app/node_modules/.bin
if [ "${RUN_WORKER:-true}" = "true" ]; then
  ( cd /app/apps/web && while true; do "$BIN/tsx" scripts/run-notifications.ts --watch || true; sleep 5; done ) &
fi
cd /app/apps/web
exec "$BIN/next" start -p "${PORT:-8080}" -H 0.0.0.0
