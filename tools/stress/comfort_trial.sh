#!/usr/bin/env bash
# tools/stress/comfort_trial.sh — **تجربةُ «الاقتصاديّة تصل المريحة» على الإنتاج بحسابات التجربة** (أمرُ المالك ٢٠٢٦-١٢-١٣).
# يُشغَّل على الخادم من /home/taxo/stress-night: المحاكاةُ تُشعل (لا Mapbox)، والبصمةُ قبل، وكابتنان اقتصاديّان وكابتنٌ مريحٌ وراكبٌ من
# النطاق المحجوز (`stress_provision`، اشتراكُ تجربةٍ بلا مال)، ثمّ `comfort_trial.py`، ثمّ الكباتنُ خارجَ «متّصل» والمحاكاةُ تُطفأ والبصمةُ بعد،
# **وملفُّ الجلسات يُحذف**. لا حذفَ لصفٍّ ولا مال.
set -uo pipefail
D=/home/taxo/stress-night
OUT="$D/comfort"
IMG="$(docker inspect taxo-backend --format '{{.Config.Image}}')"
F="--env-file .env -f docker-compose.yml -f docker-compose.prod-tunnel.yml"
SEC=/home/taxo/secrets
TOK="$SEC/comfort-trial-tokens.json"
mkdir -p "$OUT" && chmod 700 "$OUT"
cd ~/taxo || exit 1
log() { echo "$(date -u +%FT%TZ) $*" >> "$OUT/trial.log"; }
psqlq() { docker exec taxo-db psql -U taxo -d taxo -tAc "$1" 2>/dev/null | tr -d ' '; }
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
    print('stub_exists', await r.exists(stress.SWITCH_KEY))
asyncio.run(m())
"
}
fingerprint() { docker compose $F run --rm --no-deps -T backend python -m scripts.stress_fingerprint 2>/dev/null | tail -1 > "$OUT/fp_$1.json"; }
finish() {
  if [ -s "$TOK" ]; then
    docker run --rm --cpus 0.5 --memory 512m --user 1001:1001 -v "$D:/w:ro" -v "$TOK:/t/tokens.json:ro" "$IMG" \
      python /w/offline.py /t/tokens.json >> "$OUT/trial.log" 2>&1
  fi
  log "$(stub off)"
  log "كباتنُ التجربة المتّصلون: $(psqlq "SELECT count(*) FROM drivers d JOIN users u ON u.id = d.user_id WHERE u.phone LIKE '+962719%' AND d.is_online")"
  fingerprint after
  rm -f "$TOK"
  log "انتهى"
  echo done > "$OUT/DONE"
}
trap finish EXIT
rm -f "$OUT/DONE" "$TOK"
log "البدء · الصورة $IMG"
fingerprint before
log "$(stub on)"
docker compose $F run --rm --no-deps -T --user 1001:1001 -v "$SEC:/out" backend python -m scripts.stress_provision \
  --captains 2 --comfort 1 --riders 1 --staff 0 --tokens-file /out/comfort-trial-tokens.json --apply 2>/dev/null | tail -1 >> "$OUT/trial.log"
[ -s "$TOK" ] || { log "⛔ لا جلسات"; exit 0; }
docker run --rm --cpus 0.5 --memory 512m --user 1001:1001 -v "$D:/w:ro" -v "$TOK:/t/tokens.json:ro" "$IMG" \
  python /w/comfort_trial.py /t/tokens.json > "$OUT/result.json" 2>> "$OUT/trial.log"
log "التجربةُ انتهت ($?)"
