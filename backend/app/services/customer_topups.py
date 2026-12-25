"""**شحنُ محفظة الزبون** (أمرُ المالك ٢٥/١٢ الخامس والسادس) — على بابِ الشحن القائم (`services/topups`)، لا دفترَ ثانيَ ولا تأكيدَ ثانيَ.

* **لا تُعرض طريقةٌ إلا مفعّلةً من اللوحة وتعمل فعلاً**: كليك حين تكون المحفظةُ وكليك مشعلَين في الدولة **وحسابُ TAXO المستقبِلُ مضبوطاً**.
  والبطاقةُ لا تُعرض: عودتُها إلى تطبيق الزبون لم تُبنَ.
* **لا رصيدَ قبل أن يؤكّد المشرفُ** ما وصل الحسابَ — ومبلغُه هو ما يدخل.
* **ضغطتان بالمرجع نفسِه طلبٌ واحد** — وصفُّ صاحب الطلب مقفولٌ قبل السؤال. ومرجعٌ شُحن به من قبلُ لا يُعاد.
"""

from __future__ import annotations

from collections.abc import Sequence
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict, FeatureDisabled
from app.models.enums import CountryCode, FeatureKey, TopupMethod, TopupRequestStatus, WalletOwnerType
from app.models.user import User
from app.models.wallet import WalletTopupRequest
from app.services import settings_service, topups, wallet
from app.services.pricing import as_money

#: طلباتٌ تنتظر معاً — فلا تُملأ قائمةُ المشرف من حسابٍ واحد
MAX_WAITING = 3


class TopupReferenceUsed(Conflict):
    code = "topup_reference_used"
    message = "هذا المرجعُ أُرسل من قبل — راجع رقمَ الحوالة"


class TooManyTopupsWaiting(Conflict):
    code = "too_many_topups_waiting"
    message = "لديك طلباتُ شحنٍ تنتظر التأكيد — انتظرها أوّلاً"


async def cliq_alias(session: AsyncSession, customer: User) -> str | None:
    """حسابُ TAXO الذي يحوّل إليه — **و`None` حين لا يعمل الشحنُ الآن** فلا يظهر زرُّه."""
    country = CountryCode(customer.country_code)
    if customer.is_test or wallet.is_frozen(customer, WalletOwnerType.CUSTOMER):
        return None
    for key in (FeatureKey.WALLET_ENABLED, FeatureKey.CLIQ_ENABLED):
        if not await settings_service.is_feature_enabled(session, country, key):
            return None
    setting = await settings_service.get_payment_settings(session, country)
    return ((setting.cliq_alias or "").strip() or None) if setting else None


async def recent(session: AsyncSession, customer: User, *, limit: int = 5) -> Sequence[WalletTopupRequest]:
    return await topups.list_for_owner(session, customer.id, limit=limit, offset=0)


async def send(session: AsyncSession, *, customer: User, amount: Decimal, reference: str) -> tuple[WalletTopupRequest, bool]:
    """يعيد `(الطلب، أجديدٌ هو)`."""
    if await cliq_alias(session, customer) is None:
        raise FeatureDisabled("الشحنُ غيرُ متاحٍ الآن")
    reference = reference.strip()
    await session.refresh(customer, with_for_update={"key_share": True})
    mine = (
        await session.scalars(
            select(WalletTopupRequest)
            .where(WalletTopupRequest.owner_id == customer.id, WalletTopupRequest.status != TopupRequestStatus.REJECTED)
            .order_by(WalletTopupRequest.created_at.desc())
        )
    ).all()
    for known in mine:
        if known.reference != reference:
            continue
        if known.status == TopupRequestStatus.PENDING and known.amount == as_money(amount):
            return known, False
        raise TopupReferenceUsed()
    if sum(known.status == TopupRequestStatus.PENDING for known in mine) >= MAX_WAITING:
        raise TooManyTopupsWaiting()
    made = await topups.create_request(
        session, owner=customer, method=TopupMethod.CLIQ, amount=amount, reference=reference, declared=WalletOwnerType.CUSTOMER
    )
    return made, True
