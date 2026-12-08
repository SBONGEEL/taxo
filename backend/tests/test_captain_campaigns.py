"""**قرارُ المالك «ب» ومُنشئُ حملات الكباتن** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السادس، SPEC §١٤٨).

* **البداية**: من اعتُمد قبل الإطلاق تبدأ منحتُه يومَ اعتماده **ولا أقدمَ من `grants_from`** (منتصفُ ليله بتوقيت الدولة).
* **النهاية**: آخرُ دقيقةٍ من نهاية الحملة بتوقيت الدولة — والاشتراكُ ينتهي عندها تماماً.
* **لا يُقصَّر أحد**: تغطيةٌ أبعدُ تبقى بلا اشتراكٍ جديد، ونافذةٌ قائمةٌ تُمدّ ولا تُقصَّر، والاشتراكُ الجديدُ يبدأ بعد التغطية.
* **ومسحان متزامنان يمنحان مرّةً** — قفلُ صفِّ الكابتن.
* **الصلاحيّات**: القيمُ والتفعيلُ والمنحُ لـ«مال الحملات» (والمالك)، والتسويقُ يكتب النصوصَ والجمهور.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from app.models.driver import Driver
from app.models.enums import CountryCode, PaymentMethod
from app.models.launch_campaign import LaunchCampaignGrant
from app.models.subscription import DriverSubscription
from app.services import launch_campaign
from tests.conftest import _staff_headers
from tests.helpers import DRIVER, approved_driver, ensure_plan

#: **هذه الوحدةُ تضبط الحملةَ بنفسها** — فلا يُثبَّت يومُ الإطلاق في الماضي
CAMPAIGN_DEFAULTS = True

PHONES = iter(f"07922223{n:02d}" for n in range(10, 99))
PLATES = iter(f"AMM-{n}" for n in range(5100, 5199))


async def _driver(client: AsyncClient, session_factory, *, approved_at: datetime, subscribed: bool = False) -> uuid.UUID:
    made = await approved_driver(
        client, session_factory, {**DRIVER, "phone": next(PHONES)}, plate_number=next(PLATES), subscribed=subscribed
    )
    async with session_factory() as session:
        row = await session.get(Driver, made["driver_id"])
        row.first_approved_at = approved_at
        await session.commit()
    return made["driver_id"]


async def _arm(session_factory, *, grants_from: date, ends_on: date, launch: date) -> None:
    """**حملةٌ مشتعلةٌ قبل إطلاقها** بنهايةٍ وأقدمِ بداية — كحال الأردن على الإنتاج."""
    async with session_factory() as session:
        campaign = await launch_campaign.get(session, CountryCode.JO)
        campaign.is_enabled = True
        campaign.launch_date = launch
        campaign.grants_from = grants_from
        campaign.pre_launch_ends_on = ends_on
        await session.commit()


async def _grant(session_factory, driver_id: uuid.UUID) -> LaunchCampaignGrant | None:
    async with session_factory() as session:
        return await session.scalar(select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == driver_id))


async def _promos(session_factory, driver_id: uuid.UUID) -> list[DriverSubscription]:
    async with session_factory() as session:
        return list(
            (
                await session.scalars(
                    select(DriverSubscription)
                    .where(DriverSubscription.driver_id == driver_id, DriverSubscription.payment_method == PaymentMethod.PROMO)
                    .order_by(DriverSubscription.starts_at)
                )
            ).all()
        )


async def test_start_is_approval_day_not_before_floor_and_end_is_campaign_end(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await ensure_plan(session_factory)
    today = date.today()
    await _arm(session_factory, grants_from=today - timedelta(days=10), ends_on=today + timedelta(days=60), launch=today + timedelta(days=30))
    now = datetime.now(UTC)
    old = await _driver(client, session_factory, approved_at=now - timedelta(days=20))
    recent = await _driver(client, session_factory, approved_at=now - timedelta(days=2))
    async with session_factory() as session:
        campaign = await launch_campaign.get(session, CountryCode.JO)
        floor = await launch_campaign._floor_at(session, campaign)
        target = await launch_campaign.pre_ends_at(session, campaign)

    # **عند الاعتماد** — بلا زرّ
    async with session_factory() as session:
        await launch_campaign.on_approval(session, driver=await session.get(Driver, old))
        await session.commit()
    grant = await _grant(session_factory, old)
    assert grant is not None and grant.kind == "pre"
    assert grant.starts_at == floor  # **لا أقدمَ من أقدمِ بداية**
    assert grant.ends_at == target
    [sub] = await _promos(session_factory, old)
    assert sub.expires_at == target and sub.amount_paid == Decimal("0.000")
    assert sub.commission_percent_at_purchase == Decimal("0")

    # **والمعتمدُ قبلها يلحقه المسح** — من يوم اعتماده
    async with session_factory() as session:
        done = await launch_campaign.sweep(session)
        await session.commit()
    assert done["JO"] == 1
    grant = await _grant(session_factory, recent)
    async with session_factory() as session:
        approved = (await session.get(Driver, recent)).first_approved_at
    assert grant.starts_at == approved and grant.ends_at == target
    [sub] = await _promos(session_factory, recent)
    assert sub.expires_at == target

    # **والمسحُ الثاني لا يكتب شيئاً**
    async with session_factory() as session:
        assert await launch_campaign.sweep(session) == {}
        await session.commit()
    async with session_factory() as session:
        logged = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "launch_campaign_grant")
        )
    assert logged == 2

    # **العدّادُ = الأيّامُ إلى نهاية الحملة**
    view = (await client.get("/admin/launch-campaign", params={"country_code": "JO"}, headers=await _staff_headers("admin", "+962790000031", "مشرف"))).json()
    assert view["days_left"] == -(-int((target - datetime.now(UTC)).total_seconds()) // 86400)
    assert view["grants_from"] == (today - timedelta(days=10)).isoformat()


async def test_no_one_is_shortened(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    await ensure_plan(session_factory)
    today = date.today()
    await _arm(session_factory, grants_from=today - timedelta(days=10), ends_on=today + timedelta(days=60), launch=today + timedelta(days=30))
    now = datetime.now(UTC)
    far = await _driver(client, session_factory, approved_at=now - timedelta(days=3))
    early_end = await _driver(client, session_factory, approved_at=now - timedelta(days=4))
    async with session_factory() as session:
        campaign = await launch_campaign.get(session, CountryCode.JO)
        target = await launch_campaign.pre_ends_at(session, campaign)
    # **اشتراكٌ أبعدُ من النهاية** بالبابِ الواحد: نمنحه ثمّ نمدّه أبعدَ منها — فيبقى كما هو بلا اشتراكٍ جديد
    async with session_factory() as session:
        await launch_campaign.on_approval(session, driver=await session.get(Driver, far))
        await session.commit()
    beyond = target + timedelta(days=40)
    async with session_factory() as session:
        grant = await session.scalar(select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == far))
        sub = await session.get(DriverSubscription, grant.subscription_id)
        sub.expires_at = beyond
        grant.ends_at = beyond
        # **ونافذةٌ قديمةٌ أقصرُ وأبدأُ متأخّرةً** لكابتنٍ آخر — تُمدّ وتُبكَّر ولا تُقصَّر
        session.add(
            LaunchCampaignGrant(
                driver_id=early_end, country_code=CountryCode.JO, kind="pre", subscription_id=None,
                starts_at=now + timedelta(days=1), ends_at=now + timedelta(days=5),
            )
        )
        await session.commit()

    async with session_factory() as session:
        await launch_campaign.sweep(session)
        await session.commit()
    kept = await _grant(session_factory, far)
    assert kept.ends_at == beyond  # **لا يُقصَّر**
    assert [s.expires_at for s in await _promos(session_factory, far)] == [beyond]

    extended = await _grant(session_factory, early_end)
    async with session_factory() as session:
        approved = (await session.get(Driver, early_end)).first_approved_at
    assert extended.starts_at == approved and extended.ends_at == target
    [sub] = await _promos(session_factory, early_end)
    assert sub.expires_at == target


async def test_launch_values_need_campaign_money_and_texts_do_not(
    client: AsyncClient, admin_headers: dict, owner_headers: dict, jordan_settings: None
) -> None:
    denied = await client.patch(
        "/admin/launch-campaign", params={"country_code": "JO"}, json={"post_launch_free_days": 9}, headers=admin_headers
    )
    assert denied.status_code == 403, denied.text
    texts = await client.patch(
        "/admin/launch-campaign", params={"country_code": "JO"},
        json={"name": "حملة الإطلاق الكبرى", "texts": {"countdown_ar": "باقي {days} يوماً"}}, headers=admin_headers,
    )
    assert texts.status_code == 200, texts.text
    body = texts.json()
    assert body["name"] == "حملة الإطلاق الكبرى" and body["countdown"] == f"باقي {body['days_left']} يوماً"
    refused = await client.patch(
        "/admin/launch-campaign", params={"country_code": "JO"}, json={"texts": {"unknown": "x"}}, headers=admin_headers
    )
    assert refused.status_code in (400, 422), refused.text
    allowed = await client.patch(
        "/admin/launch-campaign", params={"country_code": "JO"}, json={"post_launch_free_days": 9, "max_stacked": 2},
        headers=owner_headers,
    )
    assert allowed.status_code == 200 and allowed.json()["post_launch_free_days"] == 9


async def _marketer(client: AsyncClient, admin_headers: dict) -> dict:
    marketer = await _staff_headers("admin", "+962790000041", "موظّف حملات")
    listed = (await client.get("/admin/permissions", headers=admin_headers)).json()
    target = next(row for row in listed if row["name"] == "موظّف حملات")
    granted = await client.put(
        f"/admin/permissions/{target['user_id']}", json={"permissions": ["marketing.manage"]}, headers=admin_headers
    )
    assert granted.status_code == 200, granted.text
    return marketer


async def test_builder_drafts_permissions_grant_without_shortening_and_copy(
    client: AsyncClient, admin_headers: dict, owner_headers: dict, jordan_settings: None, session_factory
) -> None:
    await ensure_plan(session_factory)
    marketer = await _marketer(client, admin_headers)
    assert (await client.get("/admin/captain-campaigns/access", headers=marketer)).json() == {"money": False}

    made = await client.post(
        "/admin/captain-campaigns",
        json={"country_code": "JO", "name": "عودةُ الشتاء", "audience": "all_approved", "texts": {"banner_ar": "عُد إلينا"}},
        headers=marketer,
    )
    assert made.status_code == 201, made.text
    row = made.json()
    assert row["status"] == "draft" and row["free_days"] is None and row["tracking_code"]
    # **القيمُ والتفعيلُ ليست للتسويق**
    assert (await client.patch(f"/admin/captain-campaigns/{row['id']}", json={"free_days": 10}, headers=marketer)).status_code == 403
    assert (await client.post(f"/admin/captain-campaigns/{row['id']}/status", json={"status": "active"}, headers=marketer)).status_code == 403
    assert (await client.patch(f"/admin/captain-campaigns/{row['id']}", json={"name": "عودةُ الشتاء ٢"}, headers=marketer)).status_code == 200

    # **المالكُ يضع الميزةَ ويفعّل**
    set_ = await client.patch(
        f"/admin/captain-campaigns/{row['id']}",
        json={"free_days": 10, "commission_mode": "zero", "starts_on": date.today().isoformat(),
              "ends_on": (date.today() + timedelta(days=20)).isoformat()},
        headers=owner_headers,
    )
    assert set_.status_code == 200, set_.text
    active = await client.post(f"/admin/captain-campaigns/{row['id']}/status", json={"status": "active"}, headers=owner_headers)
    assert active.status_code == 200 and active.json()["status"] == "active"

    # **كابتنٌ باشتراكٍ مدفوعٍ قائم** — أيّامُ الحملة تُضاف بعده ولا تقصّره
    paid = await _driver(client, session_factory, approved_at=datetime.now(UTC) - timedelta(days=30), subscribed=True)
    preview = (await client.get(f"/admin/captain-campaigns/{row['id']}/preview", headers=marketer)).json()
    assert preview["eligible"] == 1 and preview["would_grant"] == 1 and "name" not in str(preview)
    async with session_factory() as session:
        before = await session.scalar(
            select(func.max(DriverSubscription.expires_at)).where(DriverSubscription.driver_id == paid)
        )
    assert (await client.post(f"/admin/captain-campaigns/{row['id']}/grants", json={"driver_id": str(paid)}, headers=marketer)).status_code == 403
    granted = await client.post(f"/admin/captain-campaigns/{row['id']}/grants", json={"driver_id": str(paid)}, headers=owner_headers)
    assert granted.status_code == 201, granted.text
    [sub] = await _promos(session_factory, paid)
    assert sub.starts_at >= before and sub.expires_at - sub.starts_at == timedelta(days=10)
    assert sub.amount_paid == Decimal("0.000") and sub.commission_percent_at_purchase == Decimal("0")
    again = await client.post(f"/admin/captain-campaigns/{row['id']}/grants", json={"driver_id": str(paid)}, headers=owner_headers)
    assert again.status_code == 409, again.text

    results = (await client.get(f"/admin/captain-campaigns/{row['id']}/results", headers=marketer)).json()
    assert results["granted"] == 1 and results["by_source"] == {"manual": 1}

    # **حدُّ التراكب** — حملةٌ ثانيةٌ والحدُّ واحد ⇐ يُعدّ فوقه ولا يُمنح
    second = (await client.post(f"/admin/captain-campaigns/{row['id']}/copy", headers=marketer)).json()
    assert second["status"] == "draft" and second["name"].startswith("نسخة من") and second["free_days"] == 10
    assert second["tracking_code"] != row["tracking_code"]
    await client.post(f"/admin/captain-campaigns/{second['id']}/status", json={"status": "active"}, headers=owner_headers)
    capped = (await client.get(f"/admin/captain-campaigns/{second['id']}/preview", headers=owner_headers)).json()
    assert capped["over_stack_limit"] == 1 and capped["would_grant"] == 0
    blocked = await client.post(f"/admin/captain-campaigns/{second['id']}/grants", json={"driver_id": str(paid)}, headers=owner_headers)
    assert blocked.status_code == 409

    async with session_factory() as session:
        audits = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "captain_campaign_grant")
        )
    assert audits == 1
