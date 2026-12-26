#!/usr/bin/env bash
# Runs on the server, started by deploy.sh. Made for Ubuntu on Oracle Cloud, Intel or ARM. Safe to run again: each step checks first.
set -euo pipefail
site=${1:?usage: setup-server.sh your-domain}
[[ $EUID -eq 0 ]] || { echo "Run it with sudo" >&2; exit 1; }
cd "$(dirname "$0")/.."
export DEBIAN_FRONTEND=noninteractive

if ! docker compose version > /dev/null 2>&1; then
  echo "Installing Docker..."
  apt-get update -qq
  # From Ubuntu itself, so its automatic security updates cover Docker too.
  apt-get install -y -qq docker.io docker-compose-v2 docker-buildx > /dev/null
  systemctl enable --now docker
  [[ -z ${SUDO_USER:-} ]] || usermod -aG docker "$SUDO_USER"
fi

# Oracle's Ubuntu refuses everything except SSH in its own firewall, on top of the rules in the Oracle console.
rules=/etc/iptables/rules.v4
for port in 80 443; do
  rule="INPUT -p tcp -m state --state NEW -m tcp --dport $port -j ACCEPT"
  if [[ -f $rules ]] && ! grep -qF -- "-A $rule" "$rules"; then sed -i "0,/^-A INPUT .*REJECT/s//-A $rule\n&/" "$rules"; fi
  # shellcheck disable=SC2086
  iptables -C $rule 2> /dev/null || iptables -I $rule
done

# Settings already there are kept, above all the database password.
touch .env && chmod 600 .env
setting() { sed -n "s/^$1=//p" .env; }
[[ -n $(setting POSTGRES_PASSWORD) ]] || echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" >> .env
[[ -n $(setting DEMO_MODE) ]] || echo DEMO_MODE=false >> .env
[[ -n $(setting SITE_ADDRESS) ]] || echo SITE_ADDRESS= >> .env
sed -i "s/^SITE_ADDRESS=.*/SITE_ADDRESS=$site/" .env
http=$(setting HTTP_PORT) https=$(setting HTTPS_PORT)
http=${http:-80} https=${https:-443}

# Another web server here would keep SiteCord from starting. Say which, rather than stopping it: it may be wanted.
for port in "$http" "$https"; do
  other=$(ss -Hltnp "sport = :$port" | grep -v docker-proxy || true)
  [[ -z $other ]] || { echo "Port $port is already used by another program on this server: $other" >&2; exit 1; }
done

# The smallest free server has 1 GB of memory, too little to build the app without some room on disk.
if [[ $(awk '/MemTotal/ {print $2}' /proc/meminfo) -lt 2500000 && -z $(swapon --noheadings) ]]; then
  echo "Adding 3 GB of swap..."
  fallocate -l 3G /swapfile && chmod 600 /swapfile && mkswap /swapfile > /dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Asking for a certificate before the domain points here fails, and too many failures lock the domain out for a while.
if [[ $site != localhost ]]; then
  here=$(curl -fsS4 --max-time 10 https://checkip.amazonaws.com | tr -d '[:space:]')
  there=$(getent ahostsv4 "$site" | awk 'NR == 1 {print $1}')
  [[ $there == "$here" ]] || { echo "$site points to ${there:-nothing yet}, but this server is $here. Fix that where you got the domain, wait a few minutes and run this again." >&2; exit 1; }
fi

if [[ -n $(docker compose ps --quiet --status running backup) ]]; then
  echo "Saving a backup before updating..."
  docker compose exec -T backup sh /backup.sh now
fi
echo "Building and starting. The first time takes several minutes..."
docker compose up --build --detach --wait --quiet-pull
# These two read files from this folder, which may have changed.
docker compose restart backup proxy
docker compose up --detach --wait
docker image prune --force > /dev/null

# Asked through the front door, but from here, so this doesn't depend on the Oracle console rules.
curl -fsS $([[ $site != localhost ]] || echo --insecure) --retry 20 --retry-delay 3 --retry-all-errors --max-time 10 --resolve "$site:$https:127.0.0.1" "https://$site:$https/api/health" > /dev/null
echo "SiteCord is running at https://$site"
