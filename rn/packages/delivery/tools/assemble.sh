#!/usr/bin/env bash
# **يجمع مجلّدَ البناء**: لبناتُ وكيل التطبيقات من إيداعٍ مثبَّتٍ في `base.txt` + تطبيقا التوصيل ومشتركُهما فوقها — في مجلّدٍ منفصل.
#
# **ولمَ لا يُدمج فرعُه هنا**: تطبيقاه يتغيّران كلَّ ساعة، وهذا الفرعُ لا يعدّل ملفّاته. فاللبناتُ تُقرأ ولا تُنسخ في المستودع،
# وحين يصل الفرعان إلى `master` يسكن كلٌّ مكانَه الطبيعيَّ (`rn/apps/market` و`rn/apps/merchant` و`rn/packages/delivery`) ويُحذف هذا الملفّ.
#
#   rn/packages/delivery/tools/assemble.sh [مجلّدُ البناء]        الافتراضيّ ~/prj/market-build
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
repo="$(git -C "$here" rev-parse --show-toplevel)"
source="$(cd "$here/../.." && pwd)"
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

for part in packages/delivery apps/market apps/merchant; do
  [ -d "$source/$part" ] || continue
  mkdir -p "$out/rn/$part"
  # `/android` مجلّدُ البناء المولَّدُ في جذر التطبيق وحدَه — لا مجلّدُ وحدةٍ محلّيّةٍ نحن كتبناه
  rsync -a --delete --exclude node_modules --exclude .expo --exclude /android --exclude dist "$source/$part/" "$out/rn/$part/"
done
for app in market merchant; do
  icon="$out/rn/apps/$app/assets/icon.png"
  [ ! -d "$out/rn/apps/$app" ] || [ -s "$icon" ] || { mkdir -p "$(dirname "$icon")"; cp "$out/rn/apps/rider/assets/icon.png" "$icon"; }
done
# **قفلُ التطبيقين** = قفلُ اللبنات + ما يزيده (الإشعارات). يُجدَّد حين يتغيّر أحدُهما: tools/lock.sh
cp "$here/tools/package-lock.json" "$out/rn/package-lock.json"
lock="$(sha256sum "$out/rn/package-lock.json" | cut -d' ' -f1)"
if [ "$(cat "$out/.lock" 2>/dev/null || true)" != "$lock" ]; then
  (cd "$out/rn" && npm ci --no-audit --no-fund)
  echo "$lock" > "$out/.lock"
fi
echo "✓ $out/rn  (اللبنات: ${base:0:9})"
