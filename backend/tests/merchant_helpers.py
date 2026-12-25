"""أدواتُ اختبارات المتجر: دولةٌ مفتوحةُ التسجيل، وصاحبُ متجرٍ، ومتجرٌ معتمد.

**الجداولُ تُفرَّغ قبل كلِّ اختبار** — ومنها أنواعُ الوثائق التي زرعتها الترحيلة `0300`، فتُكتب هنا كما زرعتها.
"""

from __future__ import annotations

from typing import Any

from httpx import AsyncClient

from app.models.delivery_setting import DeliverySetting
from app.models.enums import CountryCode
from app.models.merchant import MerchantDocumentType
from tests.helpers import auth, real_jpeg, register

MERCHANT = {
    "phone": "0797777771",
    "name": "صاحب المتجر",
    "password": "SuperSecret123",
    "country_code": "JO",
    "role": "merchant",
    "app": "merchant",
}
OTHER_MERCHANT = MERCHANT | {"phone": "0797777772", "name": "صاحب متجر آخر"}
CUSTOMER = MERCHANT | {"phone": "0797777773", "name": "زبون", "role": "customer", "app": "market"}

BRANCH = {
    "name": "الفرع الأوّل",
    "address_text": "شارع التجربة",
    "lat": 31.9539,
    "lng": 35.9106,
    "opening_hours": {day: [["00:00", "00:00"]] for day in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")},
}
STORE = {"name": "مطعم التجربة", "category": "restaurant", "owner_name": "صاحب المتجر", "branch": BRANCH}
REQUIRED = ("owner_id", "storefront_photo")


async def open_signup(session_factory: Any, **over: Any) -> None:
    """**التسجيلُ مفتوحٌ في الاختبار وحدَه** — على الإنتاج مطفأٌ حتى يفتحه المالك."""
    async with session_factory() as session:
        session.add(DeliverySetting(country_code=CountryCode.JO, **({"merchant_signup_enabled": True} | over)))
        session.add_all(
            [
                MerchantDocumentType(country_code=CountryCode.JO, key="owner_id", name="هوية صاحب المتجر", required=True, sort_order=1),
                MerchantDocumentType(
                    country_code=CountryCode.JO, key="storefront_photo", name="صورة واجهة المتجر", required=True, sort_order=2
                ),
                MerchantDocumentType(
                    country_code=CountryCode.JO, key="commercial_register", name="السجل التجاري", required=False, sort_order=3
                ),
            ]
        )
        await session.commit()


async def signed_in(client: AsyncClient, payload: dict = MERCHANT) -> dict:
    return auth(await register(client, payload))


async def new_store(client: AsyncClient, headers: dict, **over: Any) -> dict:
    response = await client.post("/merchant/stores", json=STORE | over, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


async def upload(client: AsyncClient, headers: dict, store_id: str, doc_type: str):
    return await client.put(
        f"/merchant/stores/{store_id}/documents/{doc_type}",
        files={"file": ("photo.jpg", real_jpeg(), "image/jpeg")},
        headers=headers,
    )


async def documents_accepted(client: AsyncClient, headers: dict, admin: dict, store_id: str) -> None:
    for doc_type in REQUIRED:
        sent = await upload(client, headers, store_id, doc_type)
        assert sent.status_code == 200, sent.text
        reviewed = await client.post(
            f"/admin/merchants/{store_id}/documents/{sent.json()['id']}/review", json={"approved": True}, headers=admin
        )
        assert reviewed.status_code == 200, reviewed.text


async def approved_store(client: AsyncClient, headers: dict, admin: dict, **over: Any) -> dict:
    store = await new_store(client, headers, **over)
    await documents_accepted(client, headers, admin, store["id"])
    done = await client.post(f"/admin/merchants/{store['id']}/approve", json={"settlement_cycle": "weekly"}, headers=admin)
    assert done.status_code == 200, done.text
    return done.json()


async def category(client: AsyncClient, headers: dict, store_id: str, name: str = "أطباق") -> str:
    made = await client.post(f"/merchant/stores/{store_id}/menu/categories", json={"name": name}, headers=headers)
    assert made.status_code == 201, made.text
    return made.json()["id"]


async def item(client: AsyncClient, headers: dict, store_id: str, category_id: str, **over: Any) -> dict:
    body = {"category_id": category_id, "name": "شاورما", "base_price": "3.500"} | over
    made = await client.post(f"/merchant/stores/{store_id}/menu/items", json=body, headers=headers)
    assert made.status_code == 201, made.text
    return made.json()
