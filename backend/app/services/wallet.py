"""دفتر المحفظة: الرصيد والقيود والتحويل (SPEC القسم 4/7/14).

**الرصيد يُحسب من القيود ولا يُخزَّن.** لا عمود رصيد في أي جدول، ولا كاش له:
مجموعُ عمودٍ في جدولٍ صغيرٍ مفهرس أرخص بكثير من احتمال أن يفترق رقمٌ مخزَّن
عن دفتره.

كل كتابة تمر بقفل استشاري على مستوى المعاملة لصاحب المحفظة. القراءة ثم الكتابة
لا يمكن أن تكونا ذرّيتين بغيره: `SELECT SUM(...)` لا يمنع قيداً متزامناً من
الدخول بين حسابِ الرصيد وكتابةِ الصف، فينتهي مسحوبان متزامنان برصيدٍ سالب أو
بـ `balance_after` كاذب. القفل يُحرَّر مع نهاية المعاملة تلقائياً (`xact`)،
فلا مسار خروج ينسى تحريره.

الـ commit مسؤولية الراوتر — تحويلٌ بقيدين لا يجوز أن يُثبَّت نصفه.
"""

from __future__ import annotations

import hashlib
import uuid
from collections.abc import Sequence
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import desc, func, inspect, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import amount_text, currency_for_country
from app.core.exceptions import (
    AccountDeleted,
    FeatureDisabled,
    InsufficientBalance,
    InvalidInput,
    PermissionDenied,
    WalletFrozen,
    WalletLimitExceeded,
)
from app.models.enums import (
    CountryCode,
    FeatureKey,
    UserRole,
    WalletOwnerType,
    WalletTransactionType,
)
from app.models.user import User
from app.models.wallet import CREDIT_TYPES, DEBIT_TYPES, WalletTransaction
from app.services import settings_service
from app.services.pricing import as_money
from app.core.exceptions import AmbiguousRole

# نوافذ منزلقة لا تقويمية: لا مِنطقة زمنية لكل دولة في النظام، ومنتصفُ ليلٍ
# بتوقيت UTC ليس منتصف ليل أحد. المنزلقة تحمي نفس المبلغ بلا هذا الالتباس.
TRANSFER_DAILY_WINDOW = timedelta(days=1)
TRANSFER_MONTHLY_WINDOW = timedelta(days=30)


def _now() -> datetime:
    return datetime.now(UTC)


# ------------------------------------------------------------------ المالك


def owner_type_for(
    user: User, *, declared: WalletOwnerType | None = None
) -> WalletOwnerType:
    """أيُّ المحفظتين — **والعمليةُ تعلنها، لا دورُ صاحبها** (SPEC §22).

    **محفظتان لا واحدة** (قرارُ المالك 2026-08-19): محفظةُ الكبتن تحمل الأرباحَ
    وتخضع للسلَف والاقتطاع والاشتراك، ومحفظةُ الراكب تحمل ما يشحنه لرحلاته.
    **ودمجُهما يعني اقتطاعَ السلفة من مالٍ شحنه بنفسه** — ولذلك لا دمج.

    فمن حمل الدورين تُقرَّر محفظتُه بسياق الفعل: نداءٌ من تطبيق الكبتن يعلن
    محفظةَ الكبتن، ومن تطبيق الراكب محفظةَ الراكب. **ومن لم يعلن يرتدّ بالخطأ
    المسمّى** — لا بتخمين.

    والإعلانُ لا يمنح شيئاً: يُفحص أن صاحبَه يملك دورَ تلك المحفظة، وإلا رُفض.

    **والخريطةُ `WALLET_ROLE` هي السؤال كلُّه** (`SPEC-DELIVERY.md` §D6، 2026-09-19):
    كان الفحصُ `RIDER if declared is RIDER else DRIVER` — فكلُّ غرضٍ ثالثٍ يُضاف
    كان سيُفحص بدور الكبتن صامتاً. وبلا إعلانٍ لا يُخمَّن: أكثرُ من محفظةٍ يرتدّ.
    """
    if declared is WalletOwnerType.MERCHANT:
        # **محفظةُ المتجر لا تُفتح بصاحبها وحدَه** (`SPEC-DELIVERY.md` §D6): قد يملك متجرين. فكلُّ بابٍ يسأل هنا — شحنٌ أو تحويلٌ
        # أو سحب — يرتدّ، وطريقُها الوحيدُ `record(merchant_id=…)`
        raise PermissionDenied("محفظة المتجر تُفتح من المتجر نفسه")
    if declared is not None:
        if not user.has_role(WALLET_ROLE[declared]):
            raise PermissionDenied("لا محفظة لهذا الحساب من هذا النوع")
        return declared

    owned = owned_wallets(user)
    if len(owned) > 1:
        # **قرارُ مالٍ غائب**: النموذج يسمح بمحفظتين لشخصٍ واحد
        # (`owner_id` يشير إلى `users.id` و`owner_type` وحدَه يفرّق)
        raise AmbiguousRole(
            "wallet_owner_undecided",
            "لم تُعلَن محفظةُ هذه العملية، والحسابُ يحمل الدورين",
        )
    if owned:
        return owned[0]
    raise PermissionDenied("لا محفظة لهذا النوع من الحسابات")


#: **من يملك أيَّ محفظة — خريطةٌ كاملةٌ على `WalletOwnerType`** (§D6 في
#: `SPEC-DELIVERY.md`). ويحرسها `test_every_wallet_type_names_the_role_that_owns_it`:
#: غرضٌ يُضاف إلى التعداد بلا دورٍ هنا يُحمِّر المجموعة، ولا يُفحص بدورٍ آخر.
WALLET_ROLE: dict[WalletOwnerType, UserRole] = {
    WalletOwnerType.RIDER: UserRole.RIDER,
    WalletOwnerType.DRIVER: UserRole.DRIVER,
    WalletOwnerType.CUSTOMER: UserRole.CUSTOMER,
    WalletOwnerType.MERCHANT: UserRole.MERCHANT,
}


def owned_wallets(user: User) -> list[WalletOwnerType]:
    """المحافظُ التي يملكها الحساب بأدواره — **بترتيب التعداد**، لا بأولويةٍ. **ومحفظةُ المتجر ليست هنا**: صاحبُها المتجر."""
    return [wallet for wallet, role in WALLET_ROLE.items() if wallet is not WalletOwnerType.MERCHANT and user.has_role(role)]


def is_frozen(user: User, wallet: WalletOwnerType) -> bool:
    """أمجمَّدةٌ **هذه المحفظةُ بعينها**؟ (1-أ/6، §D6).

    **وكان السؤالُ «أمجمَّدٌ هذا الحسابُ؟»** — عمودٌ واحدٌ يجيب عن محفظتين، فكان
    تجميدُ محفظةِ كبتنٍ مشبوهةٍ يمنع صاحبَها من دفع رحلته راكباً. **والتجميدُ
    الذي لم يقرّره أحدٌ تجميدٌ لا يستطيع صاحبُه أن يسأل عنه.**

    **ولا IO هنا أبداً**: الصفوفُ تأتي مع الحساب (`lazy="selectin"`)، كما
    تأتي `role_grants`. **وحسابٌ بُني في بايثون للتوّ** لا صفوفَ له بحال.

    **وغيرُ المحمَّلةِ تصيح ولا تُقرأ سلامة**: حسابٌ جاء من القاعدة بلا صفوفه
    (تحميلٌ ضيّقٌ بـ`load_only` مثلاً) لا يُقرأ «غيرَ مجمَّد» — **فالحارسُ
    الذي لا يملك ما يقيسه يقول «لم يُقس»، لا «سليم»**.
    """
    state = inspect(user)
    if "wallet_freezes" in state.unloaded:
        if state.transient or state.pending:
            return False
        raise RuntimeError(
            "wallet_freezes غير محمَّلة على هذا الحساب — "
            "لا يُقرأ غيابُها عدمَ تجميد (services/wallet.is_frozen)"
        )
    return any(row.owner_type is wallet for row in user.wallet_freezes)


def require_not_frozen(user: User, wallet: WalletOwnerType) -> None:
    """**والمحفظةُ تُسمّى صراحةً** — لا تُشتقّ من دورٍ قد يكون دورين."""
    if is_frozen(user, wallet):
        raise WalletFrozen()


async def require_wallet_enabled(
    session: AsyncSession, country_code: CountryCode
) -> None:
    """شحنُ محفظةٍ لا يُدفع منها عبثٌ — والدفع منها خلف `wallet_enabled`.

    قراءةُ الرصيد والسجل لا تمر من هنا: رصيدٌ سابقٌ لإطفاء المفتاح يبقى
    مرئياً لصاحبه.
    """
    if not await settings_service.is_feature_enabled(
        session, country_code, FeatureKey.WALLET_ENABLED
    ):
        raise FeatureDisabled("المحفظة غير مفعّلة في بلدك")


async def require_transfer_enabled(
    session: AsyncSession, country_code: CountryCode
) -> None:
    if not await settings_service.is_feature_enabled(
        session, country_code, FeatureKey.WALLET_TRANSFER_ENABLED
    ):
        raise FeatureDisabled("التحويل بين المحافظ غير مفعّل في بلدك")


# ------------------------------------------------------------------- القفل


def _lock_key(owner_id: uuid.UUID) -> int:
    """مفتاح 64-bit مشتق من مُعرّف المالك.

    القفل الاستشاري يقبل عدداً صحيحاً لا UUID. الاشتقاق في بايثون لا عبر
    `hashtextextended` كي لا نعتمد على دالة داخلية في postgres. تصادمٌ
    نادرٌ بين محفظتين يعني انتظاراً زائداً لا خطأً.
    """
    digest = hashlib.blake2b(owner_id.bytes, digest_size=8).digest()
    return int.from_bytes(digest, "big", signed=True)


async def lock_wallet(session: AsyncSession, owner_id: uuid.UUID) -> None:
    await session.execute(select(func.pg_advisory_xact_lock(_lock_key(owner_id))))


async def try_lock_wallet(session: AsyncSession, owner_id: uuid.UUID) -> bool:
    """القفلُ نفسُه **بلا انتظار** — لمن يمسك محفظةً ويحتاج ثانيةً خارج الترتيب: ينصرف ولا يتقابل في جمود."""
    return bool(await session.scalar(select(func.pg_try_advisory_xact_lock(_lock_key(owner_id)))))


async def lock_wallets(session: AsyncSession, *owner_ids: uuid.UUID) -> None:
    """قفل عدة محافظ بترتيب ثابت — بغيره يتقابل تحويلان متعاكسان في جمود.

    **وعامٌّ لا خاصّ منذ المرحلة 12-و**: البقشيش عمليةٌ ثانية تمسّ محفظتين في
    معاملةٍ واحدة (راكبٌ وكبتن)، ودالةٌ خاصةٌ تُستدعى من خدمةٍ أخرى تُقرأ إذناً
    بتجاهل الترتيب — والترتيبُ هو كلُّ ما يمنع الجمود هنا.
    """
    for owner_id in sorted(set(owner_ids), key=lambda value: value.bytes):
        await lock_wallet(session, owner_id)


# اسمٌ قديم يبقى للمستدعين داخل هذا الملف
_lock_wallets = lock_wallets


# ------------------------------------------------------------------ القراءة


async def balance(
    session: AsyncSession, owner_id: uuid.UUID, owner_type: WalletOwnerType, merchant_id: uuid.UUID | None = None
) -> Decimal:
    """الرصيد = مجموع قيود المالك. لا مصدر آخر له. **و`merchant_id` لمحفظة المتجر وحدَها** — وغيابُه سلوكُ ما قبلها حرفاً."""
    total = await session.scalar(
        select(func.coalesce(func.sum(WalletTransaction.amount), 0)).where(
            WalletTransaction.owner_id == owner_id,
            WalletTransaction.owner_type == owner_type,
            *_of_store(merchant_id),
        )
    )
    return as_money(Decimal(total))


def _of_store(merchant_id: uuid.UUID | None) -> tuple:
    """شرطُ المتجر — **ولا شرطَ لغيره**: استعلاماتُ الرحلات تبقى كما كانت نصّاً وخطّةً."""
    return () if merchant_id is None else (WalletTransaction.merchant_id == merchant_id,)


async def balance_of(
    session: AsyncSession, user: User, *, declared: WalletOwnerType | None = None
) -> Decimal:
    return await balance(session, user.id, owner_type_for(user, declared=declared))


async def history(
    session: AsyncSession,
    owner_id: uuid.UUID,
    owner_type: WalletOwnerType,
    *,
    limit: int,
    offset: int,
    tx_type: WalletTransactionType | None = None,
    merchant_id: uuid.UUID | None = None,
) -> Sequence[WalletTransaction]:
    stmt = select(WalletTransaction).where(
        WalletTransaction.owner_id == owner_id,
        WalletTransaction.owner_type == owner_type,
        *_of_store(merchant_id),
    )
    if tx_type is not None:
        stmt = stmt.where(WalletTransaction.type == tx_type)

    # قيدا التحويل الواحد يحملان نفس `created_at` (زمن المعاملة)، فالمُعرّف
    # يكسر التعادل ليبقى الترتيب ثابتاً بين طلبين
    stmt = stmt.order_by(
        WalletTransaction.created_at.desc(), WalletTransaction.id.desc()
    )
    return (await session.scalars(stmt.limit(limit).offset(offset))).all()


async def daily_net(
    session: AsyncSession, owner_id: uuid.UUID, owner_type: WalletOwnerType, *, zone: str, days: int
) -> list[tuple[date, Decimal]]:
    """صافي كلِّ يومٍ فيه حركة — بتوقيت الدولة، والأحدثُ أوّلاً."""
    day = func.date(func.timezone(zone, WalletTransaction.created_at)).label("day")
    rows = await session.execute(
        select(day, func.sum(WalletTransaction.amount))
        .where(WalletTransaction.owner_id == owner_id, WalletTransaction.owner_type == owner_type)
        .group_by("day")
        .order_by(desc("day"))
        .limit(days)
    )
    return [(row[0], as_money(row[1])) for row in rows.all()]


async def find_by_idempotency_key(
    session: AsyncSession, owner_id: uuid.UUID, key: str
) -> WalletTransaction | None:
    return await session.scalar(
        select(WalletTransaction).where(
            WalletTransaction.owner_id == owner_id,
            WalletTransaction.idempotency_key == key,
        )
    )


# ------------------------------------------------------------------ الكتابة


def _validate_sign(tx_type: WalletTransactionType, amount: Decimal) -> None:
    """الإشارة يمليها النوع — قيد سحبٍ موجبٌ يزيد الرصيد بدل أن ينقصه."""
    if amount == 0:
        raise InvalidInput("مبلغ القيد لا يكون صفراً")
    if tx_type in CREDIT_TYPES and amount < 0:
        raise InvalidInput(f"القيد «{tx_type.value}» يجب أن يكون موجباً")
    if tx_type in DEBIT_TYPES and amount > 0:
        raise InvalidInput(f"القيد «{tx_type.value}» يجب أن يكون سالباً")


def _require_ledger_precision(owner: User, amount: Decimal) -> None:
    """**لا قيدَ بكسرٍ في عملةٍ بلا كسور** (SPEC §٧٣-ج/٣) — الدفترُ بخانات عملة صاحبه، **وهذا البابُ الوحيدُ الذي يكتبه**.

    صفوفُ الدفتر لا تحمل دولةً ولا عملة، **فحارسُ الكتابة في الجلسة (`core/money_guard.py`) لا يراها** — فيُفحص هنا بدولة
    صاحب المحفظة. **ولا يصلح شيئاً**: مبلغٌ جزائريٌّ بكسرٍ وصل إلى هنا خطأُ تقريبٍ قبله، فيُردّ ولا يُقيَّد مقرَّباً بصمت.
    **ولا عملَ له في عملةٍ بثلاث خانات** — فلا يتغيّر قيدٌ أردنيٌّ ولا ليبيّ.
    """
    from app.core.currency import STORAGE_DECIMALS, currency_for_country, decimals_of, is_precise

    currency = currency_for_country(owner.country_code)
    if decimals_of(currency) < STORAGE_DECIMALS and not is_precise(amount, currency):
        raise InvalidInput(f"قيدٌ بكسرٍ في عملةٍ بلا كسور ({currency.value}): {amount}")


async def _require_store_wallet(
    session: AsyncSession, owner: User, owner_type: WalletOwnerType | None, merchant_id: uuid.UUID
) -> None:
    from app.models.merchant import Merchant

    if owner_type is not WalletOwnerType.MERCHANT:
        raise InvalidInput("المتجرُ لمحفظة المتجر وحدَها")
    if await session.scalar(select(Merchant.owner_user_id).where(Merchant.id == merchant_id)) != owner.id:
        raise PermissionDenied("لا محفظة لهذا الحساب من هذا النوع")


async def record(
    session: AsyncSession,
    *,
    owner: User,
    owner_type: WalletOwnerType | None = None,
    tx_type: WalletTransactionType,
    amount: Decimal,
    ride_id: uuid.UUID | None = None,
    advance_id: uuid.UUID | None = None,
    reference: str | None = None,
    created_by: uuid.UUID | None = None,
    idempotency_key: str | None = None,
    merchant_id: uuid.UUID | None = None,
    delivery_order_id: uuid.UUID | None = None,
) -> WalletTransaction:
    """يضيف قيداً واحداً ويعيد الصف بعد flush.

    `amount` موقّعة: موجبة للإضافة وسالبة للخصم، ويُفحص توافقها مع النوع.

    **و`merchant_id` إن وفقط إن كانت المحفظةُ محفظةَ متجر** — ومتجرُ `owner` نفسِه (`SPEC-DELIVERY.md` §D6).
    """
    if merchant_id is None:
        owner_type = owner_type_for(owner, declared=owner_type)
    else:
        await _require_store_wallet(session, owner, owner_type, merchant_id)
    amount = as_money(amount)
    _validate_sign(tx_type, amount)
    _require_ledger_precision(owner, amount)

    await lock_wallet(session, owner.id)

    # **حسابٌ جُهِّل لا يدخله مال ولا يخرج** (SPEC §59). ويُقرأ **بعد** القفل لا
    # من `owner` الذي بيد المستدعي: التجهيلُ يأخذ القفلَ نفسَه ثم يثبّت، فشحنٌ
    # انتظر القفلَ يرى ما ثبّته — **وإلا دخل مالٌ حساباً لا صاحبَ له**.
    # **ولا يُعدِّل الدفترَ**: يرفض قيداً لم يُكتب بعد.
    if (
        await session.scalar(select(User.deleted_at).where(User.id == owner.id))
        is not None
    ):
        raise AccountDeleted()

    if idempotency_key is not None:
        existing = await find_by_idempotency_key(session, owner.id, idempotency_key)
        if existing is not None:
            return existing

    balance_after = as_money(
        await balance(session, owner.id, owner_type, merchant_id) + amount
    )
    if balance_after < 0:
        raise InsufficientBalance()

    entry = WalletTransaction(
        owner_type=owner_type,
        owner_id=owner.id,
        type=tx_type,
        amount=amount,
        balance_after=balance_after,
        ride_id=ride_id,
        advance_id=advance_id,
        reference=reference,
        created_by=created_by,
        idempotency_key=idempotency_key,
        merchant_id=merchant_id,
        delivery_order_id=delivery_order_id,
    )
    session.add(entry)
    # الجلسة بلا autoflush: بدون هذا لا يرى مجموعُ القيد التالي هذا الصف
    await session.flush()
    return entry


# ---------------------------------------------------------------- التحويل


async def _transferred_since(
    session: AsyncSession, owner_id: uuid.UUID, since: datetime
) -> Decimal:
    """مجموع ما حوّله المرسل خلال نافذة — بالقيمة المطلقة (القيود سالبة)."""
    total = await session.scalar(
        select(func.coalesce(func.sum(WalletTransaction.amount), 0)).where(
            WalletTransaction.owner_id == owner_id,
            WalletTransaction.type == WalletTransactionType.TRANSFER_OUT,
            WalletTransaction.created_at >= since,
        )
    )
    return abs(as_money(Decimal(total)))


async def _check_transfer_limits(
    session: AsyncSession, sender: User, amount: Decimal
) -> None:
    limits = await settings_service.get_or_create_wallet_settings(
        session, sender.country_code
    )
    now = _now()

    # حدٌّ صفريٌّ يعني «لم تُضبط بعد» لا «ممنوع بمقدار صفر» — والفرق بينهما
    # هو الفرق بين رسالة مفهومة ورسالة تُحيّر المشرف الذي رفع المفتاح للتو
    if limits.transfer_daily_limit <= 0 or limits.transfer_monthly_limit <= 0:
        raise WalletLimitExceeded(
            "حدود التحويل لبلدك غير مضبوطة — راجع لوحة الإدارة"
        )

    daily = await _transferred_since(session, sender.id, now - TRANSFER_DAILY_WINDOW)
    if daily + amount > limits.transfer_daily_limit:
        raise WalletLimitExceeded(
            f"تجاوزت حد التحويل اليومي "
            f"({amount_text(limits.transfer_daily_limit, currency_for_country(sender.country_code))})"
        )

    monthly = await _transferred_since(
        session, sender.id, now - TRANSFER_MONTHLY_WINDOW
    )
    if monthly + amount > limits.transfer_monthly_limit:
        raise WalletLimitExceeded(
            f"تجاوزت حد التحويل الشهري "
            f"({amount_text(limits.transfer_monthly_limit, currency_for_country(sender.country_code))})"
        )


async def transfer(
    session: AsyncSession,
    *,
    sender: User,
    recipient: User,
    amount: Decimal,
    idempotency_key: str,
) -> WalletTransaction:
    """تحويل P2P بين محفظتي راكبين — قيدان في معاملة واحدة (SPEC القسم 7).

    يعيد قيد `transfer_out` للمرسل. راكب→راكب فقط في هذه المرحلة: محفظة
    الكبتن مصدرها أرباحه وسحبها يمر بالمحاسب، فلا تُغذّى ولا تُفرَّغ تحويلاً.
    """
    # **والحسابُ المحدود لا يحوّل ولا يُحوَّل إليه** (قرارُ المالك 2026-08-31):
    # **الطرفان يُسألان** — مالٌ يذهب إلى حسابٍ برقمٍ لم يُثبَت لا يُعرف لمن
    # يُردّ، **والاثنان معاً هما ما يجعل الحدَّ حدّاً**: حارسٌ على المرسِل
    # وحدَه يُلتفّ عليه بأن يستقبل بدل أن يرسل.
    #
    # **والاستيرادُ داخل الدالّة** — `verification` يستورد `settings_service`
    # وهذا الملفُّ في سلسلته، وحلقةٌ عند الاستيراد تُسقط التطبيقَ عند الإقلاع.
    from app.services import test_accounts, verification

    verification.require_usable_account(sender)
    verification.require_usable_account(recipient)
    # **ولا تحويلَ يمسّ حسابَ تجربةٍ من أيِّ طرف** (SPEC §٦٥-ج/٢): رصيدُه «تصحيحُ تجربة» — **وتحويلُه إلى راكبٍ حقيقيٍّ
    # يجعله مالاً حقيقيّاً بضغطة**، والتحويلُ إليه يُدخله مالاً حقيقيّاً لا يخرج. **والطرفان معاً** للعلّة فوقهما نفسِها
    test_accounts.require_real_money(sender, "حسابُ التجربة لا يحوّل رصيداً — رصيدُه «تصحيحُ تجربة» لا مالٌ حقيقيّ")
    test_accounts.require_real_money(recipient, "لا يُحوَّل رصيدٌ إلى حساب تجربة")

    amount = as_money(amount)
    if amount <= 0:
        raise InvalidInput("مبلغ التحويل يجب أن يكون أكبر من صفر")
    # **مبلغٌ يختاره المرسلُ: مضاعفٌ للوحدة وإلا رُدّ** (SPEC §٧٠-ج/٦) — بسوق المرسل، والطرفان من سوقٍ واحدٍ بشرطٍ تحته
    from app.services import rounding

    await rounding.require_multiple_in(session, sender.country_code, amount)
    if sender.id == recipient.id:
        raise InvalidInput("لا يمكن التحويل إلى نفسك")
    if not sender.has_role(UserRole.RIDER) or not recipient.has_role(UserRole.RIDER):
        raise PermissionDenied("التحويل متاح بين محافظ الركاب فقط")
    if sender.country_code != recipient.country_code:
        # عملة كل دولة مختلفة، ولا سعر صرف في النظام
        raise InvalidInput("لا يمكن التحويل بين حسابين في دولتين مختلفتين")

    await require_transfer_enabled(session, sender.country_code)
    # **والتحويلُ بين محفظتَي راكبين** (الشرطُ فوق): فالمجمَّدةُ المعنيّةُ
    # محفظةُ الراكب وحدَها — وكبتنٌ مجمَّدةٌ محفظتُه يحوّل من محفظة راكبه
    require_not_frozen(sender, WalletOwnerType.RIDER)
    if is_frozen(recipient, WalletOwnerType.RIDER):
        raise WalletFrozen("محفظة المستلم مجمّدة")
    if recipient.is_blocked:
        raise PermissionDenied("حساب المستلم محظور")

    # القفل قبل فحص التكرار: طلبان متزامنان بنفس المفتاح يتسلسلان هنا، فيجد
    # الثاني قيدَ الأول بدل أن يصطدم به عند القيد الفريد
    await _lock_wallets(session, sender.id, recipient.id)
    existing = await find_by_idempotency_key(session, sender.id, idempotency_key)
    if existing is not None:
        return existing

    await _check_transfer_limits(session, sender, amount)

    out_entry = await record(
        session,
        owner=sender,
        tx_type=WalletTransactionType.TRANSFER_OUT,
        amount=-amount,
        reference=recipient.phone,
        created_by=sender.id,
        idempotency_key=idempotency_key,
    )
    await record(
        session,
        owner=recipient,
        tx_type=WalletTransactionType.TRANSFER_IN,
        amount=amount,
        reference=sender.phone,
        created_by=sender.id,
    )
    return out_entry
