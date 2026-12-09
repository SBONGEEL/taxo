#!/usr/bin/env bash
# **النسخةُ الأساسُ الليليّة + مزامنةُ الوثائق** (الأمرُ الرابعَ عشر ١ و٢، `design/OWNER-2026-12-09-FOURTEENTH-ORDER.md`) — على الخادم.
#   bash ~/taxo/scripts/pitr/base-backup.sh setup      # مرّةً، ويُعاد بلا ضرر (deploy.sh يستدعيه قبل compose up)
#   bash ~/taxo/scripts/pitr/base-backup.sh nightly    # crontab: أساسٌ + وثائق + الإعدادُ المشفَّر + احتفاظ
#   bash ~/taxo/scripts/pitr/base-backup.sh docs       # الوثائقُ وحدَها (البوّابةُ الثالثة)
#   bash ~/taxo/scripts/pitr/base-backup.sh config     # الإعدادُ الصغيرُ المشفَّر وحدَه (البوّابةُ الثالثة)
#
# **محتوى النسخة — قرارُ المالك الثالث (٢٠٢٦-١٢-٠٩)، ولا شيءَ غيرُه**: (١) القاعدةُ كلُّها نسخاً مستمرّاً، (٢) الوثائقُ والصورُ تزايديّاً،
# (٣) الإعدادُ الصغيرُ مشفَّراً: `.env` و`~/secrets` (وفيه ملفّاتُ النفق) وجلسةُ واتساب. **وما يُعاد بناؤه لا يُنسخ** — الأماكنُ والسجلّاتُ
# وملفّاتُ البناء والصور؛ وطريقُ إعادته في `RESTORE.md`.
#
# الجذر `/home/taxo/pitr` (مثبَّتٌ في حاوية القاعدة على `/pitr`):
#   wal/    ← يكتبه Postgres (`archive-wal.sh`) — مالكُه uid الحاوية (999)
#   base/   ← <STAMP>/{base.tar.gz,pg_wal.tar.gz,backup_manifest,SHA256SUMS,ok} — يكتبه pg_basebackup داخل الحاوية
#   docs/   ← مرآةٌ تزايديّة لـ/app/var/documents: الجديدُ والمتغيّرُ وحدَه، **ولا حذف**
#   config/ ← <STAMP>.tar.gz.gpg + SHA256SUMS — الإعدادُ الصغير مشفَّراً (gpg AES256 بعبارة `~/secrets/offsite-backup.passphrase`،
#             ونسختُها الثانية في `.taxo-secrets` على الحاسوب — **لا تُوضع العبارةُ في ما تفكّه**)
#   pc-verified.list ← يكتبه جالبُ الحاسوب: ما طابقت بصمتُه هناك. **والاحتفاظُ لا يحذف إلا ما فيه.**
#
# **الاحتفاظ** (١٤ يوماً، وWAL بقدر ما يغطّي أقدمَ أساسٍ باقٍ) **لا يعمل إلا وعلامةُ `RETENTION_ON` موجودة** — تُكتب يومَ يمرّ
# اختبارُ الاستعادة من الإنتاج (قرارُ المالك الثالث/٦). **ولا يُحذف أساسٌ ولا إعدادٌ لم تطابق بصمتُه على الحاسوب** (`pc-verified.list`).
# **ولا يمسّ إلا ما تحت جذره** — لا القاعدةَ الحيّة ولا الوثائقَ الحيّة.
set -Eeuo pipefail
ROOT="${TAXO_PITR_ROOT:-/home/taxo/pitr}"
APP="${TAXO_APP_DIR:-$HOME/taxo}"
MODE="${1:-nightly}"
STAMP="${TAXO_PITR_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"
KEEP_DAYS="${TAXO_PITR_KEEP_DAYS:-14}"
PGUSER_="${TAXO_PG_USER:-taxo}"
mkdir -p "$ROOT/docs" "$ROOT/config" "$ROOT/logs"; chmod 700 "$ROOT/config"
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
  config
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

config() {
  # **الإعدادُ الصغيرُ مشفَّراً** (قرارُ المالك الثالث/٣): `.env` (بـ-h: الوصلةُ لا تُنسخ فارغة) · `~/secrets` عدا عبارةِ الفكّ وإذنِ Drive
  # (وفيه `cloudflared/` و`tunnel-id` — ملفّاتُ النفق) · جلسةُ واتساب (`/data` في البوّابة، عدا ذاكرةِ متصفّح wwebjs المؤقّتة: تُعاد وحدَها).
  # **ويُفكّ للتحقّق قبل أن يُسمّى** — ملفٌّ مشفَّرٌ لا يُفكّ ليس نسخة.
  local pass="${TAXO_BACKUP_PASS:-$HOME/secrets/offsite-backup.passphrase}" d="$ROOT/config" w
  [ -s "$pass" ] || die "لا عبارةَ تشفير ($pass) — الإعدادُ لا يُنسخ صريحاً"
  w="$(mktemp -d "$ROOT/.cfg.XXXXXX")"; chmod 700 "$w"
  tar -chf "$w/env.tar" .env || { rm -rf "$w"; die "تعذّر نسخُ .env"; }
  [ "$(tar -xOf "$w/env.tar" | grep -c '=')" -gt 0 ] || { rm -rf "$w"; die ".env في النسخة بلا أسطر إعداد (وصلةٌ بلا -h؟)"; }
  tar -cf "$w/secrets.tar" -C "$HOME" --exclude='secrets/offsite-backup.passphrase' --exclude='secrets/rclone*' secrets \
    || { rm -rf "$w"; die "تعذّر نسخُ الأسرار"; }
  # الجلسةُ تُكتب وهي تُقرأ — فخروجُ tar بغير الصفر لا يُحكم به، ويُحكم بأنّ ملفَّ الاعتماد في الأرشيف.
  "${COMPOSE[@]}" exec -T whatsapp-gateway tar -cf - -C /data \
      --exclude='*/Cache' --exclude='*/Code Cache' --exclude='*/GPUCache' --exclude='*/CacheStorage' \
      --exclude='*/ScriptCache' --exclude='*/Crashpad' --exclude='*/component_crx_cache' . > "$w/whatsapp.tar" 2>/dev/null || true
  tar -tf "$w/whatsapp.tar" > "$w/wa.list" 2>/dev/null || : > "$w/wa.list"
  grep -q 'creds.json$' "$w/wa.list" || echo "  ⚠ جلسةُ واتساب بلا creds.json في النسخة"
  ( cd "$w" && tar -cf - env.tar secrets.tar whatsapp.tar ) | gzip -6 \
    | gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$pass" --symmetric --cipher-algo AES256 \
          --compress-algo none -o "$d/.$STAMP.part" || { rm -rf "$w"; die "تعذّر التشفير"; }
  gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$pass" -d "$d/.$STAMP.part" 2>/dev/null | gzip -dc \
    | tar -tf - > "$w/check.list" 2>/dev/null || true
  for m in env.tar secrets.tar whatsapp.tar; do
    grep -qx "$m" "$w/check.list" || { rm -rf "$w" "$d/.$STAMP.part"; die "المشفَّرُ لا يُفكّ إلى $m"; }
  done
  rm -rf "$w"
  mv "$d/.$STAMP.part" "$d/$STAMP.tar.gz.gpg"; chmod 600 "$d/$STAMP.tar.gz.gpg"
  ( cd "$d" && sha256sum "$STAMP.tar.gz.gpg" >> SHA256SUMS )
  echo "config=$STAMP bytes=$(stat -c %s "$d/$STAMP.tar.gz.gpg")"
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
  [ -f "$ROOT/RETENTION_ON" ] || { echo "retention=off (اختبارُ الاستعادة لم يمرّ بعد)"; return 0; }
  local newest oldest lbl pcv="$ROOT/pc-verified.list"
  touch "$pcv"
  newest="$(ls -1d "$ROOT"/base/*/ok 2>/dev/null | sort | tail -1 | xargs -r dirname | xargs -r basename)"
  # الأساسُ الأقدمُ من KEEP_DAYS يُحذف — **ويبقى أحدثُ أساسٍ سليمٍ مهما كان عمرُه**. وكلُّ محذوفٍ سطرٌ باسمه وحجمه.
  for b in $(find "$ROOT/base" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" -printf '%f\n' | sort); do
    [ "$b" = "$newest" ] && continue
    grep -qx "base/$b" "$pcv" || { echo "kept base/$b (لا بصمةَ مطابقةً على الحاسوب)"; continue; }
    echo "deleted base/$b $(du -sb "$ROOT/base/$b" | cut -f1)"
    in_db "rm -rf -- /pitr/base/$b"
  done
  for e in $(find "$ROOT/config" -mindepth 1 -maxdepth 1 -type f -name '20*Z.tar.gz.gpg' -mtime +"$KEEP_DAYS" -printf '%f\n' | sort); do
    grep -qx "config/$e" "$pcv" || { echo "kept config/$e (لا بصمةَ مطابقةً على الحاسوب)"; continue; }
    echo "deleted config/$e $(stat -c %s "$ROOT/config/$e")"; rm -f -- "$ROOT/config/$e"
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
  config)  config ;;
  status)  wal_status ;;
  gate)    gate ;;
  verify)  switch_and_wait ;;
  base)    base ;;
  nightly) base; docs_sync; config; retention; echo "wal: $(wal_status)" ;;
  *) die "الوضع: setup | nightly | gate | verify | base | docs | config | status" ;;
esac
df -P "$ROOT" | awk 'NR==2{printf "disk_free_pct=%d\n", 100-$5}'
echo "✓ $MODE $STAMP"
