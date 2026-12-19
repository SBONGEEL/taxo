"""**بطاقةُ المال في الرئيسية، وزرُّ «المالية» بعدّاده** (إضافةُ المالك ١٨/١٢ إلى أمر كليك).

**عرضٌ وتنبيهٌ فقط** — «لا تغيّر أيَّ مبلغٍ أو حالةِ دفعةٍ أو منطقِ اعتماد»: كلُّ ما هنا `SELECT`، ولا صفَّ يُكتب.

* **قيد المراجعة**: دفعاتٌ يدويّةٌ تنتظر الاعتماد (كليك، تحويل، كاش، وأيُّ طريقةٍ بلا وسيط) · طلباتُ الشحن بالقناة القديمة ·
  ودفعاتُ كليك القديمة («حوّلتُ») — **عددُها ومجموعُها**.
* **طلباتُ السحب المعلّقة** · **طلباتُ الاشتراك المعلّقة** (دفعةُ اشتراكٍ يدويّة، أو «حوّلتُ» القديمة لاشتراك).
* **المعتمدُ اليوم** بيومِ كلِّ دولةٍ وعملتِها، **وآخرُ خمسِ دفعاتٍ اعتُمدت اليوم** باسمٍ مختصرٍ لا رقم.
* **ونطاقُ الموظّف**: من حُصر في دولةٍ لا يرى غيرَها (`permissions.allowed_countries`).

**ومالُ التجربة خارجُها** (أمرُ المالك ١٩/١٢، `design/OWNER-2026-12-19-FINANCE-HIDE-TEST-ORDER.md`): كلُّ صفٍّ صاحبُه حسابُ تجربةٍ معلَّم
(`users.is_test`) **يُستثنى من القوائم والمجاميع والعدّاد** — كما في «مالية الدولة» (`finance_summary`) والإحصاءات. **والتعليمُ يُشتقّ وقتَ
القراءة من علامة الحساب لا يُكتب على صفِّ المال**: فكلُّ دفعةٍ أو اشتراكٍ يأتي من حساب تجربةٍ بعد اليوم تجربةٌ تلقائيّاً، **ولا يُمسّ جدولُ
مال**. **و`include_test`** يُدخلها موسومةً (`test`) — **والراوتر لا يمرّره إلا لمن يرى ما يراه المالك** (`permissions.acts_as_owner`).

**وتفاصيلُ كلِّ سطرٍ من الخارج** (الإضافةُ الثانية في اليوم نفسِه): الاسمُ كاملاً والهاتفُ كاملاً، راكبٌ أم كابتن، والخطّةُ أو الباقة،
وطريقةُ الدفع، والحالة، والخصمُ باسمه وقيمته — **لصفحة «المالية» وحدَها**، والبابُ كلُّه لمن له صلاحيّةٌ ماليّة. **والاسمُ المختصرُ (`name`)
باقٍ** لبطاقة الرئيسيّة والإشعارات كما كان.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import ColumnElement, func, select, true
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import STORAGE_STEP, currency_for_country
from app.models.driver import Driver, DriverDocument
from app.models.enums import (
    AdminPermission,
    CountryCode,
    Currency,
    DocumentType,
    PaymentMethod,
    PaymentProvider,
    PaymentRequestPurpose,
    PaymentRequestStatus,
    ProviderOrderPurpose,
    ProviderOrderStatus,
    SubscriptionStatus,
    TopupRequestStatus,
    UserRole,
    WalletOwnerType,
    WithdrawalStatus,
)
from app.models.payment_request import PaymentRequest, PayMethod
from app.models.provider_order import ProviderOrder
from app.models.rider_package import RiderPackagePlan
from app.models.subscription import DriverSubscription, SubscriptionPlan
from app.models.subscription_offer import SubscriptionOffer
from app.models.user import User
from app.models.wallet import WalletTopupRequest, WithdrawalRequest
from app.services import permissions, stats, test_accounts

RIDER = "rider"
CAPTAIN = "captain"


@dataclass(slots=True)
class Tally:
    count: int = 0
    #: **بخانات التخزين الثلاث** كبقيّة المبالغ الخارجة (`tests/money_format.py`)
    total: Decimal = Decimal("0.000")

    def add(self, count: int, total: Decimal | None) -> None:
        self.count += int(count or 0)
        self.total = (self.total + Decimal(total or 0)).quantize(STORAGE_STEP)


@dataclass(slots=True)
class CountryBoard:
    country: CountryCode
    currency: Currency
    pending_payments: Tally = field(default_factory=Tally)
    pending_cliq: int = 0
    pending_withdrawals: Tally = field(default_factory=Tally)
    pending_subscriptions: Tally = field(default_factory=Tally)
    approved_today: Tally = field(default_factory=Tally)


@dataclass(slots=True)
class Person:
    """**صاحبُ المعاملة كما يُرى من الخارج** — لصفحة «المالية» وحدَها (الاسمُ كاملاً والهاتفُ كاملاً)."""

    full_name: str = ""
    phone: str = ""
    #: `rider` · `captain`
    role: str = RIDER
    test: bool = False
    #: **صورتُه في البطاقة** (ملاحظةُ المالك ١٩/١٢ على اللوحة): صورةُ الكابتن وثيقتُه `profile_photo`، وصورةُ الراكب `users.photo_path` —
    #: **معرّفاتٌ لا مسارات**، والصورةُ تُجلب بالمفتاح من بابها المسجَّل (`/admin/drivers/…/file?purpose=thumb` · `/admin/users/…/photo`)
    user_id: str | None = None
    has_photo: bool = False
    driver_id: str | None = None
    photo_document_id: str | None = None


async def _with_photos(session: AsyncSession, people: list[Person]) -> None:
    """**يملأ معرّفَ صورة كلِّ كابتن** — استعلامٌ واحدٌ للكباتن وآخرُ لوثائق صورهم، لا استعلامٌ لكلِّ سطر."""
    ids = {uuid.UUID(p.user_id) for p in people if p.user_id and p.role == CAPTAIN}
    if not ids:
        return
    drivers = dict((await session.execute(select(Driver.user_id, Driver.id).where(Driver.user_id.in_(ids)))).all())
    photos = dict((await session.execute(
        select(DriverDocument.driver_id, DriverDocument.id).where(
            DriverDocument.driver_id.in_(list(drivers.values())), DriverDocument.doc_type == DocumentType.PROFILE_PHOTO
        )
    )).all()) if drivers else {}
    for person in people:
        driver_id = drivers.get(uuid.UUID(person.user_id)) if person.user_id and person.role == CAPTAIN else None
        if driver_id is not None:
            person.driver_id = str(driver_id)
            document = photos.get(driver_id)
            person.photo_document_id = str(document) if document is not None else None


@dataclass(slots=True)
class Approved:
    id: str
    country: CountryCode
    currency: Currency
    amount: Decimal
    method: str
    purpose: str
    #: **الاسمُ الأوّلُ وحدَه** — للبطاقة والإشعار كما كان
    name: str
    at: datetime
    person: Person = field(default_factory=Person)
    #: **الخطّةُ أو الباقة باسمها** — `None` لشحن المحفظة
    plan: str | None = None
    #: `approved` · `rejected` · `refunded` …
    status: str = PaymentRequestStatus.APPROVED.value
    discount_name: str | None = None
    discount_amount: Decimal | None = None
    reason: str | None = None


@dataclass(slots=True)
class Board:
    countries: list[CountryBoard]
    recent: list[Approved]

    @property
    def pending_total(self) -> int:
        """**عدّادُ زرِّ «المالية»** — كلُّ ما ينتظر يداً."""
        return sum(c.pending_payments.count + c.pending_withdrawals.count for c in self.countries)


@dataclass(slots=True)
class Waiting:
    """**طلبٌ ماليٌّ ينتظر يداً** — في قائمة «المالية» الموحَّدة، بالأقدم أوّلاً."""

    type: str
    id: str
    country: CountryCode
    currency: Currency
    amount: Decimal
    label: str
    name: str
    at: datetime
    person: Person = field(default_factory=Person)
    plan: str | None = None
    method: str = ""
    discount_name: str | None = None
    discount_amount: Decimal | None = None


def _person(user: User | None, role: str) -> Person:
    if user is None:
        return Person(role=role)
    return Person(
        full_name=(user.name or "").strip(), phone=user.phone or "", role=role, test=bool(user.is_test),
        user_id=str(user.id), has_photo=user.photo_path is not None,
    )


def _role_of_owner(owner_type: WalletOwnerType | None, user: User | None) -> str:
    if owner_type is WalletOwnerType.DRIVER:
        return CAPTAIN
    if owner_type is WalletOwnerType.RIDER:
        return RIDER
    return CAPTAIN if user is not None and user.role is UserRole.DRIVER else RIDER


def _countries(held: frozenset[AdminPermission], only: CountryCode | None) -> list[CountryCode]:
    """**الدولُ المعروضة** — نطاقُ الموظّف، **مضيَّقاً بتبويب الدولة** إن طُلب (أمرُ المالك ١٩/١٢: دفعةٌ جزائريّةٌ ظهرت على تبويب الأردن).

    **التضييقُ لا يوسّع**: دولةٌ خارج نطاق الموظّف تُعطي قائمةً فارغةً لا بياناتِها.
    """
    scope = permissions.allowed_countries(held)
    return [c for c in CountryCode if (scope is None or c.value in scope) and (only is None or c == only)]


def _real(column: ColumnElement, include_test: bool) -> ColumnElement[bool]:
    """**صاحبُ الصفِّ ليس حسابَ تجربة** — إلا أن يُطلب إظهارُها (والراوتر يحرس من يطلب)."""
    return true() if include_test else test_accounts.real_user(column)


def _real_user_row(include_test: bool) -> ColumnElement[bool]:
    return true() if include_test else User.is_test.is_(False)


async def _plans(session: AsyncSession, requests: list[PaymentRequest]) -> dict[uuid.UUID, str]:
    """**اسمُ الخطّة أو الباقة لكلِّ طلب** — استعلامٌ واحدٌ لكلٍّ من الجدولين، لا ضمٌّ يضاعف الصفوف."""
    sub_ids = {r.plan_id for r in requests if r.plan_id is not None}
    pkg_ids = {r.package_plan_id for r in requests if r.package_plan_id is not None}
    names: dict[uuid.UUID, str] = {}
    if sub_ids:
        names |= dict((await session.execute(select(SubscriptionPlan.id, SubscriptionPlan.name).where(SubscriptionPlan.id.in_(sub_ids)))).all())
    if pkg_ids:
        names |= dict((await session.execute(select(RiderPackagePlan.id, RiderPackagePlan.name).where(RiderPackagePlan.id.in_(pkg_ids)))).all())
    return names


def _plan_of(request: PaymentRequest, names: dict[uuid.UUID, str]) -> str | None:
    key = request.plan_id or request.package_plan_id
    return names.get(key) if key is not None else None


def _discount_of(sub: DriverSubscription | None, offer_name: str | None) -> tuple[str | None, Decimal | None]:
    """**الخصمُ باسمه وقيمته** — العرضُ باسمه، **أو رمزُ الحملة** حين يُدفع الاشتراكُ كلُّه خصماً (`promo`) ومرجعُه اسمُها؛ وبلا خصمٍ `None`."""
    if sub is None or not sub.discount_amount or sub.discount_amount <= 0:
        return None, None
    if offer_name:
        return offer_name, sub.discount_amount
    if sub.payment_method is PaymentMethod.PROMO:
        return (sub.reference or "كوبون").split(" — ")[0].strip() or "كوبون", sub.discount_amount
    return "خصم", sub.discount_amount


async def _sub_discounts(
    session: AsyncSession, ids: set[uuid.UUID]
) -> dict[uuid.UUID, tuple[str | None, Decimal | None]]:
    if not ids:
        return {}
    rows = (await session.execute(
        select(DriverSubscription, SubscriptionOffer.name)
        .outerjoin(SubscriptionOffer, SubscriptionOffer.id == DriverSubscription.offer_id)
        .where(DriverSubscription.id.in_(ids))
    )).all()
    return {sub.id: _discount_of(sub, offer) for sub, offer in rows}


def _purpose(request: PaymentRequest) -> str:
    return ("اشتراك" if request.purpose is PaymentRequestPurpose.SUBSCRIPTION
            else "باقة" if request.package_plan_id is not None else "شحن محفظة")


async def queue(
    session: AsyncSession, held: frozenset[AdminPermission], *, limit: int = 200, include_test: bool = False,
    only: CountryCode | None = None,
) -> list[Waiting]:
    """**صفحةُ الطلبات الماليّة مرتّبةً بالأقدم** (إضافةُ المالك ١٨/١٢) — قراءةٌ وحدَها؛ والضغطُ في اللوحة يفتح صفحةَ كلِّ نوع."""
    countries = _countries(held, only)
    out: list[Waiting] = []
    requests = (await session.execute(
        select(PaymentRequest, PayMethod.code, PayMethod.name, User)
        .join(PayMethod, PayMethod.id == PaymentRequest.provider_id).join(User, User.id == PaymentRequest.user_id)
        .where(PaymentRequest.country_code.in_(countries), PaymentRequest.status == PaymentRequestStatus.PENDING,
               PayMethod.integration.is_(None), _real_user_row(include_test))
        .order_by(PaymentRequest.created_at).limit(limit)
    )).all()
    names = await _plans(session, [row[0] for row in requests])
    for request, code, method_name, user in requests:
        out.append(Waiting(
            type="cliq" if code == "cliq" else "transfer" if code == "baridimob" else "payment_request",
            id=str(request.id), country=request.country_code, currency=currency_for_country(request.country_code),
            amount=request.amount, label=f"{_purpose(request)} · {method_name}", name=_first(user.name), at=request.created_at,
            person=_person(user, _role_of_owner(request.owner_type, user)), plan=_plan_of(request, names), method=method_name,
        ))
    for request, user in (await session.execute(
        select(WithdrawalRequest, User).join(Driver, Driver.id == WithdrawalRequest.driver_id).join(User, User.id == Driver.user_id)
        .where(User.country_code.in_(countries), WithdrawalRequest.status == WithdrawalStatus.PENDING, _real_user_row(include_test))
        .order_by(WithdrawalRequest.created_at).limit(limit)
    )).all():
        out.append(Waiting(type="withdrawal", id=str(request.id), country=user.country_code,
                           currency=currency_for_country(user.country_code), amount=request.amount, label="طلب سحب",
                           name=_first(user.name), at=request.created_at, person=_person(user, CAPTAIN),
                           method=request.method.value))
    for request, user in (await session.execute(
        select(WalletTopupRequest, User).join(User, User.id == WalletTopupRequest.owner_id)
        .where(User.country_code.in_(countries), WalletTopupRequest.status == TopupRequestStatus.PENDING, _real_user_row(include_test))
        .order_by(WalletTopupRequest.created_at).limit(limit)
    )).all():
        out.append(Waiting(type="topup_request", id=str(request.id), country=user.country_code,
                           currency=currency_for_country(user.country_code), amount=request.amount, label="طلب شحن",
                           name=_first(user.name), at=request.created_at,
                           person=_person(user, _role_of_owner(request.owner_type, user)), method=request.method.value))
    for order, user in (await session.execute(
        select(ProviderOrder, User).join(User, User.id == ProviderOrder.user_id).where(
            ProviderOrder.country_code.in_(countries), ProviderOrder.provider == PaymentProvider.CLIQ_ACQUIRER,
            ProviderOrder.status == ProviderOrderStatus.CREATED, _real_user_row(include_test),
        ).order_by(ProviderOrder.created_at).limit(limit)
    )).all():
        subscription = order.purpose is ProviderOrderPurpose.SUBSCRIPTION
        out.append(Waiting(type="claim", id=str(order.id), country=order.country_code, currency=currency_for_country(order.country_code),
                           amount=order.amount,
                           label="اشتراك · كليك (القديم)" if subscription else "كليك (القديم)",
                           name=_first(user.name), at=order.created_at,
                           person=_person(user, CAPTAIN if subscription else _role_of_owner(None, user)), method="cliq"))
    out.sort(key=lambda item: item.at)
    out = out[:limit]
    await _with_photos(session, [item.person for item in out if item.person is not None])
    return out


def _first(name: str | None) -> str:
    return (name or "").strip().split(" ")[0][:16] if (name or "").strip() else ""


async def _day_start(session: AsyncSession, country: CountryCode, now: datetime) -> datetime:
    zone = await stats._zone(session, country)
    local = now.astimezone(zone)
    return datetime(local.year, local.month, local.day, tzinfo=zone).astimezone(UTC)


async def board(
    session: AsyncSession, held: frozenset[AdminPermission], *, now: datetime | None = None, include_test: bool = False,
    only: CountryCode | None = None,
) -> Board:
    now = now or datetime.now(UTC)
    countries = _countries(held, only)
    out: list[CountryBoard] = []
    recent: list[Approved] = []
    manual = PayMethod.integration.is_(None)
    real_request = _real(PaymentRequest.user_id, include_test)
    for country in countries:
        row = CountryBoard(country=country, currency=currency_for_country(country))
        # **الدفعاتُ اليدويّةُ قيد المراجعة** — بغرضها
        for purpose, count, total in (await session.execute(
            select(PaymentRequest.purpose, func.count(), func.sum(PaymentRequest.amount))
            .join(PayMethod, PayMethod.id == PaymentRequest.provider_id)
            .where(PaymentRequest.country_code == country, PaymentRequest.status == PaymentRequestStatus.PENDING, manual, real_request)
            .group_by(PaymentRequest.purpose)
        )).all():
            row.pending_payments.add(count, total)
            if purpose is PaymentRequestPurpose.SUBSCRIPTION:
                row.pending_subscriptions.add(count, total)
        row.pending_cliq = int(await session.scalar(
            select(func.count()).select_from(PaymentRequest).join(PayMethod, PayMethod.id == PaymentRequest.provider_id)
            .where(PaymentRequest.country_code == country, PaymentRequest.status == PaymentRequestStatus.PENDING, manual,
                   PayMethod.code == "cliq", real_request)
        ) or 0)
        # **القناتان القديمتان**: طلبُ شحنٍ ينتظر، و«حوّلتُ» بكليك (اشتراكٌ أو مستحقّات)
        count, total = (await session.execute(
            select(func.count(), func.sum(WalletTopupRequest.amount)).join(User, User.id == WalletTopupRequest.owner_id)
            .where(User.country_code == country, WalletTopupRequest.status == TopupRequestStatus.PENDING, _real_user_row(include_test))
        )).one()
        row.pending_payments.add(count, total)
        for purpose, count, total in (await session.execute(
            select(ProviderOrder.purpose, func.count(), func.sum(ProviderOrder.amount)).where(
                ProviderOrder.country_code == country, ProviderOrder.provider == PaymentProvider.CLIQ_ACQUIRER,
                ProviderOrder.status == ProviderOrderStatus.CREATED, _real(ProviderOrder.user_id, include_test),
            ).group_by(ProviderOrder.purpose)
        )).all():
            row.pending_payments.add(count, total)
            if purpose is ProviderOrderPurpose.SUBSCRIPTION:
                row.pending_subscriptions.add(count, total)
        count, total = (await session.execute(
            select(func.count(), func.sum(WithdrawalRequest.amount))
            .join(Driver, Driver.id == WithdrawalRequest.driver_id).join(User, User.id == Driver.user_id)
            .where(User.country_code == country, WithdrawalRequest.status == WithdrawalStatus.PENDING, _real_user_row(include_test))
        )).one()
        row.pending_withdrawals.add(count, total)
        # **المعتمدُ اليوم** بيوم الدولة — دفعاتُ النظام الجديد كلُّها (يدويّةً ووسيطاً)
        start = await _day_start(session, country, now)
        approved_at = func.coalesce(PaymentRequest.reviewed_at, PaymentRequest.updated_at)
        count, total = (await session.execute(
            select(func.count(), func.sum(func.coalesce(PaymentRequest.credited_amount, PaymentRequest.amount))).where(
                PaymentRequest.country_code == country, PaymentRequest.status == PaymentRequestStatus.APPROVED, approved_at >= start,
                real_request,
            )
        )).one()
        row.approved_today.add(count, total)
        for request, method_name, user in (await session.execute(
            select(PaymentRequest, PayMethod.name, User)
            .join(PayMethod, PayMethod.id == PaymentRequest.provider_id).join(User, User.id == PaymentRequest.user_id)
            .where(PaymentRequest.country_code == country, PaymentRequest.status == PaymentRequestStatus.APPROVED, approved_at >= start,
                   _real_user_row(include_test))
            .order_by(approved_at.desc()).limit(5)
        )).all():
            recent.append(Approved(
                id=str(request.id), country=country, currency=row.currency,
                amount=Decimal(request.credited_amount or request.amount), method=method_name, purpose=_purpose(request),
                name=_first(user.name), at=request.reviewed_at or request.updated_at,
                person=Person(role=_role_of_owner(request.owner_type, user), test=bool(user.is_test)),
            ))
        out.append(row)
    recent.sort(key=lambda item: item.at, reverse=True)
    return Board(countries=out, recent=recent[:5])


# ═════════════════════════ ملخّصُ صفحة «المالية» (أمرُ المالك ١٨/١٢ الثاني: «الصفحةُ لا تكون فارغة»)
#
# **قراءةٌ وحدَها كبقيّة الملف** — لكلِّ دولةٍ في نطاق الموظّف: المعتمدُ اليوم وفي آخر سبعة أيّامٍ بيومها وعملتها، وآخرُ الدفعات المعتمدة
# والمرفوضة (أيَّ يوم)، وآخرُ طلبات السحب بحالتها، وآخرُ الاشتراكات. **وكلُّ سطرٍ بتفاصيله** (أمرُ ١٩/١٢): الاسمُ كاملاً والهاتف.

#: كم سطراً في كلِّ قائمةٍ قصيرة — والقائمةُ الكاملةُ بزرّها
RECENT_ROWS = 6
#: «الأسبوع» = اليومُ وستّةُ أيّامٍ قبله بيوم الدولة
WEEK_DAYS = 7


@dataclass(slots=True)
class CountrySums:
    country: CountryCode
    currency: Currency
    today: Tally = field(default_factory=Tally)
    week: Tally = field(default_factory=Tally)


@dataclass(slots=True)
class WithdrawalLine:
    id: str
    country: CountryCode
    currency: Currency
    amount: Decimal
    status: str
    name: str
    at: datetime
    person: Person = field(default_factory=Person)
    method: str = ""


@dataclass(slots=True)
class SubscriptionLine:
    id: str
    country: CountryCode
    currency: Currency
    amount: Decimal
    plan: str
    method: str
    #: `active` · `expired` (ومنه الساري الذي تجاوزته الساعة ولم يُعلَّم بعد) · `cancelled`
    status: str
    name: str
    at: datetime
    person: Person = field(default_factory=Person)
    list_price: Decimal | None = None
    discount_name: str | None = None
    discount_amount: Decimal | None = None


@dataclass(slots=True)
class Summary:
    countries: list[CountrySums]
    approved: list[Approved]
    withdrawals: list[WithdrawalLine]
    subscriptions: list[SubscriptionLine]
    rejected: list[Approved] = field(default_factory=list)


async def _request_lines(
    session: AsyncSession, countries: list[CountryCode], status: PaymentRequestStatus, include_test: bool
) -> list[Approved]:
    """**آخرُ الطلبات بحالةٍ واحدة** (المعتمدة أو المرفوضة) — بتفاصيل صاحبها والخطّة والخصم."""
    stamp = func.coalesce(PaymentRequest.reviewed_at, PaymentRequest.updated_at)
    rows = (await session.execute(
        select(PaymentRequest, PayMethod.name, User)
        .join(PayMethod, PayMethod.id == PaymentRequest.provider_id).join(User, User.id == PaymentRequest.user_id)
        .where(PaymentRequest.country_code.in_(countries), PaymentRequest.status == status, _real_user_row(include_test))
        .order_by(stamp.desc()).limit(RECENT_ROWS)
    )).all()
    names = await _plans(session, [row[0] for row in rows])
    discounts = await _sub_discounts(session, {row[0].subscription_id for row in rows if row[0].subscription_id is not None})
    out: list[Approved] = []
    for request, method_name, user in rows:
        discount_name, discount_amount = discounts.get(request.subscription_id, (None, None)) if request.subscription_id else (None, None)
        amount = request.credited_amount if status is PaymentRequestStatus.APPROVED and request.credited_amount else request.amount
        out.append(Approved(
            id=str(request.id), country=request.country_code, currency=currency_for_country(request.country_code),
            amount=Decimal(amount), method=method_name, purpose=_purpose(request), name=_first(user.name),
            at=request.reviewed_at or request.updated_at, person=_person(user, _role_of_owner(request.owner_type, user)),
            plan=_plan_of(request, names), status=request.status.value, discount_name=discount_name,
            discount_amount=discount_amount,
            reason=request.rejection_reason if status is PaymentRequestStatus.REJECTED else None,
        ))
    return out


async def summary(
    session: AsyncSession, held: frozenset[AdminPermission], *, now: datetime | None = None, include_test: bool = False,
    only: CountryCode | None = None,
) -> Summary:
    now = now or datetime.now(UTC)
    countries = _countries(held, only)
    approved_at = func.coalesce(PaymentRequest.reviewed_at, PaymentRequest.updated_at)
    credited = func.coalesce(PaymentRequest.credited_amount, PaymentRequest.amount)
    sums: list[CountrySums] = []
    for country in countries:
        row = CountrySums(country=country, currency=currency_for_country(country))
        start = await _day_start(session, country, now)
        week_start = start - timedelta(days=WEEK_DAYS - 1)
        for since, tally in ((start, row.today), (week_start, row.week)):
            count, total = (await session.execute(
                select(func.count(), func.sum(credited)).where(
                    PaymentRequest.country_code == country, PaymentRequest.status == PaymentRequestStatus.APPROVED,
                    approved_at >= since, _real(PaymentRequest.user_id, include_test),
                )
            )).one()
            tally.add(count, total)
        sums.append(row)

    approved = await _request_lines(session, countries, PaymentRequestStatus.APPROVED, include_test)
    rejected = await _request_lines(session, countries, PaymentRequestStatus.REJECTED, include_test)

    withdrawals = [
        WithdrawalLine(id=str(request.id), country=user.country_code, currency=currency_for_country(user.country_code),
                       amount=request.amount, status=request.status.value, name=_first(user.name), at=request.created_at,
                       person=_person(user, CAPTAIN), method=request.method.value)
        for request, user in (await session.execute(
            select(WithdrawalRequest, User).join(Driver, Driver.id == WithdrawalRequest.driver_id)
            .join(User, User.id == Driver.user_id)
            .where(User.country_code.in_(countries), _real_user_row(include_test))
            .order_by(WithdrawalRequest.created_at.desc()).limit(RECENT_ROWS)
        )).all()
    ]

    subscriptions: list[SubscriptionLine] = []
    for sub, plan, user, offer_name in (await session.execute(
        select(DriverSubscription, SubscriptionPlan, User, SubscriptionOffer.name)
        .join(SubscriptionPlan, SubscriptionPlan.id == DriverSubscription.plan_id)
        .join(Driver, Driver.id == DriverSubscription.driver_id).join(User, User.id == Driver.user_id)
        .outerjoin(SubscriptionOffer, SubscriptionOffer.id == DriverSubscription.offer_id)
        .where(SubscriptionPlan.country_code.in_(countries), _real_user_row(include_test))
        .order_by(DriverSubscription.created_at.desc()).limit(RECENT_ROWS)
    )).all():
        status = sub.status.value
        if status == SubscriptionStatus.ACTIVE.value and not sub.is_permanent and sub.expires_at <= now:
            status = SubscriptionStatus.EXPIRED.value
        discount_name, discount_amount = _discount_of(sub, offer_name)
        subscriptions.append(SubscriptionLine(
            id=str(sub.id), country=plan.country_code, currency=currency_for_country(plan.country_code),
            amount=sub.amount_paid, plan=plan.name, method=sub.payment_method.value, status=status,
            name=_first(user.name), at=sub.created_at, person=_person(user, CAPTAIN),
            list_price=sub.list_price if sub.list_price else None, discount_name=discount_name, discount_amount=discount_amount,
        ))

    await _with_photos(session, [
        line.person for line in [*approved, *withdrawals, *subscriptions, *rejected] if getattr(line, "person", None) is not None
    ])
    return Summary(countries=sums, approved=approved, withdrawals=withdrawals, subscriptions=subscriptions, rejected=rejected)
