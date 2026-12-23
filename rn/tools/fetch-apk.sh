#!/usr/bin/env bash
# **ينزّل حزمتَي النسخة التجريبيّة من ناتج تشغيل «RN» على GitHub** — ليُثبَّت على الهاتف ما بناه CI من الإيداع نفسِه، لا بناءٌ محلّيّ.
#
# الرمزُ يُقرأ من ملفّه (`~/.taxo-secrets/github-taxo.token`) **ولا يُطبع**، ويُرسل إلى api.github.com وحدَه
# (curl لا يمرّر ترويسةَ التفويض عند التحويل إلى مضيف التخزين).
#
# الاستعمال (في WSL):
#   bash rn/tools/fetch-apk.sh <مجلّدُ وجهةٍ فارغ> <معرّفُ الأثر> <اسم> [<معرّفُ الأثر> <اسم>]...
# ومعرّفُ الأثر من: https://api.github.com/repos/SBONGEEL/taxo/actions/runs/<رقمُ التشغيل>/artifacts
# ثمّ على الهاتف (بقفله والفحصَين): adb -s <الهاتف> install <الوجهة>/<اسم>/*.apk ، ويُطابَق versionCode بـ`git rev-list --count <الإيداع>`.
set -euo pipefail

[ "$#" -ge 3 ] || { echo "الاستعمال: fetch-apk.sh <وجهة> <معرّف الأثر> <اسم> [...]"; exit 2; }
dest="$1"; shift
token_file="$HOME/.taxo-secrets/github-taxo.token"
[ -s "$token_file" ] || { echo "✗ لا ملفَّ رمزٍ عند ~/.taxo-secrets/github-taxo.token"; exit 1; }
mkdir -p "$dest"

while [ "$#" -ge 2 ]; do
  id="$1"; name="$2"; shift 2
  zip="$dest/$name.zip"
  code="$(curl -sS -L -o "$zip" -w '%{http_code}' \
    -H "Authorization: Bearer $(tr -d '\r\n' < "$token_file")" \
    -H "Accept: application/vnd.github+json" \
    "https://api.github.com/repos/SBONGEEL/taxo/actions/artifacts/$id/zip")"
  [ "$code" = "200" ] || { echo "✗ $name: HTTP $code"; rm -f "$zip"; exit 1; }
  mkdir -p "$dest/$name"
  unzip -o -q "$zip" -d "$dest/$name"
  rm -f "$zip"
  for apk in "$dest/$name"/*.apk; do
    echo "$(stat -c%s "$apk") بايت  $(sha256sum "$apk" | cut -c1-16)  $apk"
  done
done
echo "✓ نُزّلت."
