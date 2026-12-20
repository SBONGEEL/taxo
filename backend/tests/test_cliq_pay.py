"""**الدفعُ بكليك في الأردن بمراجعةٍ يدويّة** (أمرُ المالك ١٨/١٢ — `design/OWNER-2026-12-18-CLIQ-JORDAN-ORDER.md`).

* **الإعدادُ للمالك وحدَه، ولا معرّفَ في الشيفرة**: الطريقةُ غائبةٌ حتى يحفظها المالك، ولا تُشعل ناقصة، ولا يبدّلها مشرفُ الإعدادات.
* **يظهر في الأردن وحدَه** — ولو كان مفتاحُ النظام العامّ مطفأً؛ وليبيا والجزائر لا تريانه.
* **الطلبُ بإيصالٍ ومرجع**، ومرجعٌ مكرَّرٌ يُردّ، **والاعتمادُ يشحن مرّةً** برقم فاتورةٍ متسلسل، **وصاحبُ الدفعة لا يعتمدها**.
* **الاشتراكُ يُفعَّل، والباقةُ تُشترى، والمستحقّاتُ تُسدَّد** عند الاعتماد؛ والرفضُ بسببٍ ولا مالَ يتحرّك؛ وصاحبُها يُشعَر في الحالين.
* **ولا صفَّ يُحذف** — القاعدةُ ترفض.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select, text

from app.core.exceptions import AppError, PermissionDenied
from app.models.enums import CountryCode, FeatureKey
from app.models.feature_flag import FeatureFlag
from app.models.notification import UserNotification as Notification
from app.models.payment_request import PaymentRequest, PayMethod
from app.services import cliq_pay
from tests.helpers import DRIVER, RIDER, auth, ensure_plan, enable_features, register, rider_session

PNG = b"\x89PNG\r\n\x1a\n" + b"cliq-receipt-one" * 20
PNG_OTHER = b"\x89PNG\r\n\x1a\n" + b"cliq-receipt-two" * 20
#: **معرّفٌ وهميٌّ للاختبار وحدَه** — يُكتب في قاعدة الاختبار لا في الشيفرة المنشورة
ALIAS = "TESTALIAS01"
RECIPIENT = "مستلم الاختبار"


async def _wallet_on(session_factory, *, general: bool = False) -> None:
    async with session_factory() as session:
        session.add(FeatureFlag(country_code=CountryCode.JO, feature_key=FeatureKey.WALLET_ENABLED.value, enabled=True))
        session.add(
            FeatureFlag(country_code=CountryCode.JO, feature_key=FeatureKey.PAYMENT_REQUESTS_ENABLED.value, enabled=general)
        )
        await session.commit()


async def _owner_sets(client: AsyncClient, owner_headers: dict, **body) -> dict:
    response = await client.put(
        "/admin/cliq/settings", json={"alias": ALIAS, "recipient": RECIPIENT, "enabled": True} | body, headers=owner_headers
    )
    assert response.status_code == 200, response.text
    return response.json()


async def _method_id(session_factory) -> uuid.UUID:
    async with session_factory() as session:
        row = await cliq_pay.method(session)
        assert row is not None
        return row.id


async def _submit(client: AsyncClient, headers: dict, provider: uuid.UUID, amount: str, *, reference: str | None = "REF-1",
                  receipt: bytes | None = PNG, purpose: str = "wallet_topup", plan_id: str | None = None,
                  package_plan_id: str | None = None, wallet: str | None = None):
    data = {"provider_id": str(provider), "purpose": purpose, "amount": amount}
    if reference is not None:
        data["reference"] = reference
    if plan_id is not None:
        data["plan_id"] = plan_id
    if package_plan_id is not None:
        data["package_plan_id"] = package_plan_id
    if wallet is not None:
        data["wallet"] = wallet
    files = {"receipt": ("receipt.png", receipt, "image/png")} if receipt is not None else None
    return await client.post("/payment-requests", data=data, files=files, headers=headers)


async def _balance(client: AsyncClient, headers: dict) -> Decimal:
    response = await client.get("/wallet/me", headers=headers)
    assert response.status_code == 200, response.text
    return Decimal(response.json()["balance"])


# ------------------------------------------------------------------ الإعداد


async def test_nothing_exists_until_the_owner_saves_it_and_it_never_lights_half_done(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    await _wallet_on(session_factory)
    empty = await client.get("/admin/cliq/settings", headers=owner_headers)
    assert empty.status_code == 200 and empty.json()["exists"] is False
    # **ليس للمشرف** — ولو ملك كلَّ صلاحيّات الإعداد
    assert (await client.get("/admin/cliq/settings", headers=admin_headers)).status_code == 403
    assert (await client.put("/admin/cliq/settings", json={"enabled": False}, headers=admin_headers)).status_code == 403
    half = await client.put("/admin/cliq/settings", json={"alias": ALIAS, "enabled": True}, headers=owner_headers)
    assert half.status_code == 422, half.text
    bad = await client.put("/admin/cliq/settings", json={"alias": "معرّف عربيّ", "recipient": RECIPIENT}, headers=owner_headers)
    assert bad.status_code == 422, bad.text
    saved = await _owner_sets(client, owner_headers, alias="testalias01 ")
    assert saved["configured"] is True and saved["enabled"] is True and saved["alias"] == ALIAS
    # **والبابُ العامُّ لا يبدّله** لمن يملك `settings.write`
    method_id = await _method_id(session_factory)
    patched = await client.patch(f"/admin/payment-methods/{method_id}", json={"account_number": "OTHER"}, headers=admin_headers)
    assert patched.status_code == 403, patched.text


async def test_shown_in_jordan_only_even_with_the_general_switch_off(
    client: AsyncClient, session_factory, owner_headers: dict
) -> None:
    await _wallet_on(session_factory, general=False)
    jordanian = await rider_session(client)
    config = (await client.get("/config")).json()
    jo = next(c for c in config["countries"] if c["country_code"] == "JO")
    assert jo["features"]["cliq_pay_enabled"] is False
    await _owner_sets(client, owner_headers)
    body = (await client.get("/payment-requests/methods", headers=jordanian["headers"])).json()
    cliq = next(m for m in body["methods"] if m["code"] == "cliq")
    assert cliq["account_number"] == ALIAS and cliq["account_holder"] == RECIPIENT
    assert cliq["requires_receipt"] is True and cliq["instructions"]
    config = (await client.get("/config")).json()
    flags = {c["country_code"]: c["features"].get("cliq_pay_enabled") for c in config["countries"]}
    assert flags["JO"] is True and flags.get("LY") in (False, None) and flags.get("DZ") in (False, None)
    # **والإطفاءُ من البطاقة يُخفيه**
    await _owner_sets(client, owner_headers, enabled=False)
    off = await client.get("/payment-requests/methods", headers=jordanian["headers"])
    assert off.status_code == 403 or all(m["code"] != "cliq" for m in off.json()["methods"])


# ------------------------------------------------------------------ الطلبُ والاعتماد


async def test_topup_needs_receipt_and_reference_and_a_reference_counts_once(
    client: AsyncClient, session_factory, owner_headers: dict
) -> None:
    await _wallet_on(session_factory)
    await _owner_sets(client, owner_headers)
    method_id = await _method_id(session_factory)
    rider = await rider_session(client)
    assert (await _submit(client, rider["headers"], method_id, "5", receipt=None)).status_code == 422
    assert (await _submit(client, rider["headers"], method_id, "5", reference=None)).status_code == 422
    first = await _submit(client, rider["headers"], method_id, "5", reference="ab 12")
    assert first.status_code == 201, first.text
    assert first.json()["status"] == "pending"
    # **المرجعُ نفسُه بصورةٍ أخرى لا يُقبل** — ولو بحالةٍ أو مسافةٍ مختلفة
    again = await _submit(client, rider["headers"], method_id, "5", reference="AB12", receipt=PNG_OTHER)
    assert again.status_code == 409, again.text


async def test_approval_credits_once_with_a_sequential_invoice_and_tells_the_owner(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    await _wallet_on(session_factory)
    await _owner_sets(client, owner_headers)
    method_id = await _method_id(session_factory)
    rider = await rider_session(client)
    other = await rider_session(client, RIDER | {"phone": "0791234000", "name": "راكبةٌ ثانية"})
    one = (await _submit(client, rider["headers"], method_id, "5", reference="R-1")).json()
    two = (await _submit(client, other["headers"], method_id, "7", reference="R-2", receipt=PNG_OTHER)).json()

    queue = (await client.get("/admin/cliq", headers=admin_headers)).json()
    # **بالأقدم أوّلاً**، وبلا هاتفٍ كامل
    assert [row["id"] for row in queue] == [one["id"], two["id"]]
    assert "•" in queue[0]["masked_phone"] and queue[0]["purpose_label"] == "شحن محفظة"

    a = await client.post(f"/admin/cliq/{one['id']}/approve", json={}, headers=admin_headers)
    assert a.status_code == 200, a.text
    b = await client.post(f"/admin/cliq/{two['id']}/approve", json={}, headers=admin_headers)
    assert b.status_code == 200, b.text
    first_no, second_no = int(a.json()["invoice_number"]), int(b.json()["invoice_number"])
    assert second_no == first_no + 1
    assert await _balance(client, rider["headers"]) == Decimal("5.000")
    # **مرّةً واحدة**
    twice = await client.post(f"/admin/cliq/{one['id']}/approve", json={}, headers=admin_headers)
    assert twice.status_code == 409
    assert await _balance(client, rider["headers"]) == Decimal("5.000")
    async with session_factory() as session:
        note = await session.scalar(
            select(Notification).where(Notification.user_id == uuid.UUID(rider["user"]["id"])).order_by(Notification.created_at.desc())
        )
        assert note is not None and "اعتماد" in note.title and a.json()["invoice_number"] in note.body


async def test_rejection_moves_no_money_and_the_reason_reaches_the_owner(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    await _wallet_on(session_factory)
    await _owner_sets(client, owner_headers)
    method_id = await _method_id(session_factory)
    rider = await rider_session(client)
    created = (await _submit(client, rider["headers"], method_id, "5")).json()
    bare = await client.post(f"/admin/cliq/{created['id']}/reject", json={"reason": " "}, headers=admin_headers)
    assert bare.status_code == 422
    done = await client.post(
        f"/admin/cliq/{created['id']}/reject", json={"reason": "المبلغ لم يصل الحساب"}, headers=admin_headers
    )
    assert done.status_code == 200, done.text
    assert done.json()["status"] == "rejected" and done.json()["invoice_number"] is None
    assert await _balance(client, rider["headers"]) == Decimal("0.000")
    async with session_factory() as session:
        note = await session.scalar(select(Notification).where(Notification.user_id == uuid.UUID(rider["user"]["id"])))
        assert note is not None and note.body == "المبلغ لم يصل الحساب"


async def test_the_payer_never_decides_his_own_payment() -> None:
    owner_id = uuid.uuid4()
    request = PaymentRequest(user_id=owner_id)

    class Actor:
        id = owner_id

    with pytest.raises(PermissionDenied):
        cliq_pay.require_not_own(request, Actor())  # type: ignore[arg-type]

    class Other:
        id = uuid.uuid4()

    cliq_pay.require_not_own(request, Other())  # type: ignore[arg-type]


async def test_a_captain_subscription_is_activated_on_approval(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    from tests.helpers import approved_driver

    await _wallet_on(session_factory)
    await _owner_sets(client, owner_headers)
    method_id = await _method_id(session_factory)
    plan_id = await ensure_plan(session_factory)
    driver = await approved_driver(client, session_factory, DRIVER)
    created = await _submit(
        client, driver["headers"], method_id, "30", purpose="subscription", plan_id=str(plan_id), reference="SUB-1"
    )
    assert created.status_code == 201, created.text
    approved = await client.post(f"/admin/cliq/{created.json()['id']}/approve", json={}, headers=admin_headers)
    assert approved.status_code == 200, approved.text
    assert approved.json()["purpose_label"] == "اشتراك"
    async with session_factory() as session:
        row = await session.get(PaymentRequest, uuid.UUID(created.json()["id"]))
        assert row.subscription_id is not None and row.invoice_number is not None


async def test_a_captain_wallet_topup_is_credited_on_approval_and_a_rejection_tells_him_why(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    """**شحنُ محفظة الكابتن بكليك** (أمرُ المالك ٢٠/١٢: «كابتن تجربة: … وشحن محفظة كذلك») — يُعتمد فيزيد رصيدُه، ويُرفض فلا يتحرّك مالٌ ويصله السبب."""
    from app.models.enums import WalletOwnerType
    from app.services import wallet as wallet_service
    from tests.helpers import approved_driver

    await _wallet_on(session_factory)
    await _owner_sets(client, owner_headers)
    method_id = await _method_id(session_factory)
    driver = await approved_driver(client, session_factory, DRIVER)
    driver_id = uuid.UUID(driver["user_id"])

    async def driver_balance() -> Decimal:
        async with session_factory() as session:
            return await wallet_service.balance(session, driver_id, WalletOwnerType.DRIVER)

    before = await driver_balance()
    kept = await _submit(client, driver["headers"], method_id, "10", reference="CAP-TOP-1", wallet="driver")
    assert kept.status_code == 201, kept.text
    assert kept.json()["status"] == "pending"
    queue = (await client.get("/admin/cliq", headers=admin_headers)).json()
    assert any(row["id"] == kept.json()["id"] for row in queue)
    approved = await client.post(f"/admin/cliq/{kept.json()['id']}/approve", json={}, headers=admin_headers)
    assert approved.status_code == 200, approved.text
    assert approved.json()["invoice_number"] is not None
    assert await driver_balance() == before + Decimal("10.000")

    dropped = await _submit(client, driver["headers"], method_id, "4", reference="CAP-TOP-2", receipt=PNG_OTHER, wallet="driver")
    assert dropped.status_code == 201, dropped.text
    rejected = await client.post(
        f"/admin/cliq/{dropped.json()['id']}/reject", json={"reason": "رقم المرجع لا يطابق الكشف"}, headers=admin_headers
    )
    assert rejected.status_code == 200, rejected.text
    assert await driver_balance() == before + Decimal("10.000")
    async with session_factory() as session:
        note = await session.scalar(
            select(Notification).where(Notification.user_id == driver_id).order_by(Notification.created_at.desc())
        )
        assert note is not None and note.body == "رقم المرجع لا يطابق الكشف"


async def test_a_package_is_bought_on_approval(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict, jordan_settings: None
) -> None:
    await _wallet_on(session_factory)
    await _owner_sets(client, owner_headers)
    method_id = await _method_id(session_factory)
    saved = await client.put(
        "/admin/rider-packages/settings/JO",
        json={"enabled": True, "opening_km": "2.0", "max_trip_km": "30.0", "rollover_cap_km": "10.0",
              "surge_mode": "exempt", "price_change_mode": "scale"},
        headers=admin_headers,
    )
    assert saved.status_code == 200, saved.text
    plan = (
        await client.post(
            "/admin/rider-packages/plans/JO",
            json={"name": "باقة 50 كم", "km": "50", "price": "21.000", "days": 30, "vehicle_category": "economy", "is_active": True},
            headers=admin_headers,
        )
    ).json()
    rider = await rider_session(client)
    short = await _submit(client, rider["headers"], method_id, "20", package_plan_id=plan["id"], reference="PKG-0")
    assert short.status_code == 422, short.text
    created = await _submit(client, rider["headers"], method_id, "21", package_plan_id=plan["id"], reference="PKG-1")
    assert created.status_code == 201, created.text
    approved = await client.post(f"/admin/cliq/{created.json()['id']}/approve", json={}, headers=admin_headers)
    assert approved.status_code == 200, approved.text
    assert approved.json()["purpose_label"] == "باقة كيلومترات"
    async with session_factory() as session:
        row = await session.get(PaymentRequest, uuid.UUID(created.json()["id"]))
        assert row.package_id is not None, row.outcome_note
    # **ثمنُ الباقة خرج من المحفظة بعد أن دخلها** — فلا رصيدَ زائد
    assert await _balance(client, rider["headers"]) == Decimal("0.000")
    mine = (await client.get("/rider-packages/me", headers=rider["headers"])).json()
    assert len(mine["packages"]) == 1


async def test_no_payment_row_can_ever_be_deleted(client: AsyncClient, session_factory, owner_headers: dict) -> None:
    await _wallet_on(session_factory)
    await _owner_sets(client, owner_headers)
    method_id = await _method_id(session_factory)
    rider = await rider_session(client)
    created = (await _submit(client, rider["headers"], method_id, "5")).json()
    async with session_factory() as session:
        with pytest.raises(Exception):
            await session.execute(text("DELETE FROM payment_requests WHERE id = :id"), {"id": created["id"]})
            await session.commit()


async def test_libya_and_algeria_do_not_see_it(client: AsyncClient, session_factory, owner_headers: dict) -> None:
    await _wallet_on(session_factory)
    await _owner_sets(client, owner_headers)
    async with session_factory() as session:
        assert await cliq_pay.is_live(session, CountryCode.LY) is False
        assert await cliq_pay.is_live(session, CountryCode.DZ) is False
        assert await cliq_pay.is_live(session, CountryCode.JO) is True
