#!/usr/bin/env bash
# Copies the server's newest backup to this computer, so losing the server doesn't lose everything. Run from your own computer:
#   bash scripts/fetch-backup.sh [folder]        the folder is ./backups unless you name another
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
host=$(sed -n 's/^host=//p' .env.deploy)
folder=${1:-backups}
mkdir -p "$folder"
name=$(ssh "$host" 'sudo sh -c "ls -r /home/*/sitecord/backups/sitecord-*.dump | head -1"')
[[ $name =~ /sitecord-[0-9TZ-]+\.dump$ ]] || { echo "There is no backup on the server" >&2; exit 1; }
file="$folder/$(basename "$name")"
ssh "$host" "sudo cat '$name'" > "$file.part"
[[ $(head -c 5 "$file.part") == PGDMP ]] && mv "$file.part" "$file"
echo "Saved $file ($(du -h "$file" | cut -f1 | tr -d ' ')). It holds everyone's data, so keep it private."
