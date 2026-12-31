#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
new=${1:?usage: tools/version.sh 0.3.0}
echo "$new" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || { echo "not a version: $new" >&2; exit 1; }
old=$(sed -n 's/.*version: "\(.*\)".*/\1/p' package.blood | head -1)
for file in api/openapi.yaml package.blood src/main.blood web/package.json web/src/mocks/handlers.ts; do
  grep -qF "$old" "$file" || { echo "$file does not say $old" >&2; exit 1; }
done
OLD=$old NEW=$new perl -pi -e 's/(version\W[^0-9]*)\Q$ENV{OLD}\E/$1$ENV{NEW}/i' \
  api/openapi.yaml package.blood src/main.blood web/package.json web/src/mocks/handlers.ts
echo "$old -> $new"
