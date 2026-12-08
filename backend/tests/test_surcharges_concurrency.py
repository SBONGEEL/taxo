"""**تزامنُ التسعير الإضافيّ** (SPEC §١٤٥) — ما يملكه قفلُ الصفّ في `surcharge_admin._rule_row` وحدَه.

**الصفُّ الواحد** يحرسه الفهرسُ الفريدُ و`on_conflict_do_nothing` لا القفل (`test_surcharges.py::test_two_saves_at_once_leave_one_country_row`).
**وما يملكه القفلُ هو سجلُّ التدقيق**: حفظان متزامنان على صفٍّ قائم، **«قبلُ» الثاني هو «بعدُ» الأوّل** — فيُقرأ السجلُّ سلسلةً تنتهي
بما يسري. **وبحذف القفل** يقرأ الثاني القيمةَ الملتزمةَ القديمة، فيكتب «قبل» لم تعد قائمة، وتنقطع السلسلة — والاختبارُ يسقط.
"""

from __future__ import annotations

import asyncio
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.enums import CountryCode
from app.models.user import User
from app.schemas import surcharge as schema
from app.services import surcharge_admin
from tests.test_launch_gift import _owner_headers

pytestmark = pytest.mark.usefixtures("jordan_settings")

URL = "/admin/surcharges/countries/JO"


async def test_a_second_save_waits_and_its_audit_starts_where_the_first_ended(client: AsyncClient, session_factory) -> None:
    owner = await _owner_headers(session_factory)
    # **الصفُّ قائمٌ ملتزَمٌ قبل السباق** — وإلا انتظر الثاني عند الإدراج لا عند القفل
    created = await client.put(URL, json={}, headers=owner)
    assert created.status_code == 200, created.text

    async with session_factory() as holding:
        actor = await holding.scalar(select(User).where(User.name == "مالك الاختبار"))
        await surcharge_admin.save_country(
            holding, actor=actor, country=CountryCode.JO, payload=schema.CountrySurchargeIn(night_percent=Decimal("10"))
        )
        # **الأوّلُ كتب ولم يلتزم** — والثاني يبدأ الآن
        late = asyncio.create_task(client.put(URL, json={"night_percent": "20"}, headers=owner))
        await asyncio.sleep(0.5)
        assert not late.done(), "الحفظُ الثاني لم ينتظر قفلَ الصفّ"
        await holding.commit()
    answer = await asyncio.wait_for(late, timeout=20)
    assert answer.status_code == 200, answer.text

    async with session_factory() as session:
        trail = [
            row.details["changes"]["night_percent"]
            for row in (
                await session.scalars(
                    select(AdminAuditLog)
                    .where(AdminAuditLog.entity_type == "surcharge_rule")
                    .order_by(AdminAuditLog.created_at)
                )
            ).all()
            if "night_percent" in ((row.details or {}).get("changes") or {})
        ]
    assert len(trail) == 2, trail
    assert Decimal(str(trail[1]["before"])) == Decimal(str(trail[0]["after"])), trail
    assert Decimal(str(trail[1]["after"])) == Decimal("20")
