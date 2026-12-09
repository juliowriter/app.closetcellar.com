#!/usr/bin/env bash
# Zero-downtime deploy: build into .next-staging while the live app keeps
# serving from .next, smoke-test the new build, swap, reload, health-check,
# and roll back automatically if the new build doesn't come up.
set -euo pipefail
cd "$(dirname "$0")/.."

APP=closetcellar
PORT=3080
TEST_PORT=3981
STAGING=.next-staging

echo "==> Building into $STAGING"
rm -rf "$STAGING"
NEXT_DIST_DIR="$STAGING" npx next build

echo "==> Smoke-testing staging build on :$TEST_PORT"
NEXT_DIST_DIR="$STAGING" npx next start -H 127.0.0.1 -p "$TEST_PORT" >/tmp/closetcellar-smoke.log 2>&1 &
SMOKE_PID=$!
ok=0
for _ in $(seq 1 30); do
  sleep 1
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$TEST_PORT/api/health" || true)
  if [ "$code" = "200" ]; then ok=1; break; fi
done
kill "$SMOKE_PID" 2>/dev/null || true
wait "$SMOKE_PID" 2>/dev/null || true
if [ "$ok" != "1" ]; then
  echo "!! Staging build failed smoke test; live app untouched. Log: /tmp/closetcellar-smoke.log"
  exit 1
fi

echo "==> Swapping builds"
rm -rf .next-previous
[ -d .next ] && mv .next .next-previous
mv "$STAGING" .next

echo "==> Reloading PM2"
pm2 reload "$APP" --update-env && pm2 reload closetcellar-worker --update-env

for _ in $(seq 1 30); do
  sleep 1
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/api/health" || true)
  if [ "$code" = "200" ]; then
    echo "==> Deploy OK"
    exit 0
  fi
done

echo "!! New build not healthy; rolling back to previous build"
rm -rf .next-failed
mv .next .next-failed
mv .next-previous .next
pm2 reload "$APP" --update-env && pm2 reload closetcellar-worker --update-env
exit 1
