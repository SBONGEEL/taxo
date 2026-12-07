#!/usr/bin/env bash
# **نشرُ حزمة تطبيق المشرف إلى صفحتها المحميّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٤، SPEC §١٣٩).
#
#   scripts/publish-admin-apk.sh <حزمة.apk> <اسمُ الإصدار> <رقمُ الإصدار>
#
# تُنسخ الحزمةُ إلى مجلّد الوثائق في حاوية الخلفية (`/app/var/documents/_admin_app/taxo-admin.apk`) **ومعها `taxo-admin.json`**، فتخدمها
# `GET /admin/admin-app/apk` لمن يدخل اللوحة وحدَه. **لا قاعدةَ ولا شيفرة** — ملفٌّ في مجلّدٍ تشمله النسخةُ الاحتياطيّة.
#
# **ويرفض قبل أن يبدأ**: حزمةٌ لا يوقّعها مفتاحُ المشرف (بصمتُه في `ADMIN_CERT_SHA256` أدناه) لا تُنشر — حزمةٌ بمفتاحٍ آخر تُثبَّت فوق
# التطبيق فتسقط، أو تكون حزمةً لم نبنها. **وتُقرأ بعد النسخ**: بصمةُ الملفّ في الحاوية = بصمتُه هنا، وإلا خرج بغير الصفر.
set -euo pipefail

APK="${1:?الحزمة}"; NAME="${2:?اسمُ الإصدار}"; CODE="${3:?رقمُ الإصدار}"
HOST="${TAXO_DEPLOY_HOST:-taxo@169.58.207.123}"
# **مفتاحُ الإنتاج وعميلُ ويندوز** (ذاكرةُ «تشخيصُ الإنتاج»: `ssh.exe` بالمفتاح، لا `ssh` صدفة Git Bash) — ويُتجاوزان بالبيئة
KEY="${TAXO_SSH_KEY:-$HOME/.ssh/taxo-contabo}"
SSH="${TAXO_SSH:-$(command -v ssh.exe || command -v ssh)}"
SCP="${TAXO_SCP:-$(command -v scp.exe || command -v scp)}"
# **شهادةُ مفتاح المشرف** — عامّةٌ لا سرّ (تُطبع في كلِّ `apksigner verify`)، والمفتاحُ نفسُه في `.taxo-secrets/admin-app-signing` والخزنة
ADMIN_CERT_SHA256="3cae5bcceeb268270d81d27f4e34e4d29437c43239fa39757b773d63a5fa9d2c"

[ -f "$APK" ] || { echo "✗ لا حزمة: $APK"; exit 1; }
[[ "$CODE" =~ ^[0-9]+$ ]] || { echo "✗ رقمُ الإصدار ليس عدداً"; exit 1; }
APKSIGNER="$(ls "${ANDROID_HOME:-$HOME/Android/Sdk}"/build-tools/*/apksigner 2>/dev/null | sort | tail -1)"
[ -n "$APKSIGNER" ] || { echo "✗ apksigner غيرُ موجود — لم يُقس التوقيع"; exit 1; }
cert="$("$APKSIGNER" verify --print-certs "$APK" | sed -n 's/.*SHA-256 digest: //p' | head -1)"
[ "$cert" = "$ADMIN_CERT_SHA256" ] || { echo "✗ الحزمةُ لا يوقّعها مفتاحُ المشرف ($cert)"; exit 1; }
echo "  ✓ موقّعةٌ بمفتاح المشرف"
local_sha="$(sha256sum "$APK" | cut -d' ' -f1)"
meta="$(mktemp)"; trap 'rm -f "$meta"' EXIT
printf '{"version_name": "%s", "version_code": %s}\n' "$NAME" "$CODE" > "$meta"

stage="admin-apk-staging"
"$SSH" -i "$KEY" -o BatchMode=yes "$HOST" "mkdir -p ~/$stage" < /dev/null
sleep 7
"$SCP" -i "$KEY" -o BatchMode=yes -q "$APK" "$HOST:~/$stage/taxo-admin.apk"
sleep 7
"$SCP" -i "$KEY" -o BatchMode=yes -q "$meta" "$HOST:~/$stage/taxo-admin.json"
sleep 7
"$SSH" -i "$KEY" -o BatchMode=yes "$HOST" bash -s -- "$stage" "$local_sha" < <(cat <<'REMOTE'
set -euo pipefail
stage="$1"; want="$2"
ids="$(docker ps -q --filter label=com.docker.compose.service=backend)"
[ "$(printf '%s\n' "$ids" | grep -c .)" = 1 ] || { echo "✗ حاويةُ الخلفية ليست واحدةً بعينها"; exit 1; }
docker exec "$ids" mkdir -p /app/var/documents/_admin_app
docker cp ~/"$stage"/taxo-admin.apk "$ids":/app/var/documents/_admin_app/taxo-admin.apk
docker cp ~/"$stage"/taxo-admin.json "$ids":/app/var/documents/_admin_app/taxo-admin.json
got="$(docker exec "$ids" sha256sum /app/var/documents/_admin_app/taxo-admin.apk | cut -d' ' -f1)"
[ "$got" = "$want" ] || { echo "✗ البصمةُ في الحاوية تخالف المحلّيّة"; exit 1; }
rm -rf ~/"$stage"
echo "  ✓ نُشرت — sha256 ${got:0:12}…"
REMOTE
)
