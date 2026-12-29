"""**بطاقةُ «رحلة مجانية علينا» في رئيسيّة الراكب** (أمرُ المالك ٢٩/١٢: أوّلُ بطاقة، وتختفي عمّن استعملها، ولا تظهر للكابتن).

- تظهر لمن له العرضُ وحدَه، وتختفي عمّن أخذه، وتبقى لغيره.
- ولا تخرج للكابتن أبداً — ولو كُتب جمهورُها «الجميع» في اللوحة.
- وإطفاءُ العرض يخفيها، واللوحةُ تقول إنها محجوبة.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient

from app.models.enums import CountryCode
from app.models.service_setting import ServiceSetting
from app.services import first_ride, storefront
from tests.helpers import OTHER_RIDER, rider_session, topup_wallet
from tests.test_intercity import _setup, _trip

BANNERS = "/admin/settings/promo-banners"
FREE, PLAIN = "رحلة مجانية علينا", "محتاج مساعدة؟"


@pytest.fixture(autouse=True)
async def _service_settings(_clean_state, session_factory) -> None:
    async with session_factory() as session:
        session.add_all([ServiceSetting(country_code="JO"), ServiceSetting(country_code="LY")])
        await session.commit()


async def _switch(session_factory, enabled: bool) -> None:
    async with session_factory() as session:
        row = await first_ride.settings_for_update(session, CountryCode.JO)
        row.enabled = enabled
        await session.commit()


async def _titles(client: AsyncClient, who: dict, surface: str = "rider") -> list[str]:
    seen = await client.get("/storefront", params={"surface": surface}, headers=who["headers"])
    assert seen.status_code == 200, seen.text
    return [row["title"] for row in seen.json()["banners"]]


async def test_the_free_ride_card_follows_its_rider(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory
) -> None:
    route, driver = await _setup(client, admin_headers, session_factory)
    now = datetime.now(UTC)
    base = {
        "country_code": "JO", "link_kind": "none", "is_active": True,
        "starts_at": (now - timedelta(hours=1)).isoformat(), "ends_at": (now + timedelta(days=7)).isoformat(),
    }
    # **الجمهورُ «كلُّ الدولة» عمداً** (ركابٌ وكباتن): الحارسُ في الخادم لا في ما يُختار باللوحة
    free = await client.post(BANNERS, json=base | {"title": FREE, "audience": "by_country","sort_order": 1, "offer_key": storefront.FREE_RIDE_KEY}, headers=admin_headers)
    assert free.status_code == 201, free.text
    plain = await client.post(BANNERS, json=base | {"title": PLAIN, "audience": "by_country","sort_order": 2}, headers=admin_headers)
    assert plain.status_code == 201, plain.text

    async def reason() -> str | None:
        rows = (await client.get(BANNERS, params={"country": "JO"}, headers=admin_headers)).json()
        return next(row for row in rows if row["id"] == free.json()["id"])["blocked_reason"]

    rider, other = await rider_session(client), await rider_session(client, OTHER_RIDER)

    # العرضُ مطفأ ⇐ لا بطاقة، واللوحةُ تقول لمَ
    await _switch(session_factory, False)
    assert await _titles(client, rider) == [PLAIN]
    assert await reason() is not None

    await _switch(session_factory, True)
    assert await _titles(client, rider) == [FREE, PLAIN]
    assert await reason() is None

    # **الكابتنُ لا يراها** — لا من سطحه، ولا كلمةَ عنها
    assert await _titles(client, driver, "driver") == [PLAIN]

    # من أخذ العرضَ تختفي عنه وحدَه
    await topup_wallet(client, admin_headers, rider["user"]["id"], "20.000")
    trip = await _trip(client, route, driver)
    booked = await client.post("/intercity/bookings", json={"trip_id": trip["id"], "seats": 1, "first_ride": True}, headers=rider["headers"])
    assert booked.status_code == 201, booked.text
    assert await _titles(client, rider) == [PLAIN]
    assert await _titles(client, other) == [FREE, PLAIN]
