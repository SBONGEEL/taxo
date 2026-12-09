"""**المدنُ وقائمةُ المركبات** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤)."""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.catalog import VehicleMake
from app.models.driver import Driver
from app.models.audit import AdminAuditLog
from app.services import catalog
from tests.helpers import DRIVER, SECOND_DRIVER, auth, register


def test_the_same_name_in_another_spelling_is_one_name() -> None:
    n = catalog.normalize
    assert n("Toyota") == n("TOYOTA") == n(" toyota ") == n("toyota")
    assert n("هيونداي") == n("هيونداى")
    assert catalog.same_name(n("ميتسوبيشى"), n("ميتسوبيشي"))
    assert catalog.same_name(n("متسوبيشي"), n("ميتسوبيشي"))
    # **والأرقامُ لا تُقارب**: طرازان مختلفان
    assert not catalog.same_name(n("أريزو 8"), n("أريزو 5"))
    # **والقصيرُ لا يُقارب**: «كيا» ليست «كيو»
    assert not catalog.same_name(n("كيو"), n("كيا"))


async def _city_id(client: AsyncClient, country: str, name: str) -> str:
    response = await client.get("/catalog/cities", params={"country": country})
    assert response.status_code == 200, response.text
    return next(c["id"] for c in response.json() if c["name_ar"] == name)


async def test_each_country_has_its_city_list(client: AsyncClient) -> None:
    jo = (await client.get("/catalog/cities", params={"country": "JO"})).json()
    ly = (await client.get("/catalog/cities", params={"country": "LY"})).json()
    dz = (await client.get("/catalog/cities", params={"country": "DZ"})).json()
    assert {"عمّان", "إربد", "الزرقاء", "العقبة"} <= {c["name_ar"] for c in jo}
    assert {"العاصمة", "إربد"} <= {c["governorate"] for c in jo}
    assert {"طرابلس", "بنغازي", "مصراتة"} <= {c["name_ar"] for c in ly}
    assert len(dz) == 58


async def test_a_captain_registers_with_his_city_and_an_old_app_is_asked_later(
    client: AsyncClient, session_factory
) -> None:
    amman = await _city_id(client, "JO", "عمّان")
    with_city = await register(client, DRIVER | {"city_id": amman})
    me = (await client.get("/drivers/me", headers=auth(with_city))).json()
    assert me["driver"]["city_id"] == amman

    # **تطبيقٌ أقدمُ لا يرسلها** ⇐ يُسجَّل، والمدينةُ فارغةٌ يسأل عنها التطبيقُ الجديد
    old = await register(client, SECOND_DRIVER)
    headers = auth(old)
    assert (await client.get("/drivers/me", headers=headers)).json()["driver"]["city_id"] is None

    # **مدينةُ دولةٍ أخرى لا تُختار**
    tripoli = await _city_id(client, "LY", "طرابلس")
    refused = await client.put("/drivers/me/city", json={"city_id": tripoli}, headers=headers)
    assert refused.status_code == 422, refused.text

    irbid = await _city_id(client, "JO", "إربد")
    chosen = await client.put("/drivers/me/city", json={"city_id": irbid}, headers=headers)
    assert chosen.status_code == 200, chosen.text
    assert chosen.json()["city_id"] == irbid
    assert chosen.json()["status"] == "pending"


async def test_the_vehicle_list_learns_without_duplicates(client: AsyncClient, session_factory) -> None:
    captain = await register(client, DRIVER)
    headers = auth(captain)

    def vehicle(make: str, model: str, plate: str) -> dict:
        return {"make": make, "model": model, "year": 2018, "color": "أبيض", "plate_number": plate}

    # **إملاءٌ آخرُ لاسمٍ في القائمة** ⇐ يُحفظ باسم القائمة
    latin = await client.post("/drivers/me/vehicles", json=vehicle("toyota", "COROLLA", "10-11111"), headers=headers)
    assert latin.status_code == 201, latin.text
    assert (latin.json()["make"], latin.json()["model"]) == ("Toyota", "Corolla")
    arabic = await client.post("/drivers/me/vehicles", json=vehicle("تويوتا", "كورولا", "10-22222"), headers=headers)
    assert (arabic.json()["make"], arabic.json()["model"]) == ("تويوتا", "كورولا")

    async with session_factory() as session:
        before = await session.scalar(select(func.count()).select_from(VehicleMake))

    # **جديدٌ** ⇐ يُضاف آلياً بمصدر الكابتن ويظهر في القائمة
    new = await client.post("/drivers/me/vehicles", json=vehicle("Zeekr", "001", "10-33333"), headers=headers)
    assert new.status_code == 201, new.text
    again = await client.post("/drivers/me/vehicles", json=vehicle("ZEEKR ", "001", "10-44444"), headers=headers)
    assert again.json()["make"] == "Zeekr"

    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(VehicleMake)) == before + 1
        added = await session.scalar(select(VehicleMake).where(VehicleMake.key == "zeekr"))
        assert added.source == "captain"

    listed = (await client.get("/catalog/vehicles")).json()
    zeekr = next(m for m in listed if m["name_ar"] == "Zeekr")
    assert [m["name_ar"] for m in zeekr["models"]] == ["001"]


async def test_the_panel_manages_cities_with_audit(client: AsyncClient, admin_headers: dict, session_factory) -> None:
    created = await client.post(
        "/admin/catalog/cities",
        json={"country_code": "JO", "governorate": "العاصمة", "name_ar": "طبربور"},
        headers=admin_headers,
    )
    assert created.status_code == 201, created.text
    city_id = created.json()["id"]

    # **تكرارٌ بإملاءٍ آخر يُرفض**
    dup = await client.post(
        "/admin/catalog/cities",
        json={"country_code": "JO", "governorate": "العاصمة", "name_ar": "عمان"},
        headers=admin_headers,
    )
    assert dup.status_code == 409, dup.text

    # **مدينةٌ عليها كابتنٌ لا تُحذف** — تُخفى
    captain = await register(client, DRIVER | {"city_id": city_id})
    refused = await client.delete(f"/admin/catalog/cities/{city_id}", headers=admin_headers)
    assert refused.status_code == 409, refused.text
    hidden = await client.patch(f"/admin/catalog/cities/{city_id}", json={"active": False}, headers=admin_headers)
    assert hidden.status_code == 200 and hidden.json()["active"] is False and hidden.json()["drivers"] == 1
    names = {c["name_ar"] for c in (await client.get("/catalog/cities", params={"country": "JO"})).json()}
    assert "طبربور" not in names
    assert (await client.get("/drivers/me", headers=auth(captain))).json()["driver"]["city_id"] == city_id

    async with session_factory() as session:
        logged = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "city")
        )
        assert logged == 2
        assert await session.scalar(select(func.count()).select_from(Driver).where(Driver.city_id.is_not(None))) == 1


async def test_the_panel_edits_and_removes_a_captain_added_make(client: AsyncClient, admin_headers: dict) -> None:
    captain = await register(client, DRIVER)
    await client.post(
        "/drivers/me/vehicles",
        json={"make": "Zeekr", "model": "001", "year": 2022, "color": "أسود", "plate_number": "10-55555"},
        headers=auth(captain),
    )
    makes = (await client.get("/admin/catalog/vehicles", headers=admin_headers)).json()
    zeekr = next(m for m in makes if m["name_ar"] == "Zeekr")
    assert zeekr["source"] == "captain"

    renamed = await client.patch(
        f"/admin/catalog/vehicles/{zeekr['id']}", json={"name_ar": "زيكر", "name_en": "Zeekr"}, headers=admin_headers
    )
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["name_ar"] == "زيكر"

    clash = await client.post("/admin/catalog/vehicles", json={"name_ar": "TOYOTA"}, headers=admin_headers)
    assert clash.status_code == 409, clash.text

    removed = await client.delete(f"/admin/catalog/vehicles/{zeekr['id']}", headers=admin_headers)
    assert removed.status_code == 204
    assert all(m["id"] != zeekr["id"] for m in (await client.get("/catalog/vehicles")).json())


async def test_the_most_common_makes_and_models_come_first_by_rank_not_count(client: AsyncClient) -> None:
    """**الأكثرُ شيوعاً أوّلاً** بين كباتن الدولة (التاسع/G ١٩–٢٠، SPEC §١٥٧) — **رتبةٌ لا عدد**، وبلا دولةٍ لا رتبة.

    كيا مرّتان وتويوتا مرّة ⇐ كيا الأولى؛ والطرازُ في الصانع كذلك. والإملاءُ اللاتينيُّ والعربيُّ اسمٌ واحد.
    """
    captain = await register(client, DRIVER)
    headers = auth(captain)
    for make, model, plate in (("Kia", "Rio", "10-50001"), ("كيا", "ريو", "10-50002"), ("Kia", "Cerato", "10-50003"), ("Toyota", "Corolla", "10-50004")):
        made = await client.post(
            "/drivers/me/vehicles",
            json={"make": make, "model": model, "year": 2019, "color": "أبيض", "plate_number": plate},
            headers=headers,
        )
        assert made.status_code == 201, made.text

    listed = (await client.get("/catalog/vehicles?country=JO")).json()
    ranked = sorted((m for m in listed if m["popular_rank"]), key=lambda m: m["popular_rank"])
    assert [m["name_en"] for m in ranked] == ["Kia", "Toyota"]
    kia = ranked[0]
    models = sorted((m for m in kia["models"] if m["popular_rank"]), key=lambda m: m["popular_rank"])
    assert [m["name_en"] for m in models][:2] == ["Rio", "Cerato"]
    # **ولا رقمَ يخرج** — الجوابُ رتبةٌ وحدها
    assert all(set(m) == {"id", "name_ar", "name_en", "popular_rank", "models"} for m in listed)

    # **دولةٌ بلا كباتن، أو بلا دولة** ⇐ لا رتبة
    assert all(m["popular_rank"] is None for m in (await client.get("/catalog/vehicles?country=DZ")).json())
    assert all(m["popular_rank"] is None for m in (await client.get("/catalog/vehicles")).json())
