"""تزامنُ إسقاط «متّصل» الصامت (`online_hours._drop_silent`، أمرُ المالك ١٩/١٢ — الخريطة الواحدة).

الدورةُ تقرأ المرشَّحين **بلا قفل** (كبتنٌ «متّصل» لم يلمس صفَّه نصفَ ساعة ولا يبثّ)، ثمّ **تقفل صفَّ كلٍّ منهم وتعيد فحصَ حاله**
قبل أن تمرّ بباب `drivers.go_offline`. **وما يملكه القفلُ هنا منعُ إسقاطِ كبتنٍ عاد لتوّه**: كتابةٌ على صفّه (ضغطةُ «متّصل»، أو إسنادُ
رحلة، أو تعديلُ ملفّه) تقع بين قراءة المرشَّحين وإسقاطه — فبلا قفلٍ تقرأ الدورةُ حالَه القديمة وتكتب `is_online = false` فوق
الكتابة الجديدة، **ويختفي كبتنٌ حاضرٌ من الخريطة ومن التوزيع**.

والتداخلُ **مرتَّبٌ عمداً** كـ`test_vehicle_update_concurrency.py`: الأولى تقفل الصفَّ وتكتب وتمسك معاملتها مفتوحة، والدورةُ تبدأ وهي
مفتوحة. **بحذف `with_for_update` من `_drop_silent`** تقرأ الدورةُ `updated_at` القديمة فتُسقطه، والاختبارُ يفشل.
"""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta

from httpx import AsyncClient
from sqlalchemy import select, update

from app.core.redis_client import get_redis_client
from app.models.driver import Driver
from app.services import online_hours
from tests.helpers import DRIVER, approved_driver

DEADLOCK_TIMEOUT = 20

# مهلةُ إمساك المعاملة الأولى مفتوحة: أطولُ من تأخير الدورة بفارقٍ واضح
HOLD_SECONDS = 0.4


async def test_a_captain_touched_mid_cycle_is_not_dropped(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """كبتنٌ صامتٌ ساعةً يُكتب صفُّه أثناء الدورة — فيبقى «متّصلاً»."""
    driver = await approved_driver(client, session_factory, DRIVER)
    online = await client.post("/drivers/me/online", headers=driver["headers"])
    assert online.status_code == 200, online.text
    driver_id = driver["driver_id"]
    now = datetime.now(UTC)
    async with session_factory() as session:
        await session.execute(update(Driver).where(Driver.id == driver_id).values(updated_at=now - timedelta(hours=1)))
        await session.commit()

    async def _touch_holding_the_transaction() -> None:
        async with session_factory() as session:
            row = await session.scalar(
                select(Driver).where(Driver.id == driver_id).with_for_update().execution_options(populate_existing=True)
            )
            row.updated_at = datetime.now(UTC)  # **كتابةٌ حيّة** على الصفّ — كضغطة «متّصل» من جديد
            await session.flush()
            await asyncio.sleep(HOLD_SECONDS)
            await session.commit()

    dropped: list[int] = []

    async def _the_cycle_meanwhile() -> None:
        await asyncio.sleep(0.05)
        async with session_factory() as session:
            result = await online_hours.track(session, get_redis_client(), now=now)
            await session.commit()
        dropped.append(result.dropped)

    # `wait_for` لأن الجمود يتعلّق ولا يرفع استثناءً
    await asyncio.wait_for(
        asyncio.gather(_touch_holding_the_transaction(), _the_cycle_meanwhile()), timeout=DEADLOCK_TIMEOUT
    )

    # الثابت: **الكبتنُ الذي كُتب صفُّه لم يُسقَط**. بحذف القفل يصير `is_online = false` و`dropped == [1]`
    assert dropped == [0]
    async with session_factory() as session:
        assert (await session.get(Driver, driver_id)).is_online is True


async def test_a_truly_silent_captain_is_still_dropped_once(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """والدورتان المتزامنتان على كبتنٍ صامتٍ حقّاً: يُسقَط **مرّةً واحدة** — والثانيةُ تجده غيرَ متّصلٍ بعد القفل."""
    driver = await approved_driver(client, session_factory, DRIVER)
    online = await client.post("/drivers/me/online", headers=driver["headers"])
    assert online.status_code == 200, online.text
    driver_id = driver["driver_id"]
    now = datetime.now(UTC)
    async with session_factory() as session:
        await session.execute(update(Driver).where(Driver.id == driver_id).values(updated_at=now - timedelta(hours=1)))
        await session.commit()

    async def _cycle() -> int:
        async with session_factory() as session:
            result = await online_hours.track(session, get_redis_client(), now=now)
            await session.commit()
        return result.dropped

    counts = await asyncio.wait_for(asyncio.gather(_cycle(), _cycle()), timeout=DEADLOCK_TIMEOUT)
    assert sorted(counts) == [0, 1]
    async with session_factory() as session:
        assert (await session.get(Driver, driver_id)).is_online is False
