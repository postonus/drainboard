#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
blood="${BLOOD:-$HOME/.blood/toolchains/v$(sed -n 's/.*toolchain: "\(.*\)".*/\1/p' package.blood)/blood}"
(cd web && pnpm install --frozen-lockfile --silent && pnpm build)
node tools/embed-lua.mjs
node tools/embed-ui.mjs
"$blood" build src/main.blood -o drainboard "$@"
