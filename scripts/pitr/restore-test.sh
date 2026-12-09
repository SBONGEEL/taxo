#!/usr/bin/env bash
# **اختبارُ الاستعادة** (الأمرُ الرابعَ عشر ٥) — على الحاسوب، إلى قاعدةٍ محلّيّةٍ **منفصلة** (حاويةٌ ومجلّدٌ مؤقّتان بلا منفذٍ منشور).
#   bash scripts/pitr/restore-test.sh <BASE_STAMP> <وقتُ الهدف UTC مثل "2026-12-10 13:05:00+00"> [ملفُّ أعداد الإنتاج عند الهدف]
# يفكّ الأساسَ، ويعيد WAL من `D:\taxo-backups\pitr\wal` حتى الوقت، ثم يرقّي ويعدّ (الأعمدةُ نفسُها في عدّ الإنتاج).
# ويقارن بالأعداد إن أُعطيت. **ولا يمسّ الإنتاج** (لا اتصال)، **ولا ينشر منفذاً**، ويُزيل حاويتَه ومجلّدَه في الآخر
# (نسخةٌ من بيانات الناس لا تبقى ملقاةً على القرص). ولا يطبع إلا الأعداد.
set -Eeuo pipefail
BASE="${1:?BASE_STAMP}"; TARGET="${2:?وقتُ الهدف}"; EXPECT="${3:-}"
SRC="${TAXO_PITR_PC:-/mnt/d/taxo-backups/pitr}"
IMG="${TAXO_PG_IMAGE:-postgis/postgis:16-3.4}"
NAME="taxo-restore-test"
WORK="$(mktemp -d "$HOME/taxo-restore.XXXXXX")"
B="$SRC/base/$BASE"
[ -f "$B/pc-verified" ] || { echo "✗ الأساس $BASE لم يتحقّق على الحاسوب (لا pc-verified)"; exit 1; }
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; docker run --rm -v "$WORK:/w" --entrypoint sh "$IMG" -c 'rm -rf /w/*' >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
mkdir -p "$WORK/data"
t0=$(date +%s)
docker run --rm -v "$WORK:/w" -v "$B:/b:ro" -v "$SRC/wal:/wal:ro" --entrypoint sh "$IMG" -c "
  set -e
  tar -xzf /b/base.tar.gz -C /w/data
  mkdir -p /w/data/pg_wal && tar -xzf /b/pg_wal.tar.gz -C /w/data/pg_wal
  touch /w/data/recovery.signal
  cat >> /w/data/postgresql.auto.conf <<CONF
restore_command = 'gzip -dc /wal/%f.gz > %p'
recovery_target_time = '$TARGET'
recovery_target_action = 'promote'
archive_mode = 'off'
CONF
  chown -R postgres:postgres /w/data && chmod 700 /w/data"
docker run -d --name "$NAME" -v "$WORK/data:/var/lib/postgresql/data" -v "$SRC/wal:/wal:ro" "$IMG" \
  postgres -c archive_mode=off >/dev/null
for _ in $(seq 1 180); do
  r="$(docker exec "$NAME" psql -U taxo -d taxo -At -c 'select pg_is_in_recovery()' 2>/dev/null || true)"
  [ "$r" = f ] && break; sleep 2
done
[ "$r" = f ] || { echo "✗ لم تكتمل الاستعادة في ستّ دقائق"; docker logs --tail 30 "$NAME" 2>&1 | grep -viE 'password|secret' ; exit 1; }
got="$(docker exec "$NAME" psql -U taxo -d taxo -At -F' ' -c "select (select count(*) from users),(select count(*) from drivers),(select count(*) from driver_documents),(select count(*) from wallet_transactions),(select count(*) from founders),(select count(*) from auth_sessions)")"
rev="$(docker exec "$NAME" psql -U taxo -d taxo -At -c 'select version_num from alembic_version')"
stop="$(docker logs "$NAME" 2>&1 | grep -oE 'recovery stopping (before|after) [^,]*|last completed transaction was at log time [0-9: .+-]*' | tail -2 | tr '\n' ';')"
echo "restore_seconds=$(( $(date +%s) - t0 )) base=$BASE target='$TARGET'"
echo "migration=$rev"
echo "stopped: $stop"
echo "counts(users drivers documents wallet founders sessions)=$got"
# **وبصمةُ المحتوى لا العددُ وحدَه**: md5 لكلِّ جدولٍ من صفوفه كاملةً مرتّبة — تطابقُها تطابقُ المحتوى، ولا يُطبع منها صفّ.
HASHQ="select $(for t in users drivers driver_documents wallet_transactions founders auth_sessions; do
  printf "(select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from %s t)," "$t"; done | sed 's/,$//')"
hashes="$(docker exec "$NAME" psql -U taxo -d taxo -At -F' ' -c "$HASHQ")"
echo "hashes=$(echo "$hashes" | awk '{for(i=1;i<=NF;i++) printf "%s ", substr($i,1,8)}')"
if [ -n "$EXPECT" ]; then
  # ملفُّ الإنتاج: إمّا سطرُ أعدادٍ وحدَها، وإمّا «<تاريخ> <وقت> <ستّة أعداد> <ستُّ بصمات>» كما يطبعه استعلامُ الهدف.
  want="$(grep -vE '^#' "$EXPECT" | tail -1)"
  if [ "$(echo "$want" | wc -w)" -ge 14 ]; then
    wc_="$(echo "$want" | cut -d' ' -f3-8)"; wh="$(echo "$want" | cut -d' ' -f9-14)"
    [ "$got" = "$wc_" ] && echo "✓ الأعدادُ تطابق: $wc_" || { echo "✗ الأعدادُ تخالف: الإنتاج «$wc_» والمستعاد «$got»"; exit 1; }
    [ "$hashes" = "$wh" ] && echo "✓ بصماتُ المحتوى الستُّ تطابق" || { echo "✗ بصمةُ محتوى تخالف"; exit 1; }
  else
    [ "$got" = "$want" ] && echo "✓ الأعدادُ تطابق الإنتاجَ عند الهدف: $want" || { echo "✗ الأعدادُ تخالف: الإنتاج «$want» والمستعاد «$got»"; exit 1; }
  fi
fi
