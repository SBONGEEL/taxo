from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import (
    CountryCode,
    Currency,
    ProviderOrderPurpose,
    ProviderOrderSource,
    ProviderOrderStatus,
    TopupMethod,
    TopupRequestStatus,
    WalletOwnerType,
    WalletTransactionType,
    WithdrawalMethod,
    WithdrawalStatus,
)

# نفس قيد الأعمدة المالية معبَّراً عنه في طبقة الإدخال
Money = Field(gt=0, max_digits=12, decimal_places=3)
OptionalLimitMoney = Field(default=None, ge=0, max_digits=12, decimal_places=3)

# مفتاح يولّده العميل ويعيده مع كل محاولة لنفس العملية (SPEC القسم 14)
IdempotencyKey = Field(min_length=8, max_length=64)


# ------------------------------------------------------------------ المحفظة


class WalletOut(BaseModel):
    """رصيد لحظي محسوب من الدفتر — لا عمود يقابله في القاعدة."""

    owner_id: uuid.UUID
    owner_type: WalletOwnerType
    balance: Decimal
    currency: Currency
    frozen: bool
    # **رسومُ إلغاءٍ عليه لم تُحصَّل** (`design/CANCELLATION-FEE.md` §4) — دَينٌ
    # يُسدَّد من أوّل رصيدٍ يدخل، ويُعرض **بجانب** الرصيد لا مطروحاً منه: رقمٌ
    # واحدٌ يجمع مالاً موجوداً وديناً قائماً لا يُقرأ أيّاً منهما
    cancellation_debt: Decimal = Decimal("0.000")
    # **ومستحقاتٌ معلّقةٌ للكبتن** (§8): تُعرض ولا تدخل الرصيدَ المتاح —
    # رصيدٌ يشمل مالاً لم يصل يكذب على صاحبه، وهي قاعدةُ المحتجَز في البند ١٣
    pending_compensation: Decimal = Decimal("0.000")


class WalletTransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    type: WalletTransactionType
    amount: Decimal
    balance_after: Decimal
    ride_id: uuid.UUID | None
    reference: str | None
    created_at: datetime
    # **النسبةُ المجمَّدة لقيد العمولة وحدَه** (§25.11): الكبتنُ يرى «عمولة TAXO
    # ١٠٪» لا مبلغاً بلا سبب. و`None` لكلِّ ما ليس عمولة — **وليست صفراً**:
    # الصفرُ يعني «حوسب بصفر» والغيابُ يعني «لا نسبةَ لهذا القيد أصلاً»، ورقمٌ
    # واحدٌ لا يحملهما (درسُ `NULL` في `commission_percent_from_subscription`)
    commission_percent: Decimal | None = None
    # **عملةُ القيد** (§٧٦-ع/٢) — كان الكشفُ بلا عملة، **فلم تجد صياغةُ السلك ما تصوغ به** وخرج قيدُ الجزائريّ «20000.000»؛
    # والتطبيقان يقرآنها منذ البداية (`WalletTransaction.currency`) ولم تكن تصل
    currency: Currency | None = None


# ------------------------------------------------------------------ التحويل


class TransferRecipientOut(BaseModel):
    """اسم المستلم للتأكيد قبل التنفيذ (SPEC القسم 7) — بلا مُعرّفه.

    **ولمستلمٍ في دولةٍ أخرى** (أمرُ المالك ٢٠٢٦-١١-٢٢): `cross` صادقة، ودولتُه، **والاسمُ مخفيٌّ جزئيّاً** («محمد ع.») — والمستلمُ في
    دولتك كما كان: اسمُه كاملاً و`cross` كاذبة."""

    phone: str
    name: str
    country_code: CountryCode | None = None
    cross: bool = False


class TransferRequest(BaseModel):
    recipient_phone: str = Field(min_length=6, max_length=20)
    amount: Decimal = Money
    idempotency_key: str = IdempotencyKey
    #: **ما عرضته ورقةُ التأكيد للتحويل بين الدول** — إن تغيّر السعرُ قبل الضغط يُردّ ٤٠٩. ويُهمل في التحويل داخل الدولة
    expected_received: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)


# -------------------------------------------------------------------- الشحن


class TopupRequestCreate(BaseModel):
    # كليك وحدها تُطلب من التطبيق؛ الكاش من اللوحة والبطاقة فورية (المرحلة 6)
    method: TopupMethod = TopupMethod.CLIQ
    amount: Decimal = Money
    reference: str = Field(min_length=3, max_length=120)


class AdminTopupCreate(BaseModel):
    """شحن يُنشئه الموظف مؤكداً — نقطة الكاش المعتمدة.

    **والمرجعُ إلزاميّ** (قرارُ المالك 2026-08-19): هذا الشحنُ مالٌ يدخل رصيدَ
    إنسانٍ بقرارِ موظفٍ لا بحوالةٍ يشهد عليها مزوّد، فما يُطابَق به الإيصالُ
    الورقيُّ بعد شهرٍ هو هذا الحقل وحدَه. وحرسُه في المخطط لا في الشاشة، وإلا
    كان قاعدةً يلتفّ عليها أيُّ نداءٍ آخر.
    """

    method: TopupMethod = TopupMethod.CASH
    amount: Decimal = Money
    reference: str = Field(min_length=3, max_length=120)


class TopupRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    owner_id: uuid.UUID
    method: TopupMethod
    amount: Decimal
    status: TopupRequestStatus
    reference: str | None
    note: str | None
    transaction_id: uuid.UUID | None
    processed_at: datetime | None
    created_at: datetime


# -------------------------------------------------------------------- السحب


class WithdrawalCreate(BaseModel):
    amount: Decimal = Money
    method: WithdrawalMethod
    # **وجهةُ الصرف الجزائريّة** (SPEC §٧٣-هـ المرحلة ٤) — رقمُ CCP أو RIP أو RIB وصاحبُه؛ ويُتجاهلان للأردن وليبيا
    payout_account: str | None = Field(default=None, max_length=48)
    payout_holder: str | None = Field(default=None, max_length=160)


class WithdrawalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    driver_id: uuid.UUID
    amount: Decimal
    method: WithdrawalMethod
    status: WithdrawalStatus
    reference: str | None
    note: str | None
    payout_account: str | None = None
    payout_holder: str | None = None
    transaction_id: uuid.UUID | None
    processed_at: datetime | None
    created_at: datetime


class InTransitReleaseOut(BaseModel):
    """**مبلغٌ «قيد التحويل» وساعةُ إتاحته** — والساعةُ مقرَّبةٌ للأعلى (§٧٤-ي)."""

    available_at: datetime
    amount: Decimal


class DriverWalletOut(WalletOut):
    """محفظة الكبتن + المتاح للسحب بعد حجز الطلبات القائمة."""

    available_for_withdrawal: Decimal
    # **مبلغٌ مستوفى لكبتنٍ آخر في يده** (`CANCELLATION-FEE.md` §6-أ) — قبضه
    # نقداً مع أجرةِ رحلةٍ وعليه تحويله. **لا أجرةٌ ولا خصمٌ عليه**، فسطرُه
    # مستقلٌّ كسطر البقشيش وسطرِ سداد السلفة؛ وهو **مطروحٌ من المتاح للسحب**
    # لأنه ليس ماله — والرقمُ يُقال باسمه، فمن يرى متاحاً أقلَّ من رصيده
    # يستحق أن يعرف لماذا (قاعدةُ الرصيد المحتجَز في البند ١٣)
    carrier_dues: Decimal = Decimal("0.000")
    min_withdrawal_amount: Decimal
    # **يُقال برقمه** (البند ١٣): من يرى رصيداً لا يستطيع سحبَه كلَّه يستحق أن
    # يعرف كم منه محتجَزٌ ولماذا — لا جملةً عامة عن «رصيدٍ غير متاح»
    withdrawal_reserve_amount: Decimal
    # **لمَ لا يُسحب الآن — من الخلفية لا من الشاشة** (أمرُ المالك ٢٣/١٢): `below_minimum` الرصيدُ تحت حدِّ السحب (وما ينقصه معه) ·
    # `nothing_available` بلغ الحدَّ وكلُّه محجوز · `frozen` · و`null` يُسحب
    withdrawal_block: Literal["below_minimum", "nothing_available", "frozen"] | None = None
    withdrawal_missing_amount: Decimal | None = None
    # ما هو محجوزٌ من رصيده فعلاً — لا يزيد على الرصيد نفسِه
    reserved_amount: Decimal = Decimal("0.000")
    # حصّتا المتاح والمحجوز من الرصيد (٠…١) — يُرسم بهما شريطُ البطاقة كما تصلان، وما بينهما محجوزٌ لغير ذلك (طلبُ سحبٍ قائم)
    available_share: float = 0.0
    reserved_share: float = 0.0
    # **مجموعُ عمولة الشهر الجاري** — تقويميّاً بمِنطقة الدولة، لا ثلاثين يوماً
    # متدحرجة: من يقرأ «هذا الشهر» يعدّ من أوّله (`commission_view._month_start`)
    commission_this_month: Decimal = Decimal("0.000")
    # **قنواتُ الصرف في سوقه بترتيب عرضها** (SPEC §٧٣-هـ المرحلة ٤) — كليكُ وحدَها تُعرض في الأردن وليبيا كما كانت
    withdrawal_methods: list[WithdrawalMethod] = Field(default_factory=list)
    # **«قيد التحويل»** (SPEC §٧٤-ي): أجرةُ رحلاتٍ دُفعت عبر المنصّة لم تكمل مدّةَ سوقه — في رصيده **ولا تُسحب بعد**،
    # ومتى يصير كلُّ مبلغٍ متاحاً. **وصفرُ الأيّام «فوري»** فلا شيءَ هنا
    earnings_hold_days: int = 0
    in_transit: Decimal = Decimal("0.000")
    in_transit_releases: list[InTransitReleaseOut] = Field(default_factory=list)


class LedgerDayOut(BaseModel):
    """**صافي يومٍ من دفتر محفظته بيوم الدولة** — ما دخل ناقصاً ما خرج، مجموعاً هنا لا في الشاشة (§١٤)."""

    day: date
    net_amount: Decimal


class EarningsDayOut(BaseModel):
    """يومٌ من نافذة الأرباح بيوم الدولة (§٦٢-ج/٣٨) — **وأيّامُها تُجمع إلى `net`**."""

    day: date
    net: Decimal
    # حصّتُه من أكبر أيّام النافذة بإشارته (−١…١) — يُرسم بها العمودُ كما تصل
    peak_share: float


class EarningsOut(BaseModel):
    """ملخّصُ أرباح الكبتن على نافذة (SPEC القسم 9 و12/7).

    **ثلاثةُ أرقامٍ لا رقم**: ما دخل المحفظة، وما اقتُطع عمولةً، وما قبضه
    بيده كاشاً أو كليكاً — والأخيرُ **لا يزيد رصيده** ويُعرض موسوماً، لأن
    كشفاً يخفي نصف دخله كشفٌ لا يُصدَّق (القسم 9).

    **ورابعٌ منذ المرحلة 12-و**: البقشيش. دخلَ المحفظةَ **بلا عمولةٍ عليه**،
    وهو الوحيد كذلك — فسطرٌ مستقلٌّ هو ما يجعل «ما دخل» و«ما خرج عمولةً»
    يتّسقان لمن يجمعهما بيده. وهو داخلٌ في `net` لأنه مالٌ وصل فعلاً.
    """

    period: str
    from_at: datetime
    to_at: datetime
    currency: str

    wallet_earnings: Decimal
    commission: Decimal
    tips: Decimal
    # **وخامسٌ منذ البند ١٥**: ما اقتُطع سداداً لسلفة — ورقمٌ ينقص بلا سببٍ
    # مكتوبٍ في الكشف يُقرأ عطباً. **وصرفُ السلفة نفسُه ليس هنا**: قرضٌ يُعرض
    # في كشف الأرباح يُقرأ ربحاً
    advance_repaid: Decimal
    # **قد يكون سالباً**: عمولةُ رحلةٍ نقدية تُخصم بلا أرباحَ تقابلها
    net: Decimal
    directly_collected: Decimal
    # **«صافي اليوم» = ما كسبه فعلاً** (أمرُ المالك ٢٠٢٦-١١-٠٦): المحصَّلُ كلُّه ناقصاً العمولةَ التي نشأت في النافذة (ومنها دَينُ الكاش) والاقتطاع
    earned: Decimal
    completed_rides: int
    # **منذ §٦٢-ج/٣٨** (رسمُ C09): صافي كلِّ يومٍ في النافذة، والتغيّرُ بالمئة عن
    # النافذة السابقة المساوية لها حتى الساعة نفسِها — `null` حيث لا أساسَ له
    days: list[EarningsDayOut]
    # **دقائقُ اتصاله في النافذة** (§٦٢-ج/٣٧) — `null` حيث المفتاحُ مطفأ: «لم يُقَس» لا «صفر»
    online_minutes: int | None = None
    change_percent: int | None


# ------------------------------------------------------- إجراءات الإدارة


class CliqTopupCreate(BaseModel):
    """شحن المحفظة بكليك الآلي (المرحلة 8) — المبلغ وحده."""

    amount: Decimal = Field(gt=0)


class CliqTopupOut(BaseModel):
    """ما يُعرض للدافع: رمز الاستجابة السريعة ورابط تطبيق البنك.

    الرمز يحمل alias الشركة والمبلغ ومرجعنا؛ والحسم يأتي من حساب التاجر لا
    من العميل — ولذلك `cart_id` هو ما يُستعلم به لا حالةٌ يرسلها المتصفح.
    """

    cart_id: str
    amount: Decimal
    currency: Currency
    status: ProviderOrderStatus
    qr_payload: str | None
    deep_link: str | None
    transaction_id: uuid.UUID | None


class WithdrawalPayoutOut(BaseModel):
    """نتيجة التحويل الآلي.

    `paid=false` مع طلبٍ ما زال `approved` تعني «قيد التنفيذ عند المزود» —
    لا قيد في الدفتر، والمال ما زال محجوزاً بطلبه.
    """

    request: WithdrawalOut
    paid: bool
    provider_status: str


class ConfirmTopup(BaseModel):
    """**مبلغُ المشرف — ما وصل الحسابَ فعلاً** (قرارُ المالك 2026-08-29).

    **ودعوى المستخدم ليست هنا**: هي في الطلب، تُقرأ ولا تُصرف. و`None` تعني
    «بمبلغه كما ادّعى» — لمن طابق ما وصل.
    """

    amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)


class RejectRequest(BaseModel):
    note: str | None = Field(default=None, max_length=255)


class MarkPaidRequest(BaseModel):
    reference: str = Field(min_length=3, max_length=120)


class AdjustmentCreate(BaseModel):
    """تصحيح إداري — الاتجاهان مسموحان، والسبب إلزامي.

    القيد لا يُعدَّل ولا يُحذف، فتصحيحُ خطأٍ سابقٍ قيدٌ مضاد لا محوٌ للتاريخ.
    """

    amount: Decimal = Field(max_digits=12, decimal_places=3)
    reason: str = Field(min_length=3, max_length=120)
    #: **أيَّ محفظةٍ يصحّح** — قرارٌ يكتبه المشرفُ بيده لا يُخمَّن.
    #:
    #: حسابٌ بدورين له محفظتان: محفظةُ الكبتن تحمل الأرباحَ وتخضع للسلَف
    #: والعمولة، ومحفظةُ الراكب تحمل ما شحنه لرحلاته. **وتصحيحٌ في الخاطئة
    #: يحرّك مالاً في غير موضعه** ولا يُمحى (الدفترُ لا يُعدَّل).
    #:
    #: **و`None` مقبولةٌ بقصد**: صاحبُ دورٍ واحدٍ لا محفظةَ ثانيةَ له، فالسؤالُ
    #: لا معنى له — والخلفيةُ تشتقّها. وحاملُ الدورين بلا إعلانٍ يرتدّ بالخطأ
    #: المسمّى، وهو الصواب: **لا تُخمَّن محفظةٌ في قيدٍ لا يُمحى.**
    wallet: WalletOwnerType | None = None


class WalletFreezeRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=255)


# ------------------------------------------------------------ حدود المحفظة


class WalletSettingUpdate(BaseModel):
    transfer_daily_limit: Decimal | None = OptionalLimitMoney
    transfer_monthly_limit: Decimal | None = OptionalLimitMoney
    min_withdrawal_amount: Decimal | None = OptionalLimitMoney
    # الرصيدُ المحتجَز (البند ١٣) — صفرٌ يعني «لا احتجاز»
    withdrawal_reserve_amount: Decimal | None = OptionalLimitMoney
    # **متى تُسحب أجرةُ رحلاتٍ دُفعت عبر المنصّة** (§٧٤-ي): صفرٌ «فوري»، ومن ١ إلى ٣٠ «بعد مدّة» بعدد أيّامها
    earnings_hold_days: int | None = Field(default=None, ge=0, le=30)
    # **خياراتُ الشحن عند الوسيط** (§٧٤-ط/٥) — حتى ثمانية، وكلٌّ مضاعفٌ لوحدة التقريب (يُفحص في الباب)؛ وفارغةٌ «لا خيارات»
    topup_choices: list[Decimal] | None = Field(default=None, max_length=8)


class WalletSettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    country_code: CountryCode
    transfer_daily_limit: Decimal
    transfer_monthly_limit: Decimal
    min_withdrawal_amount: Decimal
    withdrawal_reserve_amount: Decimal
    earnings_hold_days: int = 0
    topup_choices: list[Decimal] = Field(default_factory=list)
    updated_at: datetime


class CliqClaimOut(BaseModel):
    """مطالبةٌ يدويةٌ كما تراها اللوحة — **ومصدرُها معها** فلا يُخمَّن."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cart_id: str
    user_id: uuid.UUID
    amount: Decimal
    currency: Currency
    status: ProviderOrderStatus
    source: ProviderOrderSource
    purpose: ProviderOrderPurpose
    failure_reason: str | None
    created_at: datetime
    # **من دفع — بالاسم والرقم** (قرارُ المالك 2026-09-01).
    #
    # **وكانت القائمةُ تعرض مبلغاً ومرجعاً ووقتاً ولا شيءَ يقول من**: الحمولةُ
    # تحمل `user_id` (UUID) **والجدولُ لا يعرضه أصلاً**. فالمشرفُ يرى حوالةً
    # ولا يعرف صاحبَها إلا بأن يبحث عن المرجع في مكانٍ آخر.
    #
    # **والرقمُ معه لا الاسمُ وحدَه**: أسماءٌ تتشابه، **والرقمُ هو المُعرِّف**
    # — وهو ما يطابق به المشرفُ الحوالةَ في كشف حسابه.
    payer_name: str | None = None
    payer_phone: str | None = None
    #: **لحظةُ قوله «حوّلتُ»** — و`null` تعني «فتح الشاشةَ ولم يقل شيئاً بعد»
    declared_paid_at: datetime | None = None


class RejectClaimIn(BaseModel):
    """رفضُ مطالبةٍ يدويّة — **بسببٍ مكتوبٍ يقرؤه صاحبُها**."""

    model_config = ConfigDict(extra="forbid")

    #: **ثمانيةُ أحرفٍ حدّاً أدنى** — كسبب إطفاء الحارس: «لا» و«خطأ» ليستا سبباً
    reason: str = Field(min_length=8, max_length=255)
