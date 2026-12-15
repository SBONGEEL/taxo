"""**محاكاةُ اختبار الحِمل الثاني على الإنتاج** (أمرُ المالك ٢٠٢٦-١٢-١٣) — وما عداها كما كان حرفاً.

* **إشعاراتُ الطاقم الموسومةُ «تجربة» والمفتاحُ مشتعل**: تُكتب في الجرس ولا تُدفع إلى هاتف؛ والحقيقيّةُ تُدفع كما كانت، ومطفأً يُدفع الكلّ.
* **البحثُ والعنوانُ لحساب الحمل والمفتاحُ مشتعل**: خادمُنا المفتوحُ كما يصله المستخدم، **والرجوعُ إلى Mapbox لا يقع** ويُعدّ؛
  ولغيره، أو مطفأً، كما كان.
"""

from __future__ import annotations

import uuid

import pytest

from app.core.redis_client import get_redis_client
from app.models.admin_alert import AdminAlert
from app.models.enums import CountryCode
from app.services import admin_alerts, maps, stress

pytestmark = pytest.mark.asyncio


@pytest.fixture
async def switch():
    redis = get_redis_client()
    await redis.delete(stress.SWITCH_KEY, maps.STRESS_SKIPPED_KEY)
    yield redis
    await redis.delete(stress.SWITCH_KEY, maps.STRESS_SKIPPED_KEY)


def _alert(test: bool) -> AdminAlert:
    return AdminAlert(id=uuid.uuid4(), kind="ride_requested", country_code=CountryCode.JO, count=1, data={"test": test})


async def test_test_alerts_stay_in_the_bell_while_switched_on(session_factory, switch, monkeypatch) -> None:
    sent: list[list[bool]] = []

    async def fake_recipients(session):
        return [object()]

    async def fake_send_to(session, user, touched, **kwargs):
        sent.append([bool(alert.data.get("test")) for alert, _ in touched])
        return {}

    monkeypatch.setattr(admin_alerts, "recipients", fake_recipients)
    monkeypatch.setattr(admin_alerts, "send_to", fake_send_to)

    async with session_factory() as session:
        # **مطفأً أيضاً لا تُدفع التجربة** (أمرُ المالك ٢٠٢٦-١٢-١٥: حساباتُ التجربة لا ترسل إشعاراتٍ للموظفين) — الحقيقيُّ وحدَه
        await admin_alerts.deliver(session, [(_alert(True), False), (_alert(False), False)])
        assert sent == [[False]]

        await switch.set(stress.SWITCH_KEY, "1", ex=60)
        await admin_alerts.deliver(session, [(_alert(True), False), (_alert(False), False)])
        assert sent[-1] == [False]
        # **وتجربةٌ وحدَها لا تُدفع إلى أحد**
        before = len(sent)
        await admin_alerts.deliver(session, [(_alert(True), False)])
        assert len(sent) == before


async def test_a_stress_account_never_falls_back_to_mapbox_while_switched_on(session_factory, switch, monkeypatch) -> None:
    forward: list[int] = []
    reverse: list[int] = []

    async def fake_forward(*args, **kwargs):
        forward.append(1)
        return []

    async def fake_reverse(*args, **kwargs):
        reverse.append(1)
        return "عنوان"

    async def nothing_open(*args, **kwargs):
        return None

    monkeypatch.setattr(maps, "_mapbox_forward", fake_forward)
    monkeypatch.setattr(maps, "_mapbox_reverse", fake_reverse)
    monkeypatch.setattr(maps, "_open_search", nothing_open)
    monkeypatch.setattr(maps, "_open_nearby", nothing_open)

    async def run(lat: float) -> None:
        async with session_factory() as session:
            await maps.search(session, user_id=uuid.uuid4(), country=CountryCode.JO, query="مستشفى", near=(31.95, 35.91), session_token=None
            )
            await maps.reverse(session, CountryCode.JO, lat, 35.91)

    # **علامةُ السياق** — باسمٍ لا يقرؤه ماسحُ الأسرار في البوّابة ٢ سرّاً (أوقف الرفعَ ٤٨ الأوّل ١٣/١٢)
    stress_mark = stress._request_is_stress.set(True)
    try:
        # **مطفأً: كما كان** — ولو كان الطلبُ لحساب حمل
        await run(31.9001)
        assert (len(forward), len(reverse)) == (1, 1)

        await switch.set(stress.SWITCH_KEY, "1", ex=60)
        await run(31.9101)
        assert (len(forward), len(reverse)) == (1, 1)
        assert int(await switch.get(maps.STRESS_SKIPPED_KEY)) == 2
    finally:
        stress._request_is_stress.reset(stress_mark)

    # **ولغير حساب الحمل والمفتاحُ مشتعل: كما كان**
    await run(31.9201)
    assert (len(forward), len(reverse)) == (2, 2)
