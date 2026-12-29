#!/usr/bin/env bash
# Checks a running demo deployment: page, sign-in, creating a house, and a live update arriving.
# Leaves one archived sample house behind. Needs DEMO_MODE=true.
set -euo pipefail
url=${1:?usage: check-deploy.sh https://host}
dir=$(mktemp -d)
trap 'kill ${stream:-} 2>/dev/null || true; rm -rf "$dir"' EXIT
get() { curl -ksSf --max-time 10 "$@"; }

get --retry 10 --retry-delay 1 --retry-all-errors "$url/api/health" | grep '"ok":true' > /dev/null
get "$url/" | grep '<title>SiteCord</title>' > /dev/null
get "$url/sw.js" | grep '"/assets/' > /dev/null || [[ $url == http://localhost:5180 ]] # the development server stores nothing ahead
get -c "$dir/a" -X POST "$url/api/auth/demo/owner" | grep Ayesha > /dev/null
get -b "$dir/a" "$url/api/houses" | grep 'DHA Phase 6' > /dev/null

id=$(node -p 'crypto.randomUUID()')
json=(-b "$dir/a" -H 'Content-Type: application/json')
get "${json[@]}" -d "{\"id\":\"$id\",\"city\":\"Lahore\",\"widthFt\":35,\"depthFt\":65,\"floors\":2}" "$url/api/houses" > /dev/null
get "${json[@]}" -X PATCH -d '{"budgetPaisa":1800000000,"site":{"lat":31.47,"lng":74.4},"startStage":2}' "$url/api/houses/$id" | grep '"budgetPaisa":1800000000' > /dev/null
# A tiny PNG, uploaded and read back, shows photos survive real PostgreSQL.
printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' | base64 --decode > "$dir/p.png"
photo=$(get -b "$dir/a" -H 'Content-Type: image/png' --data-binary "@$dir/p.png" "$url/api/houses/$id/photos" | node -p 'JSON.parse(require("fs").readFileSync(0)).id')
# An owner reports the work only after saying they run it themselves.
[[ $(curl -ks --max-time 10 -o /dev/null -w '%{http_code}' "${json[@]}" -d "{\"id\":\"$id\",\"body\":\"Too soon\"}" "$url/api/houses/$id/updates") == 403 ]]
get "${json[@]}" -X PATCH -d '{"selfRun":true}' "$url/api/houses/$id" | grep '"selfRun":true' > /dev/null
get "${json[@]}" -d "{\"id\":\"$(node -p 'crypto.randomUUID()')\",\"body\":\"Check\",\"photoIds\":[\"$photo\"]}" "$url/api/houses/$id/updates" > /dev/null
get -b "$dir/a" "$url/api/houses/$id/photos/$photo" | cmp - "$dir/p.png"
get "${json[@]}" -X POST "$url/api/houses/$id/archive" > /dev/null

get -b "$dir/a" "$url/api/push" | grep '"key":"B' > /dev/null

curl -ksSN --max-time 20 -b "$dir/a" "$url/api/stream" > "$dir/live" & stream=$!
for _ in $(seq 50); do grep -q 'event: ready' "$dir/live" && break; sleep 0.1; done
get -c "$dir/b" -X POST "$url/api/auth/demo/owner" > /dev/null
for _ in $(seq 50); do grep -q 'New sign-in' "$dir/live" && { echo "Deployment works, live updates included."; exit 0; }; sleep 0.1; done
echo "No live update arrived" >&2
exit 1
