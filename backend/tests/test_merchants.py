"""**تسجيلُ المتجر ووثائقُه واعتمادُه** (`SPEC-DELIVERY.md` §D1.4 و§D1.5، أمرُ المالك ٢٥/١٢).

ما يُقاس: التسجيلُ مغلقٌ بالسكوت · **حسابُ المتجر منفصلٌ عن حساب الراكب والرقمُ واحد** · لا متجرَ عاملاً بلا وثائقه المطلوبة وبلا موعد صرف ·
متجرُ غيرك «غيرُ موجود» · الأرقامُ للمالك وحدَه · الصيدليّةُ مطفأة · وفتحُ وثيقةِ هويّةٍ قيدٌ في السجلّ.
"""

from __future__ import annotations

import io
import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient
from PIL import Image
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from app.models.merchant import Merchant
from app.models.user import User
from tests.helpers import DRIVER, RIDER, auth, real_jpeg, register
from tests.merchant_helpers import (
    BRANCH,
    CUSTOMER,
    MERCHANT,
    OTHER_MERCHANT,
    STORE,
    approved_store,
    documents_accepted,
    new_store,
    open_signup,
    signed_in,
    upload,
)

pytestmark = pytest.mark.asyncio


async def _register_raw(client: AsyncClient, payload: dict):
    from app.core.phone import normalize_phone
    from app.services.firebase_auth import mock_token

    body = payload | {"verification_token": mock_token(normalize_phone(payload["phone"], payload["country_code"]))}
    return await client.post("/auth/register", json=body)


# ------------------------------------------------------------------ الحساب


async def test_signup_is_closed_until_the_owner_opens_it(client: AsyncClient) -> None:
    for payload in (MERCHANT, CUSTOMER):
        refused = await _register_raw(client, payload)
        assert refused.status_code == 403, refused.text
        assert refused.json()["code"] == "delivery_signup_closed"


async def test_opening_merchant_signup_does_not_open_the_customers(client: AsyncClient, session_factory) -> None:
    await open_signup(session_factory)
    assert (await _register_raw(client, CUSTOMER)).json()["code"] == "delivery_signup_closed"
    assert (await _register_raw(client, MERCHANT)).status_code == 201


async def test_a_delivery_role_without_its_app_is_refused(client: AsyncClient, session_factory) -> None:
    """**وإلا وُلد حسابٌ دورُه «متجر» ونوعُه `taxo`** يحجز رقمَ راكب."""
    await open_signup(session_factory)
    bare = {key: value for key, value in MERCHANT.items() if key != "app"}
    refused = await _register_raw(client, bare)
    assert refused.status_code == 403 and refused.json()["code"] == "wrong_app_for_role", refused.text
    assert (await _register_raw(client, MERCHANT | {"app": "rider"})).status_code == 403


async def test_one_phone_is_three_separate_accounts(client: AsyncClient, session_factory) -> None:
    await open_signup(session_factory, delivery_enabled=True)
    phone = MERCHANT["phone"]
    ids = {(await register(client, payload | {"phone": phone}))["user"]["id"] for payload in (RIDER, MERCHANT, CUSTOMER)}
    assert len(ids) == 3
    async with session_factory() as session:
        kinds = set(await session.scalars(select(User.account_kind)))
    assert {kind.value for kind in kinds} == {"taxo", "merchant", "market"}

    # **وكلُّ تطبيقٍ يدخل حسابَه**
    for app, role in (("rider", "rider"), ("merchant", "merchant"), ("market", "customer")):
        entered = await client.post(
            "/auth/login", json={"phone": phone, "password": "SuperSecret123", "country_code": "JO", "app": app}
        )
        assert entered.status_code == 200, entered.text
        assert entered.json()["user"]["role"] == role


async def test_a_merchant_session_opens_no_ride_door(client: AsyncClient, session_factory) -> None:
    await open_signup(session_factory)
    headers = await signed_in(client)
    assert (await client.get("/drivers/me", headers=headers)).status_code in (403, 404)
    assert (await client.get("/admin/merchants?country_code=JO", headers=headers)).status_code == 403
    # **والعكس**: الراكبُ والكابتنُ لا يفتحان باب المتجر
    for payload in (RIDER, DRIVER):
        other = auth(await register(client, payload))
        assert (await client.get("/merchant/stores", headers=other)).status_code == 403


# ------------------------------------------------------------------ المتجر


async def test_a_new_store_waits_for_review_and_says_what_is_missing(client: AsyncClient, session_factory) -> None:
    await open_signup(session_factory)
    headers = await signed_in(client)
    store = await new_store(client, headers)
    assert store["status"] == "pending_review" and store["settlement_cycle"] is None
    assert [kind["key"] for kind in store["to_upload"]] == ["owner_id", "storefront_photo"]
    assert store["is_taxoeat"] is True
    # يومُ التقرير يومُ بلد المتجر، والتطبيقُ يحسبه منها
    assert store["timezone"] == "Asia/Amman"
    branch = store["branches"][0]
    assert (round(branch["lat"], 4), round(branch["lng"], 4)) == (BRANCH["lat"], BRANCH["lng"])
    assert branch["is_open_now"] is True

    again = await client.post("/merchant/stores", json=STORE | {"name": "ثانٍ"}, headers=headers)
    assert again.status_code == 409 and again.json()["code"] == "merchant_application_pending"


async def test_a_branch_outside_the_country_is_refused(client: AsyncClient, session_factory) -> None:
    await open_signup(session_factory)
    headers = await signed_in(client)
    far = await client.post("/merchant/stores", json=STORE | {"branch": BRANCH | {"lat": 48.85, "lng": 2.35}}, headers=headers)
    assert far.status_code in (400, 409, 422), far.text
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(Merchant)) == 0


async def test_pharmacies_stay_closed(client: AsyncClient, session_factory) -> None:
    await open_signup(session_factory)
    refused = await client.post("/merchant/stores", json=STORE | {"category": "pharmacy"}, headers=await signed_in(client))
    assert refused.status_code == 403 and refused.json()["code"] == "merchant_category_closed"


async def test_another_owners_store_does_not_exist(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    await open_signup(session_factory)
    mine = await signed_in(client)
    theirs = await signed_in(client, OTHER_MERCHANT)
    store = await new_store(client, mine)
    document = (await upload(client, mine, store["id"], "owner_id")).json()
    base = f"/merchant/stores/{store['id']}"
    answers = [
        await client.get(base, headers=theirs),
        await client.patch(base, json={"description": "لي"}, headers=theirs),
        await client.get(f"{base}/menu", headers=theirs),
        await client.get(f"{base}/documents/{document['id']}/file", headers=theirs),
        await upload(client, theirs, store["id"], "owner_id"),
        await client.post(f"{base}/menu/categories", json={"name": "قسم"}, headers=theirs),
        await client.post(f"{base}/branches", json=BRANCH, headers=theirs),
        await client.post(f"{base}/branches/{store['branches'][0]['id']}/state", json={"status": "closed"}, headers=theirs),
        await client.post(f"{base}/resubmit", headers=theirs),
    ]
    assert [answer.status_code for answer in answers] == [404] * len(answers)
    assert (await client.get("/merchant/stores", headers=theirs)).json() == []


# ------------------------------------------------------------------ الاعتماد


async def test_no_store_works_before_its_documents_and_its_cycle(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    await open_signup(session_factory)
    headers = await signed_in(client)
    store = await new_store(client, headers)
    door = f"/admin/merchants/{store['id']}/approve"

    early = await client.post(door, json={"settlement_cycle": "weekly"}, headers=admin_headers)
    assert early.status_code == 409 and early.json()["code"] == "merchant_documents_missing"
    await documents_accepted(client, headers, admin_headers, store["id"])
    # **الموعدُ يُختار ولا يُفترض**
    assert (await client.post(door, json={}, headers=admin_headers)).status_code == 422

    done = await client.post(door, json={"settlement_cycle": "biweekly"}, headers=admin_headers)
    assert done.status_code == 200, done.text
    assert done.json()["status"] == "active" and done.json()["settlement_cycle"] == "biweekly"
    assert (await client.post(door, json={"settlement_cycle": "weekly"}, headers=admin_headers)).status_code == 409

    # **الاثنان يقرآن الشيءَ نفسَه** — حقلاً حقلاً
    mine = (await client.get(f"/merchant/stores/{store['id']}", headers=headers)).json()
    theirs = (await client.get(f"/admin/merchants/{store['id']}", headers=admin_headers)).json()
    assert mine == {key: theirs[key] for key in mine}


async def test_a_rejected_store_fixes_and_sends_again(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    await open_signup(session_factory)
    headers = await signed_in(client)
    store = await new_store(client, headers)
    base = f"/merchant/stores/{store['id']}"
    refused = await client.post(f"/admin/merchants/{store['id']}/reject", json={"reason": "الصورة غير واضحة"}, headers=admin_headers)
    assert refused.status_code == 200, refused.text
    assert (await client.get(base, headers=headers)).json()["review_note"] == "الصورة غير واضحة"

    # المرفوضُ لا يُعتمد مباشرةً، ولا يُعاد قبل رفع ما ينقص
    assert (await client.post(f"/admin/merchants/{store['id']}/approve", json={"settlement_cycle": "daily"}, headers=admin_headers)).status_code == 409
    assert (await client.post(f"{base}/resubmit", headers=headers)).json()["code"] == "merchant_documents_missing"
    for kind in ("owner_id", "storefront_photo"):
        assert (await upload(client, headers, store["id"], kind)).status_code == 200
    back = await client.post(f"{base}/resubmit", headers=headers)
    assert back.status_code == 200 and back.json()["status"] == "pending_review" and back.json()["review_note"] is None


async def test_an_accepted_document_of_a_working_store_is_locked(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    await open_signup(session_factory)
    headers = await signed_in(client)
    store = await approved_store(client, headers, admin_headers)
    locked = await upload(client, headers, store["id"], "owner_id")
    assert locked.status_code == 409 and locked.json()["code"] == "merchant_document_locked"
    renamed = await client.patch(f"/merchant/stores/{store['id']}", json={"name": "اسمٌ آخر"}, headers=headers)
    assert renamed.status_code == 409
    # **ورفضُ مطلوبٍ لمتجرٍ عاملٍ يحتاج إيقافَه أوّلاً**
    owner_id = next(doc["id"] for doc in store["documents"] if doc["doc_type"] == "owner_id")
    review = f"/admin/merchants/{store['id']}/documents/{owner_id}/review"
    assert (await client.post(review, json={"approved": False, "note": "انتهت صلاحيّتها"}, headers=admin_headers)).status_code == 409
    stopped = await client.post(f"/admin/merchants/{store['id']}/suspend", json={"reason": "وثيقةٌ انتهت"}, headers=admin_headers)
    assert stopped.status_code == 200 and stopped.json()["status"] == "suspended"
    assert (await client.post(review, json={"approved": False, "note": "انتهت صلاحيّتها"}, headers=admin_headers)).status_code == 200
    # **ولا يعود يعمل بلا مطلوبه**
    back = await client.post(f"/admin/merchants/{store['id']}/reactivate", headers=admin_headers)
    assert back.status_code == 409 and back.json()["code"] == "merchant_documents_missing"


async def test_the_numbers_belong_to_the_owner(client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict) -> None:
    await open_signup(session_factory)
    store = await approved_store(client, await signed_in(client), admin_headers)
    assert store["commission_percent_override"] is None
    door = f"/admin/merchants/{store['id']}/terms"
    assert (await client.patch(door, json={"commission_percent_override": "5.00"}, headers=admin_headers)).status_code == 403
    saved = await client.patch(door, json={"commission_percent_override": "5.00", "settlement_cycle": "monthly"}, headers=owner_headers)
    assert saved.status_code == 200, saved.text
    assert Decimal(saved.json()["commission_percent_override"]) == 5 and saved.json()["settlement_cycle"] == "monthly"
    # **والموعدُ لا يُفرَّغ لمتجرٍ عامل**
    assert (await client.patch(door, json={"settlement_cycle": None}, headers=owner_headers)).status_code == 422
    async with session_factory() as session:
        entry = await session.scalar(select(AdminAuditLog).where(AdminAuditLog.entity_type == "merchant_terms"))
    assert set(entry.details["changes"]) == {"commission_percent_override", "settlement_cycle"}


async def test_support_reads_and_does_not_decide(client: AsyncClient, session_factory, support_headers: dict) -> None:
    await open_signup(session_factory)
    headers = await signed_in(client)
    store = await new_store(client, headers)
    listed = await client.get("/admin/merchants?country_code=JO&status=pending_review", headers=support_headers)
    assert listed.status_code == 200 and listed.json()["total"] == 1, listed.text
    assert listed.json()["rows"][0]["id"] == store["id"]
    for verb, body in (("approve", {"settlement_cycle": "weekly"}), ("reject", {"reason": "لا سبب"}), ("suspend", {"reason": "لا سبب"})):
        assert (await client.post(f"/admin/merchants/{store['id']}/{verb}", json=body, headers=support_headers)).status_code == 403


async def test_opening_an_identity_document_is_recorded(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    await open_signup(session_factory)
    headers = await signed_in(client)
    store = await new_store(client, headers)
    document = (await upload(client, headers, store["id"], "owner_id")).json()
    assert "file_path" not in document
    opened = await client.get(f"/admin/merchants/{store['id']}/documents/{document['id']}/file", headers=admin_headers)
    assert opened.status_code == 200 and opened.headers["cache-control"] == "private, no-store"
    async with session_factory() as session:
        entry = await session.scalar(select(AdminAuditLog).where(AdminAuditLog.entity_type == "merchant_document_file"))
    assert entry is not None and str(entry.entity_id) == document["id"]


# ------------------------------------------------------------------ الصور والفروع


async def test_a_public_picture_loses_its_metadata_and_a_pdf_is_refused(client: AsyncClient, session_factory) -> None:
    await open_signup(session_factory)
    headers = await signed_in(client)
    store = await new_store(client, headers)
    raw = io.BytesIO()
    exif = Image.Exif()
    exif[0x010F] = "PHONE-MAKER"
    Image.new("RGBA", (40, 40), (0, 0, 0, 0)).convert("RGB").save(raw, format="JPEG", exif=exif)
    door = f"/merchant/stores/{store['id']}/images/logo"
    saved = await client.put(door, files={"file": ("a.jpg", raw.getvalue(), "image/jpeg")}, headers=headers)
    assert saved.status_code == 200, saved.text
    shown = await client.get(saved.json()["logo_url"])
    assert shown.status_code == 200 and b"PHONE-MAKER" not in shown.content
    # **عنوانُ الصورة يتغيّر مع كلِّ رفع**
    second = await client.put(door, files={"file": ("b.jpg", real_jpeg((1, 2, 3)), "image/jpeg")}, headers=headers)
    assert second.json()["logo_url"] != saved.json()["logo_url"]
    refused = await client.put(door, files={"file": ("a.pdf", b"%PDF-1.4 x", "application/pdf")}, headers=headers)
    assert refused.status_code == 422, refused.text


async def test_a_transparent_logo_lands_on_white() -> None:
    from app.services import photo_clean

    raw = io.BytesIO()
    Image.new("RGBA", (20, 20), (0, 0, 0, 0)).save(raw, format="PNG")
    clean = photo_clean.strip(raw.getvalue(), on_white=True)
    assert min(Image.open(io.BytesIO(clean)).getpixel((10, 10))) > 240


async def test_a_branch_pauses_closes_and_reopens(client: AsyncClient, session_factory) -> None:
    await open_signup(session_factory)
    headers = await signed_in(client)
    store = await new_store(client, headers)
    door = f"/merchant/stores/{store['id']}/branches/{store['branches'][0]['id']}"
    paused = (await client.post(f"{door}/state", json={"status": "paused", "minutes": 30}, headers=headers)).json()
    assert paused["is_open_now"] is False and paused["paused_until"] is not None
    assert (await client.post(f"{door}/state", json={"status": "active"}, headers=headers)).json()["is_open_now"] is True
    shut = await client.patch(door, json={"opening_hours": {}}, headers=headers)
    assert shut.status_code == 200 and shut.json()["is_open_now"] is False
    bad = await client.patch(door, json={"opening_hours": {"sat": [["10:00", "14:00"], ["13:00", "15:00"]]}}, headers=headers)
    assert bad.status_code == 422
    assert (await client.patch(door, json={"name": None}, headers=headers)).status_code == 422
    assert (await client.patch(door, json={"lat": 31.95}, headers=headers)).status_code == 422


async def test_document_types_are_rows_the_panel_edits(client: AsyncClient, session_factory, owner_headers: dict, support_headers: dict) -> None:
    await open_signup(session_factory)
    body = {"country_code": "JO", "key": "health_licence", "name": "رخصة صحية", "required": True}
    assert (await client.post("/admin/merchants/document-types", json=body, headers=support_headers)).status_code == 403
    made = await client.post("/admin/merchants/document-types", json=body, headers=owner_headers)
    assert made.status_code == 201, made.text
    assert (await client.post("/admin/merchants/document-types", json=body, headers=owner_headers)).status_code == 409
    headers = await signed_in(client)
    assert "health_licence" in [kind["key"] for kind in (await client.get("/merchant/document-types", headers=headers)).json()]
    off = await client.patch(f"/admin/merchants/document-types/{made.json()['id']}", json={"is_active": False}, headers=owner_headers)
    assert off.status_code == 200
    assert "health_licence" not in [kind["key"] for kind in (await client.get("/merchant/document-types", headers=headers)).json()]
    assert (await client.patch(f"/admin/merchants/document-types/{uuid.uuid4()}", json={"is_active": True}, headers=owner_headers)).status_code == 404
