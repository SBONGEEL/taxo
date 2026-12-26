#!/usr/bin/env bash
# **قفلُ تطبيقَي التوصيل** = قفلُ لبنات وكيل التطبيقات + زيادتُهما — في مجلّدٍ مؤقّتٍ بلا تنزيل المكتبات.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
repo="$(git -C "$here" rev-parse --show-toplevel)"
base="$(tr -d '[:space:]' < "$here/tools/base.txt")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
git -C "$repo" archive "$base" rn | tar -x -C "$tmp"
for part in packages/delivery apps/market apps/merchant; do
  [ -f "$here/../../$part/package.json" ] || continue
  mkdir -p "$tmp/rn/$part"
  cp "$here/../../$part/package.json" "$tmp/rn/$part/"
done
patch -d "$tmp" -p1 -s < "$here/tools/captain.patch"
(cd "$tmp/rn" && npm install --package-lock-only --no-audit --no-fund)
cp "$tmp/rn/package-lock.json" "$here/tools/package-lock.json"
# ما زاد على قفل اللبنات — يُقرأ قبل الإيداع
diff <(git -C "$repo" show "$base:rn/package-lock.json" | grep -E '^    "node_modules/') <(grep -E '^    "node_modules/' "$here/tools/package-lock.json") || true
