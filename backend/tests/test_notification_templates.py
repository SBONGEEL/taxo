"""**قوالبُ الإشعارات وصورةُ الإشعار** (أمرُ المالك ٢٠٢٦-١٢-١٠ الثالث/ب/٥ و٦).

- **الأردنُّ يُبذر مرّةً** بمواضيعه العشرة، قوالبُ الكابتن غيرُ قوالب الراكب، **وبلا «يا كبتن»**؛ وما حذفه المشرفُ لا يعود.
- **إضافةٌ وتعديلٌ وترتيبٌ وإخفاءٌ وحذف** — وكلُّ تغييرٍ مُدقَّق؛ والموضوعُ الذي فيه قوالبُ لا يُحذف.
- **لا يُرسل إشعارٌ وفيه موضعٌ فارغ `{…}`**.
- **الصورةُ تُضغط** (JPEG ≤ ٣٠٠ ك.ب، ≤ ١٢٠٠ بكسل) **وبابُها عامّ**، وتصل في الإشعار (`notification.image`) وفي صندوق الوارد (`data.image`).
"""

from __future__ import annotations

import io
import uuid

import pytest
from httpx import AsyncClient
from PIL import Image
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from tests.helpers import RIDER, auth, enable_push_provider, pushes_to, register, register_device

pytestmark = pytest.mark.usefixtures("jordan_settings")


async def _jo(client: AsyncClient, headers: dict) -> list[dict]:
    response = await client.get("/admin/notification-templates", params={"country": "JO"}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_jordan_is_seeded_once_with_separate_roles_and_no_ya_captain(client: AsyncClient, admin_headers: dict) -> None:
    topics = await _jo(client, admin_headers)
    names = [topic["name_ar"] for topic in topics]
    assert names[:3] == ["الترحيب", "تجنيد الكباتن", "المؤسِّسون"] and "العروض" in names and "تقييم التطبيق" in names and len(names) == 16
    # **ومواضيعُ الركّاب** (١٥/١٢، ٤) بعدها
    assert names[11:] == ["الباقات", "تذكيرٌ بعد غياب", "الطقس", "تقييم الرحلة", "الدعوات"]
    templates = [row for topic in topics for row in topic["templates"]]
    assert {row["role"] for row in templates} == {"captain", "rider"}
    assert not any("يا كبتن" in row["title"] + row["body"] or "يا كابتن" in row["title"] + row["body"] for row in templates)
    offers = next(topic for topic in topics if topic["name_ar"] == "العروض")["templates"]
    assert all("{" in row["title"] + row["body"] for row in offers)
    # **ليبيا والجزائر بقوالب الركّاب وحدَها، بلهجتيهما** (١٥/١٢، ٤)
    for code in ("LY", "DZ"):
        other = (await client.get("/admin/notification-templates", params={"country": code}, headers=admin_headers)).json()
        rows = [row for topic in other for row in topic["templates"]]
        assert len(other) == 9 and rows and {row["role"] for row in rows} == {"rider"}

    # **وما حُذف لا يعود** — القراءةُ الثانيةُ لا تبذر ثانيةً
    support = next(topic for topic in topics if topic["name_ar"] == "الدعم")
    for row in support["templates"]:
        assert (await client.delete(f"/admin/notification-templates/{row['id']}", headers=admin_headers)).status_code == 204
    assert (await client.delete(f"/admin/notification-templates/topics/{support['id']}", headers=admin_headers)).status_code == 204
    again = await _jo(client, admin_headers)
    assert "الدعم" not in [topic["name_ar"] for topic in again] and len(again) == 15


def test_the_rider_templates_cover_every_kind_with_a_screen_and_the_migration_matches() -> None:
    """**كلُّ نوعٍ في لوحة قوالب الركّاب له قالبٌ في كلِّ دولة**، والزرُّ شاشةٌ في تطبيق الراكب (`campaigns.LINKS`)، **ونصوصُ
    الترحيلة 0232 هي البذرةُ حرفاً** — فالإنتاجُ المبذورُ والدولةُ الجديدةُ يريان القالبَ نفسَه."""
    import importlib.util
    from pathlib import Path

    from app.services.campaigns import LINKS
    from app.services.notification_template_seed import RIDER_DZ, RIDER_JO, RIDER_LY

    path = next(Path(__file__).resolve().parents[1].glob("alembic/versions/0232_*.py"))
    spec = importlib.util.spec_from_file_location("m0232", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert module.RIDER_JO == RIDER_JO
    for seed in (RIDER_LY, RIDER_DZ):
        names = {topic for topic, _ in seed}
        assert {"الترحيب", "الباقات", "العروض", "تذكيرٌ بعد غياب", "السلامة", "الطقس", "تقييم الرحلة", "الدعوات", "تحديثات التطبيق"} <= names
    for seed in (RIDER_JO, RIDER_LY, RIDER_DZ):
        for _topic, items in seed:
            for title, body, link in items:
                assert len(title) <= 120 and len(body) <= 500 and "يا كابتن" not in body
                assert link is None or "rider" in LINKS[link][1]


async def test_admin_manages_topics_and_templates_and_every_change_is_audited(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    await _jo(client, admin_headers)
    topic = await client.post("/admin/notification-templates/topics", json={"country_code": "JO", "name_ar": "رمضان"}, headers=admin_headers)
    assert topic.status_code == 201, topic.text
    topic_id = topic.json()["id"]
    # **الاسمُ لا يتكرّر في الدولة**
    assert (await client.post("/admin/notification-templates/topics", json={"country_code": "JO", "name_ar": "رمضان"}, headers=admin_headers)).status_code == 409

    first = await client.post(
        "/admin/notification-templates",
        json={"topic_id": topic_id, "role": "rider", "title": "رمضان كريم 🧡", "body": "مشاويرك بأمان طول الشهر.", "link": "/offers"},
        headers=admin_headers,
    )
    assert first.status_code == 201, first.text
    second = await client.post(
        "/admin/notification-templates",
        json={"topic_id": topic_id, "role": "captain", "title": "رمضان كريم 🧡", "body": "صير متّصل بالوقت اللي بناسبك."},
        headers=admin_headers,
    )
    assert second.status_code == 201
    # **الرابطُ في تطبيق الدور** — «العروض» ليست في تطبيق الكابتن
    bad = await client.post(
        "/admin/notification-templates",
        json={"topic_id": topic_id, "role": "captain", "title": "عرض", "body": "نصٌّ قصير", "link": "/offers"},
        headers=admin_headers,
    )
    assert bad.status_code == 422

    edited = await client.patch(
        f"/admin/notification-templates/{first.json()['id']}", json={"body": "مشاويرك بأمان طول الشهر الفضيل.", "hidden": True}, headers=admin_headers
    )
    assert edited.status_code == 200 and edited.json()["hidden"] is True
    order = await client.put(
        "/admin/notification-templates/order", json={"topic_id": topic_id, "ids": [second.json()["id"], first.json()["id"]]}, headers=admin_headers
    )
    assert order.status_code == 204
    topics = await _jo(client, admin_headers)
    mine = next(row for row in topics if row["id"] == topic_id)
    assert [row["id"] for row in mine["templates"]] == [second.json()["id"], first.json()["id"]]

    ids = [row["id"] for row in topics]
    ids.remove(topic_id)
    ids.insert(0, topic_id)
    assert (await client.put("/admin/notification-templates/topics/order", json={"country_code": "JO", "ids": ids}, headers=admin_headers)).status_code == 204
    assert (await _jo(client, admin_headers))[0]["id"] == topic_id

    # **الموضوعُ الذي فيه قوالبُ لا يُحذف** — يُخفى
    assert (await client.delete(f"/admin/notification-templates/topics/{topic_id}", headers=admin_headers)).status_code == 409
    hidden = await client.patch(f"/admin/notification-templates/topics/{topic_id}", json={"hidden": True}, headers=admin_headers)
    assert hidden.status_code == 200 and hidden.json()["hidden"] is True

    async with session_factory() as session:
        rows = list(
            await session.scalars(
                select(AdminAuditLog).where(AdminAuditLog.entity_type.in_(["notification_template", "notification_template_topic"]))
            )
        )
    kinds = sorted((row.entity_type, row.action.value) for row in rows)
    assert ("notification_template", "create") in kinds and ("notification_template", "update") in kinds
    assert ("notification_template_topic", "create") in kinds and ("notification_template_topic", "update") in kinds
    edit = next(row for row in rows if row.entity_type == "notification_template" and row.details.get("changes", {}).get("hidden"))
    assert edit.details["changes"]["hidden"] == {"before": False, "after": True}
    assert all(row.actor_id is not None for row in rows)

    # **بلا صلاحيّة التسويق ⇒ 403**
    rider = auth(await register(client, RIDER))
    assert (await client.get("/admin/notification-templates", params={"country": "JO"}, headers=rider)).status_code == 403


async def test_a_template_with_an_empty_placeholder_is_never_sent(client: AsyncClient, admin_headers: dict) -> None:
    refused = await client.post(
        "/admin/campaigns",
        json={"title": "خصم {نسبة الخصم} على مشوارك", "body": "استخدم الرمز {رمز العرض}", "audience": "all_riders"},
        headers=admin_headers,
    )
    assert refused.status_code == 422, refused.text
    assert "{نسبة الخصم}" in refused.text
    filled = await client.post(
        "/admin/campaigns",
        json={"title": "خصم 20% على مشوارك 🧡", "body": "استخدم الرمز TAXO20 قبل الجمعة", "audience": "all_riders"},
        headers=admin_headers,
    )
    assert filled.status_code == 201, filled.text


def _png(width: int, height: int) -> bytes:
    image = Image.new("RGB", (width, height))
    for x in range(0, width, 7):
        for y in range(0, height, 7):
            image.putpixel((x, y), ((x * 13) % 255, (y * 7) % 255, (x * y) % 255))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


async def test_the_image_is_compressed_public_and_reaches_the_push_and_the_inbox(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    from datetime import UTC, datetime, time, timedelta

    from app.models.enums import CountryCode
    from app.services import campaigns

    # **حدودُ الصيغة والحجم**
    tiny = await client.put("/admin/campaigns/images", files={"file": ("a.png", _png(200, 100), "image/png")}, headers=admin_headers)
    assert tiny.status_code == 422
    pdf = await client.put("/admin/campaigns/images", files={"file": ("a.pdf", b"%PDF-1.4 hello", "application/pdf")}, headers=admin_headers)
    assert pdf.status_code == 422

    raw = _png(2400, 1200)
    uploaded = await client.put("/admin/campaigns/images", files={"file": ("big.png", raw, "image/png")}, headers=admin_headers)
    assert uploaded.status_code == 201, uploaded.text
    image = uploaded.json()
    assert image["width"] == 1200 and image["height"] == 600 and image["bytes"] <= 300 * 1024
    assert image["url"].endswith(f"/public/notification-images/{image['id']}.jpg")

    # **بابُها عامٌّ بلا دخول** — والمعرّفُ المجهولُ لا شيء
    public = await client.get(f"/public/notification-images/{image['id']}.jpg")
    assert public.status_code == 200 and public.headers["content-type"] == "image/jpeg"
    assert public.content[:3] == b"\xff\xd8\xff"
    assert (await client.get(f"/public/notification-images/{uuid.uuid4()}.jpg")).status_code == 404

    # **معرّفٌ بلا ملفٍّ يُرفض**
    ghost = await client.post(
        "/admin/campaigns", json={"title": "عرض", "body": "نصٌّ قصير", "audience": "all_riders", "image_id": str(uuid.uuid4())}, headers=admin_headers
    )
    assert ghost.status_code == 422

    await enable_push_provider(session_factory)
    async with session_factory() as session:
        setting = await campaigns.get_or_create_settings(session, CountryCode.JO)
        setting.quiet_hours_start = time(0, 0)
        setting.quiet_hours_end = time(0, 0)
        setting.timezone = "UTC"
        await session.commit()
    rider = auth(await register(client, RIDER))
    await register_device(client, rider, token="fcm-image-rider")
    created = await client.post(
        "/admin/campaigns",
        json={
            "title": "ويكند سعيد 🧡",
            "body": "طالع مشوار الويكند؟",
            "audience": "all_riders",
            "image_id": image["id"],
            "scheduled_at": (datetime.now(UTC) - timedelta(minutes=1)).isoformat(),
        },
        headers=admin_headers,
    )
    assert created.status_code == 201, created.text
    assert created.json()["image_id"] == image["id"]
    async with session_factory() as session:
        campaign = await campaigns.get_campaign(session, uuid.UUID(created.json()["id"]), for_update=True)
        await campaigns.dispatch(session, campaign)
        await session.commit()
    pushes = await pushes_to("fcm-image-rider")
    assert len(pushes) == 1
    assert pushes[0]["image_url"] == image["url"] and pushes[0]["data"]["image"] == image["url"]
    rows = (await client.get("/me/notifications", headers=rider)).json()
    assert rows[0]["data"]["image"] == image["url"]


def test_fcm_payload_carries_the_big_picture() -> None:
    from app.services.push import PushMessage
    from app.services.push.fcm import FcmPushProvider

    provider = FcmPushProvider(project_id="p", service_account={"client_email": "x@y", "private_key": "k"})
    url = "https://api.example/api/v1/public/notification-images/abc.jpg"
    payload = provider._payload("t", PushMessage(title="ع", body="ن", data={"type": "campaign"}, image_url=url))["message"]
    assert payload["notification"]["image"] == url
    assert payload["android"]["notification"]["image"] == url
    assert payload["apns"]["fcm_options"]["image"] == url and payload["apns"]["payload"]["aps"]["mutable-content"] == 1
    plain = provider._payload("t", PushMessage(title="ع", body="ن", data={"type": "campaign"}))["message"]
    assert "image" not in plain["notification"] and "fcm_options" not in plain["apns"]
