"""التحويلُ لحامل الدورين — **من محفظة الراكب وحدَها وإليها** (قرارُ المالك ٢٠٢٦-١٢-٢٥، SPEC §٢٢.١).

**العطب**: `wallet.transfer` كانت تنادي `record` بلا تسمية المحفظة، فمن حمل دورَ
الراكب والكبتن معاً ارتدّ بـ`wallet_owner_undecided` **مرسلاً ومستلماً** — لا يحوّل
ولا يُحوَّل إليه. والتحويلُ عمليةُ راكبين (شرطُها في الدالّة نفسِها)، فهي التي تعلن.

**وما يُقاس هنا ثابتٌ واحدٌ بوجوهه**: القيدان في محفظة الراكب، **ومحفظةُ الكبتن
(أرباحُه وما يُقتطع منها) لا تتحرّك بفلسٍ في أيِّ اتجاه** — ولو كانت محفظةُ الراكب
فارغةً ومحفظةُ الكبتن ممتلئة، ولو تسابقت الطلبات.

**ويُقاس بالنقض**: شطبُ `owner_type=WalletOwnerType.RIDER` من أحد القيدَين يُحمِّر
اتجاهَه (٤٠٩ بدل ٢٠٠)، وتبديلُه بمحفظة الكبتن يُحمِّر «الأرباحُ لا تموّل تحويلاً»
والسباقَ معاً.
"""

from __future__ import annotations

import asyncio
import uuid
from collections import Counter

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.enums import UserRole, WalletOwnerType, WalletTransactionType
from app.models.user_role_grant import UserRoleGrant
from app.models.wallet import WalletTransaction
from tests.helpers import (
    DRIVER,
    OTHER_RIDER,
    RIDER,
    approved_driver,
    auth,
    register,
    topup_wallet,
)

OTHER_DRIVER = DRIVER | {"phone": "0794444444", "name": "كابتن آخر"}
#: لوحةُ الكبتن الثاني — اللوحةُ فريدة، فلا يأخذ الافتراضيّةَ مرّتين
OTHER_PLATE = "AMM-7777"

#: ما في محفظة الكبتن قبل أيِّ تحويل — **ويجب أن يبقى كما هو في كلِّ اختبار**
EARNINGS = "40.000"


# --------------------------------------------------------------- أدواتٌ صغيرة


async def _grant(session_factory, user_id: str, role: UserRole) -> None:
    """صفُّ الدور يُكتب مباشرةً — لا بابَ يمنح دوراً ثانياً (`test_no_route_grants_a_role`)."""
    async with session_factory() as session:
        session.add(UserRoleGrant(user_id=uuid.UUID(user_id), role=role))
        await session.commit()


async def _rider(client: AsyncClient, payload: dict = RIDER) -> dict:
    body = await register(client, payload)
    return {"headers": auth(body), "user_id": body["user"]["id"]}


async def _fund_rider_wallet(
    client: AsyncClient, admin_headers: dict, account: dict, amount: str
) -> None:
    """شحنُ **محفظة الراكب** لحامل الدورين بالمسار الحقيقيّ: طلبٌ يعلن محفظتَه ثمّ تأكيدُ الإدارة.

    (بابُ الشحن الإداريّ المباشر لا يقبل إعلانَ محفظةٍ لحامل الدورين — §D6.)
    """
    opened = await client.post(
        "/wallet/me/topups",
        params={"wallet": "rider"},
        json={"method": "cliq", "amount": amount, "reference": f"CLQ-{uuid.uuid4().hex[:8]}"},
        headers=account["headers"],
    )
    assert opened.status_code == 201, opened.text
    confirmed = await client.post(
        f"/admin/topups/{opened.json()['id']}/confirm",
        json={"amount": amount},
        headers=admin_headers,
    )
    assert confirmed.status_code == 200, confirmed.text


async def _dual_captain(
    client: AsyncClient,
    session_factory,
    admin_headers: dict,
    payload: dict = DRIVER,
    *,
    plate_number: str = "AMM-4242",
    rider_balance: str | None = None,
) -> dict:
    """كبتنٌ معتمدٌ **في محفظته أرباح**، ثمّ يُمنح دورَ الراكب — كما يقع في السوق.

    والأرباحُ تُشحن **قبل** منح الدور الثاني (البابُ الإداريّ يقرأ الدورَ الوحيد)،
    ومحفظةُ الراكب تُشحن بعده بطلبٍ يعلنها.
    """
    captain = await approved_driver(client, session_factory, payload, plate_number=plate_number)
    await topup_wallet(client, admin_headers, captain["user_id"], EARNINGS)
    await _grant(session_factory, captain["user_id"], UserRole.RIDER)
    if rider_balance is not None:
        await _fund_rider_wallet(client, admin_headers, captain, rider_balance)
    return captain


async def _balance(client: AsyncClient, account: dict, wallet: str | None = None) -> str:
    response = await client.get(
        "/wallet/me",
        params={"wallet": wallet} if wallet else None,
        headers=account["headers"],
    )
    assert response.status_code == 200, response.text
    if wallet:
        assert response.json()["owner_type"] == wallet
    return response.json()["balance"]


async def _send(client: AsyncClient, sender: dict, phone: str, amount: str, key: str):
    return await client.post(
        "/wallet/me/transfers",
        json={"recipient_phone": phone, "amount": amount, "idempotency_key": key},
        headers=sender["headers"],
    )


async def _transfer_rows(session_factory, user_id: str) -> list[tuple[str, str, str]]:
    """قيودُ التحويل لهذا الحساب **من القاعدة مباشرة**: (النوع، المحفظة، المبلغ)."""
    async with session_factory() as session:
        rows = await session.execute(
            select(
                WalletTransaction.type,
                WalletTransaction.owner_type,
                WalletTransaction.amount,
            )
            .where(
                WalletTransaction.owner_id == uuid.UUID(user_id),
                WalletTransaction.type.in_(
                    [WalletTransactionType.TRANSFER_OUT, WalletTransactionType.TRANSFER_IN]
                ),
            )
            .order_by(WalletTransaction.created_at)
        )
        return [(str(t.value), str(o.value), str(a)) for t, o, a in rows.all()]


async def _wallet_sum(session_factory, user_id: str, wallet: WalletOwnerType) -> str:
    async with session_factory() as session:
        total = await session.scalar(
            select(func.coalesce(func.sum(WalletTransaction.amount), 0)).where(
                WalletTransaction.owner_id == uuid.UUID(user_id),
                WalletTransaction.owner_type == wallet,
            )
        )
    return str(total)


# ------------------------------------------------------------------ الإرسال


async def test_a_dual_role_account_sends_from_its_rider_wallet_alone(
    client: AsyncClient, admin_headers: dict, jordan_wallet: None, session_factory
) -> None:
    """يرسل — والخصمُ من محفظة الراكب، **ومحفظةُ الكبتن كما كانت**."""
    sender = await _dual_captain(client, session_factory, admin_headers, rider_balance="30.000")
    recipient = await _rider(client, OTHER_RIDER)

    response = await _send(client, sender, OTHER_RIDER["phone"], "12.250", "dual-send-1")
    assert response.status_code == 200, response.text
    assert response.json()["type"] == "transfer_out"
    assert response.json()["amount"] == "-12.250"
    assert response.json()["balance_after"] == "17.750"

    assert await _balance(client, sender, "rider") == "17.750"
    assert await _balance(client, sender, "driver") == EARNINGS
    assert await _balance(client, recipient) == "12.250"

    assert await _transfer_rows(session_factory, sender["user_id"]) == [
        ("transfer_out", "rider", "-12.250")
    ]
    assert await _wallet_sum(session_factory, sender["user_id"], WalletOwnerType.DRIVER) == EARNINGS


async def test_captain_earnings_never_fund_a_transfer(
    client: AsyncClient, admin_headers: dict, jordan_wallet: None, session_factory
) -> None:
    """محفظةُ الراكب فارغةٌ ومحفظةُ الكبتن ممتلئة ⇒ **يرتدّ بقلّة الرصيد**، لا يُؤخذ من الأرباح."""
    sender = await _dual_captain(client, session_factory, admin_headers)
    recipient = await _rider(client, OTHER_RIDER)

    response = await _send(client, sender, OTHER_RIDER["phone"], "5.000", "dual-empty-1")
    assert response.status_code == 409, response.text
    assert response.json()["code"] == "insufficient_balance"

    assert await _balance(client, sender, "rider") == "0.000"
    assert await _balance(client, sender, "driver") == EARNINGS
    assert await _balance(client, recipient) == "0.000"
    assert await _transfer_rows(session_factory, sender["user_id"]) == []
    assert await _transfer_rows(session_factory, recipient["user_id"]) == []


# ---------------------------------------------------------------- الاستقبال


async def test_a_dual_role_account_receives_into_its_rider_wallet_alone(
    client: AsyncClient, admin_headers: dict, jordan_wallet: None, session_factory
) -> None:
    """يستقبل — والإضافةُ إلى محفظة الراكب، **ولا يدخل محفظةَ الكبتن شيء** (فلا اقتطاعَ يطاله)."""
    sender = await _rider(client)
    await topup_wallet(client, admin_headers, sender["user_id"], "30.000")
    recipient = await _dual_captain(client, session_factory, admin_headers)

    response = await _send(client, sender, DRIVER["phone"], "10.000", "dual-receive-1")
    assert response.status_code == 200, response.text
    assert response.json()["balance_after"] == "20.000"

    assert await _balance(client, sender) == "20.000"
    assert await _balance(client, recipient, "rider") == "10.000"
    assert await _balance(client, recipient, "driver") == EARNINGS

    assert await _transfer_rows(session_factory, recipient["user_id"]) == [
        ("transfer_in", "rider", "10.000")
    ]
    assert await _wallet_sum(session_factory, recipient["user_id"], WalletOwnerType.DRIVER) == EARNINGS


async def test_two_dual_role_accounts_transfer_between_their_rider_wallets(
    client: AsyncClient, admin_headers: dict, jordan_wallet: None, session_factory
) -> None:
    """الطرفان يحملان الدورين — **والمحفظتان المعنيّتان محفظتا الراكب، والأخريان ساكنتان**."""
    first = await _dual_captain(client, session_factory, admin_headers, rider_balance="20.000")
    second = await _dual_captain(
        client, session_factory, admin_headers, OTHER_DRIVER,
        plate_number=OTHER_PLATE, rider_balance="20.000",
    )

    response = await _send(client, first, OTHER_DRIVER["phone"], "7.000", "dual-both-1")
    assert response.status_code == 200, response.text

    assert await _balance(client, first, "rider") == "13.000"
    assert await _balance(client, second, "rider") == "27.000"
    assert await _balance(client, first, "driver") == EARNINGS
    assert await _balance(client, second, "driver") == EARNINGS


async def test_the_same_key_debits_a_dual_role_sender_once(
    client: AsyncClient, admin_headers: dict, jordan_wallet: None, session_factory
) -> None:
    """ضغطتان بالمفتاح نفسِه ⇒ قيدٌ واحد — كما للراكب وحدَه."""
    sender = await _dual_captain(client, session_factory, admin_headers, rider_balance="30.000")
    await _rider(client, OTHER_RIDER)

    first = await _send(client, sender, OTHER_RIDER["phone"], "6.000", "dual-same-key")
    second = await _send(client, sender, OTHER_RIDER["phone"], "6.000", "dual-same-key")
    assert first.status_code == 200, first.text
    assert second.status_code == 200, second.text
    assert first.json()["id"] == second.json()["id"]

    assert await _balance(client, sender, "rider") == "24.000"
    assert await _balance(client, sender, "driver") == EARNINGS


# ------------------------------------------------------------------ التزامن


async def test_concurrent_transfers_from_a_dual_role_account_stop_at_the_rider_balance(
    client: AsyncClient, admin_headers: dict, jordan_wallet: None, session_factory
) -> None:
    """خمسةٌ معاً من محفظة راكبٍ تكفي ثلاثة، **وبجانبها محفظةُ كبتنٍ تكفي الخمسة** —
    ينجح ثلاثةٌ لا أكثر، والأرباحُ لا تُمسّ."""
    sender = await _dual_captain(client, session_factory, admin_headers, rider_balance="10.000")
    recipient = await _rider(client, OTHER_RIDER)

    responses = await asyncio.wait_for(
        asyncio.gather(
            *(
                # مفاتيحُ مختلفةٌ عمداً: سباقٌ على الرصيد لا تكرارُ عملية
                _send(client, sender, OTHER_RIDER["phone"], "3.000", f"dual-race-{index}")
                for index in range(5)
            )
        ),
        timeout=30,
    )

    counts = Counter(response.status_code for response in responses)
    assert counts[200] == 3, counts
    assert counts[409] == 2, counts
    assert {r.json()["code"] for r in responses if r.status_code == 409} == {
        "insufficient_balance"
    }

    assert await _balance(client, sender, "rider") == "1.000"
    assert await _balance(client, sender, "driver") == EARNINGS
    assert await _balance(client, recipient) == "9.000"
    assert await _wallet_sum(session_factory, sender["user_id"], WalletOwnerType.RIDER) == "1.000"
    assert await _wallet_sum(session_factory, sender["user_id"], WalletOwnerType.DRIVER) == EARNINGS

    async with session_factory() as session:
        lowest = await session.scalar(select(func.min(WalletTransaction.balance_after)))
    assert lowest >= 0


async def test_opposite_transfers_between_dual_role_accounts_do_not_deadlock(
    client: AsyncClient, admin_headers: dict, jordan_wallet: None, session_factory
) -> None:
    """اتجاهان متعاكسان معاً بين حاملَي الدورين — **لا تعليق** (القفلان بترتيب المعرّف)، والمجموعُ محفوظ."""
    first = await _dual_captain(client, session_factory, admin_headers, rider_balance="20.000")
    second = await _dual_captain(
        client, session_factory, admin_headers, OTHER_DRIVER,
        plate_number=OTHER_PLATE, rider_balance="20.000",
    )

    responses = await asyncio.wait_for(
        asyncio.gather(
            _send(client, first, OTHER_DRIVER["phone"], "4.000", "dual-cross-a"),
            _send(client, second, DRIVER["phone"], "9.000", "dual-cross-b"),
        ),
        timeout=30,
    )
    assert [r.status_code for r in responses] == [200, 200], [r.text for r in responses]

    assert await _balance(client, first, "rider") == "25.000"
    assert await _balance(client, second, "rider") == "15.000"
    assert await _balance(client, first, "driver") == EARNINGS
    assert await _balance(client, second, "driver") == EARNINGS
