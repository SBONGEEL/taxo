"""**بطاقةُ المال في الرئيسية، وزرُّ «المالية» بعدّاده** (إضافةُ المالك ١٨/١٢ إلى أمر كليك).

**عرضٌ وتنبيهٌ فقط** — «لا تغيّر أيَّ مبلغٍ أو حالةِ دفعةٍ أو منطقِ اعتماد»: كلُّ ما هنا `SELECT`، ولا صفَّ يُكتب.

* **قيد المراجعة**: دفعاتٌ يدويّةٌ تنتظر الاعتماد (كليك، تحويل، كاش، وأيُّ طريقةٍ بلا وسيط) · طلباتُ الشحن بالقناة القديمة ·
  ودفعاتُ كليك القديمة («حوّلتُ») — **عددُها ومجموعُها**.
* **طلباتُ السحب المعلّقة** · **طلباتُ الاشتراك المعلّقة** (دفعةُ اشتراكٍ يدويّة، أو «حوّلتُ» القديمة لاشتراك).
* **المعتمدُ اليوم** بيومِ كلِّ دولةٍ وعملتِها، **وآخرُ خمسِ دفعاتٍ اعتُمدت اليوم** باسمٍ مختصرٍ لا رقم.
* **ونطاقُ الموظّف**: من حُصر في دولةٍ لا يرى غيرَها (`permissions.allowed_countries`).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import STORAGE_STEP, currency_for_country
from app.models.driver import Driver
from app.models.enums import (
    AdminPermission,
    CountryCode,
    Currency,
    PaymentProvider,
    PaymentRequestPurpose,
    PaymentRequestStatus,
    ProviderOrderPurpose,
    ProviderOrderStatus,
    SubscriptionStatus,
    TopupRequestStatus,
    WithdrawalStatus,
)
from app.models.payment_request import PaymentRequest, PayMethod
from app.models.provider_order import ProviderOrder
from app.models.subscription import DriverSubscription, SubscriptionPlan
from app.models.user import User
from app.models.wallet import WalletTopupRequest, WithdrawalRequest
from app.services import permissions, stats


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
class Approved:
    id: str
    country: CountryCode
    currency: Currency
    amount: Decimal
    method: str
    purpose: str
    name: str
    at: datetime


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


async def queue(session: AsyncSession, held: frozenset[AdminPermission], *, limit: int = 200) -> list[Waiting]:
    """**صفحةُ الطلبات الماليّة مرتّبةً بالأقدم** (إضافةُ المالك ١٨/١٢) — قراءةٌ وحدَها؛ والضغطُ في اللوحة يفتح صفحةَ كلِّ نوع."""
    scope = permissions.allowed_countries(held)
    countries = [c for c in CountryCode if scope is None or c.value in scope]
    out: list[Waiting] = []
    for request, code, method_name, user_name in (await session.execute(
        select(PaymentRequest, PayMethod.code, PayMethod.name, User.name)
        .join(PayMethod, PayMethod.id == PaymentRequest.provider_id).join(User, User.id == PaymentRequest.user_id)
        .where(PaymentRequest.country_code.in_(countries), PaymentRequest.status == PaymentRequestStatus.PENDING,
               PayMethod.integration.is_(None))
        .order_by(PaymentRequest.created_at).limit(limit)
    )).all():
        what = ("اشتراك" if request.purpose is PaymentRequestPurpose.SUBSCRIPTION
                else "باقة" if request.package_plan_id is not None else "شحن محفظة")
        out.append(Waiting(
            type="cliq" if code == "cliq" else "transfer" if code == "baridimob" else "payment_request",
            id=str(request.id), country=request.country_code, currency=currency_for_country(request.country_code),
            amount=request.amount, label=f"{what} · {method_name}", name=_first(user_name), at=request.created_at,
        ))
    for request, user in (await session.execute(
        select(WithdrawalRequest, User).join(Driver, Driver.id == WithdrawalRequest.driver_id).join(User, User.id == Driver.user_id)
        .where(User.country_code.in_(countries), WithdrawalRequest.status == WithdrawalStatus.PENDING)
        .order_by(WithdrawalRequest.created_at).limit(limit)
    )).all():
        out.append(Waiting(type="withdrawal", id=str(request.id), country=user.country_code,
                           currency=currency_for_country(user.country_code), amount=request.amount, label="طلب سحب",
                           name=_first(user.name), at=request.created_at))
    for request, user in (await session.execute(
        select(WalletTopupRequest, User).join(User, User.id == WalletTopupRequest.owner_id)
        .where(User.country_code.in_(countries), WalletTopupRequest.status == TopupRequestStatus.PENDING)
        .order_by(WalletTopupRequest.created_at).limit(limit)
    )).all():
        out.append(Waiting(type="topup_request", id=str(request.id), country=user.country_code,
                           currency=currency_for_country(user.country_code), amount=request.amount, label="طلب شحن",
                           name=_first(user.name), at=request.created_at))
    for order, user in (await session.execute(
        select(ProviderOrder, User).join(User, User.id == ProviderOrder.user_id).where(
            ProviderOrder.country_code.in_(countries), ProviderOrder.provider == PaymentProvider.CLIQ_ACQUIRER,
            ProviderOrder.status == ProviderOrderStatus.CREATED,
        ).order_by(ProviderOrder.created_at).limit(limit)
    )).all():
        out.append(Waiting(type="claim", id=str(order.id), country=order.country_code, currency=currency_for_country(order.country_code),
                           amount=order.amount,
                           label="اشتراك · كليك (القديم)" if order.purpose is ProviderOrderPurpose.SUBSCRIPTION else "كليك (القديم)",
                           name=_first(user.name), at=order.created_at))
    out.sort(key=lambda item: item.at)
    return out[:limit]


def _first(name: str | None) -> str:
    return (name or "").strip().split(" ")[0][:16] if (name or "").strip() else ""


async def _day_start(session: AsyncSession, country: CountryCode, now: datetime) -> datetime:
    zone = await stats._zone(session, country)
    local = now.astimezone(zone)
    return datetime(local.year, local.month, local.day, tzinfo=zone).astimezone(UTC)


async def board(session: AsyncSession, held: frozenset[AdminPermission], *, now: datetime | None = None) -> Board:
    now = now or datetime.now(UTC)
    scope = permissions.allowed_countries(held)
    countries = [c for c in CountryCode if scope is None or c.value in scope]
    out: list[CountryBoard] = []
    recent: list[Approved] = []
    manual = PayMethod.integration.is_(None)
    for country in countries:
        row = CountryBoard(country=country, currency=currency_for_country(country))
        # **الدفعاتُ اليدويّةُ قيد المراجعة** — بغرضها
        for purpose, count, total in (await session.execute(
            select(PaymentRequest.purpose, func.count(), func.sum(PaymentRequest.amount))
            .join(PayMethod, PayMethod.id == PaymentRequest.provider_id)
            .where(PaymentRequest.country_code == country, PaymentRequest.status == PaymentRequestStatus.PENDING, manual)
            .group_by(PaymentRequest.purpose)
        )).all():
            row.pending_payments.add(count, total)
            if purpose is PaymentRequestPurpose.SUBSCRIPTION:
                row.pending_subscriptions.add(count, total)
        row.pending_cliq = int(await session.scalar(
            select(func.count()).select_from(PaymentRequest).join(PayMethod, PayMethod.id == PaymentRequest.provider_id)
            .where(PaymentRequest.country_code == country, PaymentRequest.status == PaymentRequestStatus.PENDING, manual,
                   PayMethod.code == "cliq")
        ) or 0)
        # **القناتان القديمتان**: طلبُ شحنٍ ينتظر، و«حوّلتُ» بكليك (اشتراكٌ أو مستحقّات)
        count, total = (await session.execute(
            select(func.count(), func.sum(WalletTopupRequest.amount)).join(User, User.id == WalletTopupRequest.owner_id)
            .where(User.country_code == country, WalletTopupRequest.status == TopupRequestStatus.PENDING)
        )).one()
        row.pending_payments.add(count, total)
        for purpose, count, total in (await session.execute(
            select(ProviderOrder.purpose, func.count(), func.sum(ProviderOrder.amount)).where(
                ProviderOrder.country_code == country, ProviderOrder.provider == PaymentProvider.CLIQ_ACQUIRER,
                ProviderOrder.status == ProviderOrderStatus.CREATED,
            ).group_by(ProviderOrder.purpose)
        )).all():
            row.pending_payments.add(count, total)
            if purpose is ProviderOrderPurpose.SUBSCRIPTION:
                row.pending_subscriptions.add(count, total)
        count, total = (await session.execute(
            select(func.count(), func.sum(WithdrawalRequest.amount))
            .join(Driver, Driver.id == WithdrawalRequest.driver_id).join(User, User.id == Driver.user_id)
            .where(User.country_code == country, WithdrawalRequest.status == WithdrawalStatus.PENDING)
        )).one()
        row.pending_withdrawals.add(count, total)
        # **المعتمدُ اليوم** بيوم الدولة — دفعاتُ النظام الجديد كلُّها (يدويّةً ووسيطاً)
        start = await _day_start(session, country, now)
        approved_at = func.coalesce(PaymentRequest.reviewed_at, PaymentRequest.updated_at)
        count, total = (await session.execute(
            select(func.count(), func.sum(func.coalesce(PaymentRequest.credited_amount, PaymentRequest.amount))).where(
                PaymentRequest.country_code == country, PaymentRequest.status == PaymentRequestStatus.APPROVED, approved_at >= start,
            )
        )).one()
        row.approved_today.add(count, total)
        for request, method_name, user_name in (await session.execute(
            select(PaymentRequest, PayMethod.name, User.name)
            .join(PayMethod, PayMethod.id == PaymentRequest.provider_id).join(User, User.id == PaymentRequest.user_id)
            .where(PaymentRequest.country_code == country, PaymentRequest.status == PaymentRequestStatus.APPROVED, approved_at >= start)
            .order_by(approved_at.desc()).limit(5)
        )).all():
            recent.append(Approved(
                id=str(request.id), country=country, currency=row.currency,
                amount=Decimal(request.credited_amount or request.amount), method=method_name,
                purpose="اشتراك" if request.purpose is PaymentRequestPurpose.SUBSCRIPTION
                else "باقة" if request.package_plan_id is not None else "شحن محفظة",
                name=_first(user_name), at=request.reviewed_at or request.updated_at,
            ))
        out.append(row)
    recent.sort(key=lambda item: item.at, reverse=True)
    return Board(countries=out, recent=recent[:5])


# ═════════════════════════ ملخّصُ صفحة «المالية» (أمرُ المالك ١٨/١٢ الثاني: «الصفحةُ لا تكون فارغة»)
#
# **قراءةٌ وحدَها كبقيّة الملف** — لكلِّ دولةٍ في نطاق الموظّف: المعتمدُ اليوم وفي آخر سبعة أيّامٍ بيومها وعملتها، وآخرُ الدفعات المعتمدة
# (أيَّ يوم)، وآخرُ طلبات السحب بحالتها، وآخرُ الاشتراكات. **والاسمُ الأوّلُ وحدَه** كبقيّة الصفحة، لا رقمَ ولا هاتف.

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


@dataclass(slots=True)
class Summary:
    countries: list[CountrySums]
    approved: list[Approved]
    withdrawals: list[WithdrawalLine]
    subscriptions: list[SubscriptionLine]


def _purpose(request: PaymentRequest) -> str:
    return ("اشتراك" if request.purpose is PaymentRequestPurpose.SUBSCRIPTION
            else "باقة" if request.package_plan_id is not None else "شحن محفظة")


async def summary(session: AsyncSession, held: frozenset[AdminPermission], *, now: datetime | None = None) -> Summary:
    now = now or datetime.now(UTC)
    scope = permissions.allowed_countries(held)
    countries = [c for c in CountryCode if scope is None or c.value in scope]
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
                    approved_at >= since,
                )
            )).one()
            tally.add(count, total)
        sums.append(row)

    approved = [
        Approved(id=str(request.id), country=request.country_code, currency=currency_for_country(request.country_code),
                 amount=Decimal(request.credited_amount or request.amount), method=method_name, purpose=_purpose(request),
                 name=_first(user_name), at=request.reviewed_at or request.updated_at)
        for request, method_name, user_name in (await session.execute(
            select(PaymentRequest, PayMethod.name, User.name)
            .join(PayMethod, PayMethod.id == PaymentRequest.provider_id).join(User, User.id == PaymentRequest.user_id)
            .where(PaymentRequest.country_code.in_(countries), PaymentRequest.status == PaymentRequestStatus.APPROVED)
            .order_by(approved_at.desc()).limit(RECENT_ROWS)
        )).all()
    ]

    withdrawals = [
        WithdrawalLine(id=str(request.id), country=user.country_code, currency=currency_for_country(user.country_code),
                       amount=request.amount, status=request.status.value, name=_first(user.name), at=request.created_at)
        for request, user in (await session.execute(
            select(WithdrawalRequest, User).join(Driver, Driver.id == WithdrawalRequest.driver_id)
            .join(User, User.id == Driver.user_id)
            .where(User.country_code.in_(countries))
            .order_by(WithdrawalRequest.created_at.desc()).limit(RECENT_ROWS)
        )).all()
    ]

    subscriptions: list[SubscriptionLine] = []
    for sub, plan, user in (await session.execute(
        select(DriverSubscription, SubscriptionPlan, User)
        .join(SubscriptionPlan, SubscriptionPlan.id == DriverSubscription.plan_id)
        .join(Driver, Driver.id == DriverSubscription.driver_id).join(User, User.id == Driver.user_id)
        .where(SubscriptionPlan.country_code.in_(countries))
        .order_by(DriverSubscription.created_at.desc()).limit(RECENT_ROWS)
    )).all():
        status = sub.status.value
        if status == SubscriptionStatus.ACTIVE.value and not sub.is_permanent and sub.expires_at <= now:
            status = SubscriptionStatus.EXPIRED.value
        subscriptions.append(SubscriptionLine(
            id=str(sub.id), country=plan.country_code, currency=currency_for_country(plan.country_code),
            amount=sub.amount_paid, plan=plan.name, method=sub.payment_method.value, status=status,
            name=_first(user.name), at=sub.created_at,
        ))

    return Summary(countries=sums, approved=approved, withdrawals=withdrawals, subscriptions=subscriptions)
