#!/bin/sh
# Runs inside the "backup" container. With no argument it makes a copy every day; with "now", one copy at once.
# Keeps the newest copy of each of the last 7 days that have one, and of each of the last 4 weeks.
set -eu
umask 077
cd /backups

copy() {
  name="sitecord-$(date -u +%Y-%m-%dT%H%M%SZ).dump"
  # Written under another name first, so a half-finished copy is never mistaken for a good one.
  trap 'rm -f "$name.part"' EXIT
  pg_dump --format=custom --no-owner --file="$name.part"
  # Reads the whole file back; a damaged one stops here.
  pg_restore --file=/dev/null "$name.part"
  mv "$name.part" "$name"
  trap - EXIT
  echo "saved $name ($(du -h "$name" | cut -f1))"
}

tidy() {
  days='' weeks='' kept_days=0 kept_weeks=0
  for f in $(ls -r sitecord-*.dump); do
    day=${f#sitecord-} day=${day%%T*}
    week=$(date -u -d "$day" +%G-%V)
    keep=no
    case " $days " in *" $day "*) ;; *) [ $kept_days -ge 7 ] || { days="$days $day" kept_days=$((kept_days + 1)) keep=yes; } ;; esac
    case " $weeks " in *" $week "*) ;; *) [ $kept_weeks -ge 4 ] || { weeks="$weeks $week" kept_weeks=$((kept_weeks + 1)) keep=yes; } ;; esac
    [ $keep = yes ] || { rm -f "$f"; echo "removed old copy $f"; }
  done
}

case "${1:-daily}" in
  now) copy ;;
  tidy) tidy ;;
  daily)
    rm -f sitecord-*.part
    while :; do
      # After a restart, wait for the next day instead of copying again.
      if ! find . -name 'sitecord-*.dump' -mmin -1410 | grep -q .; then
        # Its own process, so a failure ends that copy but not this loop.
        if sh "$0" now; then sh "$0" tidy; else echo 'BACKUP FAILED, trying again in 10 minutes' >&2; fi
      fi
      sleep 600
    done
    ;;
  *) echo "usage: backup.sh [now|tidy]" >&2; exit 1 ;;
esac
