"""**«منح هدية الحملة»** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، الأمرُ الثاني/٢).

* المنحُ يكتب اشتراكاً بصفر مالٍ وعمولةٍ صفر **ينتهي عند نهاية الحملة بتوقيت الدولة**، ونافذةَ منحةٍ حتى النهاية، وقيدَ تدقيق.
* **ومن يملكها لا يُكتب له شيء**، ولمستان معاً تكتبان مرّةً (قفلُ الكبتن قبل الفحص).
* **والمالكُ يتراجع** بلا حذف: الاشتراكُ يُلغى، والنافذةُ تنتهي.
"""

from __future__ import annotations

import asyncio
from collections import Counter
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from app.models.enums import CountryCode, SubscriptionStatus
from app.models.launch_campaign import LaunchCampaignGrant
from app.models.subscription import DriverSubscription
from app.services import launch_campaign
from tests.helpers import approved_driver, ensure_plan

END = datetime(2027, 2, 1, 0, 0, tzinfo=ZoneInfo("Asia/Amman")).astimezone(UTC)


async def _owner_headers(session_factory) -> dict[str, str]:
    """**مالكٌ بعاملٍ ثانٍ مؤكَّد** — كما يُلزَم (§٨٢-ب/٥)، نمطُ `test_gift_days_ambassador.py`."""
    from app.core.crypto import get_cipher
    from app.models.enums import UserRole
    from app.models.totp import UserTotp
    from app.models.user import User
    from app.models.user_role_grant import UserRoleGrant
    from app.services import token_service

    async with session_factory() as session:
        user = User(
            phone=None, name="مالك الاختبار", role=UserRole.ADMIN, country_code=CountryCode.JO,
            role_grants=[UserRoleGrant(role=UserRole.ADMIN), UserRoleGrant(role=UserRole.OWNER)],
        )
        session.add(user)
        await session.flush()
        session.add(UserTotp(
            user_id=user.id, secret_encrypted=get_cipher().encrypt({"secret": "JBSWY3DPEHPK3PXP"}),
            confirmed_at=datetime.now(UTC),
        ))
        await session.commit()
        tokens = await token_service.issue_token_pair(session, user)
    return {"Authorization": f"Bearer {tokens.access_token}"}


async def _campaign_on(session_factory) -> None:
    async with session_factory() as session:
        campaign = await launch_campaign.get(session, CountryCode.JO)
        campaign.is_enabled = True
        campaign.launch_date = date(2027, 1, 1)
        campaign.pre_launch_ends_on = date(2027, 1, 31)
        await session.commit()


async def _setup(client, session_factory):
    await ensure_plan(session_factory)
    await _campaign_on(session_factory)
    driver = await approved_driver(client, session_factory, subscribed=False)
    return driver["driver_id"], await _owner_headers(session_factory)


async def test_preview_then_grant_until_end_of_january_amman(client, jordan_settings, session_factory):
    driver_id, owner = await _setup(client, session_factory)
    view = (await client.get(f"/admin/drivers/{driver_id}/launch-gift", headers=owner)).json()
    assert view["status"] == "grantable" and view["current_end"] is None
    assert datetime.fromisoformat(view["new_end"]) == END

    response = await client.post(f"/admin/drivers/{driver_id}/launch-gift", json={"reason": "تجربة"}, headers=owner)
    assert response.status_code == 200, response.text
    async with session_factory() as session:
        subs = (await session.scalars(select(DriverSubscription).where(DriverSubscription.driver_id == driver_id))).all()
        assert len(subs) == 1
        assert subs[0].expires_at == END and subs[0].amount_paid == 0 and subs[0].commission_percent_at_purchase == 0
        grant = await session.scalar(select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == driver_id))
        assert grant is not None and grant.ends_at == END
        logged = (await session.scalars(select(AdminAuditLog).where(AdminAuditLog.entity_type == "launch_gift"))).all()
        assert len(logged) == 1 and logged[0].details["reason"] == "تجربة"

    again = (await client.get(f"/admin/drivers/{driver_id}/launch-gift", headers=owner)).json()
    assert again["status"] == "held" and again["undoable"] is True
    held = await client.post(f"/admin/drivers/{driver_id}/launch-gift", json={}, headers=owner)
    assert held.status_code == 409 and held.json()["code"] == "launch_gift_already_held"


async def test_two_taps_at_once_grant_once(client, jordan_settings, session_factory):
    driver_id, owner = await _setup(client, session_factory)

    async def tap():
        return (await client.post(f"/admin/drivers/{driver_id}/launch-gift", json={}, headers=owner)).status_code

    codes = await asyncio.wait_for(asyncio.gather(*(tap() for _ in range(3))), timeout=30)
    assert Counter(codes) == Counter({200: 1, 409: 2})
    async with session_factory() as session:
        count = await session.scalar(
            select(func.count()).select_from(DriverSubscription).where(DriverSubscription.driver_id == driver_id)
        )
        logged = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "launch_gift")
        )
    assert count == 1 and logged == 1


async def test_owner_undoes_without_deleting(client, jordan_settings, session_factory):
    driver_id, owner = await _setup(client, session_factory)
    assert (await client.post(f"/admin/drivers/{driver_id}/launch-gift", json={}, headers=owner)).status_code == 200
    undone = await client.post(f"/admin/drivers/{driver_id}/launch-gift/undo", json={"reason": "خطأ"}, headers=owner)
    assert undone.status_code == 200, undone.text
    assert undone.json()["status"] == "grantable" and undone.json()["undoable"] is False
    async with session_factory() as session:
        sub = await session.scalar(select(DriverSubscription).where(DriverSubscription.driver_id == driver_id))
        assert sub.status is SubscriptionStatus.CANCELLED
        grant = await session.scalar(select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == driver_id))
        assert grant.ends_at <= datetime.now(UTC) + timedelta(seconds=5)
    again = await client.post(f"/admin/drivers/{driver_id}/launch-gift/undo", json={}, headers=owner)
    assert again.status_code == 409 and again.json()["code"] == "launch_gift_nothing_to_undo"


async def test_a_shorter_campaign_grant_is_extended_not_duplicated(client, jordan_settings, session_factory):
    driver_id, owner = await _setup(client, session_factory)
    async with session_factory() as session:
        campaign = await launch_campaign.get(session, CountryCode.JO)
        driver = await session.get(__import__("app.models.driver", fromlist=["Driver"]).Driver, driver_id)
        made = await launch_campaign._grant(
            session, campaign=campaign, driver=driver, kind="post", days=7, not_before=datetime.now(UTC)
        )
        await session.commit()
        assert made is not None and made.ends_at < END
    assert (await client.post(f"/admin/drivers/{driver_id}/launch-gift", json={}, headers=owner)).status_code == 200
    async with session_factory() as session:
        subs = (await session.scalars(select(DriverSubscription).where(DriverSubscription.driver_id == driver_id))).all()
        assert len(subs) == 1 and subs[0].expires_at == END
        grant = await session.scalar(select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == driver_id))
        assert grant.ends_at == END
    assert (await client.post(f"/admin/drivers/{driver_id}/launch-gift/undo", json={}, headers=owner)).status_code == 200
    async with session_factory() as session:
        sub = await session.scalar(select(DriverSubscription).where(DriverSubscription.driver_id == driver_id))
        assert sub.status is SubscriptionStatus.ACTIVE and sub.expires_at < END


async def test_plain_admin_without_the_permission_is_refused(client, admin_headers, jordan_settings, session_factory):
    driver_id, _ = await _setup(client, session_factory)
    assert (await client.post(f"/admin/drivers/{driver_id}/launch-gift", json={}, headers=admin_headers)).status_code == 403
