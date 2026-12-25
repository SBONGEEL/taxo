#!/usr/bin/env bash
# **يجمع مجلّدَ البناء**: لبناتُ وكيل التطبيقات من إيداعٍ مثبَّتٍ في `base.txt` + هذا التطبيقُ فوقها — في مجلّدٍ منفصل.
#
# **ولمَ لا يُدمج فرعُه هنا**: تطبيقاه يتغيّران كلَّ ساعة، وهذا الفرعُ لا يعدّل ملفّاته. فاللبناتُ تُقرأ ولا تُنسخ في المستودع،
# وحين يصل الفرعان إلى `master` يسكن التطبيقُ مكانَه الطبيعيَّ (`rn/apps/market`) ويُحذف هذا الملفّ.
#
#   rn/apps/market/tools/assemble.sh [مجلّدُ البناء]        الافتراضيّ ~/prj/market-build
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
repo="$(git -C "$here" rev-parse --show-toplevel)"
out="${1:-$HOME/prj/market-build}"
base="$(tr -d '[:space:]' < "$here/tools/base.txt")"

git -C "$repo" cat-file -e "$base^{commit}" 2>/dev/null || git -C "$repo" fetch --quiet origin work/rn-apps
git -C "$repo" cat-file -e "$base^{commit}"

mkdir -p "$out"
if [ "$(cat "$out/.base" 2>/dev/null || true)" != "$base" ]; then
  # اللبناتُ وحدَها تُستبدل — والمكتباتُ المثبَّتة تبقى ما لم يتغيّر قفلُها
  rm -rf "$out/rn/apps" "$out/rn/packages" "$out/rn/modules" "$out/rn/tools"
  git -C "$repo" archive "$base" rn | tar -x -C "$out"
  echo "$base" > "$out/.base"
fi

app="$out/rn/apps/market"
mkdir -p "$app"
rsync -a --delete --exclude node_modules --exclude .expo --exclude android --exclude dist "$here/" "$app/"
[ -s "$app/assets/icon.png" ] || cp "$out/rn/apps/rider/assets/icon.png" "$app/assets/icon.png"
# **قفلُ هذا التطبيق** = قفلُ اللبنات + ما يزيده (الإشعارات). يُجدَّد هنا حين يتغيّر أحدُهما: npm install --package-lock-only
cp "$here/tools/package-lock.json" "$out/rn/package-lock.json"
lock="$(sha256sum "$out/rn/package-lock.json" | cut -d' ' -f1)"
if [ "$(cat "$out/.lock" 2>/dev/null || true)" != "$lock" ]; then
  (cd "$out/rn" && npm ci --no-audit --no-fund)
  echo "$lock" > "$out/.lock"
fi
echo "✓ $app  (اللبنات: ${base:0:9})"
