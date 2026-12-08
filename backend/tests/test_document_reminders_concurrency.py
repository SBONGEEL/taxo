"""**تزامنُ التذكير اليوميّ بالوثائق الناقصة** (SPEC §١٤٠/٢) — `document_reminders`.

ما يملكه قفلُ صفِّ الإعداد (`document_reminders._locked_setting`) وحدَه: **«مرّةً في اليوم»**. عاملا Celery معاً يقرآن
`last_run_on` قبل أن يكتبه أحدهما، فيرسلان التذكيرَ مرّتين لكلِّ كابتن. **احذف `with_for_update` فيسقط هذا الاختبار.**
"""

from __future__ import annotations

import asyncio

from httpx import AsyncClient
from sqlalchemy import func, select

from app.core.redis_client import get_redis_client
from app.models.document_reminder import DocumentReminder
from app.models.enums import CountryCode
from app.services import document_reminders
from tests.test_captains_page import NOON_AMMAN, _three


async def test_two_daily_runs_at_once_send_once(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch
) -> None:
    await _three(client, session_factory)
    redis = get_redis_client()
    # **الصفُّ موجودٌ قبل السباق** — وإلا تسلسل العاملان على قيدِ التفرّد عند إنشائه، فيمرّ الاختبارُ والقفلُ محذوف (قِيس)
    saved = await client.put(
        "/admin/document-reminders/JO",
        json={"enabled": True, "hour": 11, "minute": 0, "max_days": 7, "skip_if_manual": True},
        headers=admin_headers,
    )
    assert saved.status_code == 200, saved.text

    # **التداخلُ مرتَّبٌ عمداً لا متروكٌ للحظّ** (قِيس مرّتين: بلا ترتيبٍ، ثم بتوقّفٍ بعد الكتابة، مرّ الاختبارُ والقفلُ محذوف — لأن
    # `INSERT … ON CONFLICT` ينتظر معاملةً عدّلت الصفّ). **فالنافذةُ التي يملكها القفلُ وحدَه بين القراءة والكتابة**: الأوّلُ قرأ الصفَّ
    # وتوقّف قبل أن يكتب «أُرسل اليوم»، والثاني يبدأ. بالقفل ينتظر الثاني حتى يُثبَّت الأوّلُ فيرى اليومَ مكتوباً؛ وبغيره يقرأ «لم يُرسَل» فيرسل
    original = document_reminders._locked_setting
    held = {"done": False}

    async def setting_then_hold(session, country):
        row = await original(session, country)
        if not held["done"]:
            held["done"] = True
            await asyncio.sleep(0.5)
        return row

    monkeypatch.setattr(document_reminders, "_locked_setting", setting_then_hold)

    async def first() -> int:
        async with session_factory() as session:
            return await document_reminders.run_daily(session, redis, CountryCode.JO, now=NOON_AMMAN)

    async def meanwhile() -> int:
        await asyncio.sleep(0.1)
        async with session_factory() as session:
            return await document_reminders.run_daily(session, redis, CountryCode.JO, now=NOON_AMMAN)

    # **والجمودُ يعلق ولا يرفع** — فالمهلةُ وحدَها تُسقطه
    results = await asyncio.wait_for(asyncio.gather(first(), meanwhile()), timeout=30)
    assert results == [3, 0]
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DocumentReminder)) == 3
