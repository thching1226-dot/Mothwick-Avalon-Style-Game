#!/bin/bash
# Double-click this to run Thornglass on this Mac. Phones on the same Wi-Fi can join.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
if ! command -v node >/dev/null; then
  echo; echo "  Thornglass needs Node.js, which isn't on this Mac yet."
  echo "  Get it from https://nodejs.org (the LTS button), then double-click this again."; echo
  read -r -p "  Press Return to close."; exit 1
fi
[ -d node_modules/ws ] || npm install --omit=dev --no-audit --no-fund || { read -r -p "  Couldn't finish setting up. Press Return to close."; exit 1; }
PORT="${PORT:-3000}"; export PORT
while curl -s -o /dev/null -m 1 "http://localhost:$PORT/healthz"; do PORT=$((PORT + 1)); done
(for _ in 1 2 3 4 5 6 7 8 9 10; do sleep 0.5; curl -s -o /dev/null "http://localhost:$PORT/healthz" && open "http://localhost:$PORT" && break; done) &
node server.js
