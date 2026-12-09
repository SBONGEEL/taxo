#!/usr/bin/env bash
# **النسخةُ الأساسُ الليليّة + مزامنةُ الوثائق** (الأمرُ الرابعَ عشر ١ و٢، `design/OWNER-2026-12-09-FOURTEENTH-ORDER.md`) — على الخادم.
#   bash ~/taxo/scripts/pitr/base-backup.sh setup      # مرّةً، ويُعاد بلا ضرر (deploy.sh يستدعيه قبل compose up)
#   bash ~/taxo/scripts/pitr/base-backup.sh nightly    # crontab: أساسٌ + وثائق + ما خارج الشجرة + احتفاظ
#   bash ~/taxo/scripts/pitr/base-backup.sh docs       # الوثائقُ وحدَها (البوّابةُ الثالثة)
#   bash ~/taxo/scripts/pitr/base-backup.sh extras     # .env وما خارج الشجرة وجلسةُ واتساب وحدَها (البوّابةُ الثالثة)
#
# الجذر `/home/taxo/pitr` (مثبَّتٌ في حاوية القاعدة على `/pitr`):
#   wal/    ← يكتبه Postgres (`archive-wal.sh`) — مالكُه uid الحاوية (999)
#   base/   ← <STAMP>/{base.tar.gz,pg_wal.tar.gz,backup_manifest,SHA256SUMS,ok} — يكتبه pg_basebackup داخل الحاوية
#   docs/   ← مرآةٌ تزايديّة لـ/app/var/documents: الجديدُ والمتغيّرُ وحدَه، **ولا حذف**
#   extras/ ← <STAMP>/ .env وجلسةُ واتساب وما خارج الشجرة الصغير — لقطةٌ كلَّ تشغيل
#   outside/← مرآةٌ تزايديّة لما خارج الشجرة الكبير (فوق 50 MB: /home/taxo/places)
#
# **الاحتفاظ** (١٤ يوماً، وWAL بقدر ما يغطّي أقدمَ أساسٍ باقٍ) **لا يعمل إلا وعلامةُ `RETENTION_ON` موجودة** —
# تُكتب يومَ يمرّ اختبارُ الاستعادة وأسبوعٌ بلا مشكلة (الأمرُ ٦)، لا قبله.
# **ولا يمسّ إلا ما تحت جذره** — لا القاعدةَ الحيّة ولا الوثائقَ الحيّة.
set -Eeuo pipefail
ROOT="${TAXO_PITR_ROOT:-/home/taxo/pitr}"
APP="${TAXO_APP_DIR:-$HOME/taxo}"
MODE="${1:-nightly}"
STAMP="${TAXO_PITR_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"
KEEP_DAYS="${TAXO_PITR_KEEP_DAYS:-14}"
PGUSER_="${TAXO_PG_USER:-taxo}"
mkdir -p "$ROOT/docs" "$ROOT/extras" "$ROOT/logs"
exec < /dev/null   # لا يقرأ من stdin أحد: compose run/exec كانا يأكلان ما بعده حين يُمرَّر السكربتُ بـ«bash -s» (قِيس ٠٩/١٢)
exec > >(tee -a "$ROOT/logs/$MODE-$STAMP.log") 2>&1
cd "$APP"
# **الملفّاتُ صراحةً** كما في كلِّ أمر compose (CLAUDE.md البوّابة ٤).
COMPOSE=(docker compose --env-file .env -f docker-compose.yml -f docker-compose.prod-tunnel.yml)
[ -n "${TAXO_COMPOSE_FILES:-}" ] && read -r -a COMPOSE <<< "docker compose --env-file .env $TAXO_COMPOSE_FILES"
die() { echo "✗ $*"; exit 1; }
DB_C="${TAXO_DB_CONTAINER:-taxo-db}"
in_db() { docker exec "$DB_C" sh -c "$1"; }

setup() {
  # المجلّدان اللذان يكتبهما Postgres لـuid الحاوية، بصورة القاعدة نفسِها (لا صورةَ جديدة). ويُعاد بلا ضرر.
  local img; img="$(awk '/^  db:/{f=1} f&&/image:/{print $2; exit}' docker-compose.yml)"
  docker run --rm -v "$ROOT:/p" --entrypoint sh "$img" -c \
    'mkdir -p /p/wal /p/base && chown postgres:postgres /p/wal /p/base && chmod 755 /p/wal /p/base' || die "تعذّر تهيئةُ $ROOT"
  # المواعيدُ في crontab — **تُكتب ولا تُتذكَّر**، وتُعاد كاملةً في كلِّ رفعٍ فلا يضيع سطرٌ ولا يتكرّر. وما ليس لنا فيه يبقى كما هو.
  # الأساسُ ٠١:٢٠ UTC (٠٤:٢٠ عمّان — أهدأُ ساعات الطلب)، ورقيبُ القرص كلَّ ساعة.
  { crontab -l 2>/dev/null | grep -v 'scripts/pitr/' || true
    echo "20 1 * * * bash $APP/scripts/pitr/base-backup.sh nightly >/dev/null 2>&1"
    echo "17 * * * * bash $APP/scripts/pitr/disk-watch.sh >/dev/null 2>&1"; } | crontab - || die "تعذّر كتابةُ المواعيد"
  echo "setup_ok root=$ROOT cron=$(crontab -l | grep -c 'scripts/pitr/')"
}

switch_and_wait() {
  # يقطع مقطعَ WAL الجاري ويتحقّق أنه **أُرشف فعلاً** خلال دقيقة، وأنّ الإخفاقات لم تزد — «WAL حاضر» مقيساً لا مفترضاً.
  local seg failed0 failed1 last
  failed0="$(in_db "psql -U $PGUSER_ -d postgres -Atc 'select failed_count from pg_stat_archiver'")"
  seg="$(in_db "psql -U $PGUSER_ -d postgres -Atc 'select pg_walfile_name(pg_switch_wal())'")"
  for _ in $(seq 1 30); do
    last="$(in_db "psql -U $PGUSER_ -d postgres -Atc 'select coalesce(last_archived_wal,chr(48)) from pg_stat_archiver'")"
    [[ "$last" > "$seg" || "$last" == "$seg" ]] && [ -s "$ROOT/wal/$seg.gz" ] && break
    sleep 2
  done
  failed1="$(in_db "psql -U $PGUSER_ -d postgres -Atc 'select failed_count from pg_stat_archiver'")"
  [ -s "$ROOT/wal/$seg.gz" ] || die "WAL غيرُ حاضر: المقطع $seg لم يصل الأرشيفَ في دقيقة (آخرُ المؤرشف $last)"
  [ "$failed1" = "$failed0" ] || die "الأرشفةُ تُخفق: failed_count من $failed0 إلى $failed1"
  echo "wal_current=$seg failed_count=$failed1"
}

gate() {
  # **البوّابةُ الثالثة الجديدة** (الأمرُ ١٤/٣): نقطةُ استعادةٍ باسم الرفع ⇐ WAL حاضرٌ حتى بعدها ⇐ الوثائقُ تزايديّاً ⇐ الصغار.
  [ "$(in_db "psql -U $PGUSER_ -d postgres -Atc 'show archive_mode'")" = on ] || die "archive_mode ليس on"
  local rp="deploy-$STAMP"
  in_db "psql -U $PGUSER_ -d postgres -Atc \"select pg_create_restore_point('$rp')\"" >/dev/null || die "تعذّرت نقطةُ الاستعادة"
  echo "restore_point=$rp at=$(date -u +%FT%TZ)"
  switch_and_wait
  ls -1d "$ROOT"/base/*/ok >/dev/null 2>&1 || die "لا نسخةَ أساسٍ سليمةَ تحت $ROOT/base — نقطةُ الاستعادة بلا ما تُستعاد إليه"
  echo "newest_base=$(ls -1d "$ROOT"/base/*/ok | sort | tail -1 | xargs dirname | xargs basename)"
  docs_sync
  extras
}

docs_sync() {
  local before after
  before="$(find "$ROOT/docs" -type f | wc -l)"
  # cp -au: ما ليس في المرآة أو أحدثُ منها. وتُعاد الملكيّةُ لمستخدم الخادم فيقرؤها الجالب.
  "${COMPOSE[@]}" run --rm --no-deps -T -u 0 -v "$ROOT/docs:/mirror" --entrypoint sh backend \
    -c "cp -au /app/var/documents/. /mirror/ && chown -R $(id -u):$(id -g) /mirror" >/dev/null || die "تعذّرت مزامنةُ الوثائق"
  after="$(find "$ROOT/docs" -type f | wc -l)"
  echo "docs_files=$after docs_new=$((after - before))"
}

extras() {
  local d="$ROOT/extras/$STAMP"; mkdir -p "$d"; chmod 700 "$d"
  tar -czhf "$d/env.tar.gz" .env || die "تعذّر نسخُ .env"
  [ "$(tar -xzOf "$d/env.tar.gz" | grep -c '=')" -gt 0 ] || die ".env في النسخة بلا أسطر إعداد (وصلةٌ بلا -h؟)"
  # ما خارج الشجرة: مساراتُ المضيف المثبَّتةُ خارج المشروع (كما يحسبها backup-on-server.sh)، عدا جذرِ النسخ نفسِه.
  # **المسارُ نفسُه في `backup-on-server.sh`** حرفاً بحرف: مصادرُ compose + الوصلاتُ الرمزيّة، عدا الشجرة وجذرَي النسخ.
  local out here; here="$(pwd)"
  out="$({ "${COMPOSE[@]}" config 2>/dev/null | sed -n 's/^ *source: \(\/.*\)/\1/p'
           find . -maxdepth 2 -type l -exec readlink -f {} \; 2>/dev/null; } \
        | grep '^/' | grep -v "^$here" | grep -v "^${TAXO_SERVER_BACKUPS:-/home/taxo/backups}" | grep -v "^$ROOT" \
        | while read -r q; do if [ -d "$q" ]; then echo "$q"; else dirname "$q"; fi; done | sort -u | tr '\n' ' ')"
  # **الكبيرُ مرآةٌ تزايديّة والصغيرُ لقطةٌ مؤرَّخة** (قِيس على الإنتاج ٢٠٢٦-١٢-٠٩): `/home/taxo/places` ‏576 MB يتغيّر نادراً — ضغطُه
  # كاملاً في كلِّ تشغيلٍ كان 262 MB لكلِّ رفعٍ وليلة. فما فوق 50 MB يُنسخ بـrsync إلى `outside/` (ما تغيّر وحدَه، ولا حذف)،
  # وما دونه (الأسرار: 184 KB) لقطةٌ في كلِّ تشغيل — تاريخُه هو ما يُحتاج يومَ يُكسر سرّ.
  local small=() big=() q
  for q in $out; do
    if [ "$(du -smL "$q" 2>/dev/null | cut -f1)" -gt "${TAXO_PITR_MIRROR_MB:-50}" ]; then big+=("$q"); else small+=("$q"); fi
  done
  if [ "${#big[@]}" -gt 0 ]; then
    mkdir -p "$ROOT/outside"
    rsync -aL --relative "${big[@]}" "$ROOT/outside/" || die "تعذّرت مرآةُ ما خارج الشجرة: ${big[*]}"
    echo "outside_mirrored=${big[*]}"
  fi
  if [ "${#small[@]}" -gt 0 ]; then tar -czhf "$d/outside.tar.gz" "${small[@]}" 2>/dev/null || die "تعذّر نسخُ ما خارج الشجرة"
  else : > "$d/outside.absent"; fi
  "${COMPOSE[@]}" exec -T whatsapp-gateway tar -czf - -C /data . > "$d/wa_auth.tar.gz" 2>/dev/null || rm -f "$d/wa_auth.tar.gz"
  for f in "$d"/*.tar.gz; do gzip -t "$f" || die "أرشيفٌ لا يُفتح: $(basename "$f")"; done
  ( cd "$d" && sha256sum ./*.tar.gz > SHA256SUMS )
  echo "extras=$STAMP files=$(ls "$d" | wc -l)"
}

base() {
  in_db "pg_basebackup -U $PGUSER_ -D /pitr/base/$STAMP -Ft -z -X stream -c fast -l nightly-$STAMP" || die "تعذّرت النسخةُ الأساس"
  # ⚠ **لا أنبوبَ يخرج مبكّراً داخل حاوية القاعدة** (قِيس في البروفة ٢٠٢٦-١٢-٠٩): Postgres هو PID 1 فيها، و`tar -z | grep -q`
  # يقتل tar بـSIGPIPE فيتيتّم gzip الذي ولّده ويُتبنّاه PID 1 — **فيحصده Postgres «عمليّةَ خادمٍ ماتت بإشارة 13» ويعيد كلَّ الاتصالات**.
  # فداخلَ الحاوية: ما يقرأ إلى آخره وحده (gzip -t، sha256sum)، والفحصُ الذي يخرج مبكّراً على المضيف بعد chmod.
  in_db "cd /pitr/base/$STAMP && for f in *.tar.gz; do gzip -t \$f || exit 1; done \
         && sha256sum base.tar.gz pg_wal.tar.gz backup_manifest > SHA256SUMS && chmod -R a+rX ." \
    || die "الأساسُ لا يُفتح — لا علامةَ ok"
  tar -tzf "$ROOT/base/$STAMP/base.tar.gz" > "$ROOT/logs/.base-$STAMP.list" || die "الأساسُ لا يُسرد"
  grep -qx 'PG_VERSION' "$ROOT/logs/.base-$STAMP.list" || die "الأساسُ بلا PG_VERSION — لا علامةَ ok"
  rm -f "$ROOT/logs/.base-$STAMP.list"
  in_db "touch /pitr/base/$STAMP/ok && chmod a+r /pitr/base/$STAMP/ok" || die "تعذّرت علامةُ ok"
  echo "base=$STAMP bytes=$(du -sb "$ROOT/base/$STAMP" | cut -f1)"
}

wal_status() {
  # آخرُ مقطعٍ أُرشف ومتى، وعددُ الإخفاقات — **قراءةٌ محضة** من pg_stat_archiver.
  in_db "psql -U $PGUSER_ -d postgres -At -F' ' -c \"select coalesce(last_archived_wal,'-'), coalesce(extract(epoch from now()-last_archived_time)::int,-1), failed_count, coalesce(last_failed_wal,'-') from pg_stat_archiver\""
}

retention() {
  [ -f "$ROOT/RETENTION_ON" ] || { echo "retention=off (الأمرُ ٦ لم يحن)"; return 0; }
  local newest oldest lbl
  newest="$(ls -1d "$ROOT"/base/*/ok 2>/dev/null | sort | tail -1 | xargs -r dirname | xargs -r basename)"
  # الأساسُ الأقدمُ من KEEP_DAYS يُحذف — **ويبقى أحدثُ أساسٍ سليمٍ مهما كان عمرُه**. وكلُّ محذوفٍ سطرٌ باسمه وحجمه.
  for b in $(find "$ROOT/base" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" -printf '%f\n' | sort); do
    [ "$b" = "$newest" ] && continue
    echo "deleted base/$b $(du -sb "$ROOT/base/$b" | cut -f1)"
    in_db "rm -rf -- /pitr/base/$b"
  done
  for e in $(find "$ROOT/extras" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" -printf '%f\n'); do
    echo "deleted extras/$e $(du -sb "$ROOT/extras/$e" | cut -f1)"; rm -rf -- "$ROOT/extras/$e"
  done
  oldest="$(ls -1d "$ROOT"/base/*/ok 2>/dev/null | sort | head -1 | xargs -r dirname)"
  [ -n "$oldest" ] || return 0
  lbl="$(tar -xzOf "$oldest/base.tar.gz" backup_label 2>/dev/null | awk '/^START WAL LOCATION/{gsub(/[()]/,"",$NF); print $NF}')"
  [[ "$lbl" =~ ^[0-9A-F]{24}$ ]] || { echo "  · لم يُقرأ مقطعُ بداية أقدم أساس — لا تقليمَ لـWAL"; return 0; }
  in_db "pg_archivecleanup -x .gz /pitr/wal $lbl" && echo "wal_trimmed_before=$lbl"
}

case "$MODE" in
  setup)   setup ;;
  docs)    docs_sync ;;
  extras)  extras ;;
  status)  wal_status ;;
  gate)    gate ;;
  verify)  switch_and_wait ;;
  base)    base ;;
  nightly) base; docs_sync; extras; retention; echo "wal: $(wal_status)" ;;
  *) die "الوضع: setup | nightly | gate | verify | base | docs | extras | status" ;;
esac
df -P "$ROOT" | awk 'NR==2{printf "disk_free_pct=%d\n", 100-$5}'
echo "✓ $MODE $STAMP"
