#!/usr/bin/env bash
# **ينشر نسخةَ الآيفون** (أمرُ المالك ١/١/٢٠٢٧، SPEC §١٩٢) — من ناتج CI للوسم `live-<التطبيق>-v<الرقم>` نفسِه الذي يُنشر منه تحديثُ أندرويد:
#
#   bash rn/tools/web-publish.sh rider|captain <رقمُ التشغيل> <رقمُ البناء>   ·   bash rn/tools/web-publish.sh rider|captain --back   (يعيد السابقة)
#
# يُنادى وحدَه من `live-publish.sh public` — فلا يُنشر لأندرويد تحديثٌ بلا نسخة الآيفون. ولا حاويةَ تُعاد: الملفّاتُ في مجلّدٍ يخدمه nginx، والصفحةُ
# تُبدَّل آخرَ شيء، وما قبلها يبقى لمن هو في جلسته (سبعةَ أيّام). **ولا يطبع سرّاً.**
set -euo pipefail
ssh=(/mnt/c/Windows/System32/OpenSSH/ssh.exe -i "C:/Users/loly3/.ssh/taxo-contabo" -o BatchMode=yes taxo@169.58.207.123)
app=$1; shift; case $app in rider|captain) ;; *) echo "✗ التطبيق: rider أو captain"; exit 1 ;; esac
home=/home/taxo/$app-web
if [ "${1:-}" = --back ]; then
  "${ssh[@]}" "set -e; cd $home; old=\$(ls -1t .kept 2>/dev/null | sed -n 2p); [ -n \"\$old\" ] || { echo '✗ لا سابقة'; exit 1; }; cp -a .kept/\$old/. n/; touch .kept/\$old; cat n/version.json"
  exit
fi
run=$1; number=$2; work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
auth="Authorization: Bearer $(tr -d '\r\n' < ~/.taxo-secrets/github-taxo.token)"
api=https://api.github.com/repos/SBONGEEL/taxo/actions
id=$(curl -fsS -H "$auth" "$api/runs/$run/artifacts?per_page=100" | python3 -c 'import json,sys
print(next((str(a["id"]) for a in json.load(sys.stdin)["artifacts"] if a["name"]==sys.argv[1]),""))' "web-$app-public-$number")
[ -n "$id" ] || { echo "✗ لا ناتجَ web-$app-public-$number في التشغيل $run"; exit 1; }
[ "$(curl -fsS -H "$auth" "$api/runs/$run" | python3 -c 'import json,sys; print(json.load(sys.stdin)["conclusion"])')" = success ] || { echo "✗ التشغيلُ $run ليس أخضر"; exit 1; }
curl -fsSL -H "$auth" -o "$work/web.zip" "$api/artifacts/$id/zip"
mkdir "$work/n"; python3 -c 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$work/web.zip" "$work/n"
grep -q "\"build\":$number" "$work/n/version.json" || { echo "✗ الرقمُ في الملفّ غيرُ $number"; exit 1; }
tar -C "$work" -czf - n | "${ssh[@]}" "set -e; mkdir -p $home/n $home/.kept; cd $home; d=\$(mktemp -d); tar -xzf - -C \$d
  cp -an \$d/n/_expo \$d/n/assets n/ ; mkdir -p n/vendor; cp -a \$d/n/vendor/. n/vendor/
  mkdir -p .kept/$number; for f in index.html sw.js go.js guide.js version.json; do cp \$d/n/\$f .kept/$number/; done
  for f in sw.js go.js guide.js index.html version.json; do cp \$d/n/\$f n/.\$f.new; mv -f n/.\$f.new n/\$f; done
  touch .kept/$number; rm -rf \$d; find n -type d -exec chmod 755 {} +; find n -type f -exec chmod 644 {} +; cat n/version.json"
echo "✓ نسخةُ الآيفون $app $number"
