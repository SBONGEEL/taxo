"""**«تابعنا» — حساباتُ TAXO الرسميّة لكلِّ دولة** (أمرُ المالك ٢٠٢٦-١٢-١١، SPEC §١٦٣) — `services/social_links.py` وأبوابُه.

ما يُمسك: **لا يظهر في دولةٍ إلا ما ضُبط لها** (ودولةٌ بلا حسابٍ ⇐ قائمةٌ فارغة ⇐ لا قسم) · لكلِّ تطبيقٍ ظهورُه (راكب/كابتن/موقع) ·
المخفيُّ لا يُنشر · **روابطُ واتساب مرفوضة** وكلُّ رابطٍ من غير نطاق منصّته · الترتيبُ لكلِّ دولة · **كلُّ كتابةٍ قيدُ تدقيق** ·
الكتابةُ للطاقم ذي الصلاحيّة لا للراكب · والموقعُ يقرأ روابطَ سوقه ولا ينشر الحقولَ القديمة (ومنها مجموعةُ واتساب).
"""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import delete, select, update

from app.core.exceptions import InvalidInput
from app.models.audit import AdminAuditLog
from app.models.site import SiteSettings
from app.models.social_link import SocialLink
from app.services import social_links
from tests.helpers import RIDER, auth, register

pytestmark = pytest.mark.asyncio

ADMIN = "/admin/social-links"


async def _clear(session_factory) -> None:
    async with session_factory() as session:
        await session.execute(delete(SocialLink))
        await session.commit()


async def _add(client: AsyncClient, headers: dict, **body) -> dict:
    payload = {"country_code": "JO", "network": "instagram", "label": "TAXO Jordan",
               "url": "https://www.instagram.com/taxo.jordan", **body}
    response = await client.post(ADMIN, json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


async def _public(client: AsyncClient, country: str, app: str) -> list[dict]:
    response = await client.get("/social-links", params={"country_code": country, "app": app})
    assert response.status_code == 200, response.text
    return response.json()["links"]


@pytest.mark.parametrize(
    ("network", "url"),
    [
        ("facebook", "https://chat.whatsapp.com/AbCdEf"),
        ("instagram", "https://wa.me/962700000000"),
        ("facebook", "https://www.facebook.com/groups/../whatsapp"),
        ("instagram", "http://www.instagram.com/taxo.jordan"),
        ("instagram", "https://www.tiktok.com/@taxo.jordan"),
        ("tiktok", "https://evil.example/@taxo.jordan"),
        ("tiktok", "https://www.tiktok.com/"),
        ("facebook", "https://user:pw@www.facebook.com/taxoapp"),
        ("whatsapp", "https://www.facebook.com/taxoapp"),
    ],
)
def test_rejects_whatsapp_foreign_hosts_and_bare_platforms(network: str, url: str) -> None:
    with pytest.raises(InvalidInput):
        social_links.validate_url(network, url)


def test_accepts_the_official_accounts() -> None:
    assert social_links.validate_url("facebook", " https://www.facebook.com/taxoapp ") == "https://www.facebook.com/taxoapp"
    assert social_links.validate_url("instagram", "https://www.instagram.com/taxo.jordan")
    assert social_links.validate_url("tiktok", "https://www.tiktok.com/@taxo.jordan")


async def test_only_what_is_set_for_a_country_and_app_is_published(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    await _clear(session_factory)
    await _add(client, admin_headers, network="facebook", label="Taxo", url="https://www.facebook.com/taxoapp")
    ig = await _add(client, admin_headers)
    await _add(client, admin_headers, network="tiktok", url="https://www.tiktok.com/@taxo.jordan", show_captain=False)

    rider = await _public(client, "JO", "rider")
    assert [link["network"] for link in rider] == ["facebook", "instagram", "tiktok"]
    assert set(rider[0]) == {"network", "label", "url"}  # لا معرّفَ ولا أعلامَ داخليّة على الباب العامّ
    assert [link["network"] for link in await _public(client, "JO", "captain")] == ["facebook", "instagram"]
    # **ليبيا والجزائر بلا حسابات ⇐ لا قسم**
    assert await _public(client, "LY", "rider") == []
    assert await _public(client, "DZ", "site") == []

    hidden = await client.patch(f"{ADMIN}/{ig['id']}", json={"hidden": True}, headers=admin_headers)
    assert hidden.status_code == 200, hidden.text
    assert [link["network"] for link in await _public(client, "JO", "rider")] == ["facebook", "tiktok"]


async def test_writes_refuse_whatsapp_and_are_audited(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    await _clear(session_factory)
    bad = await client.post(
        ADMIN,
        json={"country_code": "JO", "network": "facebook", "label": "مجموعة", "url": "https://chat.whatsapp.com/AbCd"},
        headers=admin_headers,
    )
    assert bad.status_code == 422, bad.text

    row = await _add(client, admin_headers, country_code="LY")
    await client.patch(f"{ADMIN}/{row['id']}", json={"label": "TAXO Libya", "show_site": False}, headers=admin_headers)
    await client.patch(f"{ADMIN}/{row['id']}", json={"hidden": True}, headers=admin_headers)

    async with session_factory() as session:
        entries = list(
            await session.scalars(
                select(AdminAuditLog)
                .where(AdminAuditLog.entity_type == social_links.ENTITY)
                .order_by(AdminAuditLog.created_at)
            )
        )
    actions = [str(e.action.value) for e in entries[-3:]]
    assert actions == ["create", "update", "deactivate"], actions
    assert entries[-2].details["changes"]["label"] == {"from": "TAXO Jordan", "to": "TAXO Libya"}

    log = await client.get(f"{ADMIN}/log", headers=admin_headers)
    assert log.status_code == 200, log.text
    assert log.json()["entries"][0]["action"] == "deactivate"


async def test_reorder_is_per_country_and_must_name_every_link(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    await _clear(session_factory)
    a = await _add(client, admin_headers, network="facebook", label="Taxo", url="https://www.facebook.com/taxoapp")
    b = await _add(client, admin_headers)
    other = await _add(client, admin_headers, country_code="DZ")
    assert other["position"] == 0  # كلُّ دولةٍ بترتيبها

    partial = await client.put(f"{ADMIN}/order", json={"country_code": "JO", "ids": [b["id"]]}, headers=admin_headers)
    assert partial.status_code == 422, partial.text
    foreign = await client.put(
        f"{ADMIN}/order", json={"country_code": "JO", "ids": [b["id"], a["id"], other["id"]]}, headers=admin_headers
    )
    assert foreign.status_code == 422, foreign.text

    ok = await client.put(f"{ADMIN}/order", json={"country_code": "JO", "ids": [b["id"], a["id"]]}, headers=admin_headers)
    assert ok.status_code == 200, ok.text
    assert [link["network"] for link in await _public(client, "JO", "rider")] == ["instagram", "facebook"]


async def test_a_rider_cannot_write_but_anyone_can_read(client: AsyncClient, session_factory) -> None:
    await _clear(session_factory)
    rider = auth(await register(client, RIDER))
    response = await client.post(
        ADMIN,
        json={"country_code": "JO", "network": "instagram", "label": "x", "url": "https://www.instagram.com/x"},
        headers=rider,
    )
    assert response.status_code in (401, 403), response.text
    assert (await client.get("/social-links", params={"country_code": "JO", "app": "rider"})).status_code == 200
    bad_app = await client.get("/social-links", params={"country_code": "JO", "app": "fawri"})
    assert bad_app.status_code == 422


async def test_the_site_publishes_its_market_links_and_not_the_old_fields(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    await _clear(session_factory)
    await _add(client, admin_headers, network="tiktok", url="https://www.tiktok.com/@taxo.jordan")
    await _add(client, admin_headers, show_site=False)
    async with session_factory() as session:
        row = await session.scalar(select(SiteSettings))
        if row is not None:
            await session.execute(
                update(SiteSettings).values(social_whatsapp="https://chat.whatsapp.com/AbCd", social_facebook="https://www.facebook.com/old")
            )
            await session.commit()
    response = await client.get("/public/site")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["social_whatsapp"] == "" and body["social_facebook"] == ""
    assert [link["network"] for link in body["social_links"]] == ["tiktok"]
