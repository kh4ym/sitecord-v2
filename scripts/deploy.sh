#!/usr/bin/env bash
# Puts the last commit on your server and starts it. The first time it also sets the server up. Run from your own computer:
#   bash scripts/deploy.sh ubuntu@203.0.113.7 sitecord.example.com     first time
#   bash scripts/deploy.sh                                             every update after that
# Needs only SSH: the server never gets access to GitHub.
set -euo pipefail
cd "$(dirname "$0")/.."
saved=.env.deploy # not in git
if [[ $# -eq 2 ]]; then
  [[ $1 =~ ^[a-z_][a-z0-9_-]*@[A-Za-z0-9.-]+$ && $2 =~ ^[A-Za-z0-9.-]+$ ]] || { echo "That doesn't look like user@address and a domain" >&2; exit 1; }
  printf 'host=%s\nsite=%s\n' "$1" "$2" > "$saved"
elif [[ $# -ne 0 || ! -f $saved ]]; then
  echo "usage: deploy.sh user@server-address your-domain" >&2
  exit 1
fi
host=$(sed -n 's/^host=//p' "$saved") site=$(sed -n 's/^site=//p' "$saved")
[[ -z $(git status --porcelain) ]] || echo "Note: changes that are not committed are left out."

echo "Sending $(git log -1 --format='%h %s') to $host..."
# Old source goes first, so a deleted file doesn't linger. Data, .env and backups are untouched.
git archive HEAD | ssh "$host" 'mkdir -p ~/sitecord && cd ~/sitecord && rm -rf apps packages && tar -x'
ssh "$host" "cd ~/sitecord && sudo bash scripts/setup-server.sh '$site'"
