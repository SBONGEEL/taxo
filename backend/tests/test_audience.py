"""**«الجمهور»: مرشِّحاتٌ وإشعارٌ جماعيّ** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١١، SPEC §١٢٧)."""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.audit import AdminAuditLog
from app.models.notification import UserNotification
from app.models.user import User
from tests.helpers import DRIVER, RIDER, SECOND_DRIVER, THIRD_DRIVER, auth, register, upload_document


async def _preview(client: AsyncClient, headers: dict, **filter_) -> dict:
    response = await client.post("/admin/audience/preview", json={"filter": filter_}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_filters_then_notify_selected_and_all(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    amman = next(
        c["id"] for c in (await client.get("/catalog/cities", params={"country": "JO"})).json() if c["name_ar"] == "عمّان"
    )
    first = await register(client, DRIVER | {"city_id": amman})
    second = await register(client, SECOND_DRIVER)
    third = await register(client, THIRD_DRIVER)
    rider = await register(client, RIDER)
    await upload_document(client, auth(second))
    # **حسابُ التجربة لا يدخل ما لم يُطلب**
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == third["user"]["id"]).values(is_test=True))
        await session.commit()
    await client.put(
        "/me/devices",
        json={"device_id": "dev-1", "token": "fcm-aud-1", "platform": "android", "app_version": "2.4.1"},
        headers=auth(first),
    )

    drivers = await _preview(client, admin_headers, role="driver", country_code="JO")
    assert drivers["count"] == 2
    assert all("phone" not in row for row in drivers["rows"])
    assert (await _preview(client, admin_headers, role="driver", include_test=True))["count"] == 3
    assert (await _preview(client, admin_headers, role="driver", city_ids=[amman]))["count"] == 1
    assert (await _preview(client, admin_headers, role="driver", documents="pending_review"))["count"] == 1
    assert (await _preview(client, admin_headers, role="driver", documents="incomplete"))["count"] == 2
    assert (await _preview(client, admin_headers, role="driver", subscription="none"))["count"] == 2
    assert (await _preview(client, admin_headers, role="driver", app_version="2.4"))["count"] == 1
    assert (await _preview(client, admin_headers, role="driver", active_within_days=1))["count"] == 1
    assert (await _preview(client, admin_headers, role="driver", inactive_for_days=1))["count"] == 1
    assert (await _preview(client, admin_headers, role="rider"))["count"] >= 1

    # **المحدَّدون** — ومعرّفُ حساب التجربة يُسقطه المرشِّح
    selected = await client.post(
        "/admin/audience/notify",
        json={
            "filter": {"role": "driver"},
            "user_ids": [first["user"]["id"], third["user"]["id"]],
            "title": "تنبيه",
            "body": "أكمل وثائقك من التطبيق",
        },
        headers=admin_headers,
    )
    assert selected.status_code == 202, selected.text
    assert selected.json()["queued"] == 1

    # **كلُّ من يطابق**
    everyone = await client.post(
        "/admin/audience/notify",
        json={"filter": {"role": "driver", "country_code": "JO"}, "title": "تنبيه عامّ", "body": "تحديثٌ جديد"},
        headers=admin_headers,
    )
    assert everyone.json()["queued"] == 2

    async with session_factory() as session:
        inbox = await session.scalar(
            select(func.count()).select_from(UserNotification).where(UserNotification.title.in_(("تنبيه", "تنبيه عامّ")))
        )
        assert inbox == 3
        audited = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "audience_message")
        )
        assert audited == 2
    assert rider  # الراكبُ لا يصله ما للكباتن
    async with session_factory() as session:
        assert (
            await session.scalar(
                select(func.count()).select_from(UserNotification).where(UserNotification.user_id == rider["user"]["id"])
            )
        ) == 0


async def test_nobody_matches_sends_nothing(client: AsyncClient, admin_headers: dict) -> None:
    refused = await client.post(
        "/admin/audience/notify",
        json={"filter": {"role": "driver", "country_code": "DZ"}, "title": "تنبيه", "body": "نصّ"},
        headers=admin_headers,
    )
    assert refused.status_code == 422, refused.text
