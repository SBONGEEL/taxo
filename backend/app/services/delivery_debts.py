"""**الكابتنُ يسدّد ما عليه لـTAXO** (`SPEC-DELIVERY.md` §D18.1، جوابُ المالك الثاني ٢٥/١٢).

* **«سدّد من محفظتي»**: يُحصَّل فوراً بلا مشرف، من الأقدم، والجزئيُّ مقبول. **والتحصيلُ نفسُه في `debts`** — لا طريقَ ثانياً للمال هنا.
* **ومن دفع في المكتب أو بحوالةٍ يسجّله المشرف**، بقناته واسمه.
* **كلُّ نداءٍ بمفتاحٍ من الشاشة**: ضغطتان، أو إعادةٌ بعد انقطاع، سدادٌ واحد.
* **قاعدةُ اليوم التالي مبنيّةٌ ومطفأة** (`driver_settle_before_work_enabled`): حين يشعلها المالك، من بقي عليه من **طلبات توصيلٍ** ليومٍ سابقٍ
  يُمنع بالمنع القائم نفسِه (`debt_blocked`) حتى يسدّد كلَّ ما عليه. وعمولةُ رحلةٍ وحدَها لا تُشعلها — سلوكُ الرحلات لا يتغيّر.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import amount_text, currency_for_country
from app.core.exceptions import Conflict, InvalidInput
from app.models.debt import DriverDebt
from app.models.delivery_payout import DriverDebtPayment
from app.models.delivery_setting import DeliverySetting
from app.models.driver import Driver
from app.models.enums import DriverDebtStatus, WalletOwnerType
from app.models.user import User
from app.services import debts, stats, wallet
from app.services.pricing import as_money

_ZERO = Decimal("0.000")


class NothingToPayWith(Conflict):
    code = "debt_wallet_empty"
    message = "لا رصيدَ في محفظتك الآن — اشحنها أو سدّد بحوالة"


@dataclass(frozen=True)
class Paid:
    paid: Decimal
    left: Decimal
    blocked: bool
    #: ضغطةٌ أُعيدت — كُتب من قبل ولم يُكتب ثانياً
    repeated: bool = False


async def _before(session: AsyncSession, driver: Driver) -> list[tuple[DriverDebt, Decimal]]:
    return [(row, row.collected) for row in await debts.outstanding_rows(session, driver.id, for_update=True)]


async def _written(session: AsyncSession, driver: Driver, key: str) -> Decimal | None:
    """ما سُدِّد بهذا المفتاح من قبل — و`None`: لم يُر."""
    amounts = (
        await session.scalars(
            select(DriverDebtPayment.amount).where(DriverDebtPayment.driver_id == driver.id, DriverDebtPayment.request_key == key)
        )
    ).all()
    return as_money(sum(amounts, _ZERO)) if amounts else None


async def _log(
    session: AsyncSession,
    driver: Driver,
    before: Sequence[tuple[DriverDebt, Decimal]],
    *,
    key: str,
    channel: str,
    actor: User | None = None,
    note: str | None = None,
) -> Decimal:
    """**ما نقص فعلاً من كلِّ صفّ** — يُقرأ من الفرق لا من المبلغ المطلوب."""
    moved = [(row, as_money(row.collected - held)) for row, held in before if row.collected > held]
    session.add_all(
        DriverDebtPayment(
            driver_id=driver.id,
            debt_id=row.id,
            amount=amount,
            channel=channel,
            recorded_by=actor.id if actor else None,
            note=note,
            request_key=key,
        )
        for row, amount in moved
    )
    await session.flush()
    return as_money(sum((amount for _, amount in moved), _ZERO))


async def _result(session: AsyncSession, driver: Driver, paid: Decimal, *, repeated: bool = False) -> Paid:
    return Paid(paid=paid, left=await debts.outstanding_of(session, driver.id), blocked=driver.debt_blocked, repeated=repeated)


async def pay_from_wallet(session: AsyncSession, *, driver: Driver, user: User, key: str) -> Paid:
    """**ترتيبُ الأقفال**: صفُّ الكابتن ⇐ محفظتُه ومحافظُ متاجرَ تنتظر سدادَه ⇐ صفوفُ دَينه — كما يفعل شحنٌ يسدّد دَيناً."""
    await session.refresh(driver, with_for_update=True)
    if (done := await _written(session, driver, key)) is not None:
        return await _result(session, driver, done, repeated=True)
    wallet.require_not_frozen(user, WalletOwnerType.DRIVER)
    await debts.lock_wallets(session, driver)
    before = await _before(session, driver)
    if not before:
        return await _result(session, driver, _ZERO)
    await debts.collect_from_balance(session, driver=driver, user=user, partial_key=f"pay:{key}")
    paid = await _log(session, driver, before, key=key, channel="wallet")
    if paid <= _ZERO:
        raise NothingToPayWith()
    return await _result(session, driver, paid)


async def record_payment(
    session: AsyncSession, *, driver: Driver, user: User, actor: User, amount: Decimal, channel: str, note: str | None, key: str
) -> Paid:
    """ما دفعه الكابتنُ خارج محفظته — **ولا يُقبل أكثرُ ممّا عليه**، فلا زائدَ بلا صاحب."""
    await session.refresh(driver, with_for_update=True)
    if (done := await _written(session, driver, key)) is not None:
        return await _result(session, driver, done, repeated=True)
    await debts.lock_wallets(session, driver)
    before = await _before(session, driver)
    owed = as_money(sum((row.amount - held for row, held in before), _ZERO))
    if amount <= _ZERO or amount > owed:
        raise InvalidInput(f"المبلغُ أكبرُ ممّا عليه — عليه {amount_text(owed, currency_for_country(user.country_code))}", field="amount")
    await debts.apply_settlement(session, driver=driver, country=user.country_code, amount=amount)
    return await _result(session, driver, await _log(session, driver, before, key=key, channel=channel, actor=actor, note=note))


# ------------------------------------------------------------------ قاعدةُ اليوم التالي


async def late_driver_ids(session: AsyncSession) -> list[uuid.UUID]:
    """من عليه من توصيلِ يومٍ سابقٍ ولم يُمنع بعد — **في الدول التي أشعل المالكُ القاعدةَ فيها وحدَها**."""
    found: list[uuid.UUID] = []
    countries = select(DeliverySetting.country_code).where(DeliverySetting.driver_settle_before_work_enabled.is_(True))
    for country in (await session.scalars(countries)).all():
        found += await session.scalars(_late(await stats.country_day_start(session, country)).where(DriverDebt.country_code == country))
    return found


def _late(today):
    return (
        select(DriverDebt.driver_id)
        .join(Driver, Driver.id == DriverDebt.driver_id)
        .where(
            DriverDebt.status == DriverDebtStatus.OUTSTANDING,
            DriverDebt.delivery_order_id.is_not(None),
            DriverDebt.created_at < today,
            Driver.debt_blocked.is_(False),
        )
        .distinct()
    )


async def block_if_late(session: AsyncSession, driver_id: uuid.UUID) -> bool:
    """تحت قفل صفِّه — **من سدّد في هذه اللحظة لا يُمنع**."""
    driver = await session.get_one(Driver, driver_id)
    await session.refresh(driver, with_for_update=True)
    country = await session.scalar(select(User.country_code).where(User.id == driver.user_id))
    today = await stats.country_day_start(session, country)
    if driver.debt_blocked or await session.scalar(_late(today).where(DriverDebt.driver_id == driver.id)) is None:
        return False
    driver.debt_blocked = True
    await session.flush()
    return True
