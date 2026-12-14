#!/usr/bin/env bash
# tools/stress/package_trial.sh — **الفحصُ الحيُّ للباقات على الإنتاج بحسابات التجربة** (أمرُ المالك ٢٠٢٦-١٢-١٤، SPEC §١٦٧/١٠).
# يُشغَّل على الخادم من /home/taxo/stress-night بعد رفع ٠٢٢٨ وقبل تشغيل الباقات: المحاكاةُ تُشعل (لا Mapbox)، والبصمةُ قبل، وكابتنٌ وراكبٌ من
# النطاق المحجوز (`stress_provision`)، ورصيدُ الراكب **«تصحيحُ تجربة»** بالباب نفسِه الذي تكتبه اللوحة (قيدٌ في الدفتر، لا مالٌ حقيقيّ)،
# وأرقامُ صفحتَي الباقات والحسابات قبل وبعد، ثمّ `package_trial.py`، ثمّ الكابتنُ خارجَ «متّصل» والمحاكاةُ تُطفأ والبصمةُ بعد،
# **وملفُّ الجلسات يُحذف**. لا حذفَ لصفٍّ ولا تعديلَ لقيد.
set -uo pipefail
D=/home/taxo/stress-night
OUT="$D/packages"
IMG="$(docker inspect taxo-backend --format '{{.Config.Image}}')"
F="--env-file .env -f docker-compose.yml -f docker-compose.prod-tunnel.yml"
SEC=/home/taxo/secrets
TOK="$SEC/package-trial-tokens.json"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$OUT" && chmod 700 "$OUT"
cd ~/taxo || exit 1
log() { echo "$(date -u +%FT%TZ) $*" >> "$OUT/trial.log"; }
psqlq() { docker exec taxo-db psql -U taxo -d taxo -tAc "$1" 2>/dev/null | tr -d ' '; }
# **الخطأُ يُكتب لا يُبلع** — سطرُه الأخير مكانَ النتيجة (فحصُ ١٤/١٢ الأوّل: استيرادٌ خاطئٌ مرّ صامتاً فسقط الشراءُ بـ«الرصيد لا يكفي»)
backend_py() { docker compose $F exec -T backend python -c "$1" 2>&1 | tail -1; }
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
# **صفحةُ الباقات وصفحةُ الحسابات من خدمتيهما** — «الباقية» في الأولى = بندُ الحسابات في الثانية (§١٦٧/٥)؛ والتجربةُ خارجهما (`is_test`)
pages() {
  backend_py "
import asyncio, json
from datetime import UTC, datetime, timedelta
from app.core.db import SessionLocal
from app.models.enums import CountryCode
from app.services import rider_packages
async def m():
    out = {}
    async with SessionLocal() as s:
        end = datetime.now(UTC) + timedelta(days=1)
        start = end - timedelta(days=31)
        for cc in ('JO', 'LY', 'DZ'):
            st = await rider_packages.stats(s, CountryCode(cc), start, end)
            acc = await rider_packages.outstanding_value(s, CountryCode(cc))
            out[cc] = {'stats_remaining': st['km_remaining'], 'accounts_outstanding': f'{acc.value:f}', 'sold': st['sold'],
                       'paid_to_captains': st['paid_to_captains'], 'enabled': st['settings']['enabled']}
    print(json.dumps(out, ensure_ascii=False))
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
  pages > "$OUT/pages_after.json"
  fingerprint after
  rm -f "$TOK"
  log "انتهى"
  echo done > "$OUT/DONE"
}
trap finish EXIT
rm -f "$OUT/DONE" "$TOK"
log "البدء · الصورة $IMG"
fingerprint before
pages > "$OUT/pages_before.json"
log "$(stub on)"
docker compose $F run --rm --no-deps -T --user 1001:1001 -v "$SEC:/out" backend python -m scripts.stress_provision \
  --captains 30 --riders 1 --staff 0 --tokens-file /out/package-trial-tokens.json --apply 2>/dev/null | tail -1 >> "$OUT/trial.log"
[ -s "$TOK" ] || { log "⛔ لا جلسات"; exit 0; }
RIDER_ID="$(docker run --rm --user 1001:1001 -v "$TOK:/t/tokens.json:ro" "$IMG" \
  python -c "import json; print(next(r['user_id'] for r in json.load(open('/t/tokens.json')) if r['role']=='rider'))")"
# **رصيدُ التجربة بباب اللوحة نفسِه** (`create_adjustment`): قيدُ «تصحيح» موسومٌ «تصحيحُ تجربة»، ثمّ سدادُ ما عُلّق، ثمّ قيدُ تدقيق
log "رصيدُ التجربة: $(backend_py "
import asyncio, uuid
from decimal import Decimal
from app.core.db import SessionLocal
from app.models.enums import AuditAction, WalletOwnerType, WalletTransactionType
from app.models.user import User
from app.services import audit, cancellation, test_accounts, wallet
async def m():
    async with SessionLocal() as s:
        user = await s.get(User, uuid.UUID('$RIDER_ID'))
        if user is None or not user.is_test:
            print('⛔ ليس حسابَ تجربة'); return
        entry = await wallet.record(s, owner=user, owner_type=WalletOwnerType.RIDER, tx_type=WalletTransactionType.ADJUSTMENT,
            amount=Decimal('80.000'), reference=test_accounts.adjustment_reference(user, 'فحصُ الباقات الحيّ ١٤/١٢ بأمر المالك'),
            idempotency_key=f'pkg-trial:{user.id.hex[:12]}:$STAMP')
        await cancellation.on_wallet_funded(s, user=user)
        await audit.record(s, actor=None, action=AuditAction.CREATE, entity_type='wallet_transaction', entity_id=entry.id,
            details={'type': WalletTransactionType.ADJUSTMENT.value})
        await s.commit()
        print('ok', entry.reference.startswith(test_accounts.TEST_ADJUSTMENT_MARK))
asyncio.run(m())
")"
# **الكابتنُ من القاعدة لا من ملفّه** (فحصُ ١٤/١٢ الرابع): اختبارُ الحمل ليلةَ ١٣/١٢ ترك ١٩ كابتنَ تجربةٍ على رحلاتٍ «مقبولة»، وردُّ `/drivers/me`
# يقول إنهم أحرار والتوزيعُ يقرأ العمودَ فيراهم مشغولين ⇒ «لم نجد كابتناً». فالأحرارُ حقّاً: بلا رحلةٍ جاريةٍ في الصفّ ولا رحلةٍ نشطةٍ في الجدول
CLEAR="$(psqlq "SELECT string_agg(d.user_id::text, ',') FROM drivers d JOIN users u ON u.id = d.user_id WHERE u.is_test AND u.phone LIKE '+9627190%' AND d.current_ride_id IS NULL AND NOT EXISTS (SELECT 1 FROM rides r WHERE r.driver_id = d.id AND r.status IN ('accepted','arrived','in_progress','at_stop'))")"
docker run --rm --cpus 0.5 --memory 512m --user 1001:1001 -v "$D:/w:ro" -v "$TOK:/t/tokens.json:ro" -e CLEAR_CAPTAINS="$CLEAR" "$IMG" \
  python /w/package_trial.py /t/tokens.json > "$OUT/result.json" 2>> "$OUT/trial.log"
log "الفحصُ انتهى ($?)"
