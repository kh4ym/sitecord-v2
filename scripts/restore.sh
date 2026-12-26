#!/usr/bin/env bash
# Puts a backup back. Run on the server, in the project folder:
#   bash scripts/restore.sh                       lists the copies
#   bash scripts/restore.sh sitecord-....dump     restores that one
# The copy is loaded next to the live data and swapped in only if all of it loads.
# What was live before is saved as a new backup first.
set -euo pipefail
cd "$(dirname "$0")/.."

in_backup() { docker compose exec -T backup "$@"; }
sql() { in_backup psql --quiet --set=ON_ERROR_STOP=1 --dbname=postgres --command="$1"; }

if [[ $# -eq 0 ]]; then
  echo "Copies, newest first (times are UTC):"
  in_backup sh -c 'cd /backups && ls -rsh sitecord-*.dump'
  exit
fi
file=$(basename "$1")
[[ $file =~ ^sitecord-[0-9TZ-]+\.dump$ ]] && in_backup test -f "/backups/$file" || { echo "There is no copy called $file" >&2; exit 1; }
if [[ ${2:-} != --yes ]]; then
  read -rp "Everything entered after $file will leave the app. Type restore to go on: " answer
  [[ $answer == restore ]] || { echo "Nothing changed."; exit 1; }
fi

echo "Loading $file..."
sql 'DROP DATABASE IF EXISTS sitecord_new'
sql 'CREATE DATABASE sitecord_new'
in_backup pg_restore --exit-on-error --no-owner --dbname=sitecord_new "/backups/$file"

echo "Swapping it in..."
docker compose stop app
# Whatever happens from here, the app comes back up.
trap 'docker compose up --detach --wait app' EXIT
in_backup sh /backup.sh now
sql 'DROP DATABASE IF EXISTS sitecord_old WITH (FORCE)'
in_backup psql --quiet --set=ON_ERROR_STOP=1 --dbname=postgres --single-transaction \
  --command='ALTER DATABASE sitecord RENAME TO sitecord_old' --command='ALTER DATABASE sitecord_new RENAME TO sitecord'
sql 'DROP DATABASE sitecord_old'
echo "Restored $file."
