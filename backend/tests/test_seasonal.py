"""**وضعُ الثلج في الافتتاحيّة** (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً) — `services/seasonal.py` وبابُه.

ما يُمسك: **مطفأٌ بلا صفّ** في اللوحة وفي `/config`، والحفظُ بقيد تدقيق، والتاريخان (اختياريّان، والانتهاءُ لا يسبق البدء)،
**ووصولُه إلى `/config`** — الطريقُ الذي تقرأ منه التطبيقاتُ الثلاثة؛ وقاعدةُ «مشتعلٌ واليومُ بين التاريخين» نفسُها التي يطبّقها
سطرُ الإقلاع.
"""

from __future__ import annotations

from datetime import date

from httpx import AsyncClient
from sqlalchemy import delete, select

from app.models.audit import AdminAuditLog
from app.models.seasonal_setting import SeasonalSetting
from app.services import seasonal


async def _clear(session_factory) -> None:
    async with session_factory() as session:
        await session.execute(delete(SeasonalSetting))
        await session.commit()


def test_the_window_rule_matches_the_boot_line() -> None:
    off = {"enabled": False, "starts_on": None, "ends_on": None}
    assert not seasonal.is_active(off, date(2026, 12, 20))
    on = {"enabled": True, "starts_on": None, "ends_on": None}
    assert seasonal.is_active(on, date(2026, 12, 20))
    window = {"enabled": True, "starts_on": "2026-12-15", "ends_on": "2027-02-28"}
    assert not seasonal.is_active(window, date(2026, 12, 14))
    assert seasonal.is_active(window, date(2026, 12, 15))  # الطرفان شاملان
    assert seasonal.is_active(window, date(2027, 2, 28))
    assert not seasonal.is_active(window, date(2027, 3, 1))
    assert seasonal.is_active({"enabled": True, "starts_on": "2026-12-15", "ends_on": None}, date(2027, 6, 1))
    assert not seasonal.is_active({"enabled": True, "starts_on": None, "ends_on": "2026-12-01"}, date(2026, 12, 2))


async def test_off_by_default_saved_audited_and_reaches_config(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    await _clear(session_factory)
    # **بلا صفٍّ = مطفأ** في اللوحة وفي `/config`
    read = await client.get("/admin/seasonal/snow", headers=admin_headers)
    assert read.status_code == 200
    assert read.json()["enabled"] is False and read.json()["starts_on"] is None and read.json()["ends_on"] is None
    config = await client.get("/config")
    assert config.json()["seasonal"]["snow"] == {"enabled": False, "starts_on": None, "ends_on": None}

    # **الانتهاءُ لا يسبق البدء**
    bad = await client.put(
        "/admin/seasonal/snow",
        json={"enabled": True, "starts_on": "2027-02-28", "ends_on": "2026-12-15"},
        headers=admin_headers,
    )
    assert bad.status_code == 422

    saved = await client.put(
        "/admin/seasonal/snow",
        json={"enabled": True, "starts_on": "2026-12-15", "ends_on": "2027-02-28"},
        headers=admin_headers,
    )
    assert saved.status_code == 200
    body = saved.json()
    assert body["enabled"] is True and body["starts_on"] == "2026-12-15" and body["ends_on"] == "2027-02-28"
    assert body["updated_at"] is not None
    assert body["history"][0]["before"]["enabled"] is False
    assert body["history"][0]["after"] == {"enabled": True, "starts_on": "2026-12-15", "ends_on": "2027-02-28"}

    # **يصل الحيَّ** — ولكلِّ دولة، فهو عامٌّ لا لدولة
    for params in ({}, {"country_code": "JO"}):
        config = await client.get("/config", params=params)
        assert config.json()["seasonal"]["snow"] == {"enabled": True, "starts_on": "2026-12-15", "ends_on": "2027-02-28"}

    # **والإطفاءُ يمحو التاريخين إن أُرسلا فارغين** — حفظٌ كاملٌ لا دمج
    off = await client.put("/admin/seasonal/snow", json={"enabled": False}, headers=admin_headers)
    assert off.status_code == 200 and off.json()["enabled"] is False and off.json()["starts_on"] is None

    async with session_factory() as session:
        rows = list(await session.scalars(select(SeasonalSetting)))
        log = await session.scalar(
            select(AdminAuditLog)
            .where(AdminAuditLog.entity_type == "seasonal_settings")
            .order_by(AdminAuditLog.created_at.desc())
        )
    assert len(rows) == 1 and rows[0].key == "snow"
    assert log is not None and log.actor_id is not None
    assert log.details["key"] == "snow" and log.details["after"]["enabled"] is False

    # **ولا أحدَ بلا صلاحيّة**
    assert (await client.get("/admin/seasonal/snow")).status_code == 401
    assert (await client.put("/admin/seasonal/snow", json={"enabled": True})).status_code == 401
    await _clear(session_factory)
