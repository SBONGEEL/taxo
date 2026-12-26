"""**«فاتك طلب»** (أمرُ المالك ٢٠٢٦-١٢-٢٦ السابع/٢ والثامن ٢/٣) — طلبٌ انقضى وقتُه ولم يبلغ شاشةَ الكابتن.

**العلّة**: العرضُ يُبثّ على مقبسٍ قد يكون ميتاً ولا يعلم أحد — الهاتفُ بلا شبكة والخادمُ يحسبه حاضراً حتى ينقضي حضورُه — فينقضي
العرضُ صامتاً، ويعود الكابتنُ فيعدّ الصمتَ «لا طلبات».

**وكيف يُعرف أنه لم يره؟** التطبيقُ يُقرّ بكلِّ بطاقةٍ وصلته (`offer_seen`)؛ **فما انقضى بلا إقرارٍ فات**. ولا يُسجَّل ما رفضه (خرج من الجولة)،
ولا ما ألغاه الراكب، ولا ما سبقه إليه كابتنٌ آخر — النداءُ من انقضاء المهلة وحدَه (`dispatch._fold`).

**بلاغٌ لا حساب**: لا يمسّ نسبةَ القبول ولا النقاطَ ولا التبريد، ولا يكتب في القاعدة. مفتاحان في Redis بعمرٍ قصير، ويُمحى ما قيل للكابتن
حين يُقرّ التطبيقُ بأنه قاله (`missed_shown`) — لا حين أُرسل: إطارٌ أُرسل على مقبسٍ ميتٍ لم يُقَل.
"""

from __future__ import annotations

import time
import uuid
from collections.abc import Iterable

from redis.asyncio import Redis

#: إقرارُ «وصلتني البطاقة» — أطولُ من أطول مهلةِ عرضٍ بهامش
SEEN_TTL_SECONDS = 300
#: **ما فات قبل ساعتين خبرٌ قديمٌ لا يُقال** — والكابتنُ يخرج من الاستقبال بعد دقائقَ من انقطاعه، فلا يتراكم أكثر
MISSED_TTL_SECONDS = 7200
#: كم بعد انقضاء عرضٍ خرج إشعاراً يُقرأ وصولُ موقعٍ «كانت شبكتُه حيّة» — أطولُ من نبضة الساكن (٦٠) بهامش
HEARD_WINDOW_SECONDS = 90
#: كم يُذكر أن تطبيقَه يُقرّ — ورديةٌ
KNOWS_TTL_SECONDS = 12 * 60 * 60
#: سقفُ ما يُرسل ويُقبل في إطارٍ واحد
MAX_IDS = 20


def _seen_key(driver_id: uuid.UUID | str, ride_id: uuid.UUID | str) -> str:
    return f"dispatch:seen:{driver_id}:{ride_id}"


def _missed_key(driver_id: uuid.UUID | str) -> str:
    return f"dispatch:missed:{driver_id}"


def _pushed_key(driver_id: uuid.UUID | str) -> str:
    return f"dispatch:missed_pushed:{driver_id}"


def _knows_key(driver_id: uuid.UUID | str) -> str:
    return f"dispatch:acks_offers:{driver_id}"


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


async def record_if_unseen(redis: Redis, driver_id: uuid.UUID, ride_id: uuid.UUID, *, by_push: bool = False) -> bool:
    """انقضت مهلتُه — يُسجَّل إن لم يُقَرّ به. ويقول أفات **يقيناً**.

    **و`by_push`: لا شاشةَ أمامه فخرج إشعاراً** يرسمه الهاتفُ بنفسه — ولا إقرارَ يصل من هناك. فيُعلَّق الحكم: موقعٌ يصل منه بعده
    مباشرةً يقول إن شبكتَه كانت حيّة (`heard`)، وصمتٌ يقول إنه كان منقطعاً.
    """
    if await redis.exists(_seen_key(driver_id, ride_id)):
        return False
    # **تطبيقٌ أقدمُ لا يُقرّ بشيء** — فصمتُه عن بطاقةٍ على شاشته ليس خبراً (`knows`)
    if not by_push and not await redis.exists(_knows_key(driver_id)):
        return False
    pipe = redis.pipeline()
    pipe.sadd(_missed_key(driver_id), str(ride_id))
    pipe.expire(_missed_key(driver_id), MISSED_TTL_SECONDS)
    if by_push:
        pipe.zadd(_pushed_key(driver_id), {str(ride_id): time.time()})
        pipe.expire(_pushed_key(driver_id), HEARD_WINDOW_SECONDS)
    await pipe.execute()
    return not by_push


async def knows(redis: Redis, driver_id: uuid.UUID) -> None:
    """**تطبيقُه يُقرّ بما يصله** — يُكتب مرّةً لكلِّ مقبس، مع أوّل سؤالِ «أأنت هناك؟» (لا يسأله إلا من يعرف الإقرار)."""
    await redis.set(_knows_key(driver_id), "1", ex=KNOWS_TTL_SECONDS)


async def heard(redis: Redis, driver_id: uuid.UUID) -> None:
    """**وصل منه موقعٌ أو نبضة** — فشبكتُه حيّة، وما خرج إليه إشعاراً قبل قليلٍ بلغ هاتفَه: رآه وتركه، ولا يُقال له «فاتك»
    (قِيس على S21 ٢٠٢٦-١٢-٢٦: بطاقاتٌ ظهرت فوق القفل عُدّت فائتة). ولا شيءَ معلَّقٌ ⇐ قراءةٌ واحدةٌ لا تكتب."""
    recent = _ids(await redis.zrangebyscore(_pushed_key(driver_id), time.time() - HEARD_WINDOW_SECONDS, "+inf"))
    if recent:
        pipe = redis.pipeline()
        pipe.srem(_missed_key(driver_id), *recent)
        pipe.zrem(_pushed_key(driver_id), *recent)
        await pipe.execute()


async def pending(redis: Redis, driver_id: uuid.UUID) -> list[str]:
    """ما فاته ولم يُقَل له بعد."""
    return sorted(_ids(await redis.smembers(_missed_key(driver_id))))


async def told(redis: Redis, driver_id: uuid.UUID, ride_ids: object) -> None:
    """قاله التطبيقُ له — يُمحى فلا يُقال ثانية."""
    ids = _ids(ride_ids) if isinstance(ride_ids, list) else []
    if ids:
        await redis.srem(_missed_key(driver_id), *ids)
