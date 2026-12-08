"""**نهايةُ حملة الإطلاق بتاريخ** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٢١، SPEC §١٣٤).

* **المعاينةُ لا تكتب** — تعدّ المعتمَدين قبل الإطلاق، والمنحَ التي تُمدّ، والتي تبقى.
* **المحاذاةُ للمالك وحدَه، ولا تقصّر أحداً**: ما ينتهي قبل التاريخ يُمدّ إليه، وما بعده يبقى بحاله.
* **والشريطُ بالتاريخ لا بـ«60»**، والإعفاءُ من العمولة ينتهي بنهاية الحملة.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.launch_campaign import LaunchCampaignGrant
from app.models.subscription import DriverSubscription
from app.services import launch_campaign
from tests.conftest import _staff_headers
from tests.helpers import DRIVER, approved_driver, ensure_plan

#: الحملةُ بإعداداتها المبدئيّة — لا يُثبَّت يومُ إطلاقٍ في الماضي
CAMPAIGN_DEFAULTS = True

END = date(2027, 1, 31)


async def _owner() -> dict:
    return await _staff_headers("owner", "+962790000077", "المالك")


async def test_preview_writes_nothing_align_extends_and_never_shortens(
    client: AsyncClient, admin_headers: dict, owner_headers: dict, jordan_settings: None, session_factory
) -> None:
    await ensure_plan(session_factory)
    launch = date.today() - timedelta(days=1)
    made = await client.patch(
        "/admin/launch-campaign", params={"country_code": "JO"},
        json={"is_enabled": True, "launch_date": launch.isoformat(), "pre_launch_free_days": 10}, headers=owner_headers,
    )
    assert made.status_code == 200, made.text
    short = await approved_driver(client, session_factory, subscribed=False)
    long_ = await approved_driver(
        client, session_factory, {**DRIVER, "phone": "0792222299"}, plate_number="AMM-4243", subscribed=False
    )
    async with session_factory() as session:
        start = await launch_campaign.launch_at(session, await launch_campaign.get(session, CountryCode.JO))
        for d in (short, long_):
            row = await session.get(Driver, d["driver_id"])
            row.first_approved_at = start - timedelta(days=3)
        await session.commit()
    async with session_factory() as session:
        await launch_campaign.sweep(session, now=start + timedelta(hours=1))
        await session.commit()
    # **واحدةٌ أطولُ من النهاية بيد المشرف** — يجب أن تبقى كما هي
    far = datetime(2027, 3, 1, tzinfo=UTC)
    async with session_factory() as session:
        grant = await session.scalar(select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == long_["driver_id"]))
        grant.ends_at = far
        sub = await session.get(DriverSubscription, grant.subscription_id)
        sub.expires_at = far
        await session.commit()

    owner = await _owner()
    # **المشرفُ لا يحاذي ولا يعاين** — للمالك وحدَه
    denied = await client.post(
        "/admin/launch-campaign/align", params={"country_code": "JO"}, json={"ends_on": END.isoformat()}, headers=admin_headers
    )
    assert denied.status_code == 403, denied.text

    preview = await client.post(
        "/admin/launch-campaign/align/preview", params={"country_code": "JO"}, json={"ends_on": END.isoformat()}, headers=owner
    )
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert (body["approved_before_launch"], body["to_extend"], body["kept"]) == (2, 1, 1)
    # **آخرُ دقيقةٍ من ٣١/١ بتوقيت عمّان** = ٢١:٠٠ بـUTC
    assert body["target"].startswith("2027-01-31T21:00:00")
    async with session_factory() as session:
        campaign = await launch_campaign.get(session, CountryCode.JO)
        assert campaign.pre_launch_ends_on is None  # **المعاينةُ لم تكتب**

    applied = await client.post(
        "/admin/launch-campaign/align", params={"country_code": "JO"}, json={"ends_on": END.isoformat()}, headers=owner
    )
    assert applied.status_code == 200, applied.text
    target = datetime(2027, 1, 31, 21, 0, tzinfo=UTC)
    async with session_factory() as session:
        g_short = await session.scalar(select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == short["driver_id"]))
        g_long = await session.scalar(select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == long_["driver_id"]))
        assert g_short.ends_at == target
        assert (await session.get(DriverSubscription, g_short.subscription_id)).expires_at == target
        assert g_long.ends_at == far  # **لا يُقصَّر أحد**
        assert (await session.get(DriverSubscription, g_long.subscription_id)).expires_at == far
        logged = await session.scalar(
            select(AdminAuditLog).where(AdminAuditLog.entity_type == "launch_campaign").order_by(AdminAuditLog.created_at.desc())
        )
        assert logged.details["extended"] == 1 and logged.details["kept"] == 1
        assert logged.details["changes"]["pre_launch_ends_on"]["to"] == "2027-01-31"

        # **الإعفاءُ ينتهي بنهاية الحملة لا بعد ٦٠ يوماً من الإطلاق**
        driver = await session.get(Driver, short["driver_id"])
        assert await launch_campaign.pre_ends_at(session, await launch_campaign.get(session, CountryCode.JO)) == target

    # **الشريطُ بالتاريخ، والأيّامُ الباقيةُ حقيقيّة**
    view = (await client.get("/admin/launch-campaign", params={"country_code": "JO"}, headers=admin_headers)).json()
    assert "60" not in view["banner"] and "31/1/2027" in view["banner"]
    assert view["ends_on"] == "2027-01-31" and view["days_left"] >= 1


async def test_an_end_before_launch_is_rejected(client: AsyncClient, jordan_settings: None) -> None:
    owner = await _owner()
    bad = await client.post(
        "/admin/launch-campaign/align/preview", params={"country_code": "JO"}, json={"ends_on": "2026-01-01"}, headers=owner
    )
    assert bad.status_code == 422, bad.text
