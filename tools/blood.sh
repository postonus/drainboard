#!/bin/sh
set -eu
version="$(sed -n 's/.*toolchain: "\(.*\)".*/\1/p' "$(dirname "$0")/../package.blood")"
case "$(uname -sm)" in
  "Darwin arm64") file="blood-$version-macos-arm64.tar.gz" ;;
  "Linux x86_64") file="blood-$version-linux-x86_64.tar.gz" ;;
  "Linux aarch64") file="blood-$version-linux-arm64.tar.gz" ;;
esac
into="$HOME/.blood/toolchains/v$version"
mkdir -p "$into"
cd "$into"
base="https://github.com/anomalyco/blood/releases/download/v$version"
curl -fsSLO "$base/$file"
curl -fsSL "$base/SHA256SUMS.txt" | grep " $file\$" | shasum -a 256 -c -
tar xzf "$file"
rm "$file"
