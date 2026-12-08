"""تزامنُ أقفال أمر ٢٠٢٦-١٢-٠٧ العاجل — ثلاثُ خدماتٍ جديدةٍ تأخذ قفلَ صفّ، ولكلٍّ ما يملكه قفلُها وحدَه.

1. **`subscription_bulk.undo`** — إلغاءان متزامنان لدفعة أيّامٍ واحدة: ينجح واحدٌ ويرتدّ الآخرُ `conflict`، **وقيدُ تدقيقٍ واحد**.
   بحذف القفل يقرأ الثاني `undone_at` فارغاً فينجح الاثنان ويُكتب قيدان.
2. **`launch_campaign.align`** — محاذاتان متزامنتان بتاريخين: **لا يُقصَّر أحد**، فالمنحةُ تنتهي بالأبعد.
   **وهذا وحدَه لا يسقط بحذف القفل الصريح — قِيس ٢٠٢٦-١٢-٠٧ وبقي أخضر**: كتابةُ `pre_launch_ends_on` تُدفع قبل استعلام المِنح
   فتأخذ قفلَ صفِّ الحملة نفسَه ضمناً. فالاختبارُ يحرس **الثابتَ** (لا تقصير)، ويسقط إن زال القفلان معاً — **وهذا الأخيرُ استنتاجٌ لا قياس**.
3. **`document_auto_review.revoke`** — إلغاءان متزامنان لاعتمادٍ آليٍّ واحد: ينجح واحدٌ ويرتدّ الآخرُ `conflict`، **وقيدُ «revoked» واحد**.
   بحذف القفل يرى الثاني الوثيقةَ «معتمدةً آليّاً» فينجح الاثنان.

**والتداخلُ مرتَّبٌ لا `asyncio.gather` عبر HTTP** (درسُ `test_multi_stop_concurrency`): الأولى تبقي معاملتَها مفتوحةً والقفلَ مأخوذاً،
وتبدأ الثانيةُ عندئذٍ فتنتظر في Postgres فعلاً.
"""

from __future__ import annotations

import asyncio
import uuid
from datetime import date, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.exceptions import AppError
from app.models.audit import AdminAuditLog
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.launch_campaign import LaunchCampaignGrant
from app.models.user import User
from app.services import document_auto_review, launch_campaign, subscription_bulk
from tests.helpers import DRIVER, REQUIRED_DOC_TYPES, SECOND_DRIVER, approved_driver
from tests.test_document_auto_review import _captain, _rule, _upload
from tests.test_gift_days_ambassador import _gifts_on, _plan

#: كم تُمسك الأولى قفلَها بعد أن تُشير للثانية بالبدء
HOLD_SECONDS = 0.4
ADMIN_PHONE = "+962790000001"


async def _actor(session) -> User:
    user = await session.scalar(select(User).where(User.phone == ADMIN_PHONE))
    assert user is not None
    return user


async def _ordered(first, second):
    """الأولى تبدأ وتُمسك القفل، والثانيةُ تبدأ بعد إشارتها — والجمودُ يُعلَّق فالمهلةُ وحدها تُسقطه."""
    holds = asyncio.Event()

    async def run_second():
        await asyncio.wait_for(holds.wait(), timeout=10)
        return await second(None)

    return await asyncio.wait_for(asyncio.gather(first(holds), run_second(), return_exceptions=True), timeout=30)


async def _commit_or_code(session, work, hold: asyncio.Event | None):
    try:
        result = await work(session)
    except AppError as error:
        await session.rollback()
        return error.code
    if hold is not None:
        hold.set()
        await asyncio.sleep(HOLD_SECONDS)
    await session.commit()
    return ("ok", result)


@pytest.mark.usefixtures("jordan_settings", "jordan_wallet")
async def test_two_undos_of_one_batch_cancel_it_once(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    await _gifts_on(session_factory)
    plan = await _plan(session_factory)
    one = await approved_driver(client, session_factory, DRIVER)
    two = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-4343")
    made = await client.post(
        "/admin/subscriptions/bulk-days",
        json={"country_code": "JO", "driver_ids": [str(one["driver_id"]), str(two["driver_id"])], "days": 10,
              "plan_id": str(plan.id), "reason": "تعويضُ انقطاع"},
        headers=admin_headers,
    )
    assert made.status_code == 201, made.text
    batch_id = uuid.UUID(made.json()["id"])

    async def undo(hold):
        async with session_factory() as session:
            actor = await _actor(session)
            return await _commit_or_code(
                session, lambda s: subscription_bulk.undo(s, actor=actor, batch_id=batch_id, reason="إلغاءٌ متزامن"), hold
            )

    results = await _ordered(undo, undo)
    assert sum(1 for r in results if isinstance(r, tuple)) == 1, results
    assert "conflict" in results, results

    async with session_factory() as session:
        entries = (
            await session.scalars(
                select(AdminAuditLog.details).where(AdminAuditLog.entity_type == "subscription_grant_batch")
            )
        ).all()
    assert sum(1 for d in entries if (d or {}).get("undone")) == 1, entries


@pytest.mark.usefixtures("jordan_settings")
async def test_two_aligns_at_once_never_shorten_a_grant(
    client: AsyncClient, admin_headers: dict, owner_headers: dict, session_factory
) -> None:
    from tests.helpers import ensure_plan

    await ensure_plan(session_factory)
    launch = date.today() - timedelta(days=1)
    made = await client.patch(
        "/admin/launch-campaign", params={"country_code": "JO"},
        json={"is_enabled": True, "launch_date": launch.isoformat(), "pre_launch_free_days": 10}, headers=owner_headers,
    )
    assert made.status_code == 200, made.text
    captain = await approved_driver(client, session_factory, subscribed=False)
    async with session_factory() as session:
        start = await launch_campaign.launch_at(session, await launch_campaign.get(session, CountryCode.JO))
        row = await session.get(Driver, captain["driver_id"])
        row.first_approved_at = start - timedelta(days=3)
        await session.commit()
    async with session_factory() as session:
        await launch_campaign.sweep(session, now=start + timedelta(hours=1))
        await session.commit()

    far, near = date.today() + timedelta(days=60), date.today() + timedelta(days=40)

    def align(ends_on: date):
        async def run(hold):
            async with session_factory() as session:
                actor = await _actor(session)
                return await _commit_or_code(
                    session, lambda s: launch_campaign.align(s, country=CountryCode.JO, ends_on=ends_on, actor=actor), hold
                )

        return run

    # **الأبعدُ أوّلاً ويُمسك القفل**، والأقربُ يبدأ وهو مفتوح — فبلا القفل يكتب الأقربُ آخراً فوق الأبعد
    results = await _ordered(align(far), align(near))
    assert all(isinstance(r, tuple) for r in results), results
    far_target = results[0][1].target

    async with session_factory() as session:
        grant = await session.scalar(
            select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == captain["driver_id"])
        )
    assert grant is not None and grant.ends_at == far_target, (grant.ends_at if grant else None, far_target)


async def test_two_revokes_of_one_auto_approval_revert_it_once(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    captain = await _captain(client)
    await _rule(client, admin_headers, "*")
    for doc_type in REQUIRED_DOC_TYPES:
        await _rule(client, admin_headers, doc_type)
    document_id = None
    for doc_type in REQUIRED_DOC_TYPES:
        uploaded = await _upload(client, captain["headers"], doc_type)
        assert uploaded["document"]["review_status"] == "approved", doc_type
        if doc_type == "driving_license":
            document_id = uuid.UUID(uploaded["document"]["id"])
    assert document_id is not None

    async def revoke(hold):
        async with session_factory() as session:
            actor = await _actor(session)
            return await _commit_or_code(
                session, lambda s: document_auto_review.revoke(s, document_id=document_id, actor=actor, reason="تزامن"), hold
            )

    results = await _ordered(revoke, revoke)
    assert sum(1 for r in results if isinstance(r, tuple)) == 1, results
    assert "conflict" in results, results

    async with session_factory() as session:
        moves = (
            await session.scalars(select(AdminAuditLog.details).where(AdminAuditLog.entity_type == "driver_document"))
        ).all()
    assert sum(1 for d in moves if (d or {}).get("auto") == "revoked") == 1
