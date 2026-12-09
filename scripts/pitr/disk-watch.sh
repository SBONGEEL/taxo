#!/usr/bin/env bash
# **رقيبُ القرص** (الأمرُ الرابعَ عشر ٧) — على الخادم، من crontab كلَّ ساعة.
#   bash ~/taxo/scripts/pitr/disk-watch.sh
# يقرأ المساحةَ الحرّةَ لقرص الخادم، **ولقرص الحاسوب كما يكتبها `fetch-pc.sh`** في `~/pitr/pc-disk.txt` بعد كلِّ جلب.
# تحت **١٥٪** ⇐ بريدٌ للمالك بقناة النسخة الخارجيّة نفسِها (مزوّدُ البريد في الخلفيّة، والعنوانُ في `~/secrets/offsite.env`
# لا في المستودع) — **مرّةً في اليوم لكلِّ قرص** لا كلَّ ساعة. ونصُّ البريد نسبٌ وأحجامٌ وحدَها: لا سرَّ ولا بيانَ أحد.
# وتقادمُ قراءة الحاسوب (أقدمُ من ٣٦ ساعة) تنبيهٌ أيضاً: جالبٌ متوقّفٌ يعني نسخةً لا تصل.
set -uo pipefail
THRESH="${TAXO_DISK_MIN_FREE_PCT:-15}"
ROOT="${TAXO_PITR_ROOT:-/home/taxo/pitr}"
APP="${TAXO_APP_DIR:-$HOME/taxo}"
SEC="$HOME/secrets"
STATE="$ROOT/logs/disk-alerts"; mkdir -p "$STATE"
TODAY="$(date -u +%F)"
COMPOSE=(docker compose --env-file .env -f docker-compose.yml -f docker-compose.prod-tunnel.yml)

mail() { # mail <الموضوع> <النصّ>
  local to; to="$(grep -m1 '^ALERT_TO=' "$SEC/offsite.env" 2>/dev/null | cut -d= -f2- || true)"
  [ -n "$to" ] || { echo "⚠ لا عنوانَ تنبيه"; return 1; }
  ( cd "$APP" && "${COMPOSE[@]}" exec -T -e TO="$to" -e SUBJ="$1" -e BODY="$2" backend python -c '
import asyncio, os
from app.core.db import SessionLocal
from app.models.enums import ProviderKey
from app.services.email import build_provider
from app.services.providers import credentials as cs
async def main():
    async with SessionLocal() as s:
        v = await cs.get_values(s, ProviderKey.EMAIL)
    await build_provider(v).send(os.environ["TO"], subject=os.environ["SUBJ"], body=os.environ["BODY"])
asyncio.run(main())' ) >/dev/null 2>&1
}
once() { # once <مفتاح> <الموضوع> <النصّ> — مرّةً في اليوم
  local mark="$STATE/$1-$TODAY"
  [ -f "$mark" ] && return 0
  mail "$2" "$3" && touch "$mark" && echo "أُرسل: $1"
}

# الخادم
read -r size used avail pct <<<"$(df -P -B1 / | awk 'NR==2{print $2,$3,$4,$5}')"
free=$(( 100 - ${pct%\%} ))
echo "server_free_pct=$free avail_gb=$(( avail / 1073741824 ))"
[ "$free" -lt "$THRESH" ] && once server "⚠ TAXO: قرصُ الخادم تحت ${THRESH}٪" \
  "المساحةُ الحرّةُ على الخادم ${free}٪ ($(( avail / 1073741824 )) GB من $(( size / 1073741824 )) GB).
أكبرُ ما في جذر النسخ: $(du -sh "$ROOT"/* 2>/dev/null | sort -rh | head -4 | tr '\n' ' ')"

# الحاسوب — كما كتبه الجالب: «<epoch> <free_pct> <avail_gb> <size_gb>»
if [ -s "$ROOT/pc-disk.txt" ]; then
  read -r at pfree pavail psize < "$ROOT/pc-disk.txt"
  age_h=$(( ( $(date +%s) - at ) / 3600 ))
  echo "pc_free_pct=$pfree age_h=$age_h"
  [ "$pfree" -lt "$THRESH" ] && once pc "⚠ TAXO: قرصُ الحاسوب (D:) تحت ${THRESH}٪" \
    "المساحةُ الحرّةُ على قرص النسخ في الحاسوب ${pfree}٪ (${pavail} GB من ${psize} GB)، مقيسةٌ قبل ${age_h} ساعة."
  [ "$age_h" -gt 36 ] && once pc-stale "⚠ TAXO: نسخةُ الحاسوب لم تُجلب منذ ${age_h} ساعة" \
    "آخرُ جلبٍ ناجحٍ للنسخ المستمرّة إلى الحاسوب قبل ${age_h} ساعة. النسخةُ على الخادم باقية."
fi
exit 0
