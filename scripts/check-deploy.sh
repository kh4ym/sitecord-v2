#!/usr/bin/env bash
# Checks a running demo deployment: page, sign-in, and a live update arriving. Needs DEMO_MODE=true.
set -euo pipefail
url=${1:?usage: check-deploy.sh https://host}
dir=$(mktemp -d)
trap 'kill ${stream:-} 2>/dev/null || true; rm -rf "$dir"' EXIT
get() { curl -ksSf --max-time 10 "$@"; }

get --retry 10 --retry-delay 1 --retry-all-errors "$url/api/health" | grep '"ok":true' > /dev/null
get "$url/" | grep '<title>SiteCord</title>' > /dev/null
get -c "$dir/a" -X POST "$url/api/auth/demo/owner" | grep Ayesha > /dev/null
get -b "$dir/a" "$url/api/houses" | grep 'DHA Phase 6' > /dev/null

curl -ksSN --max-time 20 -b "$dir/a" "$url/api/stream" > "$dir/live" & stream=$!
for _ in $(seq 50); do grep -q 'event: ready' "$dir/live" && break; sleep 0.1; done
get -c "$dir/b" -X POST "$url/api/auth/demo/owner" > /dev/null
for _ in $(seq 50); do grep -q 'New sign-in' "$dir/live" && { echo "Deployment works, live updates included."; exit 0; }; sleep 0.1; done
echo "No live update arrived" >&2
exit 1
