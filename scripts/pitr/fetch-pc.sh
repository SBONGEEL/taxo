#!/usr/bin/env bash
# **نسخةُ الحاسوب في الخلفيّة** (الأمرُ الرابعَ عشر ٤) — من WSL، ليلاً (مُجدوِلُ ويندوز) وبعد كلِّ رفع (deploy.sh يطلقها منفصلةً).
#   bash scripts/pitr/fetch-pc.sh
# rsync تزايديٌّ من `/home/taxo/pitr` إلى `D:\taxo-backups\pitr` — **لا يوقف رفعاً أبداً**: لا ينتظره أحد، وفشلُه سطرٌ في سجلّه
# وبريدٌ عند الرقيب، والنسخةُ على الخادم باقية.
# **ما يُجلب هو محتوى النسخة وحدَه** (قرارُ المالك الثالث): WAL والأساس (القاعدة) · الوثائق · الإعدادُ المشفَّر. لا أماكن ولا ما يُعاد بناؤه.
# **والتحقّقُ بالبصمة**: كلُّ أساسٍ بـSHA256SUMS، وكلُّ إعدادٍ بسطره في SHA256SUMS، والوثائقُ بمقارنة rsync بالمحتوى (`-c`) لا بالحجم والوقت،
# وكلُّ مقطعِ WAL جديدٍ بـgzip -t. **وما طابق يُكتب في `pc-verified.list` على الخادم** — ولا يحذف احتفاظُ الخادم إلا ما فيه.
# **جالبٌ واحدٌ لا اثنان** (flock): جالبان على ختمٍ واحدٍ أفسدا نسخة ٢٣ (٢٠٢٦-١٢-٠٩).
# **ولا يُحذف من الحاسوب شيءٌ البتّة** (قرارُ المالك ٢٠٢٦-١٢-٠٩): لا --delete، ولا احتفاظَ هنا — كلُّ نسخةٍ تبقى.
set -Euo pipefail
HOST="${TAXO_DEPLOY_HOST:-taxo@169.58.207.123}"
SRC="${TAXO_PITR_ROOT:-/home/taxo/pitr}"
DEST="${TAXO_PITR_PC:-/mnt/d/taxo-backups/pitr}"
KEY="${TAXO_SSH_KEY:-/mnt/c/Users/loly3/.ssh/taxo-contabo}"
SSH_EXE="${TAXO_SSH_EXE:-/mnt/c/Windows/System32/OpenSSH/ssh.exe}"
mkdir -p "$DEST/logs"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
LOG="$DEST/logs/fetch-$STAMP.log"
exec > >(tee -a "$LOG") 2>&1
exec 9> "$DEST/.fetch.lock"
flock -n 9 || { echo "· جالبٌ آخرُ يعمل — لا جالبَ ثانٍ (يُكمل ذاك)"; exit 0; }

# مفتاحُ ويندوز بمسار ويندوز (ssh.exe لا يقرأ /mnt/c). وفاصلُ ستّ ثوانٍ بين الاتصالات (حدُّ ufw على الخادم).
KEY_WIN="$(wslpath -w "$KEY")"
# ⚠ **rsync مع ssh.exe من WSL يحتاج `--blocking-io`** (قِيس ٠٩/١٢ بعد الرفع ٢٧): بدونه يدور على «write failed 11: Resource
# temporarily unavailable» بلا نهاية، **وغلافُ cat لم يكفِ** (انكسر الأنبوبُ في الأساس). وبه: 14 MB في ٦ ث والبصمةُ تطابق.
# والمفتاحُ يبقى في موضعه على ويندوز (لا نسخةَ ثانيةً منه في WSL).
RSH="$SSH_EXE -i $KEY_WIN -o BatchMode=yes -o ServerAliveInterval=20"
fail() { echo "✗ $*"; exit 1; }
# **حدُّ القرص** (قرارُ المالك ١٩/١٢): لا يُجلب جزءٌ إن كان سينزل بمساحة الحاسوب الحرّة عن 1.5 GB — والنسخةُ على الخادم باقية
# (احتفاظُه لا يحذف إلا ما في `pc-verified.list`). والحاجةُ من تجربةِ rsync بلا نقل (`-n --stats`)، لا تقديراً.
MIN_FREE_MB="${TAXO_PC_MIN_FREE_MB:-1536}"
room() {  # room <جزء>
  local need free
  need=$(rsync -rtn --blocking-io --stats -e "$RSH" "$HOST:$SRC/$1/" "$DEST/$1/" 2>/dev/null \
    | awk -F': ' '/Total transferred file size/{gsub(/[^0-9]/,"",$2); print $2}')
  sleep 7
  free=$(df -Pm "$DEST" | awk 'NR==2{print $4}')
  [[ "$need" =~ ^[0-9]+$ ]] || need=0
  if [ $(( free - need / 1048576 - 1 )) -lt "$MIN_FREE_MB" ]; then
    echo "✗ لا جلبَ لـ$1 إلى الحاسوب: الحرُّ ${free} MB والحاجةُ $(( need / 1048576 + 1 )) MB — تحت ${MIN_FREE_MB} MB (حدُّ المالك ١٩/١٢). النسخةُ على الخادم باقية."
    exit 3
  fi
}
pull() {  # pull <جزء>
  room "$1"
  local tries=0
  until rsync -rt --partial --blocking-io --info=stats1 -e "$RSH" "$HOST:$SRC/$1/" "$DEST/$1/"; do
    tries=$((tries + 1)); [ "$tries" -ge 4 ] && return 1
    echo "  · انقطع جلبُ $1 — إعادةٌ بعد ٤٠ ث ($tries/4)"; sleep 40
  done
  sleep 7
}

pull wal    || fail "تعذّر جلبُ WAL"
pull base   || fail "تعذّر جلبُ الأساس"
pull config || fail "تعذّر جلبُ الإعداد المشفَّر"
pull docs   || fail "تعذّر جلبُ الوثائق"

bad=0
# WAL: كلُّ مقطعٍ لم يُفحص قبلُ يُفتح (gzip -t)، وقائمةُ المفحوص في ملفّ.
touch "$DEST/wal/.verified"
comm -23 <(cd "$DEST/wal" && ls -1 | grep -E '^[0-9A-F]{24}(\.[0-9A-F]{8}\.backup|\.history)?\.gz$|^[0-9A-F]{8}\.history\.gz$' | sort -u) \
         <(sort -u "$DEST/wal/.verified") | while read -r f; do
  if gzip -t "$DEST/wal/$f" 2>/dev/null; then echo "$f" >> "$DEST/wal/.verified"; else echo "✗ مقطعٌ لا يُفتح: $f"; fi
done
grep -q '✗ مقطعٌ' "$LOG" && bad=1
: > "$DEST/.pcv.new"
# الأساس: البصمةُ كما حُسبت على الخادم.
for d in "$DEST"/base/*/; do
  [ -f "$d/SHA256SUMS" ] || continue
  b="$(basename "$d")"
  if [ ! -f "$d/pc-verified" ]; then
    if ( cd "$d" && sha256sum -c --quiet SHA256SUMS ); then date -u +%FT%TZ > "$d/pc-verified"; echo "✓ base/$b بصمتُه تطابق"
    else echo "✗ base/$b بصمتُه لا تطابق"; bad=1; continue; fi
  fi
  echo "base/$b" >> "$DEST/.pcv.new"
done
# الإعدادُ المشفَّر: كلُّ سطرٍ في SHA256SUMS (ملفٌّ لكلِّ تشغيل).
if [ -f "$DEST/config/SHA256SUMS" ]; then
  while read -r sum name; do
    [ -f "$DEST/config/$name" ] || { echo "✗ config/$name غائب"; bad=1; continue; }
    if [ "$(sha256sum "$DEST/config/$name" | cut -d' ' -f1)" = "$sum" ]; then echo "config/$name" >> "$DEST/.pcv.new"
    else echo "✗ config/$name بصمتُه لا تطابق"; bad=1; fi
  done < "$DEST/config/SHA256SUMS"
fi
# الوثائق: rsync بالمحتوى في الاتّجاه نفسِه وبلا كتابة — ما يختلف يُسرد، والفراغُ هو التطابق.
# ⚠ **وانقطاعُ القياس ليس اختلافاً** (قِيس ٠٩/١٢ بعد الرفع ٢٩): كان فشلُ rsync يكتب «x ملفّاً تختلف» — دعوى اختلافٍ لم يُقَس.
# فالقياسُ يُعاد كالجلب، وما لم يُقَس يُقال «لم يُقَس» ولا يُكتب في المحقَّق.
tries=0; diffs=""
until listing="$(rsync -rnc --blocking-io --out-format='%n' -e "$RSH" "$HOST:$SRC/docs/" "$DEST/docs/" 2>/dev/null)"; do
  tries=$((tries + 1)); [ "$tries" -ge 4 ] && { diffs=unmeasured; break; }
  echo "  · انقطع قياسُ الوثائق — إعادةٌ بعد ٤٠ ث ($tries/4)"; sleep 40
done
[ -z "$diffs" ] && diffs="$(printf '%s
' "$listing" | grep -v '/$' | grep -c . || true)"
sleep 7
if [ "$diffs" = 0 ]; then echo "✓ docs بصماتُها تطابق ($(find "$DEST/docs" -type f | wc -l) ملفّاً)"; echo "docs" >> "$DEST/.pcv.new"
elif [ "$diffs" = unmeasured ]; then echo "✗ docs: لم تُقَس (انقطع rsync أربعاً) — لا تُعدّ محقَّقة"; bad=1
else echo "✗ docs: $diffs ملفّاً تختلف بالمحتوى عن الخادم"; bad=1; fi
# ما طابق يُكتب على الخادم — وهو وحدَه ما يأذن لاحتفاظ الخادم بالحذف.
sort -u "$DEST/.pcv.new" | $RSH "$HOST" "cat > $SRC/.pcv.tmp && mv $SRC/.pcv.tmp $SRC/pc-verified.list" \
  && echo "✓ pc-verified.list: $(wc -l < "$DEST/.pcv.new") مدخلاً" || { echo "⚠ لم تُكتب pc-verified.list على الخادم"; bad=1; }
sleep 7

df -P "$DEST" | awk 'NR==2{printf "pc_disk_free_pct=%d\n", 100-$5}'
# قراءةُ القرص إلى الخادم — فرقيبُه (`disk-watch.sh`) يبلّغ عن القرصين بقناةٍ واحدة. ولا تُكتب إلا بعد جلبٍ سليم.
if [ "$bad" = 0 ]; then
  df -P -B1 "$DEST" | awk -v t="$(date +%s)" 'NR==2{printf "%d %d %d %d\n", t, 100-$5, $4/1073741824, $2/1073741824}' \
    | $RSH "$HOST" "cat > $SRC/pc-disk.txt" || echo "⚠ لم تُكتب قراءةُ القرص على الخادم"
fi
[ "$bad" = 0 ] && echo "✓ fetch $STAMP" || { echo "✗ fetch $STAMP — في التحقّق سقوط"; exit 1; }
