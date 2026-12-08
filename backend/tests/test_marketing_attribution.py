"""**نسبةُ النتائج إلى مصدرها** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثاني، البند ٢، SPEC §١٤١).

رابطُ تتبّعٍ ⇐ تسجيلٌ يحمل رمزَه ⇐ كابتنٌ يُعتمد ⇐ رحلةٌ تكتمل — **وكلُّ ذلك يُعدّ لمصدره** في «النتائج»، ولا يُعدّ حسابُ تجربة.
"""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update

from app.models.user import User
from tests.helpers import (
    DRIVER,
    OTHER_RIDER,
    RIDER,
    approved_driver,
    bring_online,
    completed_ride,
    register,
    rider_session,
)

pytestmark = pytest.mark.usefixtures("jordan_settings", "jordan_wallet")


async def _link(client: AsyncClient, headers: dict, **body) -> dict:
    made = await client.post("/admin/marketing/links", json=body, headers=headers)
    assert made.status_code == 201, made.text
    return made.json()


async def test_a_link_carries_signups_captains_and_rides_to_its_source(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    riders = await _link(client, admin_headers, label="منشورُ فيسبوك", app="rider", country_code="JO")
    captains = await _link(client, admin_headers, label="مجموعةُ الكباتن", app="captain", country_code="JO")
    assert riders["url"].endswith("/c/" + riders["code"]) and captains["url"].endswith("/k/" + captains["code"])

    # **الرمزُ يُحفظ مع المستخدم عند التسجيل** — وبحروفٍ صغيرةٍ كما يكتبه الناس
    rider = await rider_session(client, RIDER | {"source": riders["code"].lower()})
    driver = await approved_driver(client, session_factory, DRIVER | {"source": captains["code"]})
    # **ورمزٌ مجهولٌ لا يُسقط التسجيل** ولا يُكتب
    stranger = await register(client, OTHER_RIDER | {"source": "ZZZZ9999"})
    async with session_factory() as session:
        sources = dict(
            (await session.execute(select(User.phone, User.signup_source).where(User.signup_source.is_not(None)))).all()
        )
        assert sorted(sources.values()) == sorted([riders["code"], captains["code"]])
        assert await session.scalar(select(User.signup_source).where(User.id == stranger["user"]["id"])) is None

    await bring_online(client, driver)
    await completed_ride(client, rider["headers"], driver)

    result = (await client.get("/admin/marketing/attribution", params={"country_code": "JO"}, headers=admin_headers)).json()
    by_code = {row["code"]: row for row in result["links"]}
    assert (by_code[riders["code"]]["signups"], by_code[riders["code"]]["rides"]) == (1, 1)
    assert by_code[riders["code"]]["verified_captains"] == 0
    assert (by_code[captains["code"]]["signups"], by_code[captains["code"]]["verified_captains"], by_code[captains["code"]]["rides"]) == (1, 1, 1)

    # **حسابُ التجربة لا يُعدّ**
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == rider["user"]["id"]).values(is_test=True))
        await session.commit()
    result = (await client.get("/admin/marketing/attribution", params={"country_code": "JO"}, headers=admin_headers)).json()
    assert {row["code"]: row["signups"] for row in result["links"]}[riders["code"]] == 0


async def test_one_link_per_campaign_and_app(client: AsyncClient, admin_headers: dict) -> None:
    made = await client.post(
        "/admin/campaigns",
        json={"title": "انضمّ كابتناً", "body": "سجّل اليوم", "audience": "all_drivers", "country_code": "JO"},
        headers=admin_headers,
    )
    assert made.status_code == 201, made.text
    campaign = made.json()["id"]
    first = await _link(client, admin_headers, campaign_id=campaign)
    again = await client.post("/admin/marketing/links", json={"campaign_id": campaign}, headers=admin_headers)
    # **الطلبُ الثاني يعيد الموجود** — رابطان لحملةٍ واحدةٍ تتفرّق عليهما الأرقام
    assert again.status_code == 201 and again.json()["code"] == first["code"]
    assert first["app"] == "captain" and first["label"] == "انضمّ كابتناً"

    result = (await client.get("/admin/marketing/attribution", params={"country_code": "JO"}, headers=admin_headers)).json()
    row = next(row for row in result["campaigns"] if row["id"] == campaign)
    assert row["links"] == [first["code"]] and row["signups"] == 0 and row["rides_after_open"] == 0
