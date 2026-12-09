"""تاريخُ الميلاد والحدُّ الأدنى لعمر الكبتن (أمرُ المالك ٢٠٢٦-١٢-٠٩ الثالثَ عشر، SPEC §١٦١).

ما يُقاس هنا، **وكلُّه بحذف ما يحرسه**:

* **فارغٌ افتراضاً = لا حدّ**: كبتنٌ بعمر ١٦ يُسجَّل ما لم يُضبط شيء — حذفُ شرط `floor is not None` يُسقطه.
* **الحدُّ يُقرأ عند إنشاء حساب الكبتن وحدَه**: الراكبُ الصغيرُ يمرّ والحدُّ مضبوط — نزعُ شرط الدور يُسقطه.
* **ولا يُحجب كبتنٌ قائم**: من سُجّل قبل الضبط يدخل بعده ويقرأ ملفَّه كما كان.
* **والتاريخُ يُكتب كما أُرسل**، والمستقبلُ مرفوضٌ بحقله، والحدُّ بين ١٦ و٨٠ أو فارغ.
"""

from __future__ import annotations

from datetime import date

from httpx import AsyncClient
from sqlalchemy import select

from app.models.user import User
from tests.helpers import DRIVER, RIDER, auth, register
from tests.test_markets import markets_owner


def _years_ago(years: int) -> str:
    today = date.today()
    # ٢٩ فبراير لا يتكرّر — فاليومُ ٢٨ يكفي لعمرٍ مكتمل
    return today.replace(year=today.year - years, day=min(today.day, 28)).isoformat()


async def _floor(client: AsyncClient, owner: dict, age: int | None):
    return await client.put("/admin/markets/JO/min-captain-age", json={"age": age}, headers=owner["headers"])


async def _register_raw(client: AsyncClient, payload: dict):
    from app.core.phone import normalize_phone
    from app.services.firebase_auth import mock_token

    body = dict(payload)
    body.setdefault("verification_token", mock_token(normalize_phone(payload["phone"], payload["country_code"])))
    return await client.post("/auth/register", json=body)


async def test_no_floor_by_default_and_birth_is_stored(client: AsyncClient, session_factory) -> None:
    body = await register(client, DRIVER | {"date_of_birth": _years_ago(16)})
    async with session_factory() as session:
        stored = await session.scalar(select(User.date_of_birth).where(User.id == body["user"]["id"]))
    assert stored is not None and stored.isoformat() == _years_ago(16)


async def test_floor_blocks_a_young_new_captain_only(client: AsyncClient, admin_headers: dict) -> None:
    owner = await markets_owner(client, admin_headers)
    # **الكبتنُ القائمُ قبل الضبط** — بلا تاريخِ ميلادٍ أصلاً
    existing = await register(client, DRIVER)

    answer = await _floor(client, owner, 21)
    assert answer.status_code == 200, answer.text

    young = await _register_raw(client, DRIVER | {"phone": "0794444444", "date_of_birth": _years_ago(18)})
    assert young.status_code == 422, young.text
    assert young.json()["field"] == "date_of_birth"

    grown = await _register_raw(client, DRIVER | {"phone": "0795555555", "date_of_birth": _years_ago(30)})
    assert grown.status_code == 201, grown.text

    # الراكبُ لا يمسّه حدُّ الكبتن
    rider = await _register_raw(client, RIDER | {"date_of_birth": _years_ago(14)})
    assert rider.status_code == 201, rider.text

    # **ولا يُحجب كبتنٌ قائم**: ملفُّه يُقرأ بعد الضبط كما قبله
    me = await client.get("/drivers/me", headers=auth(existing))
    assert me.status_code == 200, me.text


async def test_floor_range_and_clearing(client: AsyncClient, admin_headers: dict) -> None:
    owner = await markets_owner(client, admin_headers)
    for bad in (15, 81):
        answer = await _floor(client, owner, bad)
        assert answer.status_code == 422, answer.text
    assert (await _floor(client, owner, 25)).status_code == 200
    cleared = await _floor(client, owner, None)
    assert cleared.status_code == 200, cleared.text
    # فارغٌ بعد التفريغ: الصغيرُ يمرّ من جديد
    again = await _register_raw(client, DRIVER | {"date_of_birth": _years_ago(17)})
    assert again.status_code == 201, again.text


async def test_future_birth_is_refused_by_field(client: AsyncClient) -> None:
    tomorrow = date.today().replace(year=date.today().year + 1).isoformat()
    answer = await _register_raw(client, DRIVER | {"date_of_birth": tomorrow})
    assert answer.status_code == 422, answer.text
