#!/usr/bin/env bash
# Proves on running containers that a backup really brings data back. Replaces the data, so it is only for GitHub's test machines.
set -euo pipefail
[[ ${CI:-} == true ]] || { echo "This replaces the database. It only runs in CI." >&2; exit 1; }
cd "$(dirname "$0")/.."
query() { docker compose exec -T db psql -U sitecord -d sitecord -Atc "$1"; }
count() { query "SELECT (SELECT count(*) FROM users) || ' people, ' || (SELECT count(*) FROM houses) || ' houses, ' || (SELECT coalesce(md5(string_agg(md5(p::text), '' ORDER BY id)), '-') FROM photos p) || ' photos'"; }

# The automatic first copy already holds the app's tables.
docker compose exec -T backup sh -c 'pg_restore --list "$(ls -r /backups/sitecord-*.dump | tail -1)"' | grep 'TABLE DATA public users' > /dev/null

before=$(count)
echo "before: $before"
docker compose exec -T backup sh /backup.sh now
copy=$(docker compose exec -T backup sh -c 'cd /backups && ls -r sitecord-*.dump | head -1')

# Something goes badly wrong.
query 'DROP SCHEMA public CASCADE; CREATE SCHEMA public' > /dev/null
if count 2> /dev/null; then echo "the data was not removed" >&2; exit 1; fi

bash scripts/restore.sh "$copy" --yes
[[ $(count) == "$before" ]] || { echo "not the same after restoring: $(count)" >&2; exit 1; }

# A damaged copy must leave the live data alone.
docker compose exec -T backup sh -c "head -c 3000 /backups/$copy > /backups/sitecord-2020-01-01T000000Z.dump"
if bash scripts/restore.sh sitecord-2020-01-01T000000Z.dump --yes; then echo "a damaged copy was accepted" >&2; exit 1; fi
[[ $(count) == "$before" ]]

# Tidying keeps 7 days and 4 weeks. The newest day also counts as its own week.
docker compose exec -T backup sh -c '
  mkdir /tmp/t && cd /tmp/t && sed "s#^cd /backups#cd /tmp/t#" /backup.sh > /tmp/tidy.sh
  i=0; while [ $i -lt 60 ]; do touch "sitecord-$(date -u -d "@$((1798243200 - i * 86400))" +%Y-%m-%d)T020000Z.dump"; i=$((i + 1)); done
  sh /tmp/tidy.sh tidy > /dev/null; ls
  n=$(ls | wc -l); [ "$n" -ge 9 ] && [ "$n" -le 10 ] && ls | grep -q 2026-12-26'
echo "Backups work: a copy was made, everything was lost, and all of it came back."
