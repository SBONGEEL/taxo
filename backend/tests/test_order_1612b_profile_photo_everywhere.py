"""أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني، «ثانياً»: **صورةُ الراكب في كلِّ مكانٍ يجب أن تظهر فيه، وتتحدّث فوراً عند تغييرها أو حذفها.**

**ما كان مقيساً**: الراكبُ يرفع صورتَه فتظهر في «بياناتي» وحدَها؛ رأسُ «حسابي» يرسم الحرف لأنّ الجلسة لا تقول إنّ له صورة، ولوحةُ الإدارة
لا بابَ فيها لصورة الراكب أصلاً. **فالمقيسُ هنا**: `photo_rev` في ردِّ صاحبها يظهر مع الرفع **ويتغيّر مع الاستبدال ويصير `null` مع الحذف**،
وبابُ اللوحة يُري الصورةَ للمشرف (ولو محجوبة) ويقيّد الفتحَ في السجلّ، **و`photo_rev` لا يكشف مسارَ التخزين**، والكبتنُ قبل القبول لا يراها.
"""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from tests.helpers import DRIVER, approved_driver, bring_online, real_jpeg, request_ride, rider_session


async def _upload(client: AsyncClient, headers: dict, content: bytes | None = None) -> dict:
    response = await client.put(
        "/auth/me/photo",
        files={"file": ("me.jpg", content or real_jpeg(), "image/jpeg")},
        headers=headers,
    )
    assert response.status_code == 200, f"الرفعُ لم ينجح: {response.status_code} {response.text[:300]}"
    return response.json()


async def test_photo_rev_follows_upload_replace_and_delete(client: AsyncClient, jordan_settings: None) -> None:
    rider = await rider_session(client)
    me = (await client.get("/auth/me", headers=rider["headers"])).json()
    assert me["photo_rev"] is None, "بلا صورةٍ يُرسم الحرف"

    first = (await _upload(client, rider["headers"]))["photo_rev"]
    assert first, "بعد الرفع يعرف التطبيقُ أنّ له صورة"
    assert (await client.get("/auth/me", headers=rider["headers"])).json()["photo_rev"] == first

    second = (await _upload(client, rider["headers"]))["photo_rev"]
    assert second and second != first, "الاستبدالُ يغيّر البصمة فتُعاد الصورةُ في كلِّ دائرة"

    cleared = await client.delete("/auth/me/photo", headers=rider["headers"])
    assert cleared.status_code == 200
    assert cleared.json()["photo_rev"] is None, "الحذفُ يُرجع الحرفَ في كلِّ مكان"


async def test_photo_rev_does_not_reveal_the_storage_path(client: AsyncClient, jordan_settings: None) -> None:
    rider = await rider_session(client)
    body = await _upload(client, rider["headers"])
    assert "/" not in body["photo_rev"] and "." not in body["photo_rev"]
    assert "photo_path" not in body


async def test_the_admin_sees_the_rider_photo_and_the_opening_is_logged(
    client: AsyncClient, session_factory, jordan_settings: None, admin_headers: dict
) -> None:
    rider = await rider_session(client)
    rider_id = (await client.get("/auth/me", headers=rider["headers"])).json()["id"]

    missing = await client.get(f"/admin/users/{rider_id}/photo", headers=admin_headers)
    assert missing.status_code == 404, "بلا صورةٍ يرسم رأسُ الملفِّ الحرف"

    await _upload(client, rider["headers"])
    account = (await client.get(f"/admin/users/{rider_id}", headers=admin_headers)).json()
    assert account["photo_rev"], "اللوحةُ تعرف من الحساب أنّ له صورة"

    seen = await client.get(f"/admin/users/{rider_id}/photo", headers=admin_headers)
    assert seen.status_code == 200
    assert seen.headers["content-type"].startswith("image/")
    assert len(seen.content) > 100

    async with session_factory() as session:
        logged = (
            await session.scalars(select(AdminAuditLog).where(AdminAuditLog.entity_type == "user_photo"))
        ).all()
    assert len(logged) == 1, "فتحُ وجه شخصٍ قيدُ قراءة"


async def test_a_rider_cannot_open_the_admin_photo_door(client: AsyncClient, jordan_settings: None) -> None:
    rider = await rider_session(client)
    rider_id = (await client.get("/auth/me", headers=rider["headers"])).json()["id"]
    await _upload(client, rider["headers"])
    denied = await client.get(f"/admin/users/{rider_id}/photo", headers=rider["headers"])
    assert denied.status_code in (401, 403)


async def test_a_driver_does_not_see_the_rider_before_accepting(
    client: AsyncClient, session_factory, jordan_settings: None
) -> None:
    """**«الكابتن يراها بعد قبوله الطلب فقط»** — رحلةٌ مطلوبةٌ لم يقبلها لا تُفتح له."""
    rider = await rider_session(client)
    await _upload(client, rider["headers"])
    driver = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, driver)
    ride = await request_ride(client, rider["headers"])
    denied = await client.get(f"/rides/{ride['id']}/rider/photo", headers=driver["headers"])
    assert denied.status_code in (403, 404)
