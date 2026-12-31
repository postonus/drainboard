#!/bin/bash
set -uo pipefail
cd "$(dirname "$0")/.."
logs=$(mktemp -d)
started=()
finish() {
  for pid in ${started[@]+"${started[@]}"}; do kill "$pid" 2>/dev/null; done
  wait
  rm -rf "$logs"
}
trap finish EXIT
stop() { echo "check: FAIL, $1"; exit 1; }
free() { node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }

if [ -z "${TEST_REDIS_URL:-}" ]; then
  command -v redis-server >/dev/null || stop "install redis-server or set TEST_REDIS_URL"
  port=$(free)
  redis-server --port "$port" --bind 127.0.0.1 --save '' --dir "$logs" >"$logs/redis.log" 2>&1 & started+=($!)
  export TEST_REDIS_URL="redis://127.0.0.1:$port"
fi
if [ -z "${TEST_POSTGRES_URL:-}" ]; then
  for bin in "$(pg_config --bindir 2>/dev/null)" /opt/homebrew/opt/postgresql@*/bin /usr/lib/postgresql/*/bin; do [ -x "$bin/initdb" ] && pg=$bin; done
  [ -n "${pg:-}" ] || stop "install Postgres or set TEST_POSTGRES_URL"
  port=$(free)
  "$pg/initdb" -D "$logs/pg" -U drain -A trust >"$logs/postgres.log" 2>&1 || { cat "$logs/postgres.log"; stop "Postgres did not start"; }
  "$pg/postgres" -D "$logs/pg" -p "$port" -c listen_addresses=127.0.0.1 -c unix_socket_directories= >>"$logs/postgres.log" 2>&1 & started+=($!)
  for _ in $(seq 50); do "$pg/createdb" -h 127.0.0.1 -p "$port" -U drain jobs 2>/dev/null && break; sleep 0.2; done
  export TEST_POSTGRES_URL="postgres://drain@127.0.0.1:$port/jobs"
fi

tools/build.sh >"$logs/build.log" 2>&1 || { tail -40 "$logs/build.log"; stop "build"; }
part() { (cd "$1" && pnpm install --frozen-lockfile --silent && shift && "$@") >"$logs/$1.log" 2>&1; }
part web pnpm check & web=$!
part tests pnpm test & tests=$!
part docs sh -c 'pnpm types:check && pnpm build' & docs=$!
failed=
for name in web tests docs; do
  if wait "${!name}"; then echo "$name: pass"; else tail -60 "$logs/$name.log"; echo "$name: fail"; failed="$failed $name"; fi
done
[ -z "$failed" ] || stop "$failed"
echo "check: PASS"
