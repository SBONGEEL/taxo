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
