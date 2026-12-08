"""**تزامنُ الحملات** (§١٤٨) — `launch_campaign` و`captain_campaigns`.

* **منحةُ «حتى النهاية»**: اعتمادٌ ومسحان معاً ⇐ منحةٌ واحدةٌ واشتراكٌ واحد (قفلُ صفِّ الكابتن ثمّ صفِّ المنحة).
* **تفعيلُ حملةٍ مرّتين معاً** ⇐ `Counter({200: 1, 409: 1})` — قفلُ صفِّ الحملة قبل فحص الانتقال؛ وبحذفه يقرأ الاثنان «مسوّدة» فينجحان.
* **منحٌ يدويٌّ ثلاثاً معاً لكابتنٍ واحد** ⇐ منحةٌ واحدةٌ واشتراكٌ واحد.
"""

from __future__ import annotations

import asyncio
from collections import Counter
from datetime import UTC, date, datetime, timedelta

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.driver import Driver
from app.models.launch_campaign import LaunchCampaignGrant
from app.services import launch_campaign
from tests.helpers import ensure_plan
from tests.test_captain_campaigns import _arm, _driver, _promos

CAMPAIGN_DEFAULTS = True


async def test_concurrent_approval_and_sweeps_grant_once(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    await ensure_plan(session_factory)
    today = date.today()
    await _arm(session_factory, grants_from=today - timedelta(days=10), ends_on=today + timedelta(days=60), launch=today + timedelta(days=30))
    driver_id = await _driver(client, session_factory, approved_at=datetime.now(UTC) - timedelta(days=1))

    async def sweep() -> None:
        async with session_factory() as session:
            await launch_campaign.sweep(session)
            await session.commit()

    async def approve() -> None:
        async with session_factory() as session:
            await launch_campaign.on_approval(session, driver=await session.get(Driver, driver_id))
            await session.commit()

    await asyncio.wait_for(asyncio.gather(sweep(), approve(), sweep()), timeout=30)
    async with session_factory() as session:
        grants = await session.scalar(
            select(func.count()).select_from(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == driver_id)
        )
    assert grants == 1 and len(await _promos(session_factory, driver_id)) == 1


async def _active_campaign(client: AsyncClient, owner_headers: dict) -> dict:
    made = await client.post(
        "/admin/captain-campaigns",
        json={"country_code": "JO", "name": "حملةُ التزامن", "audience": "all_approved", "free_days": 5, "commission_mode": "zero",
              "starts_on": date.today().isoformat(), "ends_on": (date.today() + timedelta(days=10)).isoformat()},
        headers=owner_headers,
    )
    assert made.status_code == 201, made.text
    return made.json()


async def test_two_concurrent_activations_one_wins(
    client: AsyncClient, owner_headers: dict, jordan_settings: None, session_factory
) -> None:
    row = await _active_campaign(client, owner_headers)

    async def activate() -> int:
        response = await client.post(f"/admin/captain-campaigns/{row['id']}/status", json={"status": "active"}, headers=owner_headers)
        return response.status_code

    codes = await asyncio.wait_for(asyncio.gather(activate(), activate()), timeout=30)
    assert Counter(codes) == Counter({200: 1, 409: 1})


async def test_three_concurrent_manual_grants_grant_once(
    client: AsyncClient, owner_headers: dict, jordan_settings: None, session_factory
) -> None:
    await ensure_plan(session_factory)
    row = await _active_campaign(client, owner_headers)
    assert (await client.post(f"/admin/captain-campaigns/{row['id']}/status", json={"status": "active"}, headers=owner_headers)).status_code == 200
    driver_id = await _driver(client, session_factory, approved_at=datetime.now(UTC) - timedelta(days=5))

    async def give() -> int:
        response = await client.post(
            f"/admin/captain-campaigns/{row['id']}/grants", json={"driver_id": str(driver_id)}, headers=owner_headers
        )
        return response.status_code

    codes = await asyncio.wait_for(asyncio.gather(give(), give(), give()), timeout=30)
    assert Counter(codes) == Counter({201: 1, 409: 2})
    assert len(await _promos(session_factory, driver_id)) == 1
