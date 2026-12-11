"""قفلُ `app_rating._locked_state` — **ما يملكه وحدَه**: نقرتان على «لاحقاً» معاً (هاتفان أو نقرةٌ مكرَّرة) **تُعدّان اثنتين لا واحدة**،
وعدُّ «لاحقاً» هو ما يُظهر «لا تُظهرها مجدداً» بعد المرّة الثانية (SPEC §١٦٢).

**بتداخلٍ مرتَّبٍ عمداً** (نمطُ `test_feedback_concurrency.py`): صفُّ الحال قائمٌ ملتزَمٌ قبلهما، والأوّلُ **يقرأ الصفَّ ولم يكتب بعد**
والثاني يبدأ. **بالقفل** ينتظر الثاني ثمّ يقرأ عدَّ الأوّل فيزيد عليه؛ **وبلا قفل** يقرأ صفراً فيكتب ١ ويلتزم قبل الأوّل، ثمّ يكتب
الأوّلُ ١ فوقه — **ويسقط هذا الاختبار** (قِيس بحذف `.with_for_update()`).

**ولمَ لا يُستدعى `record` في الطرفين**: إن كتب الأوّلُ قبل أن يبدأ الثاني انتظر إدراجُ الثاني (`ON CONFLICT DO NOTHING`) التزامَ
الأوّل بنفسه — **فمرّ الاختبارُ بلا قفل** (قِيس ٢٠٢٦-١٢-١١). والنافذةُ التي يحرسها القفلُ هي **بين القراءة والكتابة**، فهناك يُفتح.
"""

from __future__ import annotations

import asyncio

import pytest
from httpx import AsyncClient
from sqlalchemy import delete, select

from app.models.app_rating import AppRatingEvent, AppRatingSetting, AppRatingState
from app.models.user import User
from app.services import app_rating
from tests.helpers import RIDER, register

pytestmark = pytest.mark.asyncio

FLAGS = "/admin/settings/feature-flags"


async def test_two_laters_at_once_count_twice(client: AsyncClient, admin_headers: dict, session_factory) -> None:
    async with session_factory() as session:
        await session.execute(delete(AppRatingEvent))
        await session.execute(delete(AppRatingState))
        await session.execute(delete(AppRatingSetting))
        await session.commit()
    flag = await client.put(
        FLAGS, json={"country_code": "JO", "feature_key": "rate_prompt_rider", "enabled": True}, headers=admin_headers
    )
    assert flag.status_code == 200, flag.text
    await register(client, RIDER)

    async with session_factory() as session:
        user = await session.scalar(select(User).where(User.phone == "+962791111111"))
        assert user is not None
        await app_rating.record(session, user, app="rider", event="shown", source="card")
        await session.commit()

    async with session_factory() as session_a, session_factory() as session_b:
        user_b = await session_b.get(User, user.id)
        # الأوّلُ قرأ الصفَّ (وأقفله) ولم يكتب بعد — كما في `record` بين `_locked_state` والزيادة
        state_a = await app_rating._locked_state(session_a, user.id, "rider")

        async def _second() -> None:
            await app_rating.record(session_b, user_b, app="rider", event="later", source="card")
            await session_b.commit()

        waiting = asyncio.create_task(_second())
        await asyncio.sleep(0.5)
        assert not waiting.done(), "الثاني لم ينتظر — لا قفلَ يمسك صفَّ الحال"
        state_a.later_count += 1
        await session_a.commit()
        await asyncio.wait_for(waiting, timeout=10)

    async with session_factory() as session:
        assert await session.scalar(select(AppRatingState.later_count)) == 2, "كتب الأوّلُ عدَّه فوق عدِّ الثاني"
