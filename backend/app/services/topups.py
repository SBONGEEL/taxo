"""شحن محفظة الراكب (SPEC القسم 7).

قنوات الشحن ثلاث: Telr فوري آلي (المرحلة 6)، وكليك تحويلاً على alias الشركة
يُدخل الراكب مرجعه ثم تؤكده الإدارة، وكاش يشحنه موظف من اللوحة. القناتان
الأخيرتان تمران من هنا لأن لا API يؤكدهما — يؤكدهما إنسان.

**لا رصيد يتغيّر إلا عند التأكيد.** الطلب المعلّق أثرٌ نصّي لا مالي، فالقيد
يُكتب لحظة `confirmed` وحدها.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    AppError,
    InvalidInput,
    InvalidStatusTransition,
    NotFound,
)
from app.models.enums import (
    CountryCode,
    WalletOwnerType,
    AuditAction,
    TopupMethod,
    TopupRequestStatus,
    WalletTransactionType,
)
from app.models.user import User
from app.models.wallet import WalletTopupRequest
from app.services import (
    admin_search,
    audit,
    cancellation,
    settings_service,
    test_accounts,
    verification,
    wallet,
)
from app.services.pricing import as_money

# القنوات التي يفتح الراكب طلبها بنفسه: كليك وحدها. الكاش يُنشئه الموظف
# مؤكداً عند استلام المال، والبطاقة لا تمر بطلبٍ أصلاً (شحن فوري، المرحلة 6).
RIDER_METHODS: tuple[TopupMethod, ...] = (TopupMethod.CLIQ,)

# ما يُنشئه الموظف من اللوحة نيابةً عن الراكب
STAFF_METHODS: tuple[TopupMethod, ...] = (TopupMethod.CASH, TopupMethod.CLIQ)


def _now() -> datetime:
    return datetime.now(UTC)


async def get_request(
    session: AsyncSession, request_id: uuid.UUID, *, for_update: bool = False
) -> WalletTopupRequest:
    """`for_update` إلزامي لكل مسار يغيّر الحالة.

    تأكيدان متزامنان يقرآن `pending` معاً قبل أن يُثبّت أحدهما تغييره، فيمر
    كلاهما من فحص الحالة. مفتاح عدم التكرار يمنع الشحن مرتين، لكن حارس
    الحالة يجب أن يحرس بنفسه لا أن يتّكل على الذي بعده.
    """
    stmt = select(WalletTopupRequest).where(WalletTopupRequest.id == request_id)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)

    request = await session.scalar(stmt)
    if request is None:
        raise NotFound("طلب الشحن غير موجود")
    return request


async def list_for_owner(
    session: AsyncSession, owner_id: uuid.UUID, *, limit: int, offset: int
) -> Sequence[WalletTopupRequest]:
    stmt = (
        select(WalletTopupRequest)
        .where(WalletTopupRequest.owner_id == owner_id)
        .order_by(WalletTopupRequest.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return (await session.scalars(stmt)).all()


async def list_all(
    session: AsyncSession,
    *,
    status: TopupRequestStatus | None,
    limit: int,
    offset: int,
    q: str | None = None,
) -> Sequence[WalletTopupRequest]:
    stmt = select(WalletTopupRequest).order_by(WalletTopupRequest.created_at.desc())
    if status is not None:
        stmt = stmt.where(WalletTopupRequest.status == status)
    # **مرشِّحٌ فقط**: الترتيبُ والحدودُ كما هي، و`q` الفارغةُ لا تضيف شرطاً
    stmt = stmt.where(test_accounts.real_user(WalletTopupRequest.owner_id))
    term = admin_search.normalize(q)
    if term is not None:
        # **صاحبُها أو مرجعُها** — «بالرقم أو الاسم **أو المرجع**» (§39٫١٢٫٤).
        # **ووُسّع هنا لا في البحث العامّ وحدَه**: بابان ينشران الشيءَ نفسَه
        # ويفترقان هو الشكلُ الثامن — **من وجد مطالبةً في الدرج ثمّ لم يجدها
        # في صفحتها بالمرجع نفسِه يقرأ ذلك عطباً في البيانات**.
        #
        # **ولا يمسّ هذا «مرشِّحٌ فقط»**: `q` الفارغةُ لا تضيف شرطاً كما كانت،
        # والترتيبُ والحدودُ هي هي.
        stmt = stmt.where(
            or_(
                admin_search.user_clause(term, WalletTopupRequest.owner_id),
                admin_search.text_clause(term, WalletTopupRequest.reference),
            )
        )
    return (await session.scalars(stmt.limit(limit).offset(offset))).all()


class CliqAliasNotConfigured(AppError):
    """**لا حسابَ كليك مضبوطاً لهذا السوق** — والقناةُ تُخفى لا تُعرض عاريةً.

    **503 لا 400**: الميزةُ مبنيّةٌ والإعدادُ غائب، **والمستخدمُ لا ذنبَ له**
    — نفسُ منطق `CardGatewayUnavailable` و`RoutingUnavailable`.
    """

    status_code = 503
    code = "cliq_alias_not_configured"
    message = "الشحن بكليك غير متاح في هذا السوق الآن."


async def require_cliq_alias(session: AsyncSession, country: CountryCode) -> str:
    """**حسابُ كليك المستقبِل لهذا السوق — أو وقوفٌ باسمه.**

    **ولمَ 503 لا 400**: القناةُ مبنيّةٌ والإعدادُ غائب — نفسُ منطق
    `CardGatewayUnavailable`. **والرسالةُ تقول ما لا يُعرف عند المشغّل**، ولا
    تلوم المستخدمَ على إعدادٍ ليس له.
    """
    setting = await settings_service.get_payment_settings(session, country)
    alias = (setting.cliq_alias or "").strip() if setting else ""
    if not alias:
        raise CliqAliasNotConfigured()
    return alias


async def create_request(
    session: AsyncSession,
    *,
    owner: User,
    method: TopupMethod,
    amount: Decimal,
    reference: str | None,
    declared: WalletOwnerType | None = None,
) -> WalletTopupRequest:
    """طلب شحن يفتحه الراكب بنفسه بعد أن يحوّل على alias الشركة."""
    # **حسابُ التجربة لا يُشحن بقناةٍ حقيقيّة** (SPEC §٦٥-ج/٢) — قبل كلِّ شيء: حوالةٌ حقيقيّةٌ تُقيَّد في محفظة تجربة
    # **مالٌ حقيقيٌّ لا يخرج أبداً** (السحبُ مغلقٌ عليه)
    test_accounts.require_real_money(
        owner, "حسابُ التجربة لا يُشحن بحوالة — رصيدُه من «تصحيحِ تجربة» في اللوحة وحدَه"
    )
    if method not in RIDER_METHODS:
        raise InvalidInput("قناة الشحن هذه لا تُطلب من التطبيق")
    # مرجع الحوالة هو كل ما تملكه الإدارة للمطابقة — طلبٌ بلا مرجع لا يُؤكَّد
    if not (reference or "").strip():
        raise InvalidInput("مرجع الحوالة مطلوب")

    # **والحسابُ المحدود لا يشحن** (قرارُ المالك 2026-08-31): من سجّل ببريده
    # رقمُه **محجوزٌ لا مملوك**، **ومالٌ يدخل حساباً برقمٍ لا يملكه صاحبُه لا
    # يُعرف لمن يُردّ**. ومكانُه الخدمةُ لا الراوتر — كبقيّة حرّاس هذا الملفّ.
    verification.require_usable_account(owner)
    await wallet.require_wallet_enabled(session, owner.country_code)
    # **لا قناةَ بلا حسابٍ يستقبل** (قرارُ المالك 2026-08-29): سوقٌ لم يُضبط
    # فيه `cliq_alias` **تُخفى عنه القناةُ كلُّها** — وشاشةٌ تطلب تحويلاً ولا
    # تقول إلى أين **تُنتج حوالةً ضائعة**، وهي أسوأُ من غياب القناة.
    # **ويُقاس هنا لا في الشاشة وحدَها**: الشاشةُ تُخفي، وهذا يمنع من التفَّ.
    await require_cliq_alias(session, owner.country_code)
    # **يُعلَن ويُختم**: المحفظةُ تُقرَّر هنا وتُقرأ عند التأكيد، فلا تُشتقّ
    # من دورٍ قد يكون دورين يومَها (SPEC §22)
    owner_type = wallet.owner_type_for(owner, declared=declared)
    # **والتجميدُ يُسأل بعد أن تُعرف المحفظة** (1-أ/6): قبلها لم يكن
    # ثمّة ما يُسأل عنه إلا الحساب كلُّه
    wallet.require_not_frozen(owner, owner_type)

    amount = _validated_amount(amount)
    # **ما يكتبه الراكبُ مضاعفٌ للوحدة وإلا رُدّ** (SPEC §٧٠-ج/٦). **وهنا وحدَه لا في `_validated_amount`**: ذاك يخدم أيضاً
    # **ما وصل فعلاً** كما يقرؤه المشرفُ في كشفه (`confirm`، وكاشُ اللوحة) — والمقيَّدُ ما وصل حرفاً، لا يُردّ ولا يُقرَّب
    from app.services import rounding

    await rounding.require_multiple_in(session, owner.country_code, amount)
    request = WalletTopupRequest(
        owner_id=owner.id,
        owner_type=owner_type,
        method=method,
        amount=amount,
        reference=reference.strip(),
        status=TopupRequestStatus.PENDING,
    )
    session.add(request)
    await session.flush()
    return request


def _validated_amount(amount: Decimal) -> Decimal:
    amount = as_money(amount)
    if amount <= 0:
        raise InvalidInput("مبلغ الشحن يجب أن يكون أكبر من صفر")
    return amount


async def confirm(
    session: AsyncSession,
    *,
    request: WalletTopupRequest,
    owner: User,
    actor: User,
    amount: Decimal | None = None,
) -> WalletTopupRequest:
    """تأكيد الإدارة → قيد `topup` في نفس المعاملة (SPEC القسم 7/14).

    **والمبلغُ مبلغُ المشرف لا دعوى المستخدم** (قرارُ المالك 2026-08-29):
    ما يدخل المحفظةَ هو **ما وصل الحسابَ فعلاً** كما قرأه المشرفُ في كشفه،
    **ودعوى المستخدم بيانٌ يُقرأ لا مصدرُ مال**. فمن كتب ٥٠ وحوّل ٥ لا يشحن
    خمسين، ومن كتب ٥ وحوّل ٥٠ لا يضيع مالُه — **يُقرأ الفرقُ ويُسأل**.

    **ودعواه تبقى في `amount` ولا تُمحى**: هي ما ادّعاه، والحقيقةُ في قيد
    الدفتر الذي يشير إليه `transaction_id`. **فالصفُّ يحمل الاثنين**، ومن
    راجعه بعد شهرٍ يرى ما قيل وما دخل.

    **و`None` تعني «بمبلغه كما هو»** — للمسارات القديمة ولمن وصله ما ادّعى.
    """
    if request.status != TopupRequestStatus.PENDING:
        raise InvalidStatusTransition()
    # **ولا يُؤكَّد شحنٌ لحساب تجربة** (SPEC §٦٥-ج/٢) — **وهنا يمرّ كاشُ اللوحة أيضاً** (`create_confirmed` يُكمل من هذا
    # الباب): الرصيدُ الذي يلزمه يُكتب «تصحيحَ تجربة» من بابه، لا شحنةً تُقرأ في الدفتر مالاً وصل
    test_accounts.require_real_money(
        owner, "لا يُشحن حسابُ التجربة كاشاً ولا كليكاً — أعطه رصيداً بـ«تصحيحِ تجربة» من المحفظة"
    )

    # **من الصفِّ لا من الدور**: الطلبُ يحمل محفظتَه منذ إنشائه
    wallet.require_not_frozen(owner, request.owner_type)

    credited = _validated_amount(amount) if amount is not None else request.amount

    entry = await wallet.record(
        session,
        owner=owner,
        # **من الصفِّ لا من الدور**: الطلبُ يحمل محفظتَه منذ إنشائه
        owner_type=request.owner_type,
        tx_type=WalletTransactionType.TOPUP,
        amount=credited,
        reference=request.reference,
        created_by=actor.id,
        # الطلب نفسه مفتاح عدم التكرار: تأكيدان متزامنان لا يشحنان مرتين
        idempotency_key=f"topup:{request.id}",
    )

    request.status = TopupRequestStatus.CONFIRMED
    request.processed_by = actor.id
    request.processed_at = _now()
    request.transaction_id = entry.id

    # **صفُّ تدقيقٍ لكلِّ تأكيد** (قرارُ المالك 2026-08-29): باسم المشرف
    # والمبلغ والطلب. **ودعوى المستخدم معه** — فمن راجع بعد شهرٍ يرى الفرقَ
    # إن كان، ولا يقرأ رقماً بلا نسب.
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="wallet_topup_request",
        entity_id=request.id,
        details={
            "action": "confirm",
            "credited": str(credited),
            "claimed": str(request.amount),
            "owner_id": str(owner.id),
            "wallet": request.owner_type.value if request.owner_type else None,
            "transaction_id": str(entry.id),
        },
    )

    # **ودَينُ إلغاءٍ يُسدَّد لحظةَ اكتمال الشحن** (`CANCELLATION-FEE.md` §7):
    # «فوريٌّ كلما دخل المالُ المنصّة» — بلا مراجعةٍ إداريةٍ وبلا دورةٍ مجدولة،
    # وإلا سأل الكبتنُ الدعمَ عن مالٍ في الطريق
    await cancellation.on_wallet_funded(session, user=owner)

    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="wallet_topup_request",
        entity_id=request.id,
        details={"status": request.status.value, "method": request.method.value},
    )
    return request


async def reject(
    session: AsyncSession,
    *,
    request: WalletTopupRequest,
    actor: User,
    note: str | None,
) -> WalletTopupRequest:
    if request.status != TopupRequestStatus.PENDING:
        raise InvalidStatusTransition()

    request.status = TopupRequestStatus.REJECTED
    request.processed_by = actor.id
    request.processed_at = _now()
    request.note = note

    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="wallet_topup_request",
        entity_id=request.id,
        details={"status": request.status.value},
    )
    return request


async def create_confirmed(
    session: AsyncSession,
    *,
    owner: User,
    actor: User,
    method: TopupMethod,
    amount: Decimal,
    reference: str | None,
    declared: WalletOwnerType | None = None,
) -> WalletTopupRequest:
    """شحن يُنشئه الموظف مؤكداً — نقطة الكاش المعتمدة (SPEC القسم 7).

    يمر بجدول الطلبات وإن لم ينتظر شيئاً: مصدرُ كل شحنة واحد، فلا يظهر في
    اللوحة رصيدٌ لا طلبَ وراءه.
    """
    if method not in STAFF_METHODS:
        raise InvalidInput("قناة الشحن هذه لا تُنشأ من اللوحة")
    # **قبل أن يُكتب الطلب** — و`confirm` يسأل ثانيةً لمن بلغه من بابٍ آخر (SPEC §٦٥-ج/٢)
    test_accounts.require_real_money(
        owner, "لا يُشحن حسابُ التجربة كاشاً ولا كليكاً — أعطه رصيداً بـ«تصحيحِ تجربة» من المحفظة"
    )

    await wallet.require_wallet_enabled(session, owner.country_code)
    owner_type = wallet.owner_type_for(owner, declared=declared)
    request = WalletTopupRequest(
        owner_id=owner.id,
        owner_type=owner_type,
        method=method,
        amount=_validated_amount(amount),
        reference=(reference or "").strip() or None,
        status=TopupRequestStatus.PENDING,
    )
    session.add(request)
    await session.flush()
    return await confirm(session, request=request, owner=owner, actor=actor)
