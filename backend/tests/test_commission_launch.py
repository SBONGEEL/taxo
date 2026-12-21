"""**العمولةُ والإطلاق في مكانٍ واحد** (أمرُ المالك ٢٠٢٦-١٢-٢١ الثاني، البند ٢).

* **تاريخُ البدء المحسوبُ = ما تحكم به الرحلة** — في الحالات الأربع (مطفأة، بلا إعفاء، حملةٌ مطفأة، حملةٌ مشتعلة)، ومقيسٌ على
  `commission_percent_of_driver` لا مكتوبٌ بجانبه.
* **المعاينةُ لا تكتب**، وتقول التغيّراتِ وتحذّر من المِنح المجّانيّة عند الإشعال.
* **الحفظُ للمالك وحدَه**، معاملةً واحدة بقيود التدقيق؛ و«مطفأةٌ بنسبةٍ محفوظة» تبقى النسبةَ وتُسقط التحصيل.
"""

from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.services import commission_launch, settings_service
from tests.conftest import _owner_headers
from tests.helpers import approved_driver, ensure_plan

CAMPAIGN_DEFAULTS = True

TODAY = date(2026, 12, 21)
LAUNCH = date(2027, 1, 1)


def _calc(**over):
    base = dict(
        country="LY", commission_enabled=True, commission_percent=Decimal("4.00"), applies_to="all_rides",
        campaign_enabled=False, zero_commission=True, launch_date=LAUNCH, pre_launch_ends_on=None,
        pre_launch_free_days=60, post_launch_free_days=7, today=TODAY,
    )
    base.update(over)
    return commission_launch.compute(**base)


def test_off_charges_nobody_and_keeps_the_percent() -> None:
    row = _calc(commission_enabled=False)
    assert row.starts_for_pre_launch is None and row.starts_after_approval_days is None
    assert not row.charging_now and "4٪" in row.summary and "مطفأة" in row.summary


def test_no_zero_commission_charges_from_today() -> None:
    row = _calc(zero_commission=False)
    assert row.starts_for_pre_launch == TODAY and row.starts_after_approval_days == 0 and row.charging_now


def test_campaign_off_means_launch_day_for_everyone() -> None:
    row = _calc()
    assert row.starts_for_pre_launch == LAUNCH and row.nobody_before == LAUNCH and not row.charging_now


def test_campaign_on_uses_its_end_and_post_days() -> None:
    row = _calc(campaign_enabled=True, pre_launch_ends_on=date(2027, 1, 31))
    assert row.pre_free_until == date(2027, 1, 31)
    assert row.starts_for_pre_launch == date(2027, 2, 1) and row.starts_after_approval_days == 7
    # **بالأيّام إن لم تُضبط نهاية**: ستّون يوماً من يوم الإطلاق ⇐ آخرُها ١/٣
    assert _calc(campaign_enabled=True).pre_free_until == LAUNCH + timedelta(days=59)


async def _owner() -> dict:
    return await _owner_headers("+962790000077", "المالك")


async def test_preview_writes_nothing_apply_is_owner_only_and_audited(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, session_factory
) -> None:
    await ensure_plan(session_factory)
    owner = await _owner()
    denied = await client.get("/admin/commission-launch", params={"country_code": "JO"}, headers=admin_headers)
    assert denied.status_code == 403, denied.text

    now = await client.get("/admin/commission-launch", params={"country_code": "JO"}, headers=owner)
    assert now.status_code == 200, now.text
    body = {"commission_enabled": True, "commission_percent": "4.00", "zero_commission": False}
    seen = await client.post("/admin/commission-launch/preview", params={"country_code": "JO"}, json=body, headers=owner)
    assert seen.status_code == 200, seen.text
    plan = seen.json()
    assert plan["after"]["commission_enabled"] and plan["after"]["charging_now"]
    assert any("مفتاحُ العمولة" in line or "النسبة" in line for line in plan["changes"])
    assert any("من لحظة الحفظ" in line for line in plan["warnings"])
    async with session_factory() as session:
        setting = await settings_service.get_or_create_commission(session, CountryCode.JO)
        assert setting.commission_enabled is now.json()["commission_enabled"]  # **المعاينةُ لم تكتب**

    done = await client.post("/admin/commission-launch", params={"country_code": "JO"}, json=body, headers=owner)
    assert done.status_code == 200, done.text
    assert done.json()["commission_enabled"] and Decimal(done.json()["commission_percent"]) == Decimal("4.00")
    async with session_factory() as session:
        audits = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type.in_(("commission_setting", "launch_campaign")))
        )
        assert audits >= 1

    # **«مطفأةٌ بنسبةٍ محفوظة»**: الإطفاءُ يُبقي ٤٪ في الإعداد ويُسقط التحصيل
    off = await client.post(
        "/admin/commission-launch", params={"country_code": "JO"}, json={"commission_enabled": False}, headers=owner
    )
    assert off.status_code == 200, off.text
    assert not off.json()["commission_enabled"] and Decimal(off.json()["commission_percent"]) == Decimal("4.00")
    assert off.json()["starts_for_pre_launch"] is None


async def test_lighting_the_campaign_warns_about_free_grants(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await ensure_plan(session_factory)
    driver = await approved_driver(client, session_factory, subscribed=False)
    async with session_factory() as session:
        row = await session.get(Driver, driver["driver_id"])
        row.first_approved_at = row.first_approved_at or row.created_at
        await session.commit()
    owner = await _owner()
    launch = (date.today() + timedelta(days=30)).isoformat()
    seen = await client.post(
        "/admin/commission-launch/preview", params={"country_code": "JO"},
        json={"campaign_enabled": True, "launch_date": launch}, headers=owner,
    )
    assert seen.status_code == 200, seen.text
    plan = seen.json()
    assert plan["after"]["approved_before_launch"] >= 1
    assert any("اشتراكاً مجّانيّاً" in line for line in plan["warnings"]), plan["warnings"]
