"""سحب من محفظة الكبتن (SPEC القسم 9).

`pending → approved → paid` مع `rejected` مخرجاً من الأوليين. المحاسب يحوّل
خارج النظام (كليك على `cliq_alias` أو حوالة بنكية) ثم يسجل المرجع، وعندها —
وعندها وحدها — يُكتب قيد `withdrawal`.

**الراكب لا يسحب أبداً** (SPEC القسم 7): لا مسار هنا يقبل غير كبتن.
"""

from __future__ import annotations

import re
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country
from app.core.exceptions import (
    InsufficientBalance,
    InvalidInput,
    InvalidStatusTransition,
    NotFound,
    WalletLimitExceeded,
)
from app.models.driver import Driver
from app.models.enums import (
    AuditAction,
    CountryCode,
    DriverStatus,
    WalletOwnerType,
    WalletTransactionType,
    WithdrawalMethod,
    WithdrawalStatus,
)
from app.models.user import User
from app.models.wallet import PENDING_WITHDRAWAL_STATUSES, WithdrawalRequest
from app.services import (
    admin_search,
    audit,
    cancellation,
    earnings_hold,
    money_guards,
    rounding,
    settings_service,
    test_accounts,
    wallet,
)
from app.services.payout import (
    PayoutError,
    PayoutRequest,
    PayoutState,
    get_payout_provider,
)
from app.services.pricing import as_money

# ما ليس هنا ممنوع — نفس نهج آلة حالات الرحلة
ALLOWED_TRANSITIONS: dict[WithdrawalStatus, frozenset[WithdrawalStatus]] = {
    WithdrawalStatus.PENDING: frozenset(
        {WithdrawalStatus.APPROVED, WithdrawalStatus.REJECTED}
    ),
    # الرفض بعد الموافقة وارد: قد يتعذّر التحويل فعلياً بعد اعتماده
    WithdrawalStatus.APPROVED: frozenset(
        {WithdrawalStatus.PAID, WithdrawalStatus.REJECTED}
    ),
    WithdrawalStatus.PAID: frozenset(),
    WithdrawalStatus.REJECTED: frozenset(),
}


def _now() -> datetime:
    return datetime.now(UTC)


def _require_transition(
    request: WithdrawalRequest, target: WithdrawalStatus
) -> None:
    if target not in ALLOWED_TRANSITIONS[request.status]:
        raise InvalidStatusTransition(
            f"لا يمكن الانتقال من «{request.status.value}» إلى «{target.value}»"
        )


async def get_request(
    session: AsyncSession, request_id: uuid.UUID, *, for_update: bool = False
) -> WithdrawalRequest:
    """`for_update` إلزامي لكل مسار يغيّر الحالة.

    بدونه يقرأ ضغطتان متزامنتان على «مدفوع» الحالةَ نفسها قبل أن يُثبّت
    أيّهما تغييره، فتمر كلتاهما من `_require_transition` — ولا يُنقذ المالَ
    وقتها إلا مفتاح عدم التكرار، والحارس لا يُترك حارساً وحيداً. نفس نهج
    `rides.cancel_ride` مع قفل صف الرحلة.
    """
    stmt = select(WithdrawalRequest).where(WithdrawalRequest.id == request_id)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)

    request = await session.scalar(stmt)
    if request is None:
        raise NotFound("طلب السحب غير موجود")
    return request


async def list_for_driver(
    session: AsyncSession, driver_id: uuid.UUID, *, limit: int, offset: int
) -> Sequence[WithdrawalRequest]:
    stmt = (
        select(WithdrawalRequest)
        .where(WithdrawalRequest.driver_id == driver_id)
        .order_by(WithdrawalRequest.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return (await session.scalars(stmt)).all()


async def list_all(
    session: AsyncSession,
    *,
    status: WithdrawalStatus | None,
    limit: int,
    offset: int,
    q: str | None = None,
) -> Sequence[WithdrawalRequest]:
    stmt = select(WithdrawalRequest).order_by(WithdrawalRequest.created_at.desc())
    if status is not None:
        stmt = stmt.where(WithdrawalRequest.status == status)
    # **مرشِّحٌ فقط** — انظر `services/admin_search.py`.
    #
    # **و`driver_clause` لا `user_clause`** (عطبٌ قِيس 2026-09-02):
    # `withdrawal_requests.driver_id` يشير إلى **`drivers.id` قصداً** كما ينصّ
    # القسم 4 و`ARCHITECTURE.md`، **فشرطُ `users.id = …` كان لا يطابق أبداً** —
    # فبحثُ صرفٍ باسم كبتنٍ يعيد فراغاً يُقرأ «لا نتائج» وهو «لا يبحث»
    stmt = stmt.where(test_accounts.real_driver(WithdrawalRequest.driver_id))
    term = admin_search.normalize(q)
    if term is not None:
        stmt = stmt.where(
            admin_search.driver_clause(term, WithdrawalRequest.driver_id)
        )
    return (await session.scalars(stmt.limit(limit).offset(offset))).all()


async def _reserved_amount(session: AsyncSession, driver_id: uuid.UUID) -> Decimal:
    """مجموع الطلبات القائمة التي لم تُخصم بعد.

    القيد لا يُكتب إلا عند `paid`، فرصيدٌ لم يُمس بعدُ ليس رصيداً متاحاً:
    بدون عدّ هذه الطلبات يطلب الكبتن نفس المبلغ مرتين ويُدفع له مرتين.
    """
    total = await session.scalar(
        select(func.coalesce(func.sum(WithdrawalRequest.amount), 0)).where(
            WithdrawalRequest.driver_id == driver_id,
            WithdrawalRequest.status.in_(PENDING_WITHDRAWAL_STATUSES),
        )
    )
    return as_money(Decimal(total))


async def available_balance(
    session: AsyncSession, driver: Driver, user: User
) -> Decimal:
    """الرصيد القابل للسحب = الرصيد − ما حجزته طلبات قائمة − **المحتجَز** − **«قيد التحويل»** (§٧٤-ي).

    **والمحتجَزُ شرطٌ لا قيد** (البند ١٣): لا تُكتب حركةٌ تحجزه، فقيدٌ يُكتب
    لحجزه يجعل الرصيدَ يكذب على صاحبه — يقرأ رقماً ناقصاً بلا أن يُدفع له.
    وهو نفسُ شكلِ `_reserved_amount` القائم منذ المرحلة 5.

    **ويسقط شرطُه لمن أُلغي تفعيلُ حسابه**: المحتجَزُ وُجد ليَخرج في تلك
    اللحظة بعينها، فبقاؤه بعدها احتجازٌ لمالٍ بلا سبب.
    """
    current = await wallet.balance(session, user.id, WalletOwnerType.DRIVER)
    held = await _reserved_amount(session, driver.id)
    # **وما قبضه بيده لكبتنٍ آخر ليس ماله** (`CANCELLATION-FEE.md` §6-أ): دخل
    # رصيدَه قيداً؟ لا — لم يدخله أصلاً، لكنه في جيبه نقداً وعليه تحويلُه.
    # فسحبُه كلَّ رصيده يجعل المنصّةَ تدفع له ما تعرف أنه عند غيره، ثم تطالبه
    # به بلا شيءٍ يُخصم منه. **شرطٌ على السحب لا قيدٌ في الدفتر**، كالمحتجَز
    carried = await cancellation.carrier_dues_of(session, driver.id)
    reserve = Decimal("0.000")
    if driver.status is not DriverStatus.DEACTIVATED:
        limits = await settings_service.get_or_create_wallet_settings(
            session, user.country_code
        )
        reserve = limits.withdrawal_reserve_amount
    # **ولا ينزل تحت الصفر** (قِيس على جهازٍ حقيقيّ 2026-08-20: رصيدٌ صفرٌ
    # واحتجازُ ٥٫٠٠٠ أعطى «الرصيد المتاح −5.000 د.أ»). **و«المتاح» لا يكون
    # سالباً بالتعريف**: أقلُّ ما يمكن سحبُه لا شيء. والسالبُ يُقرأ **ديناً**،
    # والمحتجَزُ ليس ديناً — فالرقمُ يقول ما ليس واقعاً.
    #
    # **وهذا لا يناقض `earnings.net` الذي يُترك سالباً عمداً**: هناك السالبُ
    # **صحيح** (عمولةُ رحلاتٍ نقديةٍ بلا أرباحَ تقابلها، ومحفظتُه تنقص فعلاً)،
    # وإخفاؤه يترك الكبتنَ يرى رصيدَه ينزل بلا سبب. هنا السالبُ **غيرُ صحيح**:
    # لا أحدَ يطالبه بخمسة. القاعدةُ واحدةٌ في الحالتين — **يُعرض ما يقع**.
    #
    # **وأكبرُ مضاعفٍ للوحدة لا يتجاوزه** (SPEC §٧٠-ج/٦، المثال ج): `37.842 ⇐ 37.500`، **والكسرُ `0.342` يبقى في محفظته
    # له** (اشتراكٌ أو دَينٌ لاحق، أو يكتمل بأرباحٍ قادمة) — **ولا فرقَ تقريبٍ ولا صفَّ في السجلّ**: المسحوبُ اختيارُه، وما لم
    # يُسحب لم يتحرّك. ومطفأً هو المتاحُ نفسُه حرفاً
    #
    # **و«قيد التحويل» لا يُسحب بعد** (SPEC §٧٤-ي): أجرةُ رحلةٍ دُفعت عبر المنصّة في سوقٍ مدّتُه «بعد مدّة» — في رصيده ويراها،
    # وتُسحب حين تكمل المدّة (`earnings_hold`). **وفوريّاً هو صفرٌ** فالمتاحُ ما كان حرفاً
    transit = await earnings_hold.in_transit(session, user_id=user.id, country=user.country_code, balance=current)
    available = max(Decimal("0.000"), current - held - reserve - carried - transit.total)
    return rounding.floor_to_unit(available, await rounding.policy_for(session, user.country_code))


def blocked_because(*, balance: Decimal, available: Decimal, minimum: Decimal, frozen: bool) -> tuple[str | None, Decimal | None]:
    """**لمَ لا يُسحب الآن، وكم ينقص** — بالترتيب الذي يردّ به `create_request` نفسُه، فلا تقول الشاشةُ «اسحب» ويرتدّ."""
    if frozen:
        return "frozen", None
    if balance < minimum:
        return "below_minimum", as_money(minimum - balance)
    return ("nothing_available", None) if available <= 0 else (None, None)


async def minimum_withdrawal(session: AsyncSession, country: CountryCode, setting: Decimal) -> Decimal:
    """**الحدُّ الأدنى للسحب كما يُفرض ويُنشر** (مراجعةُ المال البند ١٢) — إعدادُ اللوحة **مقرَّباً للأعلى إلى الوحدة** حين يشتعل
    التقريب: السحبُ مضاعفٌ للوحدة (§٧٠-ج/٦)، **فأصغرُ ما يُسحب فعلاً أصغرُ مضاعفٍ لا ينقص عن الإعداد** — وهو ما يقرؤه الكبتنُ في
    بلاطة «الحد الأدنى» فيكتبه ولا يُردّ. **وإعدادُ اللوحة لا يُمسّ** (المشرفُ يرى ما ضبطه بدقّته)، ومطفأً هو الإعدادُ حرفاً."""
    return rounding.ceil_to_unit(setting, await rounding.policy_for(session, country))


#: **قنواتُ الصرف لكلِّ سوق** (SPEC §٧٣-هـ المرحلة ٤) — **الأردنُ وليبيا بما كانا يقبلانه حرفاً** (كليك والبنك)، **والجزائرُ
#: بقنواتها الأربع** ولا كليكَ فيها. والترتيبُ ترتيبُ عرضها في التطبيق.
METHODS_BY_COUNTRY: dict[CountryCode, tuple[WithdrawalMethod, ...]] = {
    CountryCode.JO: (WithdrawalMethod.CLIQ, WithdrawalMethod.BANK),
    # **ليبيا: التحويلُ البنكيُّ وحدَه** (قرارُ المالك ٢٠٢٦-١١-١١، البند ٤) — كليك أردنيّةٌ لا تعمل هناك، وكانت تُعرض للكبتن الليبيّ
    CountryCode.LY: (WithdrawalMethod.BANK,),
    CountryCode.DZ: (
        WithdrawalMethod.BARIDIMOB,
        WithdrawalMethod.CCP,
        WithdrawalMethod.BANK,
        WithdrawalMethod.CASH_OFFICE,
    ),
}


def methods_for(country: CountryCode) -> tuple[WithdrawalMethod, ...]:
    return METHODS_BY_COUNTRY.get(country, (WithdrawalMethod.CLIQ, WithdrawalMethod.BANK))


def _digits(raw: str | None) -> str:
    """**الرقمُ كما يُكتب على الورق** — بمسافاتٍ وشرَطٍ ونقاطٍ وكلمة «clé» — خاناتٍ وحدَها."""
    text = (raw or "").lower().replace("clé", "").replace("cle", "")
    if re.search(r"[^0-9\s.\-/]", text):
        return ""
    return re.sub(r"\D", "", text)


def _holder_name(holder: str | None) -> str:
    """اسمُ صاحب الحساب كما في دفتره — مسافاتُه مطبَّعة."""
    name = " ".join((holder or "").split())
    if len(name) < 3:
        raise InvalidInput("اكتب اسمَ صاحب الحساب كما في دفتره", field="payout_holder")
    if len(name) > 120:
        raise InvalidInput("اسمُ صاحب الحساب أطولُ من المسموح", field="payout_holder")
    return name


# **رقمُ الحساب الليبيّ أو IBAN** (يبدأ بـLY): حروفٌ لاتينيّةٌ وأرقامٌ، من ٦ إلى ٣٤ — **٣٤ أطولُ IBAN في المعيار**. ولا طولَ أدقّ:
# **لم يُقرأ مصدرٌ رسميٌّ لأطوال الحسابات الليبيّة**، ورفضُ حسابٍ صحيحٍ بطولٍ مخمَّنٍ يحبس مالَ كابتن — والموظّفُ يرى الرقمَ قبل أن يحوّل
_LY_ACCOUNT = re.compile(r"[A-Z0-9]{6,34}")
_ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def _libyan_bank_account(raw: str | None) -> str:
    text = re.sub(r"[\s.\-/]", "", (raw or "").translate(_ARABIC_DIGITS)).upper()
    if not _LY_ACCOUNT.fullmatch(text):
        raise InvalidInput(
            "رقمُ الحساب أو IBAN: أرقامٌ وحروفٌ لاتينيّةٌ كما في كشف حسابك", field="payout_account"
        )
    return text


def payout_destination(
    country: CountryCode, method: WithdrawalMethod, account: str | None, holder: str | None
) -> tuple[str | None, str | None]:
    """**وجهةُ الصرف الجزائريّة مطبَّعةً ومفحوصةَ الشكل** (SPEC §٧٣-هـ المرحلة ٤) — أو `(None, None)` لما لا وجهةَ له.

    **الشكلُ وحدَه يُفحص لا مفتاحُ التحقّق**: RIP وRIB عشرون خانة، وCCP رقمٌ حتى عشر خاناتٍ ومفتاحُه خانتان. **وخوارزميّةُ المفتاح
    لم تُبنَ** — لا مصدرَ رسميٌّ قُرئ لها، **ورفضُ حسابٍ صحيحٍ بخوارزميّةٍ مخمَّنةٍ يحبس مالَ كابتن**؛ فالموظّفُ الماليُّ يرى
    الرقمَ قبل أن يحوّل. **والأردنُ لا وجهةَ له هنا** — كما كان. **وليبيا**: البنكُ برقم حسابٍ أو IBAN واسمِ صاحبه
    (قرارُ المالك ٢٠٢٦-١١-١١) — **الشكلُ وحدَه** للعلّة نفسِها.
    """
    if country is CountryCode.LY and method is WithdrawalMethod.BANK:
        return _libyan_bank_account(account), _holder_name(holder)
    if country is not CountryCode.DZ or method is WithdrawalMethod.CASH_OFFICE:
        return None, None
    name = _holder_name(holder)
    digits = _digits(account)
    if method is WithdrawalMethod.CCP:
        if not 3 <= len(digits) <= 12:
            raise InvalidInput("رقمُ CCP: رقمُ الحساب ثمّ مفتاحُه (خانتان)", field="payout_account")
        return f"{digits[:-2]} {digits[-2:]}", name
    if len(digits) != 20:
        what = "RIP" if method is WithdrawalMethod.BARIDIMOB else "RIB"
        raise InvalidInput(f"رقمُ {what} عشرون خانة", field="payout_account")
    return digits, name


async def create_request(
    session: AsyncSession,
    *,
    driver: Driver,
    user: User,
    amount: Decimal,
    method: WithdrawalMethod,
    payout_account: str | None = None,
    payout_holder: str | None = None,
) -> WithdrawalRequest:
    """طلب سحب جديد — يُرفض إن جاوز المتاح أو نزل عن الحد الأدنى."""
    # **وكبتنُ التجربة لا يسحب** (SPEC §٦٥-ج/٢): رصيدُه تصحيحُ تجربةٍ لا مالٌ دخل — **وسحبُه يُخرج من TAXO مالاً حقيقيّاً
    # إلى حسابٍ بنكيٍّ مقابلَ رقمٍ لم يكن**. وأوّلَ الباب: لا طلبَ يُكتب فينتظر محاسباً
    test_accounts.require_real_money(
        user, "حسابُ التجربة لا يسحب — رصيدُه «تصحيحُ تجربة» لا مالٌ حقيقيّ"
    )
    amount = as_money(amount)
    if amount <= 0:
        raise InvalidInput("مبلغ السحب يجب أن يكون أكبر من صفر")
    # **مضاعفٌ للوحدة وإلا رُدّ** (SPEC §٧٠-ج/٦، المثال ج) — والمتاحُ يُعرض مضاعفاً (`available_balance`)، والكسرُ يبقى له
    await rounding.require_multiple_in(session, user.country_code, amount)

    # **محفظةُ الكبتن وحدَها**: لا سحبَ من محفظة راكب أصلاً (SPEC §7)
    wallet.require_not_frozen(user, WalletOwnerType.DRIVER)

    if method not in methods_for(user.country_code):
        raise InvalidInput("طريقةُ السحب هذه لا تُتاح في بلدك", field="method")
    account, holder = payout_destination(user.country_code, method, payout_account, payout_holder)

    if method == WithdrawalMethod.CLIQ and not (driver.cliq_alias or "").strip():
        raise InvalidInput("أضف alias كليك في ملفك قبل طلب السحب عبره")

    limits = await settings_service.get_or_create_wallet_settings(
        session, user.country_code
    )
    # القفل قبل الفحص: طلبان متزامنان لا يعبران معاً على نفس الرصيد
    await wallet.lock_wallet(session, user.id)
    # **«لا سحبَ ورصيدُه تحت الحدّ»** (أمرُ المالك ٢٢–٢٣/١٢): الحدُّ على **رصيد المحفظة** لا على المبلغ المطلوب — فمن بلغه يسحب ما شاء من
    # المتاح. وكان على المبلغ، فلا يسحب من رصيدُه ١٢ والمحجوزُ ٥ شيئاً
    minimum = await minimum_withdrawal(session, user.country_code, limits.min_withdrawal_amount)
    if await wallet.balance(session, user.id, WalletOwnerType.DRIVER) < minimum:
        raise WalletLimitExceeded(f"السحب يبدأ من رصيد {minimum}")
    if amount > await available_balance(session, driver, user):
        raise InsufficientBalance("الرصيد المتاح لا يكفي هذا الطلب")

    request = WithdrawalRequest(
        driver_id=driver.id,
        amount=amount,
        method=method,
        status=WithdrawalStatus.PENDING,
        payout_account=account,
        payout_holder=holder,
    )
    session.add(request)
    await session.flush()
    return request


async def _transition(
    session: AsyncSession,
    *,
    request: WithdrawalRequest,
    target: WithdrawalStatus,
    actor: User,
    note: str | None = None,
    reference: str | None = None,
) -> WithdrawalRequest:
    _require_transition(request, target)
    request.status = target
    request.processed_by = actor.id
    request.processed_at = _now()
    if note is not None:
        request.note = note
    if reference is not None:
        request.reference = reference

    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="withdrawal_request",
        entity_id=request.id,
        details={"status": target.value},
    )
    return request


async def approve(
    session: AsyncSession, *, request: WithdrawalRequest, actor: User
) -> WithdrawalRequest:
    """اعتماد الطلب — لا يخصم شيئاً، المال لم يخرج بعد."""
    return await _transition(
        session, request=request, target=WithdrawalStatus.APPROVED, actor=actor
    )


async def reject(
    session: AsyncSession,
    *,
    request: WithdrawalRequest,
    actor: User,
    note: str | None,
) -> WithdrawalRequest:
    return await _transition(
        session,
        request=request,
        target=WithdrawalStatus.REJECTED,
        actor=actor,
        note=note,
    )


async def pay_via_provider(
    session: AsyncSession,
    *,
    request: WithdrawalRequest,
    driver: Driver,
    owner: User,
    actor: User,
) -> tuple[WithdrawalRequest, PayoutState]:
    """تحويلٌ آلي عبر مزود payout ثم `paid` إن قال المزود «حوّلت».

    يحل محل يد المحاسب لا حكمه: الطلب يظل يمر بـ `approved` قبل هذا المسار.

    **النداء يقع تحت قفل صف الطلب، وهذا مقصود.** القاعدة العامة تمنع حجز صفٍّ
    طوال نداءٍ شبكي *حين يمكن أن يسبق النداءُ القفل* — وهنا لا يمكن: النداء
    نفسه يخرج المال، فتركُه خارج القفل يعني حوالتين لضغطتين متزامنتين. ونطاق
    القفل صفٌّ واحد، والمهلة مسقوفة في `payout/base.py`.

    `paid` لا تعني «طلبنا التحويل» بل «قال المزود إنه تم»: ما لم يُحسم يبقى
    `approved` بلا قيدٍ في الدفتر — ورصيدُ الكبتن ما زال محجوزاً بطلبه، فلا
    يُصرف مرتين ولا يضيع.
    """
    # **ولا حوالةَ لحساب تجربة** (SPEC §٦٥-ج/٢) — قبل نداء المزوّد: النداءُ نفسُه يُخرج المال. **وحارسٌ ثانٍ خلف
    # `create_request`**: طلبٌ كُتب قبل الوسم (أو بيد مشرفٍ في القاعدة) لا يُصرف لأن بابَ إنشائه أُغلق بعده
    test_accounts.require_real_money(
        owner, "لا تُصرف حوالةٌ لحساب تجربة — رصيدُه «تصحيحُ تجربة» لا مالٌ حقيقيّ"
    )
    # **الحارسُ عند الباب لا في الوسط**: يُقرأ قبل القفل وقبل نداء المزوّد،
    # فنداءٌ غادر يُكمَل ولا يُقطع (`money_guards`).
    await money_guards.require_withdrawal_payout(
        session,
        actor=actor,
        country_code=owner.country_code,
        withdrawal_id=request.id,
    )
    _require_transition(request, WithdrawalStatus.PAID)

    if request.method is not WithdrawalMethod.CLIQ:
        # لا عمود لحساب بنكي في `drivers` (SPEC القسم 4)، ووجهةٌ نخترعها
        # حوالةٌ تذهب إلى لا مكان. الحوالة البنكية تبقى يدوية
        raise InvalidInput("التحويل الآلي متاح لكليك وحدها — الحوالة البنكية يدوية")

    destination = (driver.cliq_alias or "").strip()
    if not destination:
        raise InvalidInput("لا يوجد alias كليك لهذا الكابتن")

    provider = await get_payout_provider(session, owner.country_code)
    state = await provider.send_payout(
        PayoutRequest(
            # مرجعُنا يذهب مع الحوالة: به يميّز المزود إعادةَ الطلب من طلبٍ ثانٍ
            reference=f"withdrawal:{request.id}",
            amount=request.amount,
            currency=currency_for_country(owner.country_code),
            method=request.method,
            beneficiary_name=owner.name,
            destination=destination,
        )
    )

    if state.settled and not state.paid:
        raise PayoutError(f"رفض المزود الحوالة: {state.status_text}")
    if not state.paid:
        # قيد التنفيذ: لا قيد ولا تعليم. يُعاد الاستعلام لاحقاً أو يُحوَّل يدوياً
        return request, state

    return (
        await mark_paid(
            session,
            request=request,
            owner=owner,
            actor=actor,
            reference=state.provider_ref,
        ),
        state,
    )


async def mark_paid(
    session: AsyncSession,
    *,
    request: WithdrawalRequest,
    owner: User,
    actor: User,
    reference: str,
) -> WithdrawalRequest:
    """المحاسب حوّل وسجّل المرجع → قيد `withdrawal` (SPEC القسم 9)."""
    # **ولا قيدَ سحبٍ لحساب تجربة** (SPEC §٦٥-ج/٢) — حارسُ `pay_via_provider` نفسُه للمسار اليدويّ
    test_accounts.require_real_money(
        owner, "لا يُعلَّم سحبٌ مدفوعاً لحساب تجربة — رصيدُه «تصحيحُ تجربة» لا مالٌ حقيقيّ"
    )
    await money_guards.require_withdrawal_payout(
        session,
        actor=actor,
        country_code=owner.country_code,
        withdrawal_id=request.id,
    )
    _require_transition(request, WithdrawalStatus.PAID)
    if not reference.strip():
        raise InvalidInput("مرجع التحويل مطلوب لتعليم الطلب مدفوعاً")

    entry = await wallet.record(
        session,
        owner=owner,
        # **السحبُ من محفظة الكبتن** — والراكبُ لا يسحب أصلاً (SPEC §7)
        owner_type=WalletOwnerType.DRIVER,
        tx_type=WalletTransactionType.WITHDRAWAL,
        amount=-request.amount,
        reference=reference.strip(),
        created_by=actor.id,
        # الطلب نفسه مفتاح عدم التكرار — ضغطتان لا تخصمان مرتين
        idempotency_key=f"withdrawal:{request.id}",
    )
    request.transaction_id = entry.id
    return await _transition(
        session,
        request=request,
        target=WithdrawalStatus.PAID,
        actor=actor,
        reference=reference.strip(),
    )
