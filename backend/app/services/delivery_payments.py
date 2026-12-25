"""**بمَ يستطيع الزبونُ أن يدفع هذا الطلبَ الآن؟** (أمرُ المالك ٢٥/١٢ الخامس: لا تظهر طريقةٌ إلا مفعّلةً من اللوحة وتعمل فعلاً).

تسأله صفحةُ المتجر والسلّةُ **والإرسالُ نفسُه** — فلا يُعرض زرٌّ يردّه الخادم:

* **نقداً**: يقبله المتجر، **ويستطيع كابتنٌ أن يحمله** — سقفُ النقد في الدولة يسع ما يدفعه للمتجر. وسقفٌ لم يضعه المالكُ (صفر) يعني أن الطلبَ
  لا يصل كابتناً أبداً، فلا يُعرض أصلاً.
  **ومن تكرّر تعذّرُ التسليم إليه لا يدفع نقداً** حتى يرفع المشرفُ منعَه (`delivery_cash_block`).
* **المحفظة**: يقبلها المتجر، ومفتاحُها مشعلٌ في الدولة، ومحفظةُ الزبون غيرُ مجمَّدة. **والرصيدُ الناقصُ لا يُخفيها** — يُقال له كم ينقصه.
"""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import CountryCode, FeatureKey, WalletOwnerType
from app.models.merchant import Merchant
from app.models.user import User
from app.services import delivery_cash_block, settings_service, wallet
from app.services.delivery_settings import DeliveryRules


def cash_works(rules: DeliveryRules, merchant: Merchant, merchant_net: Decimal = Decimal("0")) -> bool:
    cap = rules.driver_cash_exposure_cap_default
    return merchant.cash_accepted and cap > 0 and merchant_net <= cap


async def methods(
    session: AsyncSession, *, customer: User, rules: DeliveryRules, merchant: Merchant, merchant_net: Decimal = Decimal("0")
) -> list[str]:
    found = ["cash"] if cash_works(rules, merchant, merchant_net) and not await delivery_cash_block.active(session, customer.id) else []
    if (
        merchant.wallet_accepted
        and not wallet.is_frozen(customer, WalletOwnerType.CUSTOMER)
        and await settings_service.is_feature_enabled(session, CountryCode(customer.country_code), FeatureKey.WALLET_ENABLED)
    ):
        found.append("wallet")
    return found
