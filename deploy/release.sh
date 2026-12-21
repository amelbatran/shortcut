#!/bin/sh
# Runs before each deploy goes live: applies new migrations, and loads the demo
# shops once when SEED_DEMO=true and the database has no shops yet.
set -e
cd /app/packages/db
if [ "${SEED_DEMO:-false}" = "true" ]; then
  /app/node_modules/.bin/tsx src/cli.ts seed
else
  /app/node_modules/.bin/tsx src/cli.ts migrate
fi
