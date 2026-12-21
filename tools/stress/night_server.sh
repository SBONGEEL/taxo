#!/usr/bin/env bash
# tools/stress/night_server.sh — **اختبارُ الحِمل من الخادم نفسِه، ليلاً** (أمرُ المالك ٢٠٢٦-١٢-١٣ بعد سؤاله عن دقّة الاختبار الأوّل).
#
# **لماذا من الخادم**: الاختبارُ الأوّل خرج من حاسوب البيت عبر Wi-Fi (انقطع بعد آخر درجةٍ بستّ دقائق)، والمالكُ أراد ألّا يعتمد على
# حاسوبه ولا إنترنت بيته — **واختار هذه الطريقةَ المجّانيّة** بدل خادمٍ مؤقّتٍ مدفوع. فالمولّدُ هنا حاويةٌ محدودةٌ بنصف معالج (معالجٌ
# فوق ٥٠٠ مستخدم، يُذكر في التقرير)، **وطلباتُه تخرج إلى `https://api.tajora.ly` وتعود عبر Cloudflare والنفق** — طريقُ المستخدمين
# نفسُه بلا إنترنت البيت. **ويأكل من معالج الخادم** فالنتيجةُ أشدُّ قليلاً من الواقع (في جانب الأمان)، واستهلاكُه يُسجَّل كلَّ ٣٠ ثانية.
#
# **يُشغَّل منفصلاً على الخادم** (`nohup setsid`) فلا يحتاج اتصالاً من أحد بعد إطلاقه، ويقف وحدَه:
#   · نشاطٌ حقيقيٌّ قبل كلِّ درجة (ينتظر حتى ١٥ دقيقة ثمّ يُنهي) وكلَّ دقيقةٍ أثناءها (`monitor_remote.sh` ⇐ STOP)؛
#   · معالجٌ ≥٩٠٪ ثلاثَ قراءات، ذاكرةٌ حرّةٌ <١٠٪، قرصٌ >٩٥٪، اتصالاتُ القاعدة ≥٩٠٪، القاعدةُ ترفض (`monitor_remote.sh`)؛
#   · أخطاءٌ >٢٪ أو أبطأُ ٥٪ >٢ ث في دقيقة (`loadgen.py`) — **وأيُّ وقفٍ يُنهي الليلةَ كلَّها** ولا تُجرَّب درجةٌ أكبر.
# **وفي النهاية دائماً** (`trap`): المحاكاةُ تُطفأ، وكباتنُ التجربة يُخرَجون من «متّصل»، والبصمةُ بعد. **طاقمُ الحمل يبقى موقوفاً**
# (أمرُ المالك) فلا لوحةَ في هذا الاختبار — حِملُها قِيس نهاراً وكان خفيفاً. **ولا حذفَ لشيء.** والجلساتُ في `/home/taxo/secrets` (600).
#
#   bash night_server.sh            # الدرجاتُ الافتراضيّة؛ STAGES="s050 15:35:6 …" MIN=4 RUN=n1 لتغييرها
set -uo pipefail
D=/home/taxo/stress-night
RUN="${RUN:-n1}"
OUT="$D/$RUN"
MIN="${MIN:-4}"
STAGES="${STAGES:-s050 15:35:6 s100 30:70:12 s175 52:123:22 s250 75:175:31 s350 105:245:44 s500 150:350:62 s750 225:525:94 s1000 300:700:125}"
IMG="$(docker inspect taxo-backend --format '{{.Config.Image}}')"
F="--env-file .env -f docker-compose.yml -f docker-compose.prod-tunnel.yml"
SEC=/home/taxo/secrets
mkdir -p "$OUT" && chmod 700 "$D" "$OUT"
cd ~/taxo || exit 1
log() { echo "$(date -u +%FT%TZ) $*" >> "$OUT/night.log"; }
psqlq() { docker exec taxo-db psql -U taxo -d taxo -tAc "$1" 2>/dev/null | tr -d ' '; }
REAL_SQL="SELECT count(*) FROM rides r JOIN users u ON u.id = r.rider_id LEFT JOIN drivers d ON d.id = r.driver_id LEFT JOIN users du ON du.id = d.user_id WHERE (NOT u.is_test OR (du.id IS NOT NULL AND NOT du.is_test)) AND (r.status::text IN ('requested','searching','accepted','arrived','in_progress','at_stop') OR r.created_at > now() - interval '2 minutes')"
STRESS_ONLINE_SQL="SELECT count(*) FROM drivers d JOIN users u ON u.id = d.user_id WHERE u.phone LIKE '+962719%' AND d.is_online"
backend_py() { docker compose $F exec -T backend python -c "$1" 2>/dev/null | tail -1; }
stub() {
  backend_py "
import asyncio
from app.core.redis_client import get_redis_client
from app.services import stress
async def m():
    r = get_redis_client()
    if '$1' == 'on':
        await r.set(stress.SWITCH_KEY, '1', ex=stress.SWITCH_TTL_SECONDS)
    else:
        await r.delete(stress.SWITCH_KEY)
    print('stub_exists', await r.exists(stress.SWITCH_KEY), 'mapbox_calls_today', int(await r.get(stress.calls_key()) or 0), 'stub_answers', int(await r.get(stress.STUB_COUNT_KEY) or 0))
asyncio.run(m())
"
}
fingerprint() { docker compose $F run --rm --no-deps -T backend python -m scripts.stress_fingerprint 2>/dev/null | tail -1 > "$OUT/fp_$1.json"; }
LAST_SESSIONS=""
offline() {  # كباتنُ التجربة خارجَ «متّصل» ببابِ التطبيق نفسِه
  [ -n "$LAST_SESSIONS" ] || return 0
  docker run --rm --cpus 0.5 --memory 512m --user 1001:1001 -v "$D:/w:ro" -v "$LAST_SESSIONS:/t/tokens.json:ro" "$IMG" \
    python /w/offline.py /t/tokens.json >> "$OUT/night.log" 2>&1
}
finish() {
  log "النهاية: $1"
  docker rm -f taxo-stress-gen >/dev/null 2>&1
  offline
  log "$(stub off)"
  log "كباتنُ التجربة المتّصلون: $(psqlq "$STRESS_ONLINE_SQL")"
  fingerprint after
  sed "s/__T0__/$(cat "$OUT/T0")/g" "$D/existing.sql" | docker exec -i taxo-db psql -U taxo -d taxo -tA -F '|' 2>/dev/null | grep '|' > "$OUT/existing_after.txt"
  log "صفوفٌ قائمةٌ تغيّرت: $(diff <(sort "$OUT/existing_base.txt") <(sort "$OUT/existing_after.txt") | grep '^>' | cut -d'|' -f1 | tr -d '> ' | tr '\n' ' ')"
  rm -f "$SEC"/stress-night-"$RUN"-*.json "$SEC"/stress-tokens-"$RUN"-*.json
  log "انتهى"
  echo done > "$OUT/DONE"
}
trap 'finish "خروج"' EXIT
trap 'log "⛔ أُوقف بإشارة"; exit 0' TERM INT HUP

date -u +%Y-%m-%dT%H:%M:%SZ > "$OUT/T0"
log "البدء · الصورة $IMG · الدرجات: $STAGES · $MIN دقائق لكلٍّ"
sed "s/__T0__/$(cat "$OUT/T0")/g" "$D/existing.sql" | docker exec -i taxo-db psql -U taxo -d taxo -tA -F '|' 2>/dev/null | grep '|' > "$OUT/existing_base.txt"
fingerprint before
log "$(stub on)"
# **فئةُ الطلب من الفئة الأساسيّة للسوق** (أمرُ المالك ٢١/١٢ البند ٤): «اقتصادي» الثابتةُ أسقطت اختبارَ ٢٠/١٢ (403 لكلِّ طلب) بعد إطفائها
# في الأردن ١٩/١٢ — فيُقرأ `categories.base_key` من الخلفية نفسِها (مريح في الأردن)، ولا تُكتب فئةٌ ثابتةً هنا
CATEGORY=$(backend_py "
import asyncio
from app.core.db import SessionLocal
from app.models.enums import CountryCode
from app.services import categories
async def m():
    async with SessionLocal() as s:
        print(await categories.base_key(s, CountryCode.JO))
asyncio.run(m())
")
case "$CATEGORY" in
  ''|*[!a-z_0-9]*) log "⛔ الفئةُ الأساسيّة لم تُقرأ («$CATEGORY») — لا تُخمَّن"; exit 0 ;;
esac
log "الفئةُ الأساسيّة: $CATEGORY · كباتنُ التجربة بفئتها: $(psqlq "SELECT count(*) FROM vehicles v JOIN drivers d ON d.id = v.driver_id JOIN users u ON u.id = d.user_id WHERE u.phone LIKE '+962719%' AND v.category::text = '$CATEGORY'")"

set -- $STAGES
N=0
while [ $# -ge 2 ]; do
  NAME="$1"; STAGE="$2"; shift 2; N=$((N + 1))
  # ── نشاطٌ حقيقيٌّ قبل الدرجة: ينتظر حتى ١٥ دقيقة
  waited=0
  while :; do
    real=$(psqlq "$REAL_SQL")
    [ "$real" = "0" ] && break
    [ "$waited" -ge 900 ] && { log "⛔ نشاطٌ حقيقيٌّ ($real) ١٥ دقيقة قبل $NAME — تنتهي الليلة"; exit 0; }
    log "نشاطٌ حقيقيٌّ ($real) قبل $NAME — انتظار"; sleep 60; waited=$((waited + 60))
  done
  # ── جلساتٌ جديدة (تنتهي بعد ٣٠ دقيقة) — طاقمُ الحمل صفر: موقوفٌ ويبقى
  docker compose $F run --rm --no-deps -T --user 1001:1001 -v "$SEC:/out" backend python -m scripts.stress_provision \
    --captains 301 --riders 701 --staff 0 --tokens-file "/out/stress-tokens-$RUN-$N.json" --apply 2>/dev/null | tail -1 >> "$OUT/night.log"
  docker run --rm --user 1001:1001 -v "$SEC:/s" -v "$D:/w:ro" "$IMG" python -c "
import json, os
drop = {l.split('|')[0].strip() for l in open('/w/exclude_ids') if l.strip()}
rows = [r for r in json.load(open('/s/stress-tokens-$RUN-$N.json')) if r['user_id'] not in drop]
fd = os.open('/s/stress-night-$RUN-$N.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, 'w') as h: json.dump(rows, h)
print('جلسات', len(rows))
" >> "$OUT/night.log" 2>&1
  rm -f "$SEC/stress-tokens-$RUN-$N.json"
  LAST_SESSIONS="$SEC/stress-night-$RUN-$N.json"
  [ -s "$LAST_SESSIONS" ] || { log "⛔ لا جلسات لـ$NAME"; exit 0; }
  USERS=$(echo "$STAGE" | awk -F: '{print $1 + $2}')
  CPUS=0.5; [ "$USERS" -gt 500 ] && CPUS=1.0
  SECS=$(awk -v m="$MIN" 'BEGIN{print int(m*60 + 150)}')
  bash "$D/monitor_remote.sh" "$SECS" 10 > "$OUT/$NAME.monitor.csv" 2>&1 &
  MON=$!
  ( while kill -0 "$MON" 2>/dev/null; do
      line=$(grep -m1 '^STOP' "$OUT/$NAME.monitor.csv" 2>/dev/null)
      if [ -n "$line" ]; then [ -e "$OUT/STOP" ] || echo "monitor: $line" > "$OUT/STOP"; break; fi
      sleep 3
    done ) &
  WATCH=$!
  ( while kill -0 "$MON" 2>/dev/null; do
      docker stats --no-stream --format '{{.CPUPerc}},{{.MemUsage}}' taxo-stress-gen 2>/dev/null | sed "s/^/$(date -u +%H:%M:%S),/" >> "$OUT/$NAME.gen.csv"
      sleep 30
    done ) &
  GEN=$!
  log "▶ $NAME ($STAGE، $USERS مستخدماً، المولّد $CPUS معالج)"
  docker run --rm --name taxo-stress-gen --cpus "$CPUS" --memory 1g --ulimit nofile=65536:65536 --user 1001:1001 \
    -v "$D:/w" -v "$LAST_SESSIONS:/t/tokens.json:ro" "$IMG" \
    python /w/loadgen.py --tokens /t/tokens.json --stage "$STAGE" --minutes "$MIN" --out "/w/$RUN/$NAME.json" --shards 6 \
    --category "$CATEGORY" --protocol adaptive --stop-file "/w/$RUN/STOP" > "$OUT/$NAME.log" 2>&1
  log "■ $NAME انتهى ($?)"
  kill "$MON" "$WATCH" "$GEN" 2>/dev/null; wait "$MON" 2>/dev/null
  offline
  if [ -e "$OUT/STOP" ]; then log "⛔ وقف عند $NAME: $(cat "$OUT/STOP")"; exit 0; fi
  # **درجةٌ بلا طلبٍ واحدٍ ليست نجاحاً** (قِيس في تجربة ١٣/١٢: شظايا سقطت عند الاستيراد فخرج تقريرٌ فارغٌ بخروجٍ صفر)
  sent=$(python3 -c "import json;print(json.load(open('$OUT/$NAME.json'))['http_all']['n'])" 2>/dev/null || echo 0)
  if [ "${sent:-0}" -lt 20 ]; then log "⛔ $NAME بلا طلبات ($sent) — عطبٌ في المولّد لا في الخادم؛ تنتهي الليلة"; exit 0; fi
  sleep 60   # تبريدٌ بين الدرجات
done
log "✓ الدرجاتُ كلُّها بلا وقف"
