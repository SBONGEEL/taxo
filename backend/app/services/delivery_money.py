"""**أثرُ الطلب في المال** — الملفُّ الوحيدُ الذي يكتب قيدَ طلبٍ أو دَينَه (`SPEC-DELIVERY.md` §D3 و§D6 و§D16).

| اللحظة | نقداً | من المحفظة |
|---|---|---|
| الإرسال | لا شيء | يُخصم `total` كاملاً من محفظة الزبون |
| إلغاءٌ أو رفضٌ أو انقضاء | لا شيء | يُردّ `total` كاملاً |
| التسليم | دَينان على الكابتن: عمولةُ المتجر ورسمُ الخدمة — **ما قبضه عن TAXO** | أجرُ التوصيل للكابتن، والصافي لمحفظة المتجر |

* **لا دَينَ بين الكابتن والمتجر** (§D18.3)، **ولا خصمَ على الكابتن ممّا لم يقبضه عن غيره** (§D0.7).
* **كلُّ قيدٍ بمفتاحٍ من الطلب نفسِه**: نداءٌ يُعاد لا يكتب ثانياً.
* **يُنادى وصفُّ الطلب مقفول** — وقفلُ المحفظة آخرُ الأقفال.
"""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.delivery_order import DeliveryOrder
from app.models.driver import Driver
from app.models.enums import DriverDebtSource, WalletOwnerType, WalletTransactionType
from app.models.merchant import Merchant
from app.models.user import User
from app.services import debts, wallet

_ZERO = Decimal("0")


async def charge(session: AsyncSession, *, order: DeliveryOrder, customer: User) -> None:
    """يخصم الإجماليَّ لحظةَ الإرسال — **والرصيدُ الناقصُ يُسقط الإرسالَ كلَّه** فلا طلبَ بلا ثمنه."""
    if order.payment_method != "wallet" or order.total <= _ZERO:
        return
    await wallet.require_wallet_enabled(session, order.country_code)
    wallet.require_not_frozen(customer, WalletOwnerType.CUSTOMER)
    await wallet.record(
        session,
        owner=customer,
        owner_type=WalletOwnerType.CUSTOMER,
        tx_type=WalletTransactionType.DELIVERY_ORDER_PAYMENT,
        amount=-order.total,
        delivery_order_id=order.id,
        reference=f"طلب رقم {order.order_no}",
        idempotency_key=f"order-pay:{order.id}",
    )


async def refund(session: AsyncSession, *, order: DeliveryOrder) -> None:
    """**ما خُصم يُردّ كاملاً** — ولا يُسأل تجميدٌ ولا مفتاح: مالُه يعود إليه ولو أُطفئت المحفظةُ بعد إرساله."""
    if order.payment_method != "wallet" or order.total <= _ZERO:
        return
    customer = await session.get_one(User, order.customer_user_id)
    await wallet.record(
        session,
        owner=customer,
        owner_type=WalletOwnerType.CUSTOMER,
        tx_type=WalletTransactionType.REFUND,
        amount=order.total,
        delivery_order_id=order.id,
        reference=f"ردّ طلب رقم {order.order_no}",
        idempotency_key=f"order-refund:{order.id}",
    )


async def settle(session: AsyncSession, *, order: DeliveryOrder, driver: Driver) -> None:
    """أثرُ التسليم — من **الأرقام المجمَّدة على الطلب** لا من إعدادات اليوم."""
    if order.payment_method == "cash":
        await debts.record_from_order(
            session,
            driver=driver,
            order=order,
            parts={DriverDebtSource.STORE_COMMISSION: order.commission_amount, DriverDebtSource.SERVICE_FEE: order.service_fee},
        )
        return

    merchant = await session.get_one(Merchant, order.merchant_id)
    captain = await session.get_one(User, driver.user_id)
    owner = await session.get_one(User, merchant.owner_user_id)
    # محفظتان في معاملةٍ واحدة — بترتيبٍ ثابت، وإلا تقابل طلبان في جمود
    await wallet.lock_wallets(session, captain.id, owner.id)
    if order.delivery_fee > _ZERO:
        await wallet.record(
            session,
            owner=captain,
            owner_type=WalletOwnerType.DRIVER,
            tx_type=WalletTransactionType.DELIVERY_EARNING,
            amount=order.delivery_fee,
            delivery_order_id=order.id,
            reference=f"توصيل طلب رقم {order.order_no}",
            idempotency_key=f"order-fee:{order.id}",
        )
    if order.merchant_net > _ZERO:
        await wallet.record(
            session,
            owner=owner,
            owner_type=WalletOwnerType.MERCHANT,
            merchant_id=merchant.id,
            tx_type=WalletTransactionType.STORE_EARNING,
            amount=order.merchant_net,
            delivery_order_id=order.id,
            reference=f"طلب رقم {order.order_no}",
            idempotency_key=f"order-net:{order.id}",
        )
    # **مالٌ دخل محفظتَه يسدّد ما عليه أوّلاً** — قاعدةُ الرحلة نفسُها
    await debts.collect_from_balance(session, driver=driver, user=captain)
