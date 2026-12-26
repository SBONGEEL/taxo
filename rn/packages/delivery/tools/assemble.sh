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
# ما تبنيه وحدةُ الكابتن الأصليّة من تطبيقه الحاليّ كما هو — الأصلُ ونكهةُ خدمات Google (بطاقةُ التقييم فيها)
native="driver-app/android/app/src/main driver-app/android/app/src/gms"

git -C "$repo" cat-file -e "$base^{commit}" 2>/dev/null || git -C "$repo" fetch --quiet origin work/rn-apps
git -C "$repo" cat-file -e "$base^{commit}"

mkdir -p "$out"
if [ "$(cat "$out/.base" 2>/dev/null || true)" != "$base $native" ]; then
  # اللبناتُ وحدَها تُستبدل — والمكتباتُ المثبَّتة تبقى ما لم يتغيّر قفلُها
  rm -rf "$out/rn/apps" "$out/rn/packages" "$out/rn/modules" "$out/rn/tools" "$out/driver-app"
  git -C "$repo" archive "$base" rn $native | tar -x -C "$out"
  echo "$base $native" > "$out/.base"
fi

for part in packages/delivery apps/market apps/merchant; do
  [ -d "$source/$part" ] || continue
  mkdir -p "$out/rn/$part"
  # `/android` مجلّدُ البناء المولَّدُ في جذر التطبيق وحدَه — لا مجلّدُ وحدةٍ محلّيّةٍ نحن كتبناه
  rsync -a --delete --exclude node_modules --exclude .expo --exclude /android --exclude dist "$source/$part/" "$out/rn/$part/"
done
# **وضعُ التوصيل في تطبيق الكابتن**: تطبيقُ وكيل التطبيقات من إيداعه + مجلّدُنا `src/man` + رقعةُ الوصل `captain.patch` (وهي نفسُها ما يُدمج).
# و`captain-trial.patch` اسمُ النسخة التجريبيّة ومعرّفُها وحدَهما — فتسكن الهاتفَ بجانب نسخته ولا تحلّ محلّها، ولا تُدمج.
fresh="$(mktemp -d)"
trap 'rm -rf "$fresh"' EXIT
git -C "$repo" archive "$base" rn/apps/captain | tar -x -C "$fresh"
for patch in captain captain-trial; do patch -d "$fresh" -p1 -s --no-backup-if-mismatch < "$here/tools/$patch.patch"; done
rsync -a "$source/apps/captain/src/man" "$fresh/rn/apps/captain/src/"
rsync -a --delete --exclude node_modules --exclude .expo --exclude /android --exclude dist "$fresh/rn/apps/captain/" "$out/rn/apps/captain/"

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
