#!/usr/bin/env bash
# **ينشر تحديثاً مباشراً** (أمرُ المالك ٣١/١٢ الرابع) — من ناتج CI إلى خادم التجربة أو خادم الناس، موقَّعاً على هذا الحاسوب.
#
#   bash rn/tools/live-publish.sh test|public rider|captain <رقمُ التشغيل> <رقمُ البناء> "<ما الجديد — سطر>" [--check]
#
# `public` من وسمٍ `live-<التطبيق>-v<الرقم>` وحدَه (`.github/workflows/rn.yml → live`). والسابقُ يُحفظ في `~/.taxo-live` ليُوقَّع رجوعُه مع الجديد.
# **ولا يطبع سرّاً**: رمزُ GitHub ومفتاحُ التوقيع من `~/.taxo-secrets`.
set -euo pipefail
channel=$1; app=$2; run=$3; number=$4; notes=$5; check=${6:-}
root="$(cd "$(dirname "$0")/../.." && pwd)"; keep=~/.taxo-live; work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
mkdir -p "$keep"
case $channel in test|public) ;; *) echo "✗ القناة: test أو public"; exit 1 ;; esac
auth="Authorization: Bearer $(tr -d '\r\n' < ~/.taxo-secrets/github-taxo.token)"
api=https://api.github.com/repos/SBONGEEL/taxo/actions
id=$(curl -fsS -H "$auth" "$api/runs/$run/artifacts?per_page=100" | python3 -c 'import json,sys
print(next((str(a["id"]) for a in json.load(sys.stdin)["artifacts"] if a["name"]==sys.argv[1]),""))' "live-$app-$channel-$number")
[ -n "$id" ] || { echo "✗ لا ناتجَ live-$app-$channel-$number في التشغيل $run"; exit 1; }
commit=$(curl -fsS -H "$auth" "$api/runs/$run" | python3 -c 'import json,sys; r=json.load(sys.stdin); print(r["head_sha"][:9] if r["conclusion"]=="success" or sys.argv[1]=="test" else "")' "$channel")
[ -n "$commit" ] || { echo "✗ التشغيلُ $run ليس أخضر — لا يُنشر للناس"; exit 1; }
curl -fsSL -H "$auth" -o "$work/live.zip" "$api/artifacts/$id/zip"
mkdir "$work/dist"; python3 -c 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$work/live.zip" "$work/dist"
base="$(node -p "require('$root/channels.json').channels['$channel'].apiBase")/api/v1/app-updates"
runtime="$(node -p "require('$root/rn/runtime.json')['$app']")"; last="$keep/$channel-$app-$runtime.json"
previous=(); [ -s "$last" ] && previous=(--previous "$last")
node "$root/rn/tools/live-pack.mjs" --app "$app" --dist "$work/dist" --base "$base" --key ~/.taxo-secrets/ota/private-key.pem --bundle "$number" --commit "$commit" --notes "$notes" --out "$work/pack" "${previous[@]}"
name="live-$app-$number"
if [ "$channel" = test ]; then
  docker cp "$work/pack" "taxo-backend:/tmp/$name" >/dev/null
  docker exec -u root -e PYTHONPATH=/app -w /app taxo-backend sh -c "python scripts/app_update_publish.py /tmp/$name $check; s=\$?; rm -rf /tmp/$name; exit \$s"
else
  ssh=(/mnt/c/Windows/System32/OpenSSH/ssh.exe -i "C:/Users/loly3/.ssh/taxo-contabo" -o BatchMode=yes taxo@169.58.207.123)
  tar -C "$work" -czf - pack | "${ssh[@]}" "set -e; d=\$(mktemp -d); tar -xzf - -C \$d; c=\$(docker ps --format '{{.Names}}' | grep -m1 backend); docker cp \$d/pack \$c:/tmp/$name >/dev/null; rm -rf \$d; docker exec -e PYTHONPATH=/app -w /app \$c python scripts/app_update_publish.py /tmp/$name $check; s=\$?; docker exec \$c rm -rf /tmp/$name; exit \$s"
fi
# **ونسخةُ الآيفون معها** (أمرُ المالك ١/١/٢٠٢٧): الشاشاتُ والإصلاحاتُ نفسُها من الإيداع نفسِه
[ -n "$check" ] || [ "$channel" != public ] || bash "$root/rn/tools/web-publish.sh" "$app" "$run" "$number"
[ -n "$check" ] || { [ -s "$last" ] && cp "$last" "$last.$(date +%s)"; cp "$work/pack/update.json" "$last"; echo "✓ $channel $app $number — $notes"; }
# **ولكلِّ حزمةٍ في المتجر تحديثُها** (SPEC §١٩٨): نسخةُ الكابتن 2426 حزمتُها 2، ونُشر لها صفرُ تحديثٍ من أمس — و28 كابتناً لا يصلهم شيء ولا أحدَ يعلم
if [ -z "$check" ] && [ "$channel" = public ]; then
  for other in $(node -p "require('$root/rn/store-runtimes.json')['$app'].join(' ')"); do
    [ "$other" = "$runtime" ] && continue
    there="$keep/public-$app-$other.json"
    if [ ! -s "$there" ] || [ -n "$(find "$there" -mmin +720)" ]; then echo "⚠⚠ الحزمةُ $other من $app في المتجر لم تأخذ هذا التحديث — انشره من شجرتها (rn/runtime.json = $other)"; fi
  done
fi
