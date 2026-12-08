"""**تزامنُ «كابتن مؤسِّس»** (SPEC §١٤٤) — ما يملكه قفلُ `founder_settings` في `founders.get_settings(for_update=True)` وحدَه.

**الثابتُ**: اعتمادان متزامنان لكابتنين ⇒ **رقمان مختلفان متتاليان**، لا رقمٌ مكرّرٌ ولا اعتمادٌ يسقط. **ونقلان متزامنان** في دولةٍ واحدة
⇒ **الثاني يُطبَّق على ترتيب الأوّل** لا على ما قرأه قبله (§١٤٤-ب) — فلا يضيع نقلُ المالك.

**والتداخلُ مقصودٌ لا مصادفة**: الاعتمادُ الأوّل يمسك معاملتَه مفتوحةً (وقد أخذ الرقمَ ١) حين يبدأ الثاني. بالقفل ينتظر الثاني ثمّ
يعدّ الدولةَ فيجد واحداً فيأخذ ٢. **وبحذف القفل** يعدّ الثاني ما التزم (صفر) ويُدرج الرقمَ ١ فيصطدم بالفريد (الدولة، الرقم) — والاختبارُ يسقط.
"""

from __future__ import annotations

import asyncio
from datetime import date

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.driver import Driver
from app.models.enums import DriverStatus
from app.services import drivers as drivers_service
from app.models.enums import CountryCode
from app.services import founders
from tests.helpers import DRIVER, SECOND_DRIVER, THIRD_DRIVER
from tests.test_founders import _approve, _numbers, _ordered, _pending, _set
from tests.test_launch_gift import _owner_headers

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


async def test_a_second_move_applies_to_the_first_moves_order(client: AsyncClient, session_factory) -> None:
    """**[X, A, B]**: الأوّلُ ينقل B إلى ١ ويمسك معاملتَه، والثاني (من اللوحة) ينقل A إلى ١. بالقفل ⇒ **[A, B, X]**.
    **وبحذفه** يقرأ الثاني [X, A, B] الملتزمَ فيكتب [A, X, B] — **ونقلُ B يضيع**."""
    await _set(session_factory, ends_on=date(2099, 1, 1))
    x, _ = await _pending(client, session_factory, DRIVER)
    a, _ = await _pending(client, session_factory, SECOND_DRIVER)
    b, _ = await _pending(client, session_factory, THIRD_DRIVER)
    for driver_id in (x, a, b):
        await _approve(session_factory, driver_id)
    owner = await _owner_headers(session_factory)

    async with session_factory() as holding:
        await founders.move(holding, actor=None, driver_id=b, position=1)
        late = asyncio.create_task(client.put(f"/admin/founders/{a}/position", json={"position": 1}, headers=owner))
        await asyncio.sleep(0.5)
        assert not late.done(), "النقلُ الثاني لم ينتظر قفلَ إعداد الدولة"
        await holding.commit()
    response = await asyncio.wait_for(late, timeout=20)
    assert response.status_code == 200, response.text
    assert await _ordered(session_factory, CountryCode.JO) == [a, b, x]
