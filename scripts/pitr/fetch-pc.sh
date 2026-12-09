#!/usr/bin/env bash
# **نسخةُ الحاسوب في الخلفيّة** (الأمرُ الرابعَ عشر ٤) — من WSL، ليلاً (مُجدوِلُ ويندوز) وبعد كلِّ رفع (deploy.sh يطلقها منفصلةً).
#   bash scripts/pitr/fetch-pc.sh
# rsync تزايديٌّ من `/home/taxo/pitr` إلى `D:\taxo-backups\pitr` — **لا يوقف رفعاً أبداً**: لا ينتظره أحد، وفشلُه سطرٌ في سجلّه
# وبريدٌ عند الرقيب، والنسخةُ على الخادم باقية.
# **والتحقّقُ بالبصمة**: كلُّ أساسٍ وكلُّ extras بـSHA256SUMS، وكلُّ مقطعِ WAL جديدٍ بـgzip -t. وما تحقّق عليه علامة `pc-verified`.
# **جالبٌ واحدٌ لا اثنان** (flock): جالبان على ختمٍ واحدٍ أفسدا نسخة ٢٣ (٢٠٢٦-١٢-٠٩).
# **ولا --delete** — ما يُحذف من الخادم لا يُحذف من هنا إلا باحتفاظ الحاسوب نفسِه، وهو مطفأٌ حتى علامة RETENTION_ON (الأمرُ ٦).
set -Euo pipefail
HOST="${TAXO_DEPLOY_HOST:-taxo@169.58.207.123}"
SRC="${TAXO_PITR_ROOT:-/home/taxo/pitr}"
DEST="${TAXO_PITR_PC:-/mnt/d/taxo-backups/pitr}"
KEY="${TAXO_SSH_KEY:-/mnt/c/Users/loly3/.ssh/taxo-contabo}"
SSH_EXE="${TAXO_SSH_EXE:-/mnt/c/Windows/System32/OpenSSH/ssh.exe}"
KEEP_DAYS="${TAXO_PITR_KEEP_DAYS:-14}"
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
pull() {  # pull <جزء>
  local tries=0
  until rsync -rt --partial --blocking-io --info=stats1 -e "$RSH" "$HOST:$SRC/$1/" "$DEST/$1/"; do
    tries=$((tries + 1)); [ "$tries" -ge 4 ] && return 1
    echo "  · انقطع جلبُ $1 — إعادةٌ بعد ٤٠ ث ($tries/4)"; sleep 40
  done
  sleep 7
}

pull wal    || fail "تعذّر جلبُ WAL"
pull base   || fail "تعذّر جلبُ الأساس"
pull extras || fail "تعذّر جلبُ extras"
pull docs   || fail "تعذّر جلبُ الوثائق"
pull outside || echo "  · لا مرآةَ لما خارج الشجرة بعد (outside/)"

bad=0
# WAL: كلُّ مقطعٍ لم يُفحص قبلُ يُفتح (gzip -t)، وقائمةُ المفحوص في ملفّ.
touch "$DEST/wal/.verified"
comm -23 <(cd "$DEST/wal" && ls -1 | grep -E '^[0-9A-F]{24}(\.[0-9A-F]{8}\.backup|\.history)?\.gz$|^[0-9A-F]{24}\.gz$' | sort -u) \
         <(sort -u "$DEST/wal/.verified") | while read -r f; do
  if gzip -t "$DEST/wal/$f" 2>/dev/null; then echo "$f" >> "$DEST/wal/.verified"; else echo "✗ مقطعٌ لا يُفتح: $f"; fi
done
grep -q '✗ مقطعٌ' "$LOG" && bad=1
# الأساسُ وextras: البصمةُ كما حُسبت على الخادم.
for d in "$DEST"/base/*/ "$DEST"/extras/*/; do
  [ -f "$d/SHA256SUMS" ] || continue
  [ -f "$d/pc-verified" ] && continue
  if ( cd "$d" && sha256sum -c --quiet SHA256SUMS ); then date -u +%FT%TZ > "$d/pc-verified"; echo "✓ $(basename "$d") بصمتُه تطابق"
  else echo "✗ $(basename "$d") بصمتُه لا تطابق"; bad=1; fi
done

# احتفاظُ الحاسوب — كالخادم، ومطفأٌ حتى العلامة (الأمرُ ٦).
if [ -f "$DEST/RETENTION_ON" ]; then
  newest="$(ls -1d "$DEST"/base/*/pc-verified 2>/dev/null | sort | tail -1 | xargs -r dirname | xargs -r basename)"
  find "$DEST/base" "$DEST/extras" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" | sort | while read -r b; do
    [ "$(basename "$b")" = "$newest" ] && continue
    echo "deleted ${b#"$DEST"/} $(du -sb "$b" | cut -f1)"; rm -rf -- "$b"
  done
  oldest="$(ls -1d "$DEST"/base/*/pc-verified 2>/dev/null | sort | head -1 | xargs -r dirname)"
  if [ -n "$oldest" ]; then
    start="$(tar -xzOf "$oldest/base.tar.gz" backup_label 2>/dev/null | awk '/^START WAL LOCATION/{gsub(/[()]/,"",$NF); print $NF}')"
    if [[ "$start" =~ ^[0-9A-F]{24}$ ]]; then
      # مقطعُ WAL أقدمُ من بداية أقدم أساسٍ باقٍ (الخطُّ الزمنيُّ نفسُه، فالترتيبُ النصّيُّ ترتيبٌ زمنيّ).
      ( cd "$DEST/wal" && ls -1 | grep -E '^[0-9A-F]{24}\.gz$' | while read -r f; do
          [ "${f:0:8}" = "${start:0:8}" ] && [[ "${f:0:24}" < "$start" ]] && { echo "deleted wal/$f $(stat -c %s "$f")"; rm -f -- "$f"; }
        done )
    fi
  fi
fi

df -P "$DEST" | awk 'NR==2{printf "pc_disk_free_pct=%d\n", 100-$5}'
# قراءةُ القرص إلى الخادم — فرقيبُه (`disk-watch.sh`) يبلّغ عن القرصين بقناةٍ واحدة. ولا تُكتب إلا بعد جلبٍ سليم.
if [ "$bad" = 0 ]; then
  df -P -B1 "$DEST" | awk -v t="$(date +%s)" 'NR==2{printf "%d %d %d %d\n", t, 100-$5, $4/1073741824, $2/1073741824}' \
    | $RSH "$HOST" "cat > $SRC/pc-disk.txt" || echo "⚠ لم تُكتب قراءةُ القرص على الخادم"
fi
[ "$bad" = 0 ] && echo "✓ fetch $STAMP" || { echo "✗ fetch $STAMP — في التحقّق سقوط"; exit 1; }
