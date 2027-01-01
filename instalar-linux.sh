#!/bin/sh
set -eu
if [ "$(uname -m)" != x86_64 ] || ! command -v apt >/dev/null; then
  echo "Use a AppImage em outras distribuições x86-64." >&2
  exit 1
fi
dir=$(mktemp -d)
trap 'rm -f "$dir/Sonora-linux-x86_64.deb" "$dir/SHA256SUMS" && rmdir "$dir"' EXIT
cd "$dir"
base=https://github.com/adrian-ariel/Sonora/releases/download/v1.0.1-linux
file=Sonora-linux-x86_64.deb
for name in SHA256SUMS "$file"; do
  curl -fLSs --retry 3 "$base/$name" -o "$name"
done
grep '  Sonora-linux-x86_64\.deb$' SHA256SUMS | sha256sum -c -
sudo apt install "./$file"
