"""**تزامنُ «كابتن مؤسِّس»** (SPEC §١٤٤) — ما يملكه قفلُ `founder_settings` في `founders.get_settings(for_update=True)` وحدَه.

**الثابتُ**: اعتمادان متزامنان لكابتنين ⇒ **رقمان مختلفان متتاليان**، لا رقمٌ مكرّرٌ ولا اعتمادٌ يسقط.

**والتداخلُ مقصودٌ لا مصادفة**: الاعتمادُ الأوّل يمسك معاملتَه مفتوحةً (وقد أخذ الرقمَ ١) حين يبدأ الثاني. بالقفل ينتظر الثاني ثمّ
يقرأ العدّادَ ٢. **وبحذف القفل** يقرأ الثاني العدّادَ الملتزَمَ ١ ويُدرج الرقمَ ١ فيصطدم بالفريد على `founders.number` — والاختبارُ يسقط.
"""

from __future__ import annotations

import asyncio
from datetime import date

import pytest
from httpx import AsyncClient

from app.models.driver import Driver
from app.models.enums import DriverStatus
from app.services import drivers as drivers_service
from app.services import founders
from tests.helpers import DRIVER, SECOND_DRIVER
from tests.test_founders import _approve, _numbers, _pending, _set

pytestmark = pytest.mark.usefixtures("jordan_settings")


async def test_two_approvals_at_once_get_two_numbers(client: AsyncClient, session_factory) -> None:
    await _set(session_factory, ends_on=date(2099, 1, 1))
    first, _ = await _pending(client, session_factory, DRIVER)
    second, _ = await _pending(client, session_factory, SECOND_DRIVER)
    await asyncio.wait_for(asyncio.gather(_approve(session_factory, first), _approve(session_factory, second)), timeout=20)
    assert sorted((await _numbers(session_factory)).values()) == [1, 2]


async def test_a_second_approval_waits_for_the_first_and_takes_the_next_number(client: AsyncClient, session_factory) -> None:
    await _set(session_factory, ends_on=date(2099, 1, 1))
    first, _ = await _pending(client, session_factory, DRIVER)
    second, _ = await _pending(client, session_factory, SECOND_DRIVER)

    async with session_factory() as holding:
        driver = await holding.get(Driver, first)
        await drivers_service.set_status(holding, driver=driver, status=DriverStatus.APPROVED, actor=None)
        # **الأوّلُ أخذ الرقمَ ولم يلتزم** — والثاني يبدأ الآن
        late = asyncio.create_task(_approve(session_factory, second))
        await asyncio.sleep(0.5)
        assert not late.done(), "الاعتمادُ الثاني لم ينتظر قفلَ الإعداد"
        await holding.commit()
    await asyncio.wait_for(late, timeout=20)

    numbers = await _numbers(session_factory)
    assert (numbers[first], numbers[second]) == (1, 2)
    async with session_factory() as session:
        assert (await founders.get_settings(session)).next_number == 3
