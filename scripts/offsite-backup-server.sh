#!/usr/bin/env bash
# **النسخُ خارج الموقع من الخادم نفسِه** (أمرُ المالك ٢٠٢٦-١١-٢٣، الجزء ١) — فلا تتوقّف النسخةُ اليوميّةُ على حاسوب المالك.
# يُشغَّل من crontab المستخدم taxo يوميّاً، **ونسخةُ الحاسوب (`scripts/offsite-backup.sh`) باقيةٌ نسخةً ثانية**.
#
# **ما يرفعه هو محتوى النسخة وحدَه** (قرارُ المالك الثالث ٢٠٢٦-١٢-٠٩، `RESTORE.md`) — من `/home/taxo/pitr` لا تفريغاً جديداً:
#   القاعدة (`base/` الأساسُ الليليّ + `wal/`) · الوثائق (`docs/`) · الإعدادُ المشفَّر (`config/`). **لا أماكنَ ولا ما يُعاد بناؤه.**
#
#   ١) **مشفَّرٌ قبل أن يغادر**: طبقةُ rclone «crypt» فوق مجلّد Drive (`pitr/`)، أسماءً ومحتوى، **ومفتاحُها من عبارة النسخ نفسِها**
#      (`~/secrets/offsite-backup.passphrase`) — في متغيّرات بيئةٍ لهذا التشغيل وحدَه، لا في ملفّ.
#   ٢) **تزايديّ**: `rclone copy` يرفع الجديدَ والمتغيّرَ وحدَه؛ والوثائقُ **لا يُحذف منها شيءٌ على Drive**؛ والأساسُ والـWAL والإعدادُ
#      يتبعون احتفاظَ الخادم (١٤ يوماً) بـ`sync` — وما يُحذف يذهب إلى سلّة Drive لا إلى العدم.
#   ٣) **يُتحقَّق بالبصمة** (`rclone cryptcheck`): كلُّ ملفٍّ محلّيٍّ يُشفَّر ويُقارن بما على Drive.
#   ٤) **إذنُ Drive مشفَّرٌ على القرص** (`~/secrets/rclone.conf.gpg`، ومفتاحُه `~/secrets/rclone-conf.key` 600) ويُفكّ إلى `/dev/shm` وقتَ التشغيل
#      وحدَه؛ والجذرُ مجلّدُ TAXO-backups وحدَه (`root_folder_id`، نطاقُ `drive.file`).
#   ٥) **الفشلُ بريدٌ فوريٌّ للمالك** (Resend عبر الخلفيّة)، والعنوانُ في `~/secrets/offsite.env` لا في المستودع.
# **ويُشغَّل من crontab** (`offsite-server-install.sh` يكتب سطرَه، و`base-backup.sh setup` يُبقيه) بعد الأساس الليليّ.
set -Eeuo pipefail
SEC="${HOME}/secrets"
PASS_FILE="${SEC}/offsite-backup.passphrase"
CONF_GPG="${SEC}/rclone.conf.gpg"
CONF_KEY="${SEC}/rclone-conf.key"
RCLONE="${HOME}/bin/rclone"
REMOTE="gdrive-taxo:server"
APP="${HOME}/taxo"
COMPOSE=(docker compose --env-file .env -f docker-compose.yml -f docker-compose.prod-tunnel.yml)
LOGDIR="${HOME}/offsite-logs"; mkdir -p "$LOGDIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
exec > >(tee -a "$LOGDIR/offsite-$STAMP.log") 2>&1
WORK="$(mktemp -d "${HOME}/offsite-work.XXXXXX")"; chmod 700 "$WORK"
SHM="$(mktemp -d /dev/shm/taxo-rc.XXXXXX)"; chmod 700 "$SHM"; CONF="$SHM/rclone.conf"
STEP="البدء"
say() { printf '%s  %s\n' "$(date -u +%H:%M:%SZ)" "$*"; }
cleanup() { rm -rf "$WORK"; [ -f "$CONF" ] && shred -u "$CONF" 2>/dev/null; rm -rf "$SHM"; }
trap cleanup EXIT

alert() { # النصُّ للمالك — لا سرَّ فيه
  local to; to="$(grep -m1 '^ALERT_TO=' "$SEC/offsite.env" 2>/dev/null | cut -d= -f2- || true)"
  [ -n "$to" ] || { say "⚠ لا عنوانَ تنبيهٍ في offsite.env"; return 1; }
  ( cd "$APP" && "${COMPOSE[@]}" exec -T -e TO="$to" -e WHY="$1" backend python -c '
import asyncio, os
from app.core.db import SessionLocal
from app.models.enums import ProviderKey
from app.services.email import build_provider
from app.services.providers import credentials as cs
async def main():
    async with SessionLocal() as s:
        v = await cs.get_values(s, ProviderKey.EMAIL)
    await build_provider(v).send(os.environ["TO"], subject="⚠ TAXO: النسخةُ الخارجيّةُ من الخادم لم تُرفع",
        body="فشل رفعُ النسخة المشفَّرة من الخادم إلى Google Drive.\nالسبب: " + os.environ["WHY"] +
             "\nالسجلّ على الخادم: ~/offsite-logs\nنسخةُ الحاسوب الثانية تعمل مستقلّةً عنها.")
asyncio.run(main())' ) >/dev/null 2>&1
}
on_fail() { say "✗ فشل عند: $STEP"; alert "فشل عند: $STEP" && say "  أُبلغ المالكُ بالبريد" || say "  ⚠ تعذّر بريدُ التنبيه"; exit 1; }
trap on_fail ERR

STEP="الشروط"
[ -s "$PASS_FILE" ] || { say "✗ لا عبارةَ مرور"; false; }
if [ ! -s "$CONF_GPG" ] || [ ! -x "$RCLONE" ]; then
  say "… Drive لم يُربط على الخادم بعد (rclone.conf.gpg) — لا رفعَ ولا تنبيه"; trap - ERR; exit 3
fi
gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$CONF_KEY" -d "$CONF_GPG" > "$CONF"; chmod 600 "$CONF"
rc() { "$RCLONE" --config "$CONF" "$@"; }
reseal() { # الرمزُ المجدَّد يعود مشفَّراً إلى القرص
  gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$CONF_KEY" --symmetric --cipher-algo AES256 -o "$CONF_GPG.new" "$CONF" \
    && chmod 600 "$CONF_GPG.new" && mv "$CONF_GPG.new" "$CONF_GPG"
}

STEP="التشفير والرفع"
PITR="${TAXO_PITR_ROOT:-$HOME/pitr}"
[ -d "$PITR/base" ] || { say "✗ لا نسخَ مستمرّاً تحت $PITR"; false; }
# طبقةُ التشفير — في البيئة لهذا التشغيل وحدَه (rclone يقرأ RCLONE_CONFIG_<اسم>_<مفتاح>)
export RCLONE_CONFIG_TAXOCRYPT_TYPE=crypt
export RCLONE_CONFIG_TAXOCRYPT_REMOTE="gdrive-taxo:pitr"
export RCLONE_CONFIG_TAXOCRYPT_FILENAME_ENCRYPTION=standard
export RCLONE_CONFIG_TAXOCRYPT_DIRECTORY_NAME_ENCRYPTION=true
# المفتاحُ يُقرأ من ملفّه وقتَ التشغيل ويُمرَّر باسم متغيّر — لا قيمةَ في السطر.
crypt_obscured="$("$RCLONE" obscure "$(cat "$PASS_FILE")")"
export RCLONE_CONFIG_TAXOCRYPT_PASSWORD="${crypt_obscured}"
CR="taxocrypt:"
FLAGS=(--retries 3 --low-level-retries 10 --drive-use-trash=true --exclude '.*' --exclude '*.part')
rc copy "$PITR/docs" "${CR}docs" "${FLAGS[@]}"                                    # الوثائق: لا حذفَ على Drive
for part in base wal config; do rc sync "$PITR/$part" "${CR}$part" "${FLAGS[@]}"; done   # يتبع احتفاظَ الخادم
STEP="التحقّق بالبصمة"
for part in base wal config docs; do
  rc cryptcheck "$PITR/$part" "${CR}$part" --one-way --exclude '.*' --exclude '*.part' 2>&1 | tail -1 | sed "s/^/  $part: /"
  rc cryptcheck "$PITR/$part" "${CR}$part" --one-way --exclude '.*' --exclude '*.part' >/dev/null 2>&1 \
    || { say "✗ $part على Drive لا يطابق المحلّيّ"; false; }
done
say "✓ رُفعت وقِيست: الأساس $(ls "$PITR/base" | wc -l) · WAL $(ls "$PITR/wal" | wc -l) · الإعداد $(ls "$PITR/config" | grep -c gpg) · الوثائق $(find "$PITR/docs" -type f | wc -l)"
date -u +%FT%TZ > "$PITR/offsite-ok"
reseal
find "$LOGDIR" -name 'offsite-*.log' -mtime +30 -delete
trap - ERR
say "✓ تمّ"
