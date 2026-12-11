#!/usr/bin/env bash
# Invite + join journeys, end to end, on a throwaway local copy of Nearune.
# Run before handing over ANY change to invites, joining, sign-up, the invite
# page, the home page or the app links. Needs bun, node and playwright.
#   bash tests/invite-e2e/run.sh
set -e
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d)"; PORT="${PORT:-8811}"
tar -C "$REPO" --exclude=./node_modules --exclude="./local-*" --exclude=./side --exclude=./.git -cf - . | tar -C "$WORK" -xf -
ln -s "$REPO/node_modules" "$WORK/node_modules" 2>/dev/null || true
cd "$WORK"
(PORT=$PORT NEARUNE_TEST_GEO=1 nohup bun src/server.ts > "$WORK/server.log" 2>&1 &)
for i in $(seq 1 60); do curl -sf "http://localhost:$PORT/healthz" >/dev/null && break; sleep 0.5; done
cd "$REPO/tests/invite-e2e"
set +e
BASE="http://localhost:$PORT" STATE_DIR="$WORK" node suite.cjs; CODE=$?
# Phone-size layout and contrast audit of every invite screen (light at two sizes, dark at one).
BASE="http://localhost:$PORT" STATE_DIR="$WORK" LOOK=dark SIZES=SE node layout-audit.cjs > "$WORK/layout-dark.log" 2>&1 & DPID=$!
BASE="http://localhost:$PORT" STATE_DIR="$WORK" LOOK=light node layout-audit.cjs; A1=$?
wait $DPID; A2=$?; grep -v "^CLEAN" "$WORK/layout-dark.log"
if [ $A1 -ne 0 ] || [ $A2 -ne 0 ]; then CODE=1; fi
pkill -f "PORT=$PORT" 2>/dev/null; fuser -k "$PORT/tcp" 2>/dev/null
echo "Server log: $WORK/server.log"
exit $CODE
