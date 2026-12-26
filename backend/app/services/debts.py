"""دَينُ الكبتن — نشأتُه، وتحصيلُه، ومنعُه، ورفعُ منعِه (الترحيلة `0061`).

## المسدودُ الذي فتحه هذا الملف

**قِيس 2026-08-30**: عمولةُ رحلةِ الكاش كانت تُخصم من محفظة الكبتن قيداً
سالباً، و`wallet.record` يرفض السالب — فكانت التسويةُ **تُرمى** بجملةٍ تقول
«اشحن المحفظة»، **وبابُ شحن محفظة الكبتن أُلغي**. فكبتنٌ رصيدُه دون العمولة
**لا يُنهي رحلتَه أصلاً**.

**والعلاجُ ليس إرخاءَ الحارس**: `balance_after < 0` يبقى مرفوضاً (قرارُ المالك
القائم: «لا رصيد سالب في المحفظة إطلاقاً»). العلاجُ أن **المستحقَّ يخرج من
الدفتر إلى جدولِه** — وهو ما فعلته السلفةُ ورسمُ الإلغاء قبله.

## ولمَ يُحصَّل **قبل** السلفة

**السلفةُ مالٌ أعطيناه، والدَّينُ مالٌ يحمله عنّا.** أجرةُ الكاش كلُّها دخلت
جيبَه ومنها عمولتُنا — فهو **قابضٌ لا مَدين**. ولذلك يتقدّم، وهو نصُّ
«الأولوية: الدَّينُ أوّلاً» (قرارُ المالك 2026-08-30): «فرصيدٌ يكبر ودَينٌ
قائمٌ يريه مالاً لا يملكه».

## وصفٌّ كاملٌ لا كسرٌ منه في التحصيل الآليّ

**كلُّ صفٍّ عمولةُ رحلةٍ بعينها**، وقيدُه في الدفتر يحمل `ride_id` **تلك
الرحلة** لا رحلةَ اليوم — فمن سأل «لماذا نقص هذا المبلغ؟» وجد الرحلة. ولو
حُصِّل نصفُ صفٍّ لَلزم قيدان لرحلةٍ واحدةٍ بمفتاحَي تفرُّدٍ مختلفين، **ولَنُسب
نصفُ عمولةٍ إلى رحلةٍ لا تخصّها**.

**والجزئيُّ حيث أراده المالك**: في **سداده هو** — `apply_settlement` تقبل أيَّ
مبلغٍ وتوزّعه على الصفوف من أقدمها، والمنعُ يُرفع عند **الصفر** لا قبله.

## والسقفُ يُفحص عند نشوء الدَّين (قرارُ المالك ٢٠٢٦-١٠-٠٧، §٦٤-ج: ٥٫٠٠٠ د.أ للأردن)

**كان يُفحص عند السداد وحدَه** (`refresh_block` من `collect_from_balance` حين يُحصَّل شيء، ومن `apply_settlement`) — فكبتنٌ رصيدُه
صفرٌ يقبض نقداً **يتراكم دَينُه فوق السقف ولا يُمنع أبداً**: «حدٌّ مكتوبٌ لا يعمل» (`design/PAYMENTS-UNCONFIRMED.md` §٠/٦).
**فصار `record_from_ride` يسأله لحظةَ يكتب الصفّ.**

## وغيابُه ليس صفراً

`payment_settings.driver_debt_ceiling` **`None` تعني «لا سقف»** لا «صفراً»
— وليبيا عليه (مستثناة، §٦٤-هـ/٢)، والأردنُ ٥٫٠٠٠ من اللوحة. **وصفرٌ كان
سيحجب كلَّ كبتنٍ عليه فلسٌ واحد**.
"""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InsufficientBalance, InvalidInput
from app.models.debt import DriverDebt
from app.models.delivery_order import DeliveryOrder, DeliveryOrderEvent
from app.models.driver import Driver
from app.models.enums import (
    CountryCode,
    DriverDebtSource,
    DriverDebtStatus,
    WalletOwnerType,
    WalletTransactionType,
)
from app.models.merchant import Merchant
from app.models.payment import Payment
from app.models.ride import Ride
from app.models.user import User
from app.services import settings_service, wallet
from app.services.pricing import as_money

logger = logging.getLogger(__name__)

#: **السببُ يسافر مع القيد** ولا تخترعه الشاشة — قاعدةُ `advances` نفسُها
_COLLECT_NOTE = "تحصيل عمولة رحلة سابقة قُبضت نقداً"
#: **ولا كلمةَ «عمولتك»** (`SPEC-DELIVERY.md` §D16): مالٌ قبضه عن TAXO في طلبٍ نقديّ
_ORDER_NOTE = "مبلغ قبضته نقداً عن TAXO في طلب توصيل"
_SHORTAGE_NOTE = "نقص ما دفعته للمتجر في طلب توصيل"


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def outstanding_rows(
    session: AsyncSession, driver_id: uuid.UUID, *, for_update: bool = False
) -> list[DriverDebt]:
    """الصفوفُ القائمة **من أقدمها** — والترتيبُ جزءٌ من القاعدة لا زينة."""
    query = (
        select(DriverDebt)
        .where(
            DriverDebt.driver_id == driver_id,
            DriverDebt.status == DriverDebtStatus.OUTSTANDING,
        )
        .order_by(DriverDebt.created_at)
    )
    if for_update:
        query = query.with_for_update().execution_options(populate_existing=True)
    return list((await session.scalars(query)).all())


async def outstanding_of(session: AsyncSession, driver_id: uuid.UUID) -> Decimal:
    """مجموعُ ما بقي — **`amount - collected`** لا `amount`."""
    total = await session.scalar(
        select(
            func.coalesce(func.sum(DriverDebt.amount - DriverDebt.collected), 0)
        ).where(
            DriverDebt.driver_id == driver_id,
            DriverDebt.status == DriverDebtStatus.OUTSTANDING,
        )
    )
    return as_money(Decimal(total or 0))


async def ceiling_for(session: AsyncSession, country: CountryCode) -> Decimal | None:
    """سقفُ اللوحة — **و`None` لا سقفَ**، فلا يُحجب أحد."""
    setting = await settings_service.get_payment_settings(session, country)
    if setting is None:
        return None
    return setting.driver_debt_ceiling


async def record_from_ride(
    session: AsyncSession,
    *,
    driver: Driver,
    ride: Ride,
    payment: Payment,
    amount: Decimal,
) -> DriverDebt | None:
    """يكتب مستحقّاً على كبتنٍ قبض أجرتَه بيده — **ولا يُفشل التسوية أبداً**.

    **والتفرُّدُ في القاعدة** (`driver_debt_once_per_payment`): تسويةٌ تُعاد لا
    تكتب دَيناً ثانياً. ويُقرأ الصفُّ القائمُ قبل الإدراج فلا استثناءَ يُبتلع.
    """
    amount = as_money(amount)
    if amount <= 0:
        return None

    existing = await session.scalar(
        select(DriverDebt).where(
            DriverDebt.payment_id == payment.id,
            DriverDebt.source == DriverDebtSource.RIDE_COMMISSION,
        )
    )
    if existing is not None:
        return existing

    debt = DriverDebt(
        driver_id=driver.id,
        country_code=ride.country_code,
        source=DriverDebtSource.RIDE_COMMISSION,
        amount=amount,
        collected=Decimal("0"),
        currency=payment.currency,
        ride_id=ride.id,
        payment_id=payment.id,
        status=DriverDebtStatus.OUTSTANDING,
    )
    session.add(debt)
    await session.flush()
    # **السقفُ يُسأل عند نشوء الدَّين لا عند سداده وحدَه** (§٦٤-ج) — والرحلةُ الجاريةُ تكتمل، فالمنعُ للعروض الجديدة
    await refresh_block(session, driver=driver, country=ride.country_code)
    return debt


async def record_from_order(
    session: AsyncSession, *, driver: Driver, order: DeliveryOrder, parts: dict[DriverDebtSource, Decimal]
) -> None:
    """**ما قبضه الكابتنُ عن TAXO في طلبٍ نقديّ** — صفٌّ لكلِّ مصدر، والسقفُ يُسأل مرّةً بعدهما. **ونداءٌ يُعاد لا يكتب ثانياً.**"""
    written = set(await session.scalars(select(DriverDebt.source).where(DriverDebt.delivery_order_id == order.id)))
    due = {source: as_money(amount) for source, amount in parts.items() if amount > 0 and source not in written}
    if not due:
        return
    session.add_all(
        DriverDebt(
            driver_id=driver.id,
            country_code=order.country_code,
            source=source,
            amount=amount,
            collected=Decimal("0"),
            currency=order.currency,
            delivery_order_id=order.id,
            status=DriverDebtStatus.OUTSTANDING,
        )
        for source, amount in due.items()
    )
    await session.flush()
    await refresh_block(session, driver=driver, country=order.country_code)


def _trail(debt: DriverDebt) -> dict:
    """ما يحمله قيدُ التحصيل من أصل الدَّين — رحلتُه أو طلبُه، وجملتُه."""
    if debt.source is DriverDebtSource.STORE_SHORTAGE:
        return {"delivery_order_id": debt.delivery_order_id, "reference": _SHORTAGE_NOTE}
    if debt.delivery_order_id is not None:
        return {"delivery_order_id": debt.delivery_order_id, "reference": _ORDER_NOTE}
    return {"ride_id": debt.ride_id, "reference": _COLLECT_NOTE}


async def _close(session: AsyncSession, debt: DriverDebt) -> None:
    debt.collected = debt.amount
    debt.status = DriverDebtStatus.SETTLED
    debt.settled_at = _now()
    await session.flush()


async def close_by_hand(session: AsyncSession, debt: DriverDebt) -> None:
    """سلّم الكابتنُ النقصَ للمتجر بيده — **الصفُّ يُغلق ولا قيدَ في الدفتر**. تحت قفل الصفّ، و`refresh_block` للمستدعي."""
    await _close(session, debt)


# ------------------------------------------------------------------ نقصُ المتجر (الترحيلة `0311`)
#
# **صاحبُه المتجرُ لا TAXO**: كلُّ فلسٍ يُحصَّل منه يدخل محفظةَ المتجر في المعاملة نفسِها، ولا تدفع TAXO شيئاً.


@dataclass(frozen=True)
class _Store:
    merchant_id: uuid.UUID
    owner: User
    order: DeliveryOrder


async def _store_of(session: AsyncSession, debt: DriverDebt) -> _Store | None:
    """المتجرُ صاحبُ النقص **ومحفظتُه مقفولة** — و`None`: تعذّر بلوغُها الآن، فيبقى الصفُّ لتحصيلٍ تالٍ.

    **القفلُ بلا انتظار**: تسويةُ رحلةٍ تمسك محفظتين قبل أن تصل إلى هنا، فانتظارُ ثالثةٍ خارج الترتيب جمودٌ يُسقط الرحلة. ومن سدّد بيده
    أقفل المحافظَ كلَّها قبلُ (`lock_wallets`) فلا يُردّ من هنا."""
    order = await session.get_one(DeliveryOrder, debt.delivery_order_id)
    merchant = await session.get_one(Merchant, order.merchant_id)
    if not await wallet.try_lock_wallet(session, merchant.owner_user_id):
        logger.warning("محفظةُ المتجر مشغولة — النقصُ %s يُحصَّل لاحقاً", debt.id)
        return None
    owner = await session.get_one(User, merchant.owner_user_id, populate_existing=True)
    return None if owner.deleted_at is not None else _Store(merchant.id, owner, order)


async def _pass_on(session: AsyncSession, debt: DriverDebt, store: _Store, amount: Decimal) -> None:
    """ما حُصِّل يدخل محفظةَ المتجر — **قبل أن يتغيّر `collected`**: المفتاحُ ما بلغه المحصَّلُ، فلا جزءَ يُكتب مرّتين."""
    reached = as_money(debt.collected + amount)
    await wallet.record(
        session,
        owner=store.owner,
        owner_type=WalletOwnerType.MERCHANT,
        merchant_id=store.merchant_id,
        tx_type=WalletTransactionType.SHORTAGE_RECEIVED,
        amount=amount,
        delivery_order_id=store.order.id,
        reference=f"سدّد الكابتنُ نقصَ الطلب رقم {store.order.order_no}",
        idempotency_key=f"shortage-in:{debt.id}:{reached}",
    )
    if reached >= debt.amount:
        # حدثٌ بلا انتقال — والمتجرُ يُخبَر به (`delivery_notices`)
        status = store.order.status
        session.add(
            DeliveryOrderEvent(order_id=store.order.id, from_status=status, to_status=status, actor_type="system", meta={"step": "short_settled"})
        )
        await session.flush()


async def lock_wallets(session: AsyncSession, driver: Driver) -> None:
    """محفظةُ الكابتن ومحافظُ من ينتظر سدادَه من المتاجر — **معاً وبترتيبها، وقبل صفوف الدَّين**."""
    stores = await session.scalars(
        select(Merchant.owner_user_id)
        .join(DeliveryOrder, DeliveryOrder.merchant_id == Merchant.id)
        .join(DriverDebt, DriverDebt.delivery_order_id == DeliveryOrder.id)
        .where(
            DriverDebt.driver_id == driver.id,
            DriverDebt.status == DriverDebtStatus.OUTSTANDING,
            DriverDebt.source == DriverDebtSource.STORE_SHORTAGE,
        )
    )
    await wallet.lock_wallets(session, driver.user_id, *stores.all())


async def collect_from_balance(
    session: AsyncSession, *, driver: Driver, user: User, partial_key: str | None = None
) -> Decimal:
    """يحصّل ما يغطّيه رصيدُه **لحظةَ أن يدخل المال** — صفّاً كاملاً فأكمل.

    **يُنادى من تسوية كلِّ رحلةٍ يدخل مالُها المحفظة**، قبل اقتطاع السلفة.
    **ولا يُفشل التسويةَ أبداً**: ما لم يغطِّه الرصيدُ يبقى في جدوله.

    **ويقرأ الرصيدَ كلَّه لا أجرَ هذه الرحلة وحدَها**: رصيدٌ قائمٌ ودَينٌ قائم
    «يريه مالاً لا يملكه» (قرارُ المالك) — فما دام الرصيدُ يغطّي صفّاً حُصِّل.

    **و`partial_key`: شحنٌ يسدّد به الكبتنُ دَينَه** (أمرُ المالك ٢٠٢٦-١٠-٢٩، SPEC §٨٥/٨) — «الجزئيُّ يُقبل ويُنقص» كـ`apply_settlement`:
    ما بقي من رصيده بعد الصفوف الكاملة يُقتطع من أقدم صفٍّ لم يُغطَّ **جزءاً**، بمفتاحٍ هو الشحنُ نفسُه فلا يُقتطع مرّتين.
    **والرحلةُ لا تمرّره** — تحصيلُها صفوفٌ كاملةٌ كما كان.
    """
    rows = await outstanding_rows(session, driver.id, for_update=True)
    if not rows:
        return Decimal("0")

    taken = Decimal("0")
    for debt in rows:
        remaining = as_money(debt.amount - debt.collected)
        if remaining <= 0:  # pragma: no cover - يحرسه قيدُ القاعدة
            await _close(session, debt)
            continue
        store = None
        if debt.source is DriverDebtSource.STORE_SHORTAGE and (store := await _store_of(session, debt)) is None:
            break
        kind = WalletTransactionType.COMMISSION if store is None else WalletTransactionType.SHORTAGE_PAYMENT
        available = await wallet.balance_of(
            session, user, declared=WalletOwnerType.DRIVER
        )
        if available < remaining:
            # **يتوقّف عند أول صفٍّ لا يغطّيه** — والأقدمُ أوّلاً، فلا يُقفز
            # فوق دَينٍ قديمٍ إلى أصغرَ منه
            if partial_key is not None and available > 0:
                part = as_money(available)
                try:
                    await wallet.record(
                        session,
                        owner=user,
                        owner_type=WalletOwnerType.DRIVER,
                        tx_type=kind,
                        amount=-part,
                        **_trail(debt),
                        idempotency_key=f"debt_part:{partial_key}",
                    )
                except InsufficientBalance:  # pragma: no cover - سباقٌ نادر
                    logger.warning("تعذّر التحصيلُ الجزئيّ لدَين الكابتن %s", driver.id)
                    break
                if store is not None:
                    await _pass_on(session, debt, store, part)
                debt.collected = as_money(debt.collected + part)
                await session.flush()
                taken += part
            break
        try:
            await wallet.record(
                session,
                owner=user,
                owner_type=WalletOwnerType.DRIVER,
                tx_type=kind,
                amount=-remaining,
                # **رحلةُ الدَّين لا رحلةُ اليوم** — فمن سأل عن النقص وجدها
                **_trail(debt),
                idempotency_key=f"debt_collect:{debt.id}",
            )
        except InsufficientBalance:  # pragma: no cover - سباقٌ نادر
            logger.warning("تعذّر تحصيل دَين الكابتن %s — الرصيد لا يكفي", driver.id)
            break
        if store is not None:
            await _pass_on(session, debt, store, remaining)
        await _close(session, debt)
        taken += remaining

    if taken > 0:
        await refresh_block(session, driver=driver, country=user.country_code)
    return as_money(taken)


async def apply_settlement(
    session: AsyncSession,
    *,
    driver: Driver,
    country: CountryCode,
    amount: Decimal,
) -> Decimal:
    """يوزّع مبلغاً سدّده الكبتن **خارج المحفظة** على صفوفه من أقدمها.

    **والجزئيُّ مقبولٌ ويُنقص الدَّين** (قرارُ المالك 2026-08-30) — ويُكتب في
    `collected` لا في جدولٍ رابع. **ولا قيدَ في الدفتر**: مالُه خرج من يده لا
    من محفظته، كالاشتراك بالبطاقة تماماً.

    **والمنعُ يُرفع عند الصفر لا قبله** — فمن سدَّد نصفَه يبقى ممنوعاً.

    **ونقصُ المتجر يُقيَّد للمتجر**: ما دفعه الكابتنُ عنه صار بيد TAXO، فيدخل محفظةَ المتجر ويُصرف له في موعده.
    """
    amount = as_money(amount)
    if amount <= 0:
        raise InvalidInput("مبلغ السداد يجب أن يكون أكبر من صفر")

    await lock_wallets(session, driver)
    left = amount
    for debt in await outstanding_rows(session, driver.id, for_update=True):
        if left <= 0:
            break
        remaining = as_money(debt.amount - debt.collected)
        if remaining <= 0:  # pragma: no cover
            await _close(session, debt)
            continue
        take = min(left, remaining)
        if debt.source is DriverDebtSource.STORE_SHORTAGE:
            if (store := await _store_of(session, debt)) is None:
                break
            await _pass_on(session, debt, store, take)
        debt.collected = as_money(debt.collected + take)
        if debt.collected >= debt.amount:
            debt.status = DriverDebtStatus.SETTLED
            debt.settled_at = _now()
        left -= take
    await session.flush()

    await refresh_block(session, driver=driver, country=country)
    # **ما زاد عن الدَّين لا يُبتلع ولا يُقيَّد** — يُعاد رقماً ليقوله المشرف
    return as_money(amount - left)


async def refresh_block(
    session: AsyncSession, *, driver: Driver, country: CountryCode
) -> bool:
    """يُشعل المنعَ فوق السقف، ويُطفئه عند **الصفر** — في المسار نفسِه.

    **لا بالدورة التالية**: «من سدَّد وبقي ممنوعاً عشر دقائق يقرأ السدادَ بلا
    أثر» — قاعدةُ `advances._settle_if_clear`
    و`cancellation.collect_from_carrier` نفسُها.

    **والإطفاءُ شرطُه الصفرُ لا النزولُ تحت السقف** (قرارُ المالك): من سدَّد
    نصفَه بقي ممنوعاً — وإلا صار السقفُ باباً يُفتح ويُغلق كلَّ رحلة.
    """
    total = await outstanding_of(session, driver.id)
    if total <= 0:
        if driver.debt_blocked:
            driver.debt_blocked = False
            await session.flush()
        return False

    if driver.debt_blocked:
        return True

    # **الدولةُ تأتي من صاحبها لا من صفِّ الكبتن**: `drivers` بلا عمودِ دولة
    # (قِيس 2026-08-30) — والسوقُ في `users.country_code`.
    ceiling = await ceiling_for(session, country)
    if ceiling is not None and total > ceiling:
        driver.debt_blocked = True
        await session.flush()
        return True
    return False


async def write_off(
    session: AsyncSession,
    *,
    debt: DriverDebt,
    actor: User | None,
    reason: str,
) -> DriverDebt:
    """شطبُ مستحقٍّ بقرارٍ إداريّ — **بسببٍ مكتوبٍ لا بلا سبب**. و`actor` فارغٌ لسكربت التصفير وحدَه (§٧٤-ح)."""
    if debt.status is not DriverDebtStatus.OUTSTANDING:
        raise InvalidInput("هذا المستحقّ ليس قائماً")
    debt.status = DriverDebtStatus.WRITTEN_OFF
    debt.written_off_at = _now()
    debt.written_off_by = actor.id if actor else None
    debt.writeoff_reason = reason
    await session.flush()
    return debt
