#!/usr/bin/env bash
# Shares a preview from this computer through ngrok, for showing people before it is deployed:
#   bash scripts/share.sh
# It has sample accounts and its own data (apps/api/.data/preview), apart from what you use for development.
# The link works while this runs. Ctrl-C stops it.
set -euo pipefail
cd "$(dirname "$0")/.."
port=4100
command -v ngrok > /dev/null || { echo "ngrok is not installed: brew install --cask ngrok" >&2; exit 1; }
ngrok config check > /dev/null 2>&1 || { echo "ngrok has no token yet: ngrok config add-authtoken YOUR-TOKEN" >&2; exit 1; }
if curl -s "http://localhost:$port" > /dev/null; then echo "Something already runs on port $port. Is the preview shared already?" >&2; exit 1; fi

npm run build > /dev/null
# Runs as it would on the server: secure cookies, strict page rules, and limits counted per visitor.
env NODE_ENV=production DATABASE_URL= PGLITE_DIR="$PWD/apps/api/.data/preview" DEMO_MODE=true PORT=$port node apps/api/dist/src/server.js &
server=$!
trap 'kill $server 2> /dev/null || true' EXIT
curl -fs --retry 40 --retry-delay 1 --retry-all-errors "http://localhost:$port/api/health" > /dev/null
echo "Sharing. Your link is the https address below; anyone who has it can open the preview."
# Keeps the Mac awake while sharing. Closing the lid still stops it.
caffeinate -i ngrok http "$port" --log stdout --log-format logfmt --log-level info
