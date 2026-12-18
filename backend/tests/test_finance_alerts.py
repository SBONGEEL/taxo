"""**إشعاراتٌ ماليّةٌ كاملة، وبطاقةُ المال وزرُّ «المالية»** (إضافةُ المالك ١٨/١٢ إلى أمر كليك).

* دفعةٌ يدويّةٌ تنتظر ⇐ إشعارٌ **باسم غرضها** (شحنٌ · اشتراكٌ · باقة) يفتح طلبَها، **باسمٍ مختصرٍ لا رقم**.
* **فئةُ المال لمن له صلاحيّةٌ ماليّة وحدَه** — ولو مُنح استلامَ كلِّ النشاط.
* **طلبٌ متروكٌ فوق ساعات دولته** ⇐ إشعارٌ مرّةً واحدة.
* **البطاقةُ قراءةٌ وحدَها**: أعدادٌ ومجاميعُ بعملة كلِّ دولة، وعدّادُ الزرّ، ومن لا صلاحيّةَ ماليّةً له يُردّ.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import delete, select

from app.core.redis_client import get_redis_client
from app.models.admin_alert import AdminAlert
from app.models.enums import AdminPermission, CountryCode, FeatureKey
from app.models.feature_flag import FeatureFlag
from app.models.payment_request import PaymentRequest
from app.services import admin_alerts, alert_capture, cliq_pay
from tests.helpers import OTHER_RIDER, RIDER, rider_session

PNG = b"\x89PNG\r\n\x1a\n" + b"finance-alert" * 20


async def _take(session_factory) -> list[AdminAlert]:
    await alert_capture.settle()
    async with session_factory() as session:
        await admin_alerts.drain(session, get_redis_client(), push=False)
    async with session_factory() as session:
        rows = list(await session.scalars(select(AdminAlert).order_by(AdminAlert.created_at)))
        await session.execute(delete(AdminAlert))
        await session.commit()
    return rows


async def _cliq_market(client: AsyncClient, session_factory, owner_headers: dict) -> uuid.UUID:
    async with session_factory() as session:
        session.add(FeatureFlag(country_code=CountryCode.JO, feature_key=FeatureKey.WALLET_ENABLED.value, enabled=True))
        await session.commit()
    saved = await client.put(
        "/admin/cliq/settings", json={"alias": "TESTALIAS02", "recipient": "مستلم الاختبار", "enabled": True}, headers=owner_headers
    )
    assert saved.status_code == 200, saved.text
    async with session_factory() as session:
        return (await cliq_pay.method(session)).id


async def _submit(client: AsyncClient, headers: dict, provider: uuid.UUID, amount: str, reference: str):
    # **إيصالٌ لكلِّ مرجع** — الإيصالُ نفسُه في طلبين يُردّ ٤٠٩ (منعُ التكرار)
    return await client.post(
        "/payment-requests",
        data={"provider_id": str(provider), "purpose": "wallet_topup", "amount": amount, "reference": reference},
        files={"receipt": ("r.png", PNG + reference.encode(), "image/png")},
        headers=headers,
    )


def test_money_alerts_reach_finance_permissions_only() -> None:
    P = AdminPermission
    finance = admin_alerts.entitled(frozenset({P.FINANCE_MANAGE}))
    for kind in ("subscription_payment_pending", "package_payment_pending", "finance_request_stale", "card_payment_succeeded",
                 "topup_requested", "withdrawal_requested"):
        assert kind in finance, kind
    # **من يستلم كلَّ النشاط بلا صلاحيّةٍ ماليّة لا يرى المال**
    watcher = admin_alerts.entitled(frozenset({P.ACTIVITY_ALERTS_RECEIVE}))
    assert "ride_requested" in watcher
    assert not any(admin_alerts.CATALOG[kind].category == "money" for kind in watcher)
    # **والدعمُ (حسمُ النزاعات) كما كان**: «دفعةٌ فشلت» و«وصلت ولم تُفعَّل» وحدَهما من المال — لا شحنَ ولا سحبَ ولا اشتراك
    support = admin_alerts.entitled(frozenset({P.PAYMENTS_RESOLVE, P.READ_ONLY}))
    assert {kind for kind in support if admin_alerts.CATALOG[kind].category == "money"} == {"payment_failed", "payment_stuck"}


async def test_a_cliq_payment_alerts_finance_with_a_short_name_and_opens_the_queue(
    client: AsyncClient, session_factory, owner_headers: dict
) -> None:
    method_id = await _cliq_market(client, session_factory, owner_headers)
    await _take(session_factory)
    rider = await rider_session(client, RIDER | {"name": "سارة أحمد العلي"})
    created = await _submit(client, rider["headers"], method_id, "5", "FA-1")
    assert created.status_code == 201, created.text
    rows = [row for row in await _take(session_factory) if row.category == "money"]
    assert len(rows) == 1, [row.kind for row in rows]
    alert = rows[0]
    assert alert.kind == "topup_requested" and alert.record_type == "cliq" and alert.record_id == created.json()["id"]
    title, body = admin_alerts.tray_text(alert)
    assert "الأردن" in title and "كليك" in body and "سارة" in body
    # **لا اسمٌ كاملٌ ولا رقم**
    assert "العلي" not in body and "079" not in body and "+962" not in body


async def test_a_request_left_too_long_alerts_once(client: AsyncClient, session_factory, owner_headers: dict) -> None:
    method_id = await _cliq_market(client, session_factory, owner_headers)
    rider = await rider_session(client)
    created = await _submit(client, rider["headers"], method_id, "5", "FA-2")
    await _take(session_factory)
    redis = get_redis_client()
    await redis.delete(admin_alerts._STALE_KEY.format("payment_request", created.json()["id"]))
    async with session_factory() as session:
        # **قبل المدّة لا شيء** (6 ساعات افتراضاً)
        assert await admin_alerts.stale_finance(session, redis) == 0
        later = datetime.now(UTC) + timedelta(hours=7)
        assert await admin_alerts.stale_finance(session, redis, now=later) == 1
        assert await admin_alerts.stale_finance(session, redis, now=later) == 0
    stale = [row for row in await _take(session_factory) if row.kind == "finance_request_stale"]
    assert len(stale) == 1 and stale[0].record_id == created.json()["id"]
    assert "دفعةٌ تنتظر الاعتماد" in admin_alerts.tray_text(stale[0])[1]


async def test_the_home_board_counts_and_sums_and_stays_closed_to_non_finance(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    method_id = await _cliq_market(client, session_factory, owner_headers)
    rider = await rider_session(client)
    other = await rider_session(client, OTHER_RIDER)
    first = await _submit(client, rider["headers"], method_id, "5", "FA-3")
    assert first.status_code == 201, first.text
    one = first.json()
    second = await _submit(client, other["headers"], method_id, "7.5", "FA-4")
    assert second.status_code == 201, second.text

    board = (await client.get("/admin/finance-home", headers=admin_headers)).json()
    jo = next(c for c in board["countries"] if c["country_code"] == "JO")
    assert jo["currency"] == "JOD"
    assert jo["pending_payments"]["count"] == 2 and Decimal(jo["pending_payments"]["total"]) == Decimal("12.5")
    assert jo["pending_cliq"] == 2 and board["pending_total"] >= 2

    queue = (await client.get("/admin/finance-home/queue", headers=admin_headers)).json()
    # **بالأقدم أوّلاً**، ونوعُه يفتح صفحتَه
    assert [row["id"] for row in queue][:1] == [one["id"]] and queue[0]["type"] == "cliq"
    assert queue[0]["label"].startswith("شحن محفظة")

    approved = await client.post(f"/admin/cliq/{one['id']}/approve", json={}, headers=admin_headers)
    assert approved.status_code == 200, approved.text
    board = (await client.get("/admin/finance-home", headers=admin_headers)).json()
    jo = next(c for c in board["countries"] if c["country_code"] == "JO")
    assert jo["pending_cliq"] == 1 and jo["approved_today"]["count"] == 1
    assert Decimal(jo["approved_today"]["total"]) == Decimal("5")
    assert board["recent"][0]["id"] == one["id"] and "+" not in board["recent"][0]["name"]
    # **ولا يُكتب شيء**: الدفعةُ الثانيةُ كما هي
    async with session_factory() as session:
        pending = await session.scalar(select(PaymentRequest).where(PaymentRequest.reference == "FA-4"))
        assert pending is None or pending.status.value == "pending"


async def test_the_board_refuses_staff_without_finance(client: AsyncClient, session_factory) -> None:
    from tests.conftest import _staff_headers

    support = await _staff_headers("support", "+962790000055", "دعمُ الاختبار")
    assert (await client.get("/admin/finance-home", headers=support)).status_code == 403
    assert (await client.get("/admin/finance-home/summary", headers=support)).status_code == 403


async def test_the_finance_page_summary_is_never_empty_and_writes_nothing(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    """**«الصفحةُ لا تكون فارغة»** (أمرُ المالك ١٨/١٢ الثاني): لكلِّ دولةٍ اليومُ وآخرُ سبعة أيّامٍ بعملتها ولو صفراً، وآخرُ المعتمد."""
    empty = (await client.get("/admin/finance-home/summary", headers=admin_headers)).json()
    assert {c["country_code"] for c in empty["countries"]} == {"JO", "LY", "DZ"}
    jo = next(c for c in empty["countries"] if c["country_code"] == "JO")
    assert jo["currency"] == "JOD" and jo["today"]["count"] == 0 and jo["week"]["total"] == "0.000"
    assert empty["approved"] == [] and empty["withdrawals"] == [] and empty["subscriptions"] == []

    method_id = await _cliq_market(client, session_factory, owner_headers)
    rider = await rider_session(client, RIDER | {"name": "سارة أحمد العلي"})
    created = await _submit(client, rider["headers"], method_id, "5", "FA-5")
    assert created.status_code == 201, created.text
    pending = (await client.get("/admin/finance-home/summary", headers=admin_headers)).json()
    # **المعلّقُ ليس معتمداً**
    assert next(c for c in pending["countries"] if c["country_code"] == "JO")["week"]["count"] == 0

    approved = await client.post(f"/admin/cliq/{created.json()['id']}/approve", json={}, headers=admin_headers)
    assert approved.status_code == 200, approved.text
    summary = (await client.get("/admin/finance-home/summary", headers=admin_headers)).json()
    jo = next(c for c in summary["countries"] if c["country_code"] == "JO")
    assert jo["today"]["count"] == 1 and Decimal(jo["today"]["total"]) == Decimal("5")
    assert jo["week"]["count"] == 1 and Decimal(jo["week"]["total"]) == Decimal("5")
    line = summary["approved"][0]
    assert line["id"] == created.json()["id"] and line["purpose"] == "شحن محفظة" and line["currency"] == "JOD"
    # **الاسمُ الأوّلُ وحدَه**
    assert line["name"] == "سارة"
