"""**«فاتك طلب»** (أمرُ المالك ٢٠٢٦-١٢-٢٦ السابع/٢ والثامن ٢/٣) — طلبٌ انقضى وقتُه ولم يبلغ شاشةَ الكابتن.

**العلّة**: العرضُ يُبثّ على مقبسٍ قد يكون ميتاً ولا يعلم أحد — الهاتفُ بلا شبكة والخادمُ يحسبه حاضراً حتى ينقضي حضورُه — فينقضي
العرضُ صامتاً، ويعود الكابتنُ فيعدّ الصمتَ «لا طلبات».

**وكيف يُعرف أنه لم يره؟** التطبيقُ يُقرّ بكلِّ بطاقةٍ وصلته (`offer_seen`)؛ **فما انقضى بلا إقرارٍ فات**. ولا يُسجَّل ما رفضه (خرج من الجولة)،
ولا ما ألغاه الراكب، ولا ما سبقه إليه كابتنٌ آخر — النداءُ من انقضاء المهلة وحدَه (`dispatch._fold`).

**بلاغٌ لا حساب**: لا يمسّ نسبةَ القبول ولا النقاطَ ولا التبريد، ولا يكتب في القاعدة. مفتاحان في Redis بعمرٍ قصير، ويُمحى ما قيل للكابتن
حين يُقرّ التطبيقُ بأنه قاله (`missed_shown`) — لا حين أُرسل: إطارٌ أُرسل على مقبسٍ ميتٍ لم يُقَل.
"""

from __future__ import annotations

import uuid
from collections.abc import Iterable

from redis.asyncio import Redis

#: إقرارُ «وصلتني البطاقة» — أطولُ من أطول مهلةِ عرضٍ بهامش
SEEN_TTL_SECONDS = 300
#: **ما فات قبل ساعتين خبرٌ قديمٌ لا يُقال** — والكابتنُ يخرج من الاستقبال بعد دقائقَ من انقطاعه، فلا يتراكم أكثر
MISSED_TTL_SECONDS = 7200
#: سقفُ ما يُرسل ويُقبل في إطارٍ واحد
MAX_IDS = 20


def _seen_key(driver_id: uuid.UUID | str, ride_id: uuid.UUID | str) -> str:
    return f"dispatch:seen:{driver_id}:{ride_id}"


def _missed_key(driver_id: uuid.UUID | str) -> str:
    return f"dispatch:missed:{driver_id}"


def _ids(raw: Iterable[object]) -> list[str]:
    """معرّفاتٌ صالحةٌ وحدَها — **وما يصل من هاتفٍ لا يصير جزءاً من مفتاحٍ قبل أن يُقرأ UUID**."""
    out: list[str] = []
    for item in list(raw)[:MAX_IDS]:
        try:
            out.append(str(uuid.UUID(item.decode() if isinstance(item, bytes) else str(item))))
        except ValueError:
            continue
    return out


async def mark_seen(redis: Redis, driver_id: uuid.UUID, ride_id: object) -> None:
    """وصلت البطاقةُ شاشتَه — **وطلبٌ فاته ثمّ عُرض عليه ثانيةً فرآه لم يعد فائتاً**."""
    for ride in _ids([ride_id]):
        pipe = redis.pipeline()
        pipe.set(_seen_key(driver_id, ride), "1", ex=SEEN_TTL_SECONDS)
        pipe.srem(_missed_key(driver_id), ride)
        await pipe.execute()


async def record_if_unseen(redis: Redis, driver_id: uuid.UUID, ride_id: uuid.UUID) -> bool:
    """انقضت مهلتُه — يُسجَّل إن لم يُقَرّ به. ويقول أفات."""
    if await redis.exists(_seen_key(driver_id, ride_id)):
        return False
    pipe = redis.pipeline()
    pipe.sadd(_missed_key(driver_id), str(ride_id))
    pipe.expire(_missed_key(driver_id), MISSED_TTL_SECONDS)
    await pipe.execute()
    return True


async def pending(redis: Redis, driver_id: uuid.UUID) -> list[str]:
    """ما فاته ولم يُقَل له بعد."""
    return sorted(_ids(await redis.smembers(_missed_key(driver_id))))


async def told(redis: Redis, driver_id: uuid.UUID, ride_ids: object) -> None:
    """قاله التطبيقُ له — يُمحى فلا يُقال ثانية."""
    ids = _ids(ride_ids) if isinstance(ride_ids, list) else []
    if ids:
        await redis.srem(_missed_key(driver_id), *ids)
