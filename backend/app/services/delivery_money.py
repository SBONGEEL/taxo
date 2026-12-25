"""**أثرُ الطلب في المال** — الملفُّ الوحيدُ الذي يكتب قيدَ طلبٍ أو دَينَه (`SPEC-DELIVERY.md` §D3 و§D6 و§D16).

| اللحظة | نقداً | من المحفظة |
|---|---|---|
| الإرسال | لا شيء | يُخصم `total` كاملاً من محفظة الزبون |
| إلغاءٌ أو رفضٌ أو انقضاء | لا شيء | يُردّ `total` كاملاً |
| تعذّرُ التسليم | لا شيء حتى يقرّر المشرف | لا شيء حتى يقرّر المشرف (`pay_out`) |
| التسليم | دَينان على الكابتن: عمولةُ المتجر ورسمُ الخدمة — **ما قبضه عن TAXO** | أجرُ التوصيل للكابتن، والصافي لمحفظة المتجر |

* **لا دَينَ بين الكابتن والمتجر** (§D18.3)، **ولا خصمَ على الكابتن ممّا لم يقبضه عن غيره** (§D0.7).
* **كلُّ قيدٍ بمفتاحٍ من الطلب نفسِه**: نداءٌ يُعاد لا يكتب ثانياً.
* **يُنادى وصفُّ الطلب مقفول** — وقفلُ المحفظة آخرُ الأقفال.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.delivery_order import DeliveryOrder
from app.models.driver import Driver
from app.models.enums import DriverDebtSource, WalletOwnerType, WalletTransactionType
from app.models.merchant import Merchant
from app.models.user import User
from app.services import debts, merchant_settlements, wallet
from app.services.dispute_options import Outcome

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


async def refund(session: AsyncSession, *, order: DeliveryOrder, amount: Decimal) -> None:
    """**ما خُصم يُردّ** — كاملاً في كلِّ إلغاء، وبقدر القرار في التعذّر. ولا يُسأل تجميدٌ ولا مفتاح: مالُه يعود إليه ولو أُطفئت المحفظةُ بعده."""
    if order.payment_method != "wallet" or amount <= _ZERO:
        return
    customer = await session.get_one(User, order.customer_user_id)
    await wallet.record(
        session,
        owner=customer,
        owner_type=WalletOwnerType.CUSTOMER,
        tx_type=WalletTransactionType.REFUND,
        amount=min(amount, order.total),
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


async def repay_report(
    session: AsyncSession, *, order: DeliveryOrder, merchant: Merchant, report_id: uuid.UUID, refund: Decimal, by_store: bool
) -> None:
    """**ردٌّ على بلاغٍ عن طلبٍ وصل** — إلى محفظة الزبون ولو دفع نقداً، من رصيد المتجر أو من TAXO. والمحفظتان مقفولتان عند المستدعي."""
    if order.payment_method == "cash":
        # **لا يُردّ مالٌ إلى محفظةٍ لا تُفتح** — ومن دفع منها رُدَّ إليها ولو أُطفئت بعده
        await wallet.require_wallet_enabled(session, order.country_code)
    if by_store:
        if await merchant_settlements.free_balance(session, merchant) < refund:
            raise merchant_settlements.StoreBalanceShort()
        await wallet.record(
            session,
            owner=await session.get_one(User, merchant.owner_user_id),
            owner_type=WalletOwnerType.MERCHANT,
            merchant_id=merchant.id,
            tx_type=WalletTransactionType.STORE_CHARGE,
            amount=-refund,
            delivery_order_id=order.id,
            reference=f"ردٌّ إلى زبون الطلب رقم {order.order_no}",
            idempotency_key=f"report-charge:{report_id}",
        )
    await wallet.record(
        session,
        owner=await session.get_one(User, order.customer_user_id),
        owner_type=WalletOwnerType.CUSTOMER,
        tx_type=WalletTransactionType.REFUND,
        amount=refund,
        delivery_order_id=order.id,
        reference=f"ردٌّ على بلاغ الطلب رقم {order.order_no}",
        idempotency_key=f"report-refund:{report_id}",
    )


async def pay_out(
    session: AsyncSession, *, order: DeliveryOrder, driver: Driver, merchant: Merchant, dispute_id: uuid.UUID, result: Outcome
) -> None:
    """**ما قرّره المشرف** — بعد أن ردّ `refund` حصّةَ الزبون. والمحافظُ مقفولةٌ عند المستدعي، ومفتاحُ كلِّ قيدٍ من النزاع نفسِه."""
    owner = await session.get_one(User, merchant.owner_user_id)
    captain = await session.get_one(User, driver.user_id)
    if result.store_charge > _ZERO:
        # **لا يُؤخذ ممّا وُعد به المتجرُ في تسويةٍ صدرت** — وإلا جاء موعدُ دفعها ورصيدُه أقلّ منها
        if await merchant_settlements.free_balance(session, merchant) < result.store_charge:
            raise merchant_settlements.StoreBalanceShort()
        await wallet.record(
            session,
            owner=owner,
            owner_type=WalletOwnerType.MERCHANT,
            merchant_id=merchant.id,
            tx_type=WalletTransactionType.STORE_CHARGE,
            amount=-result.store_charge,
            delivery_order_id=order.id,
            reference=f"أجر الكابتن عن طلب ملغى رقم {order.order_no}",
            idempotency_key=f"dispute-charge:{dispute_id}",
        )
    if result.store > _ZERO:
        await wallet.record(
            session,
            owner=owner,
            owner_type=WalletOwnerType.MERCHANT,
            merchant_id=merchant.id,
            tx_type=WalletTransactionType.STORE_EARNING,
            amount=result.store,
            delivery_order_id=order.id,
            reference=f"طلب رقم {order.order_no}",
            idempotency_key=f"order-net:{order.id}",
        )
    if result.captain > _ZERO:
        await wallet.record(
            session,
            owner=captain,
            owner_type=WalletOwnerType.DRIVER,
            tx_type=WalletTransactionType.DELIVERY_COMPENSATION,
            amount=result.captain,
            delivery_order_id=order.id,
            reference=f"تعويض طلب رقم {order.order_no}",
            idempotency_key=f"dispute-captain:{dispute_id}",
        )
        await debts.collect_from_balance(session, driver=driver, user=captain)
