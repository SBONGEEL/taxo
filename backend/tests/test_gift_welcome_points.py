"""**نقاطُ فتح الحساب وسجلُّ الإعدادات** (أمرُ المالك ٢٠/١٢ «نقاط الهدايا: احسب وطبّق»).

ما يُثبت، كلٌّ باختبار:
- **نقاطُ فتح الحساب مرّةً واحدةً بعد أوّل رحلةٍ مدفوعة** — للراكب وللكابتن، ولا تُكسب بالتسجيل وحدَه، ولا يكسبها حسابٌ قديمٌ برحلته التالية.
- **راكبٌ وكابتنٌ على جهازٍ واحدٍ لا يكسبانها** (تنبيهٌ للإدارة).
- **لوحةٌ لا تعرف الحقلَ لا تُطفئه**، **وسجلُّ الإعدادات** يعيد ما كانت عليه قبل كلِّ تعديل (لمقارنة «حاسبة الهدايا»).
- **والنقاطُ الجديدة للرحلة** (٤٠ للراكب و١٥ للكابتن) تُكسب كما ضُبطت.
"""

from __future__ import annotations

import uuid
from datetime import timedelta

from httpx import AsyncClient
from sqlalchemy import select, update

from app.models.device_login import DeviceLogin
from app.models.enums import CountryCode
from app.models.gift_points import GiftPointsAlert, GiftPointsEntry
from app.models.ride import Ride
from app.services import gift_points
from tests.helpers import NEAR_PICKUP, OTHER_RIDER, approved_driver, bring_online, rider_session
from tests.test_gift_points import _on, _paid_ride, _sweep

NEW_RATES = {"rider_points_per_ride": 40, "captain_points_per_ride": 15, "package_points": 150}


async def _set(session_factory, **values) -> None:
    async with session_factory() as session:
        row = await gift_points.settings_for(session, CountryCode.JO)
        for key, value in values.items():
            setattr(row, key, value)
        await session.commit()


async def _entries(session_factory, user_id, kind: str) -> list[int]:
    async with session_factory() as session:
        rows = (await session.scalars(select(GiftPointsEntry).where(
            GiftPointsEntry.user_id == uuid.UUID(str(user_id)), GiftPointsEntry.kind == kind))).all()
    return [row.points for row in rows]


async def test_welcome_points_come_once_after_the_first_paid_ride_and_never_to_an_old_account(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _on(session_factory)
    await _set(session_factory, **NEW_RATES)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    old = await rider_session(client, OTHER_RIDER)
    first = await _paid_ride(client, old, driver, admin_headers, "wp-old")  # **قبل تشغيل نقاط الفتح** — حسابٌ له رحلة
    await _sweep(session_factory)
    assert await _entries(session_factory, old["user"]["id"], "welcome") == []
    # **رحلتُه الأولى قديمة** — خارج نافذة الكنس (ثلاثة أيّام)، كحسابٍ فُتح قبل تشغيل نقاط الفتح بأسبوع
    async with session_factory() as session:
        await session.execute(update(Ride).where(Ride.id == uuid.UUID(first["id"])).values(completed_at=Ride.completed_at - timedelta(days=10)))
        await session.commit()

    await _set(session_factory, welcome_points=150)
    rider = await rider_session(client)
    await _sweep(session_factory)
    assert await _entries(session_factory, rider["user"]["id"], "welcome") == [], "التسجيلُ وحدَه لا يكسب"

    await _paid_ride(client, rider, driver, admin_headers, "wp-1")
    await _sweep(session_factory)
    await _sweep(session_factory)
    assert await _entries(session_factory, rider["user"]["id"], "welcome") == [150], "مرّةً واحدة بعد أوّل رحلةٍ مدفوعة"
    assert await _entries(session_factory, rider["user"]["id"], "ride") == [40], "ونقاطُ الرحلة الجديدة للراكب"
    # **الكابتنُ قاد قبلها رحلةَ الحساب القديم** — فليست أوّلَ رحلةٍ له، ولا نقاطَ فتحٍ له
    assert await _entries(session_factory, driver["user_id"], "welcome") == []
    assert await _entries(session_factory, driver["user_id"], "ride") == [15, 15], "١٥ للكابتن عن كلِّ رحلة"

    await _paid_ride(client, old, driver, admin_headers, "wp-old-2")  # **الحسابُ القديمُ برحلته التالية** — لا فتح
    await _paid_ride(client, rider, driver, admin_headers, "wp-2")
    await _sweep(session_factory)
    assert await _entries(session_factory, old["user"]["id"], "welcome") == []
    assert await _entries(session_factory, rider["user"]["id"], "welcome") == [150]

    standing = (await client.get("/gift-points/me", params={"role": "rider"}, headers=rider["headers"])).json()
    assert standing["welcome_points"] == 150 and standing["welcome_earned"] is True
    assert standing["rider_points_per_ride"] == 40 and standing["captain_points_per_ride"] == 15


async def test_a_new_captain_earns_welcome_points_on_his_first_driven_ride(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _on(session_factory)
    await _set(session_factory, welcome_points=150)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    rider = await rider_session(client)
    await _paid_ride(client, rider, driver, admin_headers, "wp-cap")
    await _sweep(session_factory)
    assert await _entries(session_factory, driver["user_id"], "welcome") == [150]
    assert await _entries(session_factory, rider["user"]["id"], "welcome") == [150]


async def test_a_rider_and_captain_on_one_device_earn_no_welcome_points(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _on(session_factory)
    await _set(session_factory, welcome_points=150)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    rider = await rider_session(client)
    async with session_factory() as session:
        for user_id, app in ((rider["user"]["id"], "rider"), (driver["user_id"], "driver")):
            session.add(DeviceLogin(user_id=uuid.UUID(str(user_id)), device_id="same-phone-0001", app=app, secret_hash=uuid.uuid4().hex))
        await session.commit()
    await _paid_ride(client, rider, driver, admin_headers, "wp-dev")
    await _sweep(session_factory)
    assert await _entries(session_factory, rider["user"]["id"], "welcome") == []
    assert await _entries(session_factory, driver["user_id"], "welcome") == []
    async with session_factory() as session:
        kinds = (await session.scalars(select(GiftPointsAlert.kind))).all()
    assert "welcome_same_device" in kinds


async def test_a_panel_without_the_field_keeps_it_and_the_history_returns_each_earlier_state(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _on(session_factory)
    current = (await client.get("/admin/gift-points/settings", params={"country_code": "JO"}, headers=admin_headers)).json()
    assert current["welcome_points"] == 0
    body = {key: value for key, value in current.items() if key not in ("country_code", "currency", "enabled")}
    first = await client.put("/admin/gift-points/settings", params={"country_code": "JO"}, headers=admin_headers,
                             json={**body, "welcome_points": 150, "rider_points_per_ride": 40})
    assert first.status_code == 200, first.text
    stale = {key: value for key, value in body.items() if key != "welcome_points"}  # **لوحةٌ أقدمُ لا تعرف الحقل**
    second = await client.put("/admin/gift-points/settings", params={"country_code": "JO"}, headers=admin_headers,
                              json={**stale, "rider_points_per_ride": 40, "captain_points_per_ride": 15})
    assert second.status_code == 200 and second.json()["welcome_points"] == 150, "غيابُ الحقل لا يُطفئه"

    history = (await client.get("/admin/gift-points/settings/history", params={"country_code": "JO"}, headers=admin_headers)).json()
    assert len(history) == 2
    assert history[0]["values"]["captain_points_per_ride"] == current["captain_points_per_ride"]
    assert history[0]["values"]["welcome_points"] == 150 and history[0]["values"]["rider_points_per_ride"] == 40
    assert history[1]["values"]["welcome_points"] == 0 and history[1]["values"]["rider_points_per_ride"] == current["rider_points_per_ride"]
