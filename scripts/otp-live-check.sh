#!/usr/bin/env bash
# الفحصُ الحيُّ لإرسال الرمز بعد كلِّ رفع — **حادثةُ ٢٠٢٦-١٢-٠٩** (SPEC §١٦٠).
#
# **ما وقع**: بوّابةُ واتساب (Baileys 6.7.24) رفضت كلَّ رمزٍ بـ`bad-request` منذ ٠٨/١٢ — **عشرون من عشرين** — وخضّرت ثلاثةُ
# رفوعٍ بعدها البوّاباتِ كلَّها: الصحّةُ `ok`، والحاويةُ `healthy`، والجلسةُ «مرتبطة». **فكلُّ ما قِيس كان صحيحاً، وما لم يُقَس
# (أيخرج رمزٌ؟) هو ما سقط** — وهي علّةُ سطر الحافّة في `deploy.sh` بعينها مطبَّقةً على الرمز.
#
# **يُشغَّل على الخادم** (`deploy.sh` يمرّره بـ`bash -s`)، ويطبع **أعداداً وحالاتٍ وحدَها** — لا رقمَ ولا رمز.
# **ويسقط (خروجٌ ١) في ثلاث:**
#   ١) لا محرّكَ واتساب `linked` — الرمزُ لا يخرج أصلاً.
#   ٢) عدّادُ القناة في ٤٨ ساعة: **فشلٌ ≥ ٣ ونجاحٌ = ٠** في قنوات واتساب — البوّابةُ ترفض كلَّ رمز (هذا ما كان سيمسك الحادثة).
#   ٣) **الكناري** — إن ضُبط رقمٌ في `/home/taxo/secrets/otp-canary.txt` (رقمُ تجربةٍ للمالك): رسالةُ فحصٍ حقيقيّةٌ تخرج
#      ويُقرّ بها خادمُ واتساب، وإلا سقط. **وبلا ملفٍّ يُقال «لم يُقَس» ولا يُقرأ سلامة.**
#      **وإيصالُ التسليم (status 3) وحدَه إن غاب** ومعه إقرارُ الخادم ونسبةُ وصولٍ أخيرةٍ سليمة ⇐ **تنبيهٌ لا سقوط** (قرارُ المالك ٢٠٢٦-١٢-١٥).
set -euo pipefail

FAIL=0

# ── ١) المحرّكات
ENG="$(docker exec -i taxo-whatsapp-gateway node - <<'JS' 2>/dev/null || true
const port = Number(process.env.WA_PORT || 8080), k = String(process.env.WA_GATEWAY_KEY || "").trim();
fetch(`http://127.0.0.1:${port}/engines`, { headers: { "x-gateway-key": k } })
  .then(r => r.json())
  .then(e => console.log((e.available || []).filter(a => a.enabled).map(a => `${a.id || a.name}=${a.state}`).join(" ")))
  .catch(err => console.log("ERR " + String(err)));
JS
)"
echo "  · محرّكاتُ واتساب: ${ENG:-<لا جواب>}"
if ! printf '%s' "$ENG" | grep -q '=linked'; then
  echo "  ✗ لا محرّكَ واتساب مرتبطٌ — الرمزُ لا يخرج"
  FAIL=1
fi

# ── ٢) عدّادُ القنوات (٤٨ ساعة)
STATS="$(docker exec -i -w /app taxo-backend python - <<'PY' 2>/dev/null || true
import asyncio
from datetime import UTC, datetime, timedelta
from app.core.redis_client import get_redis_client
async def main():
    r = get_redis_client(); sent = failed = 0; other = 0
    for d in (datetime.now(UTC), datetime.now(UTC) - timedelta(days=1)):
        for field, n in (await r.hgetall(f"otp:stats:{d:%Y-%m-%d}")).items():
            _, channel, outcome = field.split("|", 2)
            if channel.startswith("wa"):
                if outcome == "sent": sent += int(n)
                else: failed += int(n)
            elif outcome == "sent":
                other += int(n)
    print(f"{sent} {failed} {other}")
asyncio.run(main())
PY
)"
read -r WA_SENT WA_FAILED OTHER_SENT <<<"${STATS:-x x x}"
if [ "$WA_SENT" = "x" ]; then
  echo "  ✗ تعذّر قراءةُ عدّاد القنوات — **ولا يُقرأ صمتُه سلامة**"
  FAIL=1
else
  echo "  · واتساب في ٤٨ ساعة: نجح $WA_SENT · فشل $WA_FAILED · وقنواتٌ أخرى نجحت $OTHER_SENT"
  if [ "$WA_FAILED" -ge 3 ] && [ "$WA_SENT" -eq 0 ]; then
    echo "  ✗ واتساب يرفض كلَّ رمز ($WA_FAILED فشلاً بلا نجاحٍ واحد) — التسجيلُ والدخولُ واقفان"
    FAIL=1
  fi
fi

# كم رقماً حقيقيّاً أثبته صاحبُه برمزٍ وصله في ثلاث ساعات — عددٌ وحدَه
proven() {
  docker exec -i -w /app -e PYTHONPATH=/app taxo-backend python - <<'PY' 2>/dev/null || echo 0
import asyncio
from datetime import UTC, datetime, timedelta
from sqlalchemy import func, select
from app.core.db import SessionLocal
from app.models.user import User
async def main():
    async with SessionLocal() as s:
        print(int(await s.scalar(select(func.count(User.id)).where(User.is_test.is_(False), User.phone_verified_at > datetime.now(UTC) - timedelta(hours=3))) or 0))
asyncio.run(main())
PY
}

# ── ٣) الكناري — **عبر ترتيب دولة الرقم نفسِه** (قرارُ المالك ٢٠٢٦-١٢-١٢): بابُ طلب الرمز العامّ كما يطلبه الناس، لا البوّابةُ مباشرة؛
#     **ثمّ إيصالُ التسليم** (`status 3`) من سجلّ المحرّك. ولا يُطبع الرقمُ ولا الرمز.
CANARY_FILE=/home/taxo/secrets/otp-canary.txt
if [ -s "$CANARY_FILE" ]; then
  SINCE="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  RES="$(docker exec -i -w /app -e PYTHONPATH=/app -e CANARY="$(tr -cd '0-9+' < "$CANARY_FILE")" taxo-backend python - <<'PY' 2>/dev/null || true
import asyncio, os
import httpx
from app.core.phone import resolve_phone
from app.core.redis_client import get_redis_client
from app.services.otp_limits import CANARY_PASS_KEY, CANARY_PASS_SECONDS

PREFIX = {"+218": "LY", "+962": "JO", "+213": "DZ"}


async def main() -> None:
    phone = os.environ["CANARY"]
    country = next((code for prefix, code in PREFIX.items() if phone.startswith(prefix)), "LY")
    # **الفحصُ لا يُحسب من سقف الرمز ولا يقفل الرقم** (أمرُ المالك ٢٠٢٦-١٢-١٤): مفتاحٌ قصيرُ العمر بالرقم المطبَّع نفسِه
    # الذي يراه الحارس، ويُمسح بعد الطلب — ولا يمسّ حدودَ أيِّ رقمٍ آخر
    redis = get_redis_client()
    pass_key = CANARY_PASS_KEY.format(phone=resolve_phone(phone, country))
    await redis.set(pass_key, "1", ex=CANARY_PASS_SECONDS)
    try:
        async with httpx.AsyncClient(base_url="http://localhost:8000", timeout=60) as client:
            r = await client.post("/api/v1/auth/challenge", json={"phone": phone, "country_code": country},
                                  headers={"User-Agent": "taxo-canary"})
    finally:
        await redis.delete(pass_key)
    try:
        body = r.json()
    except Exception:
        body = {}
    print(r.status_code, country, body.get("channel", "-"), "sent" if body.get("sent") else str(body.get("detail", ""))[:60])


asyncio.run(main())
PY
)"
  DELIVERED=0
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    sleep 2
    LOG="$(docker logs --since "$SINCE" taxo-whatsapp-gateway 2>&1)"
    ID="$(printf '%s\n' "$LOG" | grep -m1 '"msg":"CB:ack"' | sed -nE 's/.*"id":"([A-Za-z0-9]+)".*/\1/p' || true)"
    if [ -n "$ID" ] && printf '%s\n' "$LOG" | grep "\"id\":\"$ID\"" | grep -q '"status":3'; then DELIVERED=1; break; fi
  done
  echo "  · الكناري (الرقمُ الكناري، عبر ترتيب دولته): ${RES:-<لا جواب>} · التسليم: $([ "$DELIVERED" = 1 ] && echo 'وصل (status 3)' || echo 'لم يُرَ إيصال')"
  SENT_OK=0
  printf '%s' "$RES" | grep -qE '^200 .* sent$' && SENT_OK=1 || { echo "  ✗ رمزُ الكناري لم يُرسَل عبر ترتيب الدولة"; FAIL=1; }
  if [ "$DELIVERED" != 1 ] && [ "$SENT_OK" = 1 ]; then
    # **غيابُ الإيصال وحدَه لا يوقف الرفع** (قرارُ المالك ٢٠٢٦-١٢-١٥، بعد الرفع ٥٨): وصل الرمزُ هاتفَ الكناري في وقته،
    # وتأخّر إيصالُه ٤٦ دقيقةً لأن جلسةَ البوّابة علقت حتى أُعيد اتّصالُها. **فيكفي تنبيهٌ للمالك** إن كان:
    #   (أ) خادمُ واتساب أقرّ بالرسالة (`CB:ack` بلا خطأ — status 2)، و(ب) نسبةُ الوصول الأخيرة سليمة: من رسائل ٤٨ ساعةٍ
    #   التي خرجت على السلك (عدا الكناري) ≥ ٥، وصل منها (status 3) ≥ ٨٠٪. **وما عدا ذلك سقوطٌ كما كان** — لا يُقرأ المجهولُ سلامة.
    HIST="$(docker logs --since 48h taxo-whatsapp-gateway 2>&1 || true)"
    SERVER_ACK=0
    [ -n "$ID" ] && printf '%s\n' "$LOG" | grep "\"id\":\"$ID\"" | grep '"msg":"CB:ack"' | grep -q '"error":null' && SERVER_ACK=1
    OUT_IDS="$(printf '%s\n' "$HIST" | grep 'خرجت الرسالةُ على السلك' | sed -nE 's/.*"id":"([A-Za-z0-9]+)".*/\1/p' | grep -vx "${ID:-none}" | sort -u || true)"
    DONE_IDS="$(printf '%s\n' "$HIST" | grep '"status":3' | sed -nE 's/.*"id":"([A-Za-z0-9]+)".*/\1/p' | sort -u || true)"
    OUT_N="$(printf '%s\n' "$OUT_IDS" | grep -c . || true)"
    DONE_N="$(comm -12 <(printf '%s\n' "$OUT_IDS") <(printf '%s\n' "$DONE_IDS") | grep -c . || true)"
    echo "  · نسبةُ الوصول في ٤٨ ساعة (عدا الكناري): وصل $DONE_N من $OUT_N · إقرارُ خادم واتساب بالكناري: $([ "$SERVER_ACK" = 1 ] && echo نعم || echo لا)"
    if [ "$SERVER_ACK" = 1 ] && [ "$OUT_N" -ge 5 ] && [ $((DONE_N * 100)) -ge $((OUT_N * 80)) ]; then
      echo "  ⚠ تنبيهٌ للمالك: رمزُ الكناري أُرسل وأقرّ به واتساب ولم يصل إيصالُ تسليمه في ٢٠ ثانية — والوصولُ الأخير سليم، فلا يُوقَف الرفع. تأكّد أن الرمزَ وصل هاتفَ الرقم الاحتياطيّ."
    elif [ "$SERVER_ACK" = 1 ] && [ "$OUT_N" -lt 5 ] && [ "$(proven)" -ge 2 ]; then
      # **الرفعُ نفسُه أعاد بوّابةَ واتساب فمُحي سجلُّ الوصول** (الرفعُ ١١٣ب، ٣١/١٢: «وصل ٠ من ٠» وراكبٌ سجّل برمزه قبل ربع ساعة) — فالشاهدُ
      # أقوى منه: ناسٌ **كتبوا الرمزَ** الذي وصلهم في الساعات الثلاث الأخيرة. ولمن له سجلٌّ يُحكم بسجلّه كما كان
      echo "  ⚠ تنبيه: لم يصل إيصالُ الكناري وسجلُّ البوّابة جديد — ورقمان أو أكثرُ أُثبتا برمزهما في ثلاث ساعات، فلا يُوقَف الرفع."
    else
      echo "  ✗ رمزُ الكناري أُرسل ولم يصل إيصالُ تسليمه في ٢٠ ثانية، ولا يشهد إقرارُ الخادم ونسبةُ الوصول الأخيرة بسلامته"
      FAIL=1
    fi
  fi
else
  echo "  · الكناري: **لم يُقَس** — لا رقمَ في $CANARY_FILE (رقمُ تجربةٍ للمالك يُوضع هناك 600)"
fi

exit "$FAIL"
