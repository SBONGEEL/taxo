"""**تزامنُ «حصّالة الكابتن»** (SPEC §١٤٦) — ما يملكه قفلُ صفِّ الهدف في `savings._locked_goal` وحدَه.

**قفلُ المحفظة الاستشاريُّ** يحرس الرصيدَ (لا تجميدَ فوق الحرّ) — ويحرسه `test_savings.py` بثلاث ضغطاتٍ معاً. **وما لا يحرسه هو حالُ
الهدف**: تجميدٌ يقرأ الهدفَ «نشطاً» قبل أن تلتزم أرشفتُه، ثمّ ينتظر قفلَ المحفظة، ثمّ يجمّد مالاً **في هدفٍ مؤرشفٍ لا يُرى** — وهو ما
بُنيت الأرشفةُ لتمنعه («الأرشفةُ تفكّ ما فيه أوّلاً»).

**والتداخلُ مقصود**: الأرشفةُ تمسك معاملتَها مفتوحةً حين يبدأ التجميد. بالقفل ينتظر التجميدُ ثمّ يجد الهدفَ مؤرشفاً ⇐ 409.
**وبحذف القفل** ينجح التجميدُ ويبقى في الهدف المؤرشف مال — والاختبارُ يسقط.
"""

from __future__ import annotations

import asyncio
import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient

from app.models.driver import Driver
from app.models.user import User
from app.services import savings
from tests.test_savings import BASE, _captain, _enable, _goal, _ledger

pytestmark = pytest.mark.usefixtures("jordan_settings")


async def test_a_freeze_racing_an_archive_never_leaves_money_in_an_archived_goal(client: AsyncClient, session_factory) -> None:
    await _enable(session_factory)
    headers, user_id, driver_id = await _captain(client, session_factory, "40.000")
    goal = await _goal(client, headers)
    first = await client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "10.000", "key": "press-0000"}, headers=headers)
    assert first.status_code == 200, first.text

    async with session_factory() as holding:
        driver = await holding.get(Driver, driver_id)
        user = await holding.get(User, user_id)
        await savings.archive_goal(holding, driver=driver, user=user, goal_id=uuid.UUID(goal), key="race-archive")
        # **الأرشفةُ فكّت ولم تلتزم** — والتجميدُ يبدأ الآن
        late = asyncio.create_task(
            client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "10.000", "key": "press-0001"}, headers=headers)
        )
        await asyncio.sleep(0.5)
        assert not late.done(), "التجميدُ لم ينتظر قفلَ الهدف"
        await holding.commit()
    answer = await asyncio.wait_for(late, timeout=20)

    assert answer.status_code == 409, answer.text
    async with session_factory() as session:
        assert await savings.frozen_total(session, driver_id, uuid.UUID(goal)) == Decimal("0.000")
    balance, held, moved = await _ledger(session_factory, user_id, driver_id)
    assert (balance, held, moved) == (Decimal("40.000"), Decimal("0.000"), Decimal("0.000"))
