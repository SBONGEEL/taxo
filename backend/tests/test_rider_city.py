"""**مدينةُ الراكب مرّةً** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٩، SPEC §١٣١)."""

from __future__ import annotations

from httpx import AsyncClient

from tests.helpers import RIDER, auth, register


async def test_rider_without_city_is_asked_once_and_the_answer_is_kept(client: AsyncClient, jordan_settings) -> None:
    rider = await register(client, RIDER)
    headers = auth(rider)
    me = (await client.get("/auth/me", headers=headers)).json()
    # **`null` صريحة** — وهي ما يسأل عليه التطبيق
    assert "city_id" in me and me["city_id"] is None

    cities = (await client.get("/catalog/cities", params={"country": "JO"})).json()
    assert cities, "قائمةُ مدن الأردن فارغة"
    saved = await client.put("/account/city", json={"city_id": cities[0]["id"]}, headers=headers)
    assert saved.status_code == 204, saved.text
    assert (await client.get("/auth/me", headers=headers)).json()["city_id"] == cities[0]["id"]

    # **وتتغيّر في الاتجاهين** (البند ١٢)
    if len(cities) > 1:
        again = await client.put("/account/city", json={"city_id": cities[1]["id"]}, headers=headers)
        assert again.status_code == 204
        assert (await client.get("/auth/me", headers=headers)).json()["city_id"] == cities[1]["id"]

    # **ومدينةٌ ليست في دولته تُرفض**
    bad = await client.put("/account/city", json={"city_id": "00000000-0000-0000-0000-000000000001"}, headers=headers)
    assert bad.status_code == 422, bad.text


async def test_city_from_location_is_suggested_never_stored_and_targets_riders(
    client: AsyncClient, jordan_settings, session_factory, admin_headers: dict, monkeypatch
) -> None:
    """**المدينةُ للإحصاء والحملات** (أمرُ المالك ١٠/١٢ الثالث/أ/٢): تُقترح من الموقع ولا يُحفظ شيءٌ حتى يحفظ المستخدم، ولا تُقرأ النقطة
    بعدها؛ والحملاتُ تستهدف الركّابَ بمدينتهم، واللوحةُ تعدّهم لكلِّ مدينة."""
    from app.services import maps

    rider = await register(client, RIDER)
    headers = auth(rider)
    cities = (await client.get("/catalog/cities", params={"country": "JO"})).json()
    target = next(row for row in cities if len(row["name_ar"]) >= 4)

    async def fake_reverse(_session, _country, _lat, _lng):
        return f"شارع الجامعة، {target['name_ar']}، الأردن", "google"

    monkeypatch.setattr(maps, "reverse", fake_reverse)
    # **بلا هويّةٍ كبقيّة الكتالوج** (التسجيلُ يسأل قبل الحساب) — والدولةُ المطلوبةُ وحدَها
    found = await client.get("/catalog/cities/locate", params={"country": "JO", "lat": 31.9, "lng": 35.9})
    assert found.status_code == 200, found.text
    assert found.json()["city_id"] == target["id"]
    # **اقتراحٌ لا حفظ** — المدينةُ فارغةٌ حتى يحفظها الراكب
    assert (await client.get("/auth/me", headers=headers)).json()["city_id"] is None

    async def nothing(_session, _country, _lat, _lng):
        return "طريقٌ صحراويّ", "google"

    monkeypatch.setattr(maps, "reverse", nothing)
    none = await client.get("/catalog/cities/locate", params={"country": "JO", "lat": 30.0, "lng": 36.5})
    assert none.status_code == 200 and none.json() is None

    assert (await client.put("/account/city", json={"city_id": target["id"]}, headers=headers)).status_code == 204

    # **الحملةُ تصل راكبَ المدينة وحدَه**
    other = next(row["id"] for row in cities if row["id"] != target["id"])
    async def count(**body) -> int:
        response = await client.post("/admin/campaigns/audience-count", json=body, headers=admin_headers)
        assert response.status_code == 200, response.text
        return response.json()["count"]

    assert await count(audience="all_riders", audience_filter={"city_ids": [target["id"]]}) == 1
    assert await count(audience="all_riders", audience_filter={"city_ids": [other]}) == 0
    assert await count(audience="by_country", country_code="JO", audience_filter={"city_ids": [target["id"]]}) == 1

    # **واللوحةُ تعدّه في مدينته** — وحذفُ مدينةٍ عليها راكبٌ يُرفض فلا تُمحى مدينتُه
    rows = (await client.get("/admin/catalog/cities", params={"country": "JO"}, headers=admin_headers)).json()
    assert next(row for row in rows if row["id"] == target["id"])["riders"] == 1
    summary = (await client.get("/admin/catalog/cities/summary", params={"country": "JO"}, headers=admin_headers)).json()
    assert summary["riders_with_city"] == 1 and summary["riders_without_city"] == 0
