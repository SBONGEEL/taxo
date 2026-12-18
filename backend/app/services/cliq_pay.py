"""**الدفعُ بكليك في الأردن بمراجعةٍ يدويّة** (أمرُ المالك ١٨/١٢ — `design/OWNER-2026-12-18-CLIQ-JORDAN-ORDER.md`).

## ما يُعاد استعمالُه وما يُضاف

**الطلبُ نفسُه طلبُ نظام الدفع القائم** (`payment_requests`، كما في BaridiMob): الدافعُ يرى المبلغَ ومعرّفَ كليك واسمَ المستلم بزرِّ نسخ،
يحوّل من تطبيق مصرفه، ثمّ يرفع صورةَ الإيصال ويكتب رقمَ المرجع — **فيُكتب طلبٌ «قيد المراجعة»**؛ وموظّفٌ بصلاحيّةٍ ماليّة يعتمده
فيُشحن الرصيدُ أو يُفعَّل الاشتراكُ أو تُشترى الباقةُ آليّاً، أو يرفضه بسببٍ يقرؤه صاحبُه. **والفهرسُ الفريدُ على المرجع المطبَّع**
(`uq_payment_requests_reference_live`) يمنع المرجعَ نفسَه مرّتين، **والقاعدةُ ترفض حذفَ أيِّ صفّ** (ترحيلة 0112). وما يُضاف هنا:

١. **الإعدادُ للمالك وحدَه** — معرّفُ كليك (Alias) واسمُ المستلم ومفتاحُ التشغيل. **لا معرّفَ ولا اسمَ في الشيفرة**: الطريقةُ تُنشأ مطفأةً
   فارغةً بأوّل حفظٍ من بطاقة المالك، **ولا تُشعل حتى يكتمل الاثنان**، ولا يبدّلها البابُ العامُّ لمن يملك `settings.write`.
٢. **من يعتمد الدفعةَ لا يكون صاحبَها** (`require_not_own`) — في الاعتماد والرفض كليهما.
٣. **فاتورةٌ برقمٍ متسلسلٍ لكلِّ دفعةٍ معتمدة** — من تسلسلٍ في القاعدة (`payment_invoice_seq`) لا من عدٍّ يتسابق عليه اعتمادان.
٤. **إشعارُ صاحب الدفعة بالنتيجة** — اعتُمدت (ومبلغُها ورقمُ فاتورتها) أو رُفضت (وسببُها).

**والأردنُ وحدَه**: ليبيا والجزائر لا تتغيّران، وطرقُ الدفع الأخرى كما هي.
"""

from __future__ import annotations

import re
import uuid
from collections.abc import Sequence
from decimal import Decimal

from redis.asyncio import Redis
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import CURRENCY_LABEL, amount_text
from app.core.exceptions import InvalidInput, NotFound, PermissionDenied
from app.models.enums import AuditAction, CountryCode, PaymentProviderKind, PaymentRequestPurpose, PaymentRequestStatus
from app.models.payment_request import PaymentRequest, PayMethod
from app.models.user import User
from app.services import audit, rounding

CODE = "cliq"
COUNTRY = CountryCode.JO
NAME = "كليك"
#: **معرّفُ كليك**: حروفٌ لاتينيّةٌ وأرقام (والهاتفُ معرّفٌ أيضاً) — تُحذف المسافاتُ قبل الفحص، ويُحفظ بالحروف الكبيرة كما يظهر في تطبيقات المصارف
ALIAS = re.compile(r"^[A-Z0-9][A-Z0-9._\-]{1,39}$")
#: **التعليماتُ القصيرةُ كما يقرؤها الدافع** — نصُّ TAXO لا بياناتُ أحد
INSTRUCTIONS = (
    "1) افتح تطبيق مصرفك واختر «كليك» ثمّ التحويل إلى معرّف. "
    "2) اكتب المعرّف والمبلغ كما هنا، وتأكّد أن اسم المستلم يطابق. "
    "3) بعد التحويل ارفع صورة الإيصال واكتب رقم المرجع — تُراجَع الدفعة ثمّ تُفعَّل."
)


def is_cliq(provider: PayMethod | None) -> bool:
    return provider is not None and provider.code == CODE and provider.country_code is COUNTRY and provider.integration is None


async def method(session: AsyncSession, *, for_update: bool = False) -> PayMethod | None:
    stmt = select(PayMethod).where(PayMethod.country_code == COUNTRY, PayMethod.code == CODE)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    return await session.scalar(stmt)


def is_configured(provider: PayMethod | None) -> bool:
    """**مكتملٌ ليُشعل** — المعرّفُ واسمُ المستلم."""
    return bool(provider is not None and ALIAS.match(provider.account_number or "") and (provider.account_holder or "").strip())


async def is_live(session: AsyncSession, country: CountryCode) -> bool:
    """**كليك الجديد مشتعلٌ في هذا السوق** — للتطبيقين (`/config`: `cliq_pay_enabled`) فيُخفيان بابَي كليك القديمين."""
    if CountryCode(country) is not COUNTRY:
        return False
    provider = await method(session)
    return bool(provider is not None and provider.enabled and is_configured(provider))


def normalize_alias(value: str | None) -> str | None:
    clean = re.sub(r"\s", "", value or "").upper()
    return clean or None


def _masked(value: str | None) -> str | None:
    """**ما يُكتب في التدقيق عن المعرّف** — آخرُ ثلاثةٍ وحدَها."""
    return f"…{value[-3:]}" if value else None


async def save_settings(
    session: AsyncSession,
    *,
    actor: User,
    alias: str | None,
    recipient: str | None,
    min_amount: Decimal | None,
    max_amount: Decimal | None,
    enabled: bool,
) -> PayMethod:
    """**بطاقةُ المالك** — تُنشئ الطريقةَ إن غابت (مطفأةً) وتكتب ما أُرسل، **ولا تُشعل ما لم يكتمل**."""
    clean_alias = normalize_alias(alias)
    if clean_alias is not None and not ALIAS.match(clean_alias):
        raise InvalidInput("معرّفُ كليك حروفٌ لاتينيّةٌ وأرقامٌ كما في تطبيق المصرف", field="alias")
    holder = (recipient or "").strip() or None
    if holder is not None and len(holder) < 2:
        raise InvalidInput("اكتب اسمَ المستلم كما يظهر في تطبيق المصرف", field="recipient")
    for field, value in (("min_amount", min_amount), ("max_amount", max_amount)):
        if value is not None:
            if value <= 0:
                raise InvalidInput("المبلغُ أكبرُ من صفر", field=field)
            await rounding.require_multiple_in(session, COUNTRY, value, field=field)
    if min_amount is not None and max_amount is not None and min_amount > max_amount:
        raise InvalidInput("الحدُّ الأدنى أكبرُ من الأعلى", field="min_amount")

    provider = await method(session, for_update=True)
    created = provider is None
    if provider is None:
        provider = PayMethod(
            country_code=COUNTRY, kind=PaymentProviderKind.BANK_TRANSFER, code=CODE, name=NAME,
            enabled=False, for_topup=True, for_subscription=True, sort_order=4, instructions=INSTRUCTIONS,
        )
        session.add(provider)
    before = {
        "alias": _masked(provider.account_number),
        "recipient": provider.account_holder,
        "min_amount": str(provider.min_amount) if provider.min_amount is not None else None,
        "max_amount": str(provider.max_amount) if provider.max_amount is not None else None,
        "enabled": provider.enabled,
    }
    provider.account_number = clean_alias
    provider.account_holder = holder
    provider.min_amount = min_amount
    provider.max_amount = max_amount
    if enabled and not is_configured(provider):
        raise InvalidInput("اكتب معرّفَ كليك واسمَ المستلم قبل التشغيل", field="enabled")
    provider.enabled = enabled
    await session.flush()
    after = {
        "alias": _masked(provider.account_number),
        "recipient": provider.account_holder,
        "min_amount": str(provider.min_amount) if provider.min_amount is not None else None,
        "max_amount": str(provider.max_amount) if provider.max_amount is not None else None,
        "enabled": provider.enabled,
    }
    changes = {key: {"before": before[key], "after": after[key]} for key in after if before[key] != after[key]}
    if changes or created:
        await audit.record(
            session, actor=actor, action=AuditAction.CREATE if created else AuditAction.UPDATE,
            entity_type="payment_provider", entity_id=provider.id, changes=changes,
        )
    return provider


# ------------------------------------------------------------------ الطابور


def _scope():
    return (PaymentRequest.country_code == COUNTRY, PayMethod.code == CODE, PayMethod.country_code == COUNTRY)


async def queue(
    session: AsyncSession, *, status: PaymentRequestStatus | None, limit: int, offset: int
) -> Sequence[PaymentRequest]:
    """**المعلَّقُ بالأقدم أوّلاً** — أطولُ انتظاراً أوّلاً؛ وما حُسم بالأحدث."""
    stmt = (
        select(PaymentRequest)
        .join(PayMethod, PayMethod.id == PaymentRequest.provider_id)
        .where(*_scope())
    )
    if status is not None:
        stmt = stmt.where(PaymentRequest.status == status)
    order = PaymentRequest.created_at.asc() if status is PaymentRequestStatus.PENDING else PaymentRequest.created_at.desc()
    return (await session.scalars(stmt.order_by(order).limit(limit).offset(offset))).all()


async def scoped(session: AsyncSession, request_id: uuid.UUID) -> PaymentRequest:
    """**طلبُ كليك وحدَه** — غيرُه ٤٠٤ لا ٤٠٣."""
    row = await session.scalar(
        select(PaymentRequest)
        .join(PayMethod, PayMethod.id == PaymentRequest.provider_id)
        .where(PaymentRequest.id == request_id, *_scope())
    )
    if row is None:
        raise NotFound("دفعةُ كليك غيرُ موجودة")
    return row


# ------------------------------------------------------------------ قواعدُ القرار


def require_not_own(request: PaymentRequest, actor: User | None) -> None:
    """**من يعتمد الدفعةَ لا يكون صاحبَها** (أمرُ المالك ١٨/١٢، ٢) — ولا يرفضها كذلك: القرارُ على مالِه لغيره."""
    if actor is not None and actor.id == request.user_id:
        raise PermissionDenied("لا يعتمد صاحبُ الدفعة دفعتَه — يعتمدها موظّفٌ ماليٌّ آخر")


async def assign_invoice(session: AsyncSession, request: PaymentRequest) -> int:
    """**رقمُ فاتورةٍ متسلسلٌ لكلِّ دفعةٍ معتمدة** — من تسلسل القاعدة فلا يتكرّر رقمٌ ولو اعتُمدت دفعتان في اللحظة نفسِها."""
    if request.invoice_number is not None:
        return request.invoice_number
    number = int(await session.scalar(text("SELECT nextval('payment_invoice_seq')")))
    request.invoice_number = number
    return number


def invoice_label(number: int | None) -> str | None:
    return None if number is None else f"{number:06d}"


# ------------------------------------------------------------------ إشعارُ صاحب الدفعة


async def notify_decision(session: AsyncSession, redis: Redis, request: PaymentRequest) -> None:
    """**النتيجةُ لصاحب الدفعة** — بعد الالتزام: صندوقُ الوارد والبلاغُ داخل التطبيق ثمّ Push (`notifications._safe_notify`)."""
    from app.services import notifications
    from app.services.push import PushMessage

    money = f"{amount_text(request.credited_amount or request.amount, request.currency)} {CURRENCY_LABEL[request.currency]}"
    if request.status is PaymentRequestStatus.APPROVED:
        what = {
            PaymentRequestPurpose.SUBSCRIPTION: "وفُعِّل اشتراكُك" if request.subscription_id else "وأُضيف المبلغُ إلى محفظتك",
        }.get(request.purpose)
        if request.package_plan_id is not None:
            what = "واشتُريت باقتُك" if request.package_id else "وأُضيف المبلغُ إلى محفظتك"
        body = f"{money} {what or 'وأُضيف إلى رصيدك'}"
        label = invoice_label(request.invoice_number)
        if label:
            body += f" — الفاتورة رقم {label}"
        message = PushMessage(
            title="تمّ اعتماد دفعتك بكليك", body=body,
            data={"type": "payment_request_approved", "request_id": str(request.id)},
        )
    elif request.status is PaymentRequestStatus.REJECTED:
        message = PushMessage(
            title="لم تُعتمد دفعتك بكليك", body=request.rejection_reason or "",
            data={"type": "payment_request_rejected", "request_id": str(request.id)},
        )
    else:
        return
    await notifications._safe_notify(session, redis, user_id=request.user_id, message=message)
