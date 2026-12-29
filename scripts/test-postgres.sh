#!/usr/bin/env bash
# Runs the API's tests on a real PostgreSQL server, each file in a new database of its own.
#   bash scripts/test-postgres.sh postgres://user:password@host:5432
set -euo pipefail
server=${1:?usage: test-postgres.sh postgres://user:password@host:5432}
cd "$(dirname "$0")/../apps/api"
npx tsc -b
run() {
  local name; name=$(basename "$1" .test.js | tr - _)_$$
  psql --quiet "$server/postgres" --command="CREATE DATABASE $name"
  if DATABASE_URL="$server/$name" node --enable-source-maps --test "$1" > "/tmp/$name.log" 2>&1; then echo "passed $1 ($(grep -c '^✔' "/tmp/$name.log"))"; else cat "/tmp/$name.log"; return 1; fi
}
export -f run; export server
ls dist/test/*.test.js | xargs -P 4 -I{} bash -euo pipefail -c 'run {}'
