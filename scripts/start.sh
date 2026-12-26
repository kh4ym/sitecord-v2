#!/usr/bin/env bash
# Builds and starts everything, and waits until it works. Used on the server and in the checks.
# A web port is occasionally busy for a moment just as Docker claims it, so a failed start is tried again.
set -euo pipefail
cd "$(dirname "$0")/.."
for try in 1 2 3; do
  docker compose up --build --detach --wait --wait-timeout 300 --quiet-pull && exit 0
  echo "Start $try of 3 failed. Using the web ports right now:" >&2
  ss -tanp '( sport = :80 or sport = :443 )' >&2 || true
  sleep 5
done
docker compose ps --all >&2
docker compose logs --tail 40 >&2
exit 1
