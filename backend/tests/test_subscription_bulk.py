"""**أيّامٌ مجّانيّةٌ جماعيّةٌ واشتراكٌ من ملفّ الكابتن** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البندان ١٥ و١٦، SPEC §١٣٢).

١) المعاينةُ تقول العددَ ونهايةَ كلٍّ ولا تكتب شيئاً. ٢) المنحُ يكتب صفَّ «عدد أيام» بمبلغ صفرٍ لكلِّ كابتن، بعد تغطيته القائمة.
٣) «بلا عمولة» تُجمَّد صفراً على الصفّ وعلى الكابتن. ٤) الإلغاءُ يُلغي صفوفَ الدفعة كلَّها ولا يحذفها، ويعيد النسبة، ولا يُلغى مرّتين.
٥) «بلا عمولة» لا تُقبل على اشتراكٍ مدفوع.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from app.models.driver import Driver
from app.models.enums import SubscriptionStatus
from app.models.subscription import DriverSubscription
from tests.helpers import DRIVER, SECOND_DRIVER, approved_driver
from tests.test_gift_days_ambassador import _gifts_on, _plan

pytestmark = [pytest.mark.asyncio, pytest.mark.usefixtures("jordan_settings", "jordan_wallet")]


async def test_bulk_days_preview_grant_zero_commission_and_undo(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    await _gifts_on(session_factory)
    plan = await _plan(session_factory)
    one = await approved_driver(client, session_factory, DRIVER)
    two = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-4343")
    ids = [str(one["driver_id"]), str(two["driver_id"])]

    preview = await client.post(
        "/admin/subscriptions/bulk-days/preview", json={"country_code": "JO", "driver_ids": ids, "days": 10},
        headers=admin_headers,
    )
    assert preview.status_code == 200, preview.text
    assert preview.json()["count"] == 2
    async with session_factory() as session:
        # **المعاينةُ لا تكتب** — ولا صفَّ «عدد أيام» قبل المنح (`approved_driver` قد ينشئ اشتراكَه الأوّل)
        assert await session.scalar(
            select(func.count()).select_from(DriverSubscription).where(DriverSubscription.custom_days.is_not(None))
        ) == 0

    made = await client.post(
        "/admin/subscriptions/bulk-days",
        json={"country_code": "JO", "driver_ids": ids, "days": 10, "plan_id": str(plan.id), "reason": "تعويضُ انقطاع",
              "zero_commission": True, "notify": True},
        headers=admin_headers,
    )
    assert made.status_code == 201, made.text
    batch = made.json()
    assert batch["count"] == 2

    async with session_factory() as session:
        rows = (await session.scalars(select(DriverSubscription).where(DriverSubscription.custom_days.is_not(None)))).all()
        assert len(rows) == 2
        assert all(r.amount_paid == Decimal("0.000") and r.custom_days == 10 for r in rows)
        assert all(r.commission_percent_at_purchase == Decimal("0") for r in rows)
        drivers = (await session.scalars(select(Driver).where(Driver.id.in_([r.driver_id for r in rows])))).all()
        assert all(d.commission_percent_from_subscription == Decimal("0") for d in drivers)

    listed = await client.get("/admin/subscriptions/bulk-days", params={"country_code": "JO"}, headers=admin_headers)
    assert [b["id"] for b in listed.json()] == [batch["id"]]

    undone = await client.post(
        f"/admin/subscriptions/bulk-days/{batch['id']}/undo", json={"reason": "خطأٌ في الاختيار"}, headers=admin_headers
    )
    assert undone.status_code == 200, undone.text
    assert undone.json()["undone_at"] is not None
    again = await client.post(
        f"/admin/subscriptions/bulk-days/{batch['id']}/undo", json={"reason": "مرّةً ثانية"}, headers=admin_headers
    )
    assert again.status_code == 409, again.text

    async with session_factory() as session:
        rows = (await session.scalars(select(DriverSubscription).where(DriverSubscription.custom_days.is_not(None)))).all()
        assert len(rows) == 2 and all(r.status is SubscriptionStatus.CANCELLED for r in rows)
        # **النسبةُ تعود لما بقي يغطّي** — لا صفرَ الدفعة
        from app.services import subscriptions

        for driver in (await session.scalars(select(Driver).where(Driver.id.in_([r.driver_id for r in rows])))).all():
            remaining = await subscriptions.current_subscription(session, driver.id)
            assert remaining is None or remaining.custom_days is None
            expected = remaining.commission_percent_at_purchase if remaining is not None else None
            assert driver.commission_percent_from_subscription == expected
        logged = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "subscription_grant_batch")
        )
        assert logged == 2


async def test_zero_commission_is_refused_on_a_paid_subscription(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    await _gifts_on(session_factory)
    plan = await _plan(session_factory)
    captain = await approved_driver(client, session_factory, DRIVER)
    refused = await client.post(
        "/admin/subscriptions",
        json={"driver_id": str(captain["driver_id"]), "plan_id": str(plan.id), "method": "cash", "zero_commission": True},
        headers=admin_headers,
    )
    assert refused.status_code == 422, refused.text
    # **ومن الملفّ: منحةُ أيّامٍ بلا عمولةٍ وسبب** (البند ١٥)
    granted = await client.post(
        "/admin/subscriptions",
        json={"driver_id": str(captain["driver_id"]), "plan_id": str(plan.id), "method": "cash", "amount_paid": "0",
              "days": 5, "zero_commission": True, "reference": "مكافأة"},
        headers=admin_headers,
    )
    assert granted.status_code == 201, granted.text
    async with session_factory() as session:
        row = await session.scalar(select(DriverSubscription).where(DriverSubscription.custom_days == 5))
        assert row.commission_percent_at_purchase == Decimal("0") and row.reference == "مكافأة"
