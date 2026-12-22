"""**«نقاطُ الهدايا» ومتجرُ الهدايا** (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس، «ثانياً»؛ `design/REWARDS-PLAN.md`؛ النموذج `models/gift_points.py`).

**ثلاثُ قواعدَ تحكم كلَّ ما هنا**:

1. **الصرفُ لا يتجاوز صندوقَ الدولة أبداً**: الصندوقُ = نسبتُها (١٠٪ افتراضاً) من دخل TAXO الفعليّ في الشهر السابق (الاشتراكات + صافي
   العمولة، بالاستعلامات نفسِها التي ترسم «الحسابات»)، أو ميزانيةُ الإطلاق إن كانت أكبر — مقسوماً ركّاباً وكباتن. **وكلُّ استبدالٍ
   يُقاس على ما بقي من حصّة دوره تحت قفل صندوق الدولة**، وما زاد «نفدت لهذا الشهر».
2. **لا نقطةَ قبل أن تثبت**: الرحلةُ مكتملةٌ ومدفوعة (دفعةٌ مؤكَّدة) وغيرُ تجريبيّة وفوق مسافة الدولة، **والإحالةُ بعد أوّل رحلةٍ ناجحةٍ
   للصديق** بشروطها؛ **وكلُّ كسبٍ لا يُصرف قبل أيّام الحجز** (`available_at`).
3. **النقاطُ لا تنتهي ما دام صاحبُها نشطاً**: تنتهي بعد أشهر الخمول (بلا رحلةٍ راكباً أو كابتناً)، وتُعرض قبلها بأيّام التنبيه في «نقاطي».

**ترتيبُ الأقفال في الاستبدال** (`docs/rules/CODE-RULES.md`): قفلُ نقاط المستخدم الاستشاريّ ← قفلُ صندوق الدولة الاستشاريّ ← صفُّ الهدية
(`FOR UPDATE`، لكميّة الشهر) ← قفلُ رقم دفعة البطاقات (`taxo_cards.create_batch`). **ولا محفظةَ تُمسّ هنا**: شحنُ بطاقة الهدية بابُ
البطاقات القائمُ نفسُه (`taxo_cards.redeem`) حين يضغط صاحبُها «اشحن محفظتي الآن».
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import String, and_, cast, exists, func, select, text, true
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, Conflict, InvalidInput, InvalidStatusTransition, NotFound, PermissionDenied
from app.models.driver import Driver
from app.models.enums import (
    AuditAction, CountryCode, FeatureKey, PaymentMethod, PaymentStatus, RideStatus, TaxoCardStatus, WalletOwnerType,
)
from app.models.feature_flag import FeatureFlag
from app.models.gift_points import (
    AUDIENCES,
    GiftCategory,
    GiftOrder,
    GiftPointsAlert,
    GiftPointsEntry,
    GiftPointsFreeze,
    GiftPointsSetting,
    GiftProduct,
)
from app.models.payment import Payment
from app.models.referral import Referral
from app.models.ride import Ride
from app.models.taxo_card import CardDenomination, TaxoCard
from app.models.user import User
from app.services import audit, settings_service, stats, test_accounts
from app.core.currency import round_to_currency
from app.services.pricing import currency_for_country

ROLES = ("rider", "captain")
#: **كم يُنظر خلفاً في كلِّ كنس** — الكنسُ كلَّ عشر دقائق، والنافذةُ تغطّي انقطاعاً طويلاً، والمفتاحُ الفريدُ يمنع التكرار
SWEEP_WINDOW = timedelta(days=3)
CARD_LIFETIME = timedelta(days=365)
#: **التنبيهُ على بيع الرموز**: من حصل على هذا العدد من البطاقات في ٣٠ يوماً وشُحن أكثرُها في محافظ غيره
RESALE_CARDS = 3


class GiftPointsDisabled(AppError):
    status_code = 403
    code = "gift_points_disabled"
    message = "نقاطُ الهدايا غيرُ متاحةٍ في بلدك الآن"


class GiftUnavailable(Conflict):
    code = "gift_unavailable"
    message = "هذه الهديةُ غيرُ متاحةٍ الآن"


class NotEnoughPoints(Conflict):
    code = "not_enough_points"
    message = "نقاطُك لا تكفي لهذه الهدية"


class FundExhausted(Conflict):
    code = "gift_fund_exhausted"
    message = "نفدت لهذا الشهر"


class PointsFrozen(PermissionDenied):
    code = "gift_points_frozen"
    message = "نقاطُك موقوفةٌ مؤقّتاً — تواصل مع الدعم"


def _now() -> datetime:
    return datetime.now(UTC)


# ═════════════════════════════════════════════════════ الإعدادات والمفتاح


#: **نسبةُ النقاط للعملة** — الأردنُّ ٧٥٠ للدينار (تعديلُ المالك ١٦/١٢)، والباقيتان من اللوحة
DEFAULT_POINTS_PER_UNIT = {CountryCode.JO: 750}
#: **أقسامُ المتجر المبدئيّة** — كالترحيلة `0237` حرفاً
DEFAULT_CATEGORIES = (
    ("phones", "هواتف", "both", 1),
    ("accessories", "سماعات وإكسسوارات", "both", 2),
    ("car_tools", "أدوات السيارة", "captain", 3),
    ("taxo_cards", "بطاقات TAXO", "both", 4),
    ("store_cars", "سيارات المتجر", "captain", 5),
)


async def settings_for(session: AsyncSession, country: CountryCode) -> GiftPointsSetting:
    row = await session.scalar(select(GiftPointsSetting).where(GiftPointsSetting.country_code == country))
    if row is None:
        # **الترحيلةُ تبذر الدولَ الثلاث** — ودولةٌ بلا إعدادٍ تأخذ قيمَ الخطّة وأقسامَها المبدئيّة (إضافةٌ لا تعديل)
        row = GiftPointsSetting(country_code=country, points_per_unit=DEFAULT_POINTS_PER_UNIT.get(country))
        session.add(row)
        has_categories = await session.scalar(select(exists().where(GiftCategory.country_code == country)))
        if not has_categories:
            for slug, name, audience, sort in DEFAULT_CATEGORIES:
                session.add(GiftCategory(country_code=country, name=name, audience=audience, sort=sort, slug=slug, is_hidden=False))
        await session.flush()
        await session.refresh(row)
    return row


async def enabled(session: AsyncSession, country: CountryCode) -> bool:
    return await settings_service.is_feature_enabled(session, country, FeatureKey.GIFT_POINTS_ENABLED)


async def require_enabled(session: AsyncSession, country: CountryCode) -> None:
    if not await enabled(session, country):
        raise GiftPointsDisabled()


async def counting_since(session: AsyncSession, country: CountryCode) -> datetime | None:
    """**النقاطُ تبدأ العدَّ لحظةَ التشغيل** — وقتُ آخر تغييرٍ لصفِّ المفتاح المشتعل؛ ولا كسبَ عن رحلةٍ قبله."""
    row = await session.scalar(
        select(FeatureFlag).where(
            FeatureFlag.country_code == country, FeatureFlag.feature_key == FeatureKey.GIFT_POINTS_ENABLED.value
        )
    )
    return row.updated_at if row is not None and row.enabled else None


EDITABLE = (
    "points_per_unit", "fund_percent", "rider_share_percent", "launch_budget", "rider_points_per_ride", "captain_points_per_ride",
    "referral_points", "package_points", "hold_days", "daily_points_cap", "same_pair_daily_cap", "min_ride_km", "monthly_referral_cap",
    "monthly_card_cap", "inactivity_months", "warning_days", "welcome_points",
)


async def save_settings(session: AsyncSession, country: CountryCode, values: dict[str, Any], *, actor: User) -> GiftPointsSetting:
    row = await settings_for(session, country)
    changes: dict[str, list] = {}
    for key in EDITABLE:
        if key not in values:
            continue
        new = values[key]
        if key == "welcome_points" and new is None:
            # **غيابُه = «كما هو»** — لوحةٌ أقدمُ لا تعرف الحقل لا تُطفئه (`SettingsIn.welcome_points`)
            continue
        old = getattr(row, key)
        if new != old:
            changes[key] = [str(old) if old is not None else None, str(new) if new is not None else None]
            setattr(row, key, new)
    if changes:
        await session.flush()
        await audit.record(
            session, actor=actor, action=AuditAction.UPDATE, entity_type="gift_points_settings", entity_id=row.id,
            details={"country_code": country.value}, changes=changes,
        )
    return row


async def settings_history(session: AsyncSession, country: CountryCode, *, limit: int = 20) -> list[tuple[datetime, dict[str, Any]]]:
    """**ما كانت عليه الإعداداتُ قبل كلِّ تعديل** (الأحدثُ أوّلاً) — تُبنى من قيود التدقيق نفسِها (`changes`: القديمُ والجديد) رجوعاً من
    الحاليّ، لتقارن «حاسبةُ الهدايا» أيَّ حالٍ سابقةٍ بالحاليّ. لا تخزينَ ثانٍ: ما لم يُدقَّق لا يُعرض."""
    from app.models.audit import AdminAuditLog

    row = await settings_for(session, country)
    logs = (
        await session.scalars(
            select(AdminAuditLog)
            .where(AdminAuditLog.entity_type == "gift_points_settings", AdminAuditLog.entity_id == row.id)
            .order_by(AdminAuditLog.created_at.desc())
            .limit(limit)
        )
    ).all()
    values: dict[str, Any] = {key: getattr(row, key) for key in EDITABLE}
    out: list[tuple[datetime, dict[str, Any]]] = []
    for log in logs:
        changes = (log.details or {}).get("changes") or {}
        if not changes:
            continue
        values = dict(values)
        for key, pair in changes.items():
            if key in values and isinstance(pair, list) and pair:
                values[key] = pair[0]
        out.append((log.created_at, values))
    return out


# ═════════════════════════════════════════════════════ الشهر والصندوق


async def month_window(session: AsyncSession, country: CountryCode, now: datetime, *, back: int = 0) -> tuple[datetime, datetime]:
    """**شهرُ الدولة بتقويمها** — [أوّلُه، أوّلُ ما بعده) بالتوقيت العالميّ؛ و`back=1` الشهرُ السابق."""
    zone = await stats._zone(session, country)
    local = now.astimezone(zone)
    year, month = local.year, local.month - back
    while month < 1:
        month += 12
        year -= 1
    start = datetime(year, month, 1, tzinfo=zone)
    end = datetime(year + (month == 12), month % 12 + 1, 1, tzinfo=zone)
    return start.astimezone(UTC), end.astimezone(UTC)


async def revenue(session: AsyncSession, country: CountryCode, start: datetime, end: datetime) -> Decimal:
    """**دخلُ TAXO الفعليّ** = الاشتراكاتُ المباعة + صافي العمولة — **باستعلامات «الحسابات» نفسِها** فلا يفترق الرقمان."""
    from app.services import finance_summary as fs

    scope = fs.Scope(
        country=country, currency=currency_for_country(country), zone=await stats._zone(session, country),
        period=fs.CUSTOM, from_at=start, to_at=end, now=_now(),
    )
    subs = fs._subscriptions(scope).subquery()
    commission = fs._commission_net(scope).subquery()
    total = Decimal(await session.scalar(select(func.coalesce(func.sum(subs.c.amount), 0))) or 0)
    total += Decimal(await session.scalar(select(func.coalesce(func.sum(commission.c.amount), 0))) or 0)
    return total


@dataclass(slots=True)
class Fund:
    revenue: Decimal
    total: Decimal
    share: dict[str, Decimal]
    spent: dict[str, Decimal]

    def left(self, role: str) -> Decimal:
        return max(self.share[role] - self.spent[role], Decimal("0"))


async def spent(session: AsyncSession, country: CountryCode, start: datetime, end: datetime) -> dict[str, Decimal]:
    rows = await session.execute(
        select(GiftOrder.role, func.coalesce(func.sum(GiftOrder.cost_value), 0))
        .where(
            GiftOrder.country_code == country, GiftOrder.created_at >= start, GiftOrder.created_at < end,
            GiftOrder.status != "cancelled",
        )
        .group_by(GiftOrder.role)
    )
    out = {role: Decimal("0") for role in ROLES}
    for role, amount in rows.all():
        out[role] = Decimal(amount)
    return out


async def fund_for(session: AsyncSession, country: CountryCode, now: datetime | None = None) -> Fund:
    now = now or _now()
    setting = await settings_for(session, country)
    prev_start, prev_end = await month_window(session, country, now, back=1)
    start, end = await month_window(session, country, now)
    income = await revenue(session, country, prev_start, prev_end)
    currency = currency_for_country(country)
    # **خطوةُ المال من بيتها** (`core/currency.round_to_currency`) — خاناتُ عملة الدولة لا ثلاثٌ مكتوبةٌ هنا
    by_percent = round_to_currency(income * setting.fund_percent / Decimal(100), currency)
    total = max(by_percent, setting.launch_budget)
    rider = round_to_currency(total * setting.rider_share_percent / Decimal(100), currency)
    return Fund(revenue=income, total=total, share={"rider": rider, "captain": total - rider}, spent=await spent(session, country, start, end))


# ═════════════════════════════════════════════════════ الرصيد


@dataclass(slots=True)
class Balance:
    available: int
    pending: int


async def balance(session: AsyncSession, user_id: uuid.UUID, now: datetime | None = None) -> Balance:
    now = now or _now()
    row = (
        await session.execute(
            select(
                func.coalesce(func.sum(GiftPointsEntry.points).filter(GiftPointsEntry.available_at <= now), 0),
                func.coalesce(func.sum(GiftPointsEntry.points).filter(GiftPointsEntry.available_at > now), 0),
            ).where(GiftPointsEntry.user_id == user_id)
        )
    ).one()
    return Balance(available=int(row[0]), pending=int(row[1]))


async def is_frozen(session: AsyncSession, user_id: uuid.UUID) -> bool:
    return bool(
        await session.scalar(
            select(exists().where(GiftPointsFreeze.user_id == user_id, GiftPointsFreeze.lifted_at.is_(None)))
        )
    )


async def last_activity(session: AsyncSession, user_id: uuid.UUID) -> datetime | None:
    """**آخرُ رحلةٍ مكتملة** راكباً أو كابتناً — ومنها تُحسب صلاحيةُ النقاط."""
    as_rider = select(func.max(Ride.completed_at)).where(Ride.rider_id == user_id, Ride.status == RideStatus.COMPLETED)
    as_driver = (
        select(func.max(Ride.completed_at))
        .join(Driver, Driver.id == Ride.driver_id)
        .where(Driver.user_id == user_id, Ride.status == RideStatus.COMPLETED)
    )
    values = [await session.scalar(as_rider), await session.scalar(as_driver)]
    values = [value for value in values if value is not None]
    return max(values) if values else None


async def _activity_anchor(session: AsyncSession, user_id: uuid.UUID) -> datetime | None:
    """**ما تُعدّ منه أشهرُ الخمول**: آخرُ رحلة، أو أوّلُ قيدٍ لمن لم يركب بعدُ (دمجٌ أو إحالة)."""
    last = await last_activity(session, user_id)
    if last is not None:
        return last
    return await session.scalar(select(func.min(GiftPointsEntry.created_at)).where(GiftPointsEntry.user_id == user_id))


def _add_months(moment: datetime, months: int) -> datetime:
    month = moment.month - 1 + months
    year = moment.year + month // 12
    month = month % 12 + 1
    day = min(moment.day, [31, 29 if year % 4 == 0 and (year % 100 or year % 400 == 0) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1])
    return moment.replace(year=year, month=month, day=day)


# ═════════════════════════════════════════════════════ ما يراه المستخدم


def _audience_ok(audience: str, role: str) -> bool:
    return audience == "both" or audience == role


async def require_role(session: AsyncSession, user: User, role: str) -> Driver | None:
    """**الدورُ يعلنه التطبيق** (كما المحفظة) ويُفحص: الكابتنُ له صفُّ كابتن، والراكبُ له دورُ الراكب."""
    if role not in ROLES:
        raise InvalidInput("الدورُ غيرُ معروف", field="role")
    if role == "captain":
        driver = await session.scalar(select(Driver).where(Driver.user_id == user.id))
        if driver is None:
            raise PermissionDenied("هذا الحسابُ ليس كابتناً")
        return driver
    from app.models.enums import UserRole

    if not user.has_role(UserRole.RIDER):
        raise PermissionDenied("هذا الحسابُ ليس راكباً")
    return None


async def _month_counts(session: AsyncSession, product_ids: list[uuid.UUID], start: datetime, end: datetime) -> dict[uuid.UUID, int]:
    if not product_ids:
        return {}
    rows = await session.execute(
        select(GiftOrder.product_id, func.count())
        .where(
            GiftOrder.product_id.in_(product_ids), GiftOrder.created_at >= start, GiftOrder.created_at < end,
            GiftOrder.status != "cancelled",
        )
        .group_by(GiftOrder.product_id)
    )
    return {pid: count for pid, count in rows.all()}


async def _card_points(session: AsyncSession, product: GiftProduct, setting: GiftPointsSetting) -> tuple[int | None, Decimal | None]:
    """**نقاطُ بطاقة TAXO = قيمتُها × نسبةُ الدولة** (٧٥٠ للدينار في الأردن) — وبلا نسبةٍ أو بفئةٍ معطَّلةٍ لا تُطلب."""
    denomination = await session.get(CardDenomination, product.denomination_id) if product.denomination_id else None
    if denomination is None or not denomination.is_active or setting.points_per_unit is None:
        return None, None
    return int((denomination.amount * setting.points_per_unit).to_integral_value()), denomination.amount


async def _plan_points(session: AsyncSession, product: GiftProduct, setting: GiftPointsSetting) -> tuple[int | None, Decimal | None]:
    """**نقاطُ بطاقة الاشتراك = سعرُ الخطّة × نسبةُ الدولة** (قرارُ المالك ١٧/١٢: يوميّ ٣ د.أ = ٢٬٢٥٠) — وبخطّةٍ معطَّلةٍ أو بلا نسبةٍ «قريباً»."""
    from app.models.subscription import SubscriptionPlan

    plan = await session.get(SubscriptionPlan, product.plan_id) if product.plan_id else None
    if plan is None or not plan.is_active or plan.country_code != product.country_code or setting.points_per_unit is None:
        return None, None
    return int((plan.price * setting.points_per_unit).to_integral_value()), plan.price


def item_points(cost_value: Decimal | None, setting: GiftPointsSetting, stored: int) -> int:
    """**نقاطُ الهديّة العينيّة = كلفتُها × نسبةُ الدولة** (أمرُ المالك ٢٠/١٢: «أسعارُ الهدايا بالنقاط تُحسب من الإعدادات ومتّسقة» — كان الهاتفُ
    ٧٥٬٠٠٠ والبطاقاتُ ٧٥٠ للدينار). **وبلا نسبةٍ أو بكلفةٍ صفر يبقى المكتوبُ عليها.**"""
    if setting.points_per_unit is None or cost_value is None or cost_value <= 0:
        return stored
    return max(int((cost_value * setting.points_per_unit).to_integral_value()), 1)


async def _priced(session: AsyncSession, product: GiftProduct, setting: GiftPointsSetting) -> tuple[int | None, Decimal | None]:
    """**نقاطُ الهدية وكلفتُها** — كلُّها من نسبةٍ واحدة: البطاقتان من قيمتهما الحيّة، والعينيّةُ من كلفتها."""
    if product.kind == "taxo_card":
        return await _card_points(session, product, setting)
    if product.kind == "sub_card":
        return await _plan_points(session, product, setting)
    return item_points(product.cost_value, setting, product.points), product.cost_value


def product_state(
    product: GiftProduct, points: int | None, cost: Decimal | None, left: int, fund: "Fund", role: str
) -> tuple[str, str | None]:
    """**حالُ الهديّة كما يراها المستخدم** (قرارُ المالك ٢٠/١٢):

    * **بكميّةٍ حدّدتها الإدارة**: «متاحة» حتى تنفد الكميّةُ فعلاً **ولو لم يكفِ الصندوق** — الكميّةُ التزامُ المالك؛ و«نفدت» حين تنفد وحدَها.
    * **بلا كميّة**: محكومةٌ بالصندوق — «نفدت لهذا الشهر» حين لا يسع ما بقي من حصّة الدور كلفتَها.
    * «قريباً» لبطاقةٍ بلا نسبةٍ أو بخطّةٍ معطَّلة وحدَها."""
    if points is None:
        return "soon", None
    if product.monthly_quantity > 0:
        return ("available", None) if left > 0 else ("sold_out", "نفدت")
    if fund.left(role) < (cost or Decimal("0")):
        return "sold_out", "نفدت لهذا الشهر"
    return "available", None


@dataclass(slots=True)
class ProductView:
    product: GiftProduct
    points: int | None
    cost_value: Decimal
    left: int
    #: `available` · `soon` (بطاقةٌ بلا نسبة) · `sold_out` (نفدت الكميّةُ المحدّدة، أو الصندوقُ لهديّةٍ بلا كميّة) · `not_eligible` (شرطُ التقييم)
    state: str
    reason: str | None = None
    #: **بكميّةٍ حدّدتها الإدارة** — فيُعرض «بقي N» إن قلّ
    limited: bool = False


@dataclass(slots=True)
class CategoryView:
    category: GiftCategory
    products: list[ProductView] = field(default_factory=list)

    @property
    def soon(self) -> bool:
        return not any(view.state in ("available", "sold_out", "not_eligible") for view in self.products)


async def catalogue(session: AsyncSession, user: User, role: str, now: datetime | None = None) -> list[CategoryView]:
    """**متجرُ دولة المستخدم وحدَها، لدوره** — والقسمُ بلا هديةٍ معروضةٍ «قريباً»، والهديةُ بلا كميّةٍ «قريباً»."""
    now = now or _now()
    country = CountryCode(user.country_code)
    setting = await settings_for(session, country)
    driver = await require_role(session, user, role)
    start, end = await month_window(session, country, now)
    fund = await fund_for(session, country, now)
    categories = list(
        (await session.scalars(
            select(GiftCategory)
            .where(GiftCategory.country_code == country, GiftCategory.is_hidden.is_(False))
            .order_by(GiftCategory.sort, GiftCategory.created_at)
        )).all()
    )
    categories = [c for c in categories if _audience_ok(c.audience, role)]
    products = list(
        (await session.scalars(
            select(GiftProduct)
            .where(GiftProduct.country_code == country, GiftProduct.status == "active")
            .order_by(GiftProduct.sort, GiftProduct.created_at)
        )).all()
    )
    counts = await _month_counts(session, [p.id for p in products], start, end)
    views = {c.id: CategoryView(category=c) for c in categories}
    for product in products:
        if product.category_id not in views or not _audience_ok(product.audience, role):
            continue
        points, cost = await _priced(session, product, setting)
        limited = product.monthly_quantity > 0
        left = max(product.monthly_quantity - counts.get(product.id, 0), 0) if limited else 0
        state, reason = product_state(product, points, cost, left, fund, role)
        if (
            state == "available" and role == "captain" and product.min_captain_rating is not None and driver is not None
            and Decimal(driver.rating_avg or 0) < product.min_captain_rating
        ):
            state, reason = "not_eligible", f"للكباتن بتقييم {product.min_captain_rating} أو أكثر"
        view = ProductView(
            product=product, points=points, cost_value=cost or Decimal("0"), left=left, state=state, reason=reason, limited=limited
        )
        views[product.category_id].products.append(view)
    return list(views.values())


# ═════════════════════════════════════════════════════ الاستبدال


async def _lock_user_points(session: AsyncSession, user_id: uuid.UUID) -> None:
    await session.execute(text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": f"gift_points:{user_id}"})


async def _lock_fund(session: AsyncSession, country: CountryCode) -> None:
    await session.execute(text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": f"gift_fund:{country.value}"})


def _entry(
    *, user_id: uuid.UUID, country: CountryCode, role: str, kind: str, points: int, key: str, available_at: datetime,
    ride_id: uuid.UUID | None = None, order_id: uuid.UUID | None = None, note: str | None = None, created_by: uuid.UUID | None = None,
) -> GiftPointsEntry:
    return GiftPointsEntry(
        user_id=user_id, country_code=country, role=role, kind=kind, points=points, available_at=available_at,
        ride_id=ride_id, order_id=order_id, note=(note or None) and note[:160], idempotency_key=key[:120], created_by=created_by,
    )


async def redeem(session: AsyncSession, *, user: User, role: str, product_id: uuid.UUID) -> GiftOrder:
    """**استبدالُ هدية** — بالترتيب: المفتاح ← الدور ← قفلُ نقاط المستخدم ← التجميد والرصيد ← قفلُ الصندوق ← صفُّ الهدية (الكميّة)
    ← حدُّ البطاقات الشهريّ ← قيدُ الخصم والطلب، **وللبطاقة**: دفعةُ `points` من بطاقةٍ واحدةٍ رمزُها معمًّى حتى يُشحن."""
    country = CountryCode(user.country_code)
    await require_enabled(session, country)
    test_accounts.require_real_money(user, "حسابُ التجربة لا يستبدل هدايا")
    driver = await require_role(session, user, role)
    now = _now()
    await _lock_user_points(session, user.id)
    if await is_frozen(session, user.id):
        raise PointsFrozen()
    setting = await settings_for(session, country)

    await _lock_fund(session, country)
    product = await session.scalar(
        select(GiftProduct).where(GiftProduct.id == product_id).with_for_update().execution_options(populate_existing=True)
    )
    if product is None or product.country_code != country or product.status != "active" or not _audience_ok(product.audience, role):
        raise GiftUnavailable()
    category = await session.get(GiftCategory, product.category_id)
    if category is None or category.is_hidden or not _audience_ok(category.audience, role):
        raise GiftUnavailable()
    points, cost = await _priced(session, product, setting)
    if points is None:
        raise GiftUnavailable("بطاقاتُ TAXO قريباً في بلدك")
    if product.kind == "sub_card":
        # **بطاقةُ الاشتراك للكبتن وحدَه، ولا تُضاف فوق «سفير TAXO»** — يُردّ قبل أن تُخصم نقطة
        if role != "captain" or driver is None:
            raise GiftUnavailable("بطاقةُ الاشتراك للكباتن")
        from app.services import subscriptions

        await subscriptions.require_no_permanent(session, driver.id)
    if (
        role == "captain" and product.min_captain_rating is not None and driver is not None
        and Decimal(driver.rating_avg or 0) < product.min_captain_rating
    ):
        raise GiftUnavailable(f"هذه الهديةُ للكباتن بتقييم {product.min_captain_rating} أو أكثر")

    start, end = await month_window(session, country, now)
    used = (await _month_counts(session, [product.id], start, end)).get(product.id, 0)
    limited = product.monthly_quantity > 0
    if limited:
        # **الكميّةُ التزامُ المالك** (٢٠/١٢): تُصرف حتى تنفد ولو لم يكفِ الصندوق — وصفُّ الهديّة مقفولٌ فلا يأخذ اثنان آخرَ قطعة؛
        # ونفادُها لحظتَها يُردّ **قبل أيِّ خصم**، فتبقى النقاطُ كاملة
        if used >= product.monthly_quantity:
            raise GiftUnavailable("نفدت هذه الهديّةُ للتوّ — نقاطُك كما هي")
    else:
        fund = await fund_for(session, country, now)
        if fund.left(role) < cost:
            raise FundExhausted()
    if product.kind == "taxo_card":
        cards = await session.scalar(
            select(func.count()).select_from(GiftOrder).where(
                GiftOrder.user_id == user.id, GiftOrder.product_kind == "taxo_card", GiftOrder.status != "cancelled",
                GiftOrder.created_at >= start, GiftOrder.created_at < end,
            )
        )
        if cards >= setting.monthly_card_cap:
            raise GiftUnavailable(f"بلغت حدَّ بطاقات TAXO هذا الشهر ({setting.monthly_card_cap})")
    have = (await balance(session, user.id, now)).available
    if have < points:
        raise NotEnoughPoints()

    order = GiftOrder(
        user_id=user.id, country_code=country, role=role, product_id=product.id, product_kind=product.kind,
        product_name=product.name, points=points, cost_value=cost,
        status="delivered" if product.kind in ("taxo_card", "sub_card") else "preparing", status_changed_at=now,
    )
    session.add(order)
    await session.flush()
    session.add(
        _entry(
            user_id=user.id, country=country, role=role, kind="redeem", points=-points, key=f"redeem:{order.id}",
            available_at=now, order_id=order.id, note=product.name,
        )
    )
    if product.kind == "taxo_card":
        order.card_id = await _issue_card(session, user=user, country=country, denomination_id=product.denomination_id)
    if product.kind == "sub_card":
        await _grant_subscription(session, driver=driver, plan_id=product.plan_id, order_id=order.id)
    await session.flush()
    await audit.record(
        session, actor=user, action=AuditAction.CREATE, entity_type="gift_order", entity_id=order.id,
        details={"product": product.name, "points": points, "cost_value": str(cost), "role": role},
    )
    if limited:
        # **تنبيهُ المالك عند كلِّ استبدالٍ من الكميّة المحدّدة** (أمرُ ٢٠/١٢)
        await _alert(
            session, country=country, user_id=user.id, kind="quantity_redeemed", key=f"quantity_redeemed:{order.id}",
            details={"product": product.name, "points": points, "cost_value": str(cost), "left": product.monthly_quantity - used - 1},
        )
    return order


async def _issue_card(session: AsyncSession, *, user: User, country: CountryCode, denomination_id: uuid.UUID) -> uuid.UUID:
    """**بطاقةُ TAXO «هديةَ نقاط»** — دفعةٌ نوعُها `points` من بطاقةٍ واحدة، **ورمزُها معمًّى** حتى يُشحن (كبطاقة الهدية حرفاً)."""
    from app.core.crypto import get_cipher
    from app.services import taxo_cards

    cipher = get_cipher()  # **قبل الدفعة**: لا بطاقةَ تُكتب ثمّ يتعذّر تعميةُ رمزها
    now = _now()
    batch, codes = await taxo_cards.create_batch(
        session, actor=user, country=country, denomination_id=denomination_id, quantity=1, shop_id=None,
        valid_from=now - timedelta(seconds=5), expires_at=now + CARD_LIFETIME, kind="points",
    )
    card = await session.scalar(select(TaxoCard).where(TaxoCard.batch_id == batch.id))
    assert card is not None
    card.code_envelope = cipher.encrypt({"code": taxo_cards.normalize_code(codes[0][1])})
    return card.id


async def _grant_subscription(session: AsyncSession, *, driver: Driver, plan_id: uuid.UUID, order_id: uuid.UUID) -> None:
    """**اشتراكٌ يُضاف لا يُغيَّر** (قرارُ المالك ١٧/١٢) — من البابِ الواحد (`subscriptions._create`) كمنح الحملات: مبلغٌ صفر، قناةُ
    `promo` (لا يدفعها الكبتن)، ومرجعٌ يقول أيُّ طلب هديةٍ أنشأه؛ **يبدأ بعد التغطية القائمة** فلا يضيع يومٌ ولا يُقصَّر اشتراك،
    **ولا يُمسّ سعرُ خطّة**. وكلفتُه على صندوق الهدايا بسعر الخطّة (`cost_value` الطلب)."""
    from app.models.subscription import SubscriptionPlan
    from app.services import subscriptions

    locked = await subscriptions._locked_driver(session, driver.id)
    subscriptions.require_purchasable(locked)
    plan = await session.get(SubscriptionPlan, plan_id)
    assert plan is not None  # `_plan_points` قاسها قبلُ في المعاملة نفسِها
    await subscriptions._create(
        session, driver=locked, plan=plan, method=PaymentMethod.PROMO, amount_paid=Decimal("0.000"),
        reference=f"gift:{order_id}", idempotency_key=f"gift-sub:{order_id}",
    )
    current = await subscriptions.current_subscription(session, locked.id)
    locked.commission_percent_from_subscription = current.commission_percent_at_purchase if current is not None else None


async def _own_order(session: AsyncSession, user: User, order_id: uuid.UUID, *, for_update: bool = False) -> GiftOrder:
    stmt = select(GiftOrder).where(GiftOrder.id == order_id)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    order = await session.scalar(stmt)
    if order is None or order.user_id != user.id:  # **لا IDOR**: طلبُ غيرك غيرُ موجودٍ لك
        raise NotFound("الطلبُ غيرُ موجود")
    return order


async def card_code(session: AsyncSession, *, user: User, order_id: uuid.UUID) -> str | None:
    """**رمزُ بطاقة صاحب الطلب** في «هداياي» — ما دامت لم تُشحن ولم تُلغَ؛ وبعدها لا رمز."""
    from app.core.crypto import get_cipher
    from app.services import taxo_cards

    order = await _own_order(session, user, order_id)
    if order.card_id is None:
        return None
    card = await session.get(TaxoCard, order.card_id)
    if card is None or card.status is not TaxoCardStatus.ACTIVE or card.code_envelope is None:
        return None
    return taxo_cards.printed(get_cipher().decrypt(card.code_envelope)["code"])


async def charge_card(session: AsyncSession, *, user: User, order_id: uuid.UUID):
    """**«اشحن محفظتي الآن»** — بابُ بطاقات TAXO نفسُه (`taxo_cards.redeem`)، **إلى محفظة الراكب** (للرحلات وحدَها)."""
    from app.services import taxo_cards

    code = await card_code(session, user=user, order_id=order_id)
    if code is None:
        raise GiftUnavailable("استُعملت هذه البطاقةُ أو أُلغيت")
    return await taxo_cards.redeem(session, user=user, code_raw=code, declared=WalletOwnerType.RIDER)


async def my_orders(session: AsyncSession, user: User, *, limit: int = 100) -> list[GiftOrder]:
    rows = await session.scalars(
        select(GiftOrder).where(GiftOrder.user_id == user.id).order_by(GiftOrder.created_at.desc()).limit(limit)
    )
    return list(rows.all())


async def my_history(session: AsyncSession, user: User, *, limit: int = 60) -> list[GiftPointsEntry]:
    """**«سجلُّ النقاط»** (إضافةُ المالك ١٧/١٢ لمتجر الهدايا) — قيودُ صاحبها وحدَه، أحدثُها أوّلاً. **قراءةٌ لا تغيّر رصيداً ولا قاعدة.**"""
    rows = await session.scalars(
        select(GiftPointsEntry)
        .where(GiftPointsEntry.user_id == user.id)
        .order_by(GiftPointsEntry.created_at.desc(), GiftPointsEntry.id.desc())
        .limit(limit)
    )
    return list(rows.all())


# ═════════════════════════════════════════════════════ اللوحة: الطلبات والتجميد


NEXT_STATUS = {"preparing": ("ready", "cancelled"), "ready": ("collected", "cancelled")}


async def set_order_status(session: AsyncSession, *, order_id: uuid.UUID, status: str, actor: User, reason: str | None = None) -> GiftOrder:
    """**حالُ التسليم**: قيد التجهيز ← جاهزة للاستلام ← استُلمت. **والإلغاءُ يردّ النقاطَ قيداً مقابلاً** (والبطاقةُ غيرُ المشحونة تُلغى)."""
    order = await session.scalar(
        select(GiftOrder).where(GiftOrder.id == order_id).with_for_update().execution_options(populate_existing=True)
    )
    if order is None:
        raise NotFound("الطلبُ غيرُ موجود")
    allowed = NEXT_STATUS.get(order.status, ())
    if order.status == "delivered":
        allowed = ("cancelled",)
    if status not in allowed:
        raise InvalidStatusTransition()
    now = _now()
    if status == "cancelled":
        from app.services import payment_requests, taxo_cards

        clean = payment_requests.written_reason(reason, field="reason")
        if order.card_id is not None:
            card = await taxo_cards.get_card(session, order.card_id, for_update=True)
            if card.status is not TaxoCardStatus.ACTIVE:
                raise InvalidStatusTransition()  # **المشحونةُ لا تُلغى**: مالُها في محفظة صاحبها
            await taxo_cards.cancel_card(session, card=card, actor=actor, reason=clean)
            card.code_envelope = None
        session.add(
            _entry(
                user_id=order.user_id, country=CountryCode(order.country_code), role=order.role, kind="refund",
                points=order.points, key=f"refund:{order.id}", available_at=now, order_id=order.id, note=clean, created_by=actor.id,
            )
        )
        order.cancel_reason = clean
    order.status = status
    order.status_changed_at = now
    order.status_changed_by = actor.id
    await session.flush()
    await audit.record(
        session, actor=actor, action=AuditAction.UPDATE, entity_type="gift_order", entity_id=order.id,
        details={"status": status, "reason": order.cancel_reason},
    )
    return order


async def freeze(session: AsyncSession, *, user_id: uuid.UUID, actor: User, reason: str) -> GiftPointsFreeze:
    clean = (reason or "").strip()
    if not clean:
        raise InvalidInput("اكتب سببَ التجميد", field="reason")
    if await is_frozen(session, user_id):
        raise Conflict("الحسابُ مجمَّدٌ من قبل")
    row = GiftPointsFreeze(user_id=user_id, reason=clean[:300], frozen_by=actor.id)
    session.add(row)
    await session.flush()
    await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type="gift_points_freeze", entity_id=row.id,
                       details={"user_id": str(user_id), "action": "freeze", "reason": clean})
    return row


async def unfreeze(session: AsyncSession, *, user_id: uuid.UUID, actor: User) -> None:
    row = await session.scalar(
        select(GiftPointsFreeze).where(GiftPointsFreeze.user_id == user_id, GiftPointsFreeze.lifted_at.is_(None)).with_for_update()
    )
    if row is None:
        raise NotFound("الحسابُ غيرُ مجمَّد")
    row.lifted_at = _now()
    row.lifted_by = actor.id
    await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type="gift_points_freeze", entity_id=row.id,
                       details={"user_id": str(user_id), "action": "unfreeze"})


# ═════════════════════════════════════════════════════ اللوحة: الأقسام والهدايا


def _audience(value: str) -> str:
    if value not in AUDIENCES:
        raise InvalidInput("لمن الهدية؟ راكب، كابتن، أو الاثنان", field="audience")
    return value


async def save_category(
    session: AsyncSession, *, country: CountryCode, actor: User, category_id: uuid.UUID | None, values: dict[str, Any]
) -> GiftCategory:
    if category_id is None:
        row = GiftCategory(country_code=country, name="", audience="both")
        session.add(row)
        before: dict[str, Any] = {}
    else:
        row = await session.get(GiftCategory, category_id)
        if row is None or row.country_code != country:
            raise NotFound("القسمُ غيرُ موجود")
        before = {key: getattr(row, key) for key in ("name", "audience", "sort", "is_hidden")}
    name = (values.get("name", row.name) or "").strip()
    if not name:
        raise InvalidInput("اسمُ القسم مطلوب", field="name")
    row.name = name[:80]
    row.audience = _audience(values.get("audience", row.audience))
    row.sort = int(values.get("sort", row.sort or 0))
    row.is_hidden = bool(values.get("is_hidden", row.is_hidden or False))
    await session.flush()
    after = {key: getattr(row, key) for key in ("name", "audience", "sort", "is_hidden")}
    await audit.record(
        session, actor=actor, action=AuditAction.CREATE if category_id is None else AuditAction.UPDATE, entity_type="gift_category",
        entity_id=row.id, details={"country_code": country.value},
        changes={k: [str(before.get(k)), str(v)] for k, v in after.items() if before.get(k) != v},
    )
    return row


PRODUCT_FIELDS = (
    "category_id", "kind", "name", "description", "images", "points", "cost_value", "monthly_quantity", "audience",
    "min_captain_rating", "status", "sort", "denomination_id", "plan_id",
)


async def save_product(
    session: AsyncSession, *, country: CountryCode, actor: User, product_id: uuid.UUID | None, values: dict[str, Any]
) -> GiftProduct:
    """**إضافةٌ وتعديلٌ وإخفاءٌ وإيقافٌ وترتيب** — وكلُّ تغييرٍ مدقَّقٌ بقيمته قبل وبعد. **والبطاقةُ نقاطُها وكلفتُها من فئتها ونسبة الدولة.**"""
    if product_id is None:
        row = GiftProduct(country_code=country, points=1, kind=values.get("kind") or "item")
        session.add(row)
        before: dict[str, Any] = {}
    else:
        row = await session.scalar(select(GiftProduct).where(GiftProduct.id == product_id).with_for_update())
        if row is None or row.country_code != country:
            raise NotFound("الهديةُ غيرُ موجودة")
        before = {key: getattr(row, key) for key in PRODUCT_FIELDS}
        if "kind" in values and values["kind"] != row.kind:
            raise InvalidInput("نوعُ الهدية لا يتغيّر بعد إنشائها", field="kind")
    category_id = values.get("category_id", row.category_id)
    category = await session.get(GiftCategory, category_id) if category_id else None
    if category is None or category.country_code != country:
        raise InvalidInput("القسمُ غيرُ موجودٍ في هذه الدولة", field="category_id")
    row.category_id = category.id
    if row.kind not in ("item", "taxo_card", "sub_card"):
        raise InvalidInput("نوعُ الهدية غيرُ معروف", field="kind")
    name = (values.get("name", row.name) or "").strip()
    if not name:
        raise InvalidInput("اسمُ الهدية مطلوب", field="name")
    row.name = name[:80]
    row.description = (values.get("description", row.description) or "").strip() or None
    images = values.get("images", row.images) or []
    if not isinstance(images, list) or len(images) > 6 or any(not isinstance(i, str) or len(i) > 500 for i in images):
        raise InvalidInput("ستُّ صورٍ على الأكثر", field="images")
    row.images = images
    row.monthly_quantity = int(values.get("monthly_quantity", row.monthly_quantity or 0))
    if row.monthly_quantity < 0:
        raise InvalidInput("الكميّةُ لا تكون سالبة", field="monthly_quantity")
    row.audience = _audience(values.get("audience", row.audience or "both"))
    rating = values.get("min_captain_rating", row.min_captain_rating)
    row.min_captain_rating = Decimal(str(rating)) if rating not in (None, "") else None
    status = values.get("status", row.status or "active")
    if status not in ("active", "hidden", "stopped"):
        raise InvalidInput("الحالُ غيرُ معروف", field="status")
    row.status = status
    row.sort = int(values.get("sort", row.sort or 0))
    if row.kind == "taxo_card":
        denomination_id = values.get("denomination_id", row.denomination_id)
        denomination = await session.get(CardDenomination, denomination_id) if denomination_id else None
        if denomination is None or denomination.country_code != country:
            raise InvalidInput("اختر فئةً من بطاقات TAXO في هذه الدولة", field="denomination_id")
        setting = await settings_for(session, country)
        if setting.points_per_unit is None:
            raise InvalidInput("ضع «نقاطاً لكلِّ وحدة عملة» في إعدادات الدولة أوّلاً", field="denomination_id")
        row.denomination_id = denomination.id
        row.points = int((denomination.amount * setting.points_per_unit).to_integral_value())
        row.cost_value = denomination.amount
    elif row.kind == "sub_card":
        from app.models.subscription import SubscriptionPlan

        plan_id = values.get("plan_id", row.plan_id)
        plan = await session.get(SubscriptionPlan, plan_id) if plan_id else None
        if plan is None or plan.country_code != country:
            raise InvalidInput("اختر خطّةَ اشتراكٍ من خطط هذه الدولة", field="plan_id")
        setting = await settings_for(session, country)
        if setting.points_per_unit is None:
            raise InvalidInput("ضع «نقاطاً لكلِّ وحدة عملة» في إعدادات الدولة أوّلاً", field="plan_id")
        row.plan_id = plan.id
        row.audience = "captain"  # **للكبتن وحدَه** — الراكبُ لا اشتراكَ له
        row.points = int((plan.price * setting.points_per_unit).to_integral_value())
        row.cost_value = plan.price
    else:
        row.denomination_id = None
        row.cost_value = Decimal(str(values.get("cost_value", row.cost_value or 0)))
        # **النقاطُ من الكلفة ونسبة الدولة** — والمكتوبُ يدويّاً لهديّةٍ بلا كلفةٍ أو لدولةٍ بلا نسبة
        row.points = item_points(row.cost_value, await settings_for(session, country), int(values.get("points", row.points)))
        if row.points <= 0 or row.cost_value < 0:
            raise InvalidInput("النقاطُ موجبةٌ والكلفةُ لا تكون سالبة", field="points")
    await session.flush()
    after = {key: getattr(row, key) for key in PRODUCT_FIELDS}
    await audit.record(
        session, actor=actor, action=AuditAction.CREATE if product_id is None else AuditAction.UPDATE, entity_type="gift_product",
        entity_id=row.id, details={"country_code": country.value, "name": row.name},
        changes={k: [str(before.get(k)), str(v)] for k, v in after.items() if before.get(k) != v},
    )
    return row


# ═════════════════════════════════════════════════════ الكنس: الكسبُ والدمجُ والانتهاءُ والتنبيه


def long_enough(setting: GiftPointsSetting, ride=Ride):
    """**مشوارٌ يبلغ أقلَّ مسافةٍ تُحسب** — شرطُ كلِّ نقطةٍ عن مشوار (رحلةٌ · ترحيبٌ · دعوة)، والرقمُ من اللوحة (`min_ride_km`، الآن ١ كم).

    المسافةُ الفعليّةُ إن قيست وإلا المقدَّرة. **والمشوارُ نفسُه مشوارٌ عاديّ**: أجرتُه وقيودُه كما هي — النقاطُ وحدَها لا تُكتب."""
    return func.coalesce(ride.actual_distance_km, ride.distance_km) >= setting.min_ride_km


def _paid():
    return exists().where(Payment.ride_id == Ride.id, Payment.status == PaymentStatus.CONFIRMED)


async def _frozen_ids(session: AsyncSession) -> set[uuid.UUID]:
    return set((await session.scalars(select(GiftPointsFreeze.user_id).where(GiftPointsFreeze.lifted_at.is_(None)))).all())


async def _earned_today(session: AsyncSession, user_id: uuid.UUID, role: str, day_start: datetime) -> int:
    return int(
        await session.scalar(
            select(func.coalesce(func.sum(GiftPointsEntry.points), 0)).where(
                GiftPointsEntry.user_id == user_id, GiftPointsEntry.role == role, GiftPointsEntry.kind == "ride",
                GiftPointsEntry.created_at >= day_start,
            )
        )
        or 0
    )


async def _alert(session: AsyncSession, *, country: CountryCode, user_id: uuid.UUID | None, kind: str, key: str, details: dict) -> None:
    if await session.scalar(select(exists().where(GiftPointsAlert.dedupe_key == key))):
        return
    session.add(GiftPointsAlert(country_code=country, user_id=user_id, kind=kind, details=details, dedupe_key=key[:160]))


async def _earn_rides(session: AsyncSession, country: CountryCode, setting: GiftPointsSetting, since: datetime, now: datetime) -> int:
    frozen = await _frozen_ids(session)
    hold = timedelta(days=setting.hold_days)
    zone = await stats._zone(session, country)
    rows = await session.execute(
        select(Ride.id, Ride.rider_id, Driver.user_id, Ride.completed_at)
        .join(Driver, Driver.id == Ride.driver_id)
        .where(
            Ride.country_code == country,
            Ride.status == RideStatus.COMPLETED,
            Ride.completed_at >= since,
            Ride.final_fare > 0,
            long_enough(setting),
            Driver.user_id != Ride.rider_id,
            test_accounts.real_ride(),
            _paid(),
            ~exists().where(GiftPointsEntry.ride_id == Ride.id),
        )
        .order_by(Ride.completed_at)
        .limit(5000)
    )
    written = 0
    for ride_id, rider_user, driver_user, completed_at in rows.all():
        local = completed_at.astimezone(zone)
        day_start = datetime(local.year, local.month, local.day, tzinfo=zone).astimezone(UTC)
        # **حدُّ تكرار الراكب نفسِه مع الكابتن نفسِه** في اليوم — ما زاد لا يكسب طرفاه
        pair = await session.scalar(
            select(func.count(func.distinct(GiftPointsEntry.ride_id)))
            .join(Ride, Ride.id == GiftPointsEntry.ride_id)
            .join(Driver, Driver.id == Ride.driver_id)
            .where(Ride.rider_id == rider_user, Driver.user_id == driver_user, GiftPointsEntry.kind == "ride",
                   Ride.completed_at >= day_start)
        )
        if pair >= setting.same_pair_daily_cap:
            await _alert(session, country=country, user_id=driver_user, kind="same_pair",
                         key=f"same_pair:{rider_user}:{driver_user}:{local.date()}", details={"rider": str(rider_user), "day": str(local.date())})
            continue
        for user_id, role, per_ride in ((rider_user, "rider", setting.rider_points_per_ride), (driver_user, "captain", setting.captain_points_per_ride)):
            if per_ride <= 0 or user_id in frozen:
                continue
            room = setting.daily_points_cap - await _earned_today(session, user_id, role, day_start)
            points = min(per_ride, room)
            if points <= 0:
                continue
            session.add(
                _entry(user_id=user_id, country=country, role=role, kind="ride", points=points, key=f"ride:{ride_id}:{role}",
                       available_at=completed_at + hold, ride_id=ride_id)
            )
            written += 1
        await session.flush()
    return written


async def _earn_welcome(session: AsyncSession, country: CountryCode, setting: GiftPointsSetting, since: datetime, now: datetime) -> int:
    """**نقاطُ فتح الحساب** (أمرُ المالك ٢٠/١٢) — مرّةً واحدةً لكلِّ حساب، **بعد أوّل رحلةٍ حقيقيّةٍ مدفوعةٍ له** لا عند التسجيل.

    شروطُ رحلة الكسب نفسُها (مكتملةٌ مدفوعة، بأجرةٍ موجبة، فوق أقلِّ مسافة، لا حسابَ تجربة، الراكبُ ليس الكابتن)، **وأن تكون أوّلَ رحلةٍ
    مكتملةٍ مدفوعةٍ للراكب** (أو أوّلَ رحلةٍ يقودها الكابتن) — فالحسابُ القديمُ لا يكسبها برحلته التالية. **وراكبٌ وكابتنٌ على جهازٍ واحد
    لا يكسب أيٌّ منهما** (تنبيهٌ للإدارة) — حسابان لشخصٍ واحدٍ يمنح نفسَه. والمفتاحُ لكلِّ مستخدمٍ لا لكلِّ دور: مرّةً واحدةً أبداً."""
    if setting.welcome_points <= 0:
        return 0
    from app.models.device_login import DeviceLogin

    frozen = await _frozen_ids(session)
    hold = timedelta(days=setting.hold_days)
    rows = await session.execute(
        select(Ride.id, Ride.rider_id, Ride.driver_id, Driver.user_id, Ride.completed_at)
        .join(Driver, Driver.id == Ride.driver_id)
        .where(
            Ride.country_code == country,
            Ride.status == RideStatus.COMPLETED,
            Ride.completed_at >= since,
            Ride.final_fare > 0,
            long_enough(setting),
            Driver.user_id != Ride.rider_id,
            test_accounts.real_ride(),
            _paid(),
        )
        .order_by(Ride.completed_at)
        .limit(5000)
    )
    earlier = Ride.__table__.alias("earlier")
    written = 0
    for ride_id, rider_user, driver_id, driver_user, completed_at in rows.all():
        candidates = []
        for user_id, role, column, value in ((rider_user, "rider", earlier.c.rider_id, rider_user), (driver_user, "captain", earlier.c.driver_id, driver_id)):
            if user_id in frozen:
                continue
            if await session.scalar(select(exists().where(GiftPointsEntry.idempotency_key == f"welcome:{user_id}"))):
                continue
            # **أوّلُ رحلةٍ له حقّاً** — رحلةٌ مكتملةٌ مدفوعةٌ قبلها تعني حساباً قديماً، فلا «فتحَ حساب»
            before = await session.scalar(
                select(exists().where(
                    column == value, earlier.c.status == RideStatus.COMPLETED, earlier.c.final_fare > 0,
                    earlier.c.completed_at < completed_at,
                    # **ومشوارٌ قصيرٌ قبلها لا يحرمه**: لم يُعدّ مشواراً في النقاط، فلا يجعل الحسابَ قديماً
                    func.coalesce(earlier.c.actual_distance_km, earlier.c.distance_km) >= setting.min_ride_km,
                ))
            )
            if not before:
                candidates.append((user_id, role))
        if not candidates:
            continue
        shared = await session.scalar(
            select(exists().where(
                DeviceLogin.user_id == rider_user,
                DeviceLogin.device_id.in_(select(DeviceLogin.device_id).where(DeviceLogin.user_id == driver_user)),
            ))
        )
        if shared:
            await _alert(session, country=country, user_id=driver_user, kind="welcome_same_device",
                         key=f"welcome_same_device:{ride_id}", details={"rider": str(rider_user)})
            continue
        for user_id, role in candidates:
            session.add(
                _entry(user_id=user_id, country=country, role=role, kind="welcome", points=setting.welcome_points,
                       key=f"welcome:{user_id}", available_at=completed_at + hold, ride_id=ride_id)
            )
            written += 1
        await session.flush()
    return written


async def _earn_referrals(session: AsyncSession, country: CountryCode, setting: GiftPointsSetting, since: datetime, now: datetime) -> int:
    """**١٠٠ نقطةٍ للداعي بعد أوّل رحلةٍ ناجحةٍ للصديق** — بشروطها: صديقٌ حقيقيّ، وجهازٌ غيرُ جهاز الداعي، ورحلةٌ لا كابتنُها الداعي."""
    if setting.referral_points <= 0:
        return 0
    from app.models.device_login import DeviceLogin
    from app.services import first_ride as first_ride_offer

    frozen = await _frozen_ids(session)
    first_ride = (
        select(Ride.id, Ride.completed_at, Ride.driver_id)
        .where(
            Ride.rider_id == Referral.referred_user_id, Ride.status == RideStatus.COMPLETED, Ride.final_fare > 0, _paid(),
            # **والمشوارُ القصيرُ لا يُعدّ أوّلَ مشوار** (أمرُ المالك ٢٢/١٢: «لا نقاط رحلةٍ ولا نقاط دعوة»): كان يُنبَّه عليه ويُمنح.
            # والحدُّ من إعداد اللوحة نفسِه (`min_ride_km`) الذي تشترطه نقاطُ الرحلة — رقمٌ واحدٌ لا رقمان
            long_enough(setting),
            # **والرحلةُ التي تحمّلتها TAXO ليست «مشواراً مدفوعاً»** (أمرُ المالك ٢٢/١٢، البند ٣) — ينتظر الداعي ما بعدها
            ~first_ride_offer.was_free(),
        )
        .order_by(Ride.completed_at)
        .limit(1)
        .correlate(Referral)
        .lateral()
    )
    referrer = User.__table__.alias("referrer")
    rows = await session.execute(
        select(Referral.id, Referral.referrer_user_id, Referral.referred_user_id, first_ride.c.id, first_ride.c.completed_at,
               first_ride.c.driver_id)
        .join(referrer, referrer.c.id == Referral.referrer_user_id)
        .join(first_ride, true())
        .where(
            referrer.c.country_code == country,
            first_ride.c.completed_at >= since,
            test_accounts.real_user(Referral.referrer_user_id),
            test_accounts.real_user(Referral.referred_user_id),
            ~exists().where(GiftPointsEntry.idempotency_key == func.concat("referral:", cast(Referral.id, String))),
        )
        .limit(2000)
    )
    hold = timedelta(days=setting.hold_days)
    month_start, month_end = await month_window(session, country, now)
    written = 0
    for referral_id, referrer_id, referred_id, ride_id, completed_at, driver_id in rows.all():
        if referrer_id in frozen:
            continue
        driver_user = await session.scalar(select(Driver.user_id).where(Driver.id == driver_id))
        if driver_user == referrer_id:
            await _alert(session, country=country, user_id=referrer_id, kind="referral_own_ride",
                         key=f"referral_own_ride:{referral_id}", details={"referred": str(referred_id)})
            continue
        shared = await session.scalar(
            select(exists().where(
                DeviceLogin.user_id == referred_id,
                DeviceLogin.device_id.in_(select(DeviceLogin.device_id).where(DeviceLogin.user_id == referrer_id)),
            ))
        )
        if shared:
            await _alert(session, country=country, user_id=referrer_id, kind="referral_same_device",
                         key=f"referral_same_device:{referral_id}", details={"referred": str(referred_id)})
            continue
        counted = await session.scalar(
            select(func.count()).select_from(GiftPointsEntry).where(
                GiftPointsEntry.user_id == referrer_id, GiftPointsEntry.kind == "referral",
                GiftPointsEntry.created_at >= month_start, GiftPointsEntry.created_at < month_end,
            )
        )
        if counted >= setting.monthly_referral_cap:
            continue
        is_driver = await session.scalar(select(exists().where(Driver.user_id == referrer_id)))
        session.add(
            _entry(user_id=referrer_id, country=country, role="captain" if is_driver else "rider", kind="referral",
                   points=setting.referral_points, key=f"referral:{referral_id}", available_at=completed_at + hold, ride_id=ride_id)
        )
        written += 1
        await session.flush()
    return written


async def _earn_packages(session: AsyncSession, country: CountryCode, setting: GiftPointsSetting, since: datetime, now: datetime) -> int:
    """**نقاطُ شراء الباقات والاشتراكات** (قرارُ المالك ١٦/١٢): لكلِّ باقةِ راكبٍ ولكلِّ اشتراكِ كابتنٍ **مدفوعٍ بمبلغٍ موجب**،
    بعد أيّام الحجز نفسِها؛ والقيدُ بمفتاحٍ لكلِّ شراءٍ فلا يُكسب الشراءُ مرّتين، وحساباتُ التجربة لا تكسب."""
    if setting.package_points <= 0:
        return 0
    from app.models.rider_package import RiderPackage
    from app.models.subscription import DriverSubscription

    frozen = await _frozen_ids(session)
    hold = timedelta(days=setting.hold_days)
    key = GiftPointsEntry.idempotency_key
    packages = await session.execute(
        select(RiderPackage.id, RiderPackage.rider_id, RiderPackage.created_at).where(
            RiderPackage.country_code == country,
            RiderPackage.created_at >= since,
            RiderPackage.price > 0,
            RiderPackage.is_test.is_(False),
            test_accounts.real_user(RiderPackage.rider_id),
            ~exists().where(key == func.concat("package:", cast(RiderPackage.id, String))),
        ).limit(2000)
    )
    subscriptions = await session.execute(
        select(DriverSubscription.id, Driver.user_id, DriverSubscription.created_at)
        .join(Driver, Driver.id == DriverSubscription.driver_id)
        .join(User, User.id == Driver.user_id)
        .where(
            User.country_code == country,
            DriverSubscription.created_at >= since,
            DriverSubscription.amount_paid > 0,
            test_accounts.real_user(Driver.user_id),
            ~exists().where(key == func.concat("subscription:", cast(DriverSubscription.id, String))),
        ).limit(2000)
    )
    written = 0
    for prefix, role, rows in (("package", "rider", packages.all()), ("subscription", "captain", subscriptions.all())):
        for row_id, user_id, bought_at in rows:
            if user_id in frozen:
                continue
            session.add(
                _entry(user_id=user_id, country=country, role=role, kind="package", points=setting.package_points,
                       key=f"{prefix}:{row_id}", available_at=bought_at + hold)
            )
            written += 1
    await session.flush()
    return written


async def _merge_loyalty(session: AsyncSession, country: CountryCode, now: datetime) -> int:
    """**«نقاطي» القديمةُ تُدمج في رصيد الهدايا — قيدٌ واحدٌ لكلِّ راكب**، ويُستهلك رصيدُ الولاء بالقيمة نفسِها؛ فلا يخسر أحدٌ نقطة."""
    from app.models.loyalty import LoyaltyEarning
    from app.services import loyalty

    rows = await session.execute(
        select(LoyaltyEarning.rider_id, func.sum(LoyaltyEarning.remaining))
        .join(User, User.id == LoyaltyEarning.rider_id)
        .where(User.country_code == country, LoyaltyEarning.expires_at > now, LoyaltyEarning.remaining > 0)
        .group_by(LoyaltyEarning.rider_id)
    )
    merged = 0
    for rider_id, points in rows.all():
        points = int(points or 0)
        if points <= 0:
            continue
        await _lock_user_points(session, rider_id)
        session.add(
            _entry(user_id=rider_id, country=country, role="rider", kind="merge_loyalty", points=points,
                   key=f"merge_loyalty:{rider_id}:{now.date()}:{points}", available_at=now, note="دمجُ «نقاطي»")
        )
        await loyalty._consume(session, rider_id, points, now)
        merged += 1
    return merged


async def _expire(session: AsyncSession, country: CountryCode, setting: GiftPointsSetting, now: datetime) -> int:
    holders = await session.execute(
        select(GiftPointsEntry.user_id, func.sum(GiftPointsEntry.points))
        .where(GiftPointsEntry.country_code == country, GiftPointsEntry.available_at <= now)
        .group_by(GiftPointsEntry.user_id)
        .having(func.sum(GiftPointsEntry.points) > 0)
    )
    expired = 0
    for user_id, points in holders.all():
        anchor = await _activity_anchor(session, user_id)
        if anchor is None or _add_months(anchor, setting.inactivity_months) > now:
            continue
        await _lock_user_points(session, user_id)
        left = (await balance(session, user_id, now)).available
        if left <= 0:
            continue
        session.add(
            _entry(user_id=user_id, country=country, role="rider", kind="expire", points=-left,
                   key=f"expire:{user_id}:{now.date()}", available_at=now, note=f"خمولٌ {setting.inactivity_months} شهراً")
        )
        expired += 1
    return expired


async def _resale_alerts(session: AsyncSession, country: CountryCode, now: datetime) -> None:
    """**تنبيهُ بيع الرموز**: من حصل على بطاقاتٍ كثيرةٍ في ٣٠ يوماً وشُحن أكثرُها في محافظ غيره."""
    rows = await session.execute(
        select(GiftOrder.user_id, func.count(), func.count().filter(and_(TaxoCard.redeemed_by.is_not(None), TaxoCard.redeemed_by != GiftOrder.user_id)))
        .join(TaxoCard, TaxoCard.id == GiftOrder.card_id)
        .where(GiftOrder.country_code == country, GiftOrder.product_kind == "taxo_card", GiftOrder.created_at >= now - timedelta(days=30))
        .group_by(GiftOrder.user_id)
    )
    for user_id, cards, others in rows.all():
        if cards >= RESALE_CARDS and others * 2 > cards:
            await _alert(session, country=country, user_id=user_id, kind="cards_resold",
                         key=f"cards_resold:{user_id}:{now.date().isoformat()[:7]}", details={"cards": cards, "redeemed_by_others": others})


async def sweep(session: AsyncSession, now: datetime | None = None) -> dict[str, int]:
    """**كلُّ عشر دقائق** — لكلِّ دولةٍ مفتاحُها مشتعل: كسبُ الرحلات والإحالات، ودمجُ «نقاطي»، والانتهاءُ بالخمول، والتنبيهات."""
    now = now or _now()
    done: dict[str, int] = {}
    for country in CountryCode:
        since = await counting_since(session, country)
        if since is None:
            continue
        setting = await settings_for(session, country)
        start = max(since, now - SWEEP_WINDOW)
        done[f"{country.value}:rides"] = await _earn_rides(session, country, setting, start, now)
        done[f"{country.value}:welcome"] = await _earn_welcome(session, country, setting, start, now)
        done[f"{country.value}:referrals"] = await _earn_referrals(session, country, setting, start, now)
        done[f"{country.value}:packages"] = await _earn_packages(session, country, setting, start, now)
        done[f"{country.value}:merged"] = await _merge_loyalty(session, country, now)
        done[f"{country.value}:expired"] = await _expire(session, country, setting, now)
        await _resale_alerts(session, country, now)
        await session.commit()
    return done


# ═════════════════════════════════════════════════════ «نقاطي» والتقرير


@dataclass(slots=True)
class Standing:
    enabled: bool
    available: int
    pending: int
    frozen: bool
    rider_points_per_ride: int
    captain_points_per_ride: int
    referral_points: int
    package_points: int
    hold_days: int
    inactivity_months: int
    welcome_points: int
    #: **هل كُسبت نقاطُ فتح الحساب** — فلا يُعرض سطرُها لمن أخذها
    welcome_earned: bool
    #: **تنبيهُ الانتهاء** — يُملأ حين يقترب الخمولُ من حدّه
    expires_at: datetime | None
    expiring_points: int
    next_gift: str | None
    next_gift_points: int | None
    friends: list[dict[str, Any]]
    commitment_points: int | None


async def standing(session: AsyncSession, user: User, role: str, now: datetime | None = None) -> Standing:
    now = now or _now()
    country = CountryCode(user.country_code)
    on = await enabled(session, country)
    setting = await settings_for(session, country)
    driver = await require_role(session, user, role)
    bal = await balance(session, user.id, now)
    expires_at, expiring = None, 0
    anchor = await _activity_anchor(session, user.id)
    if anchor is not None and bal.available > 0:
        end = _add_months(anchor, setting.inactivity_months)
        if end - timedelta(days=setting.warning_days) <= now:
            expires_at, expiring = end, bal.available
    next_name, next_points = None, None
    if on:
        cheapest = [
            view for cat in await catalogue(session, user, role, now) for view in cat.products
            if view.points is not None and view.points > bal.available and view.state in ("available", "sold_out")
        ]
        if cheapest:
            best = min(cheapest, key=lambda view: view.points or 0)
            next_name, next_points = best.product.name, best.points
    # **«أصدقائي»**: الاسمُ الأوّل وحدَه بلا أرقام، وحالُه
    friends = []
    referrals = (
        await session.execute(
            select(Referral.id, User.name).join(User, User.id == Referral.referred_user_id)
            .where(Referral.referrer_user_id == user.id).order_by(Referral.created_at.desc()).limit(50)
        )
    ).all()
    for referral_id, full_name in referrals:
        earned = await session.scalar(select(exists().where(GiftPointsEntry.idempotency_key == f"referral:{referral_id}")))
        first = (full_name or "").strip().split(" ")[0] or "صديق"
        friends.append({"name": first, "state": "rewarded" if earned else "waiting"})
    commitment_points = None
    if role == "captain" and driver is not None:
        from app.services import commitment

        commitment_points = await commitment.points_balance(session, driver.id, now)
    return Standing(
        enabled=on, available=bal.available, pending=bal.pending, frozen=await is_frozen(session, user.id),
        rider_points_per_ride=setting.rider_points_per_ride, captain_points_per_ride=setting.captain_points_per_ride,
        referral_points=setting.referral_points, package_points=setting.package_points, hold_days=setting.hold_days,
        inactivity_months=setting.inactivity_months, welcome_points=setting.welcome_points,
        welcome_earned=bool(await session.scalar(select(exists().where(GiftPointsEntry.idempotency_key == f"welcome:{user.id}")))),
        expires_at=expires_at, expiring_points=expiring, next_gift=next_name, next_gift_points=next_points, friends=friends,
        commitment_points=commitment_points,
    )


async def commitment_left(session: AsyncSession, country: CountryCode, now: datetime | None = None) -> dict[str, Any]:
    """**الالتزامُ المتبقّي** (أمرُ المالك ٢٠/١٢): مجموعُ كلفة ما بقي من الكميّات المحدّدة هذا الشهر — يُصرف ولو لم يكفِ الصندوق،
    فيُعرض بجانب رصيده."""
    now = now or _now()
    start, end = await month_window(session, country, now)
    setting = await settings_for(session, country)
    products = list((await session.scalars(
        select(GiftProduct).where(GiftProduct.country_code == country, GiftProduct.status == "active", GiftProduct.monthly_quantity > 0)
    )).all())
    counts = await _month_counts(session, [p.id for p in products], start, end)
    value, items = Decimal("0"), 0
    for product in products:
        _points, cost = await _priced(session, product, setting)
        left = max(product.monthly_quantity - counts.get(product.id, 0), 0)
        if cost is not None and left > 0:
            value += cost * left
            items += left
    return {"value": value, "items": items}


async def report(session: AsyncSession, country: CountryCode, now: datetime | None = None) -> dict[str, Any]:
    """**تقريرُ المكافآت للمالك**: الصندوقُ وحصّتاه والمصروفُ والباقي، والنقاطُ القائمة، والإحالاتُ الناجحة، وبطاقاتُ «هدية نقاط»."""
    from app.services import taxo_cards

    now = now or _now()
    fund = await fund_for(session, country, now)
    start, end = await month_window(session, country, now)
    outstanding = int(await session.scalar(
        select(func.coalesce(func.sum(GiftPointsEntry.points), 0)).where(GiftPointsEntry.country_code == country)
    ) or 0)
    referrals = int(await session.scalar(
        select(func.count()).select_from(GiftPointsEntry).where(
            GiftPointsEntry.country_code == country, GiftPointsEntry.kind == "referral",
            GiftPointsEntry.created_at >= start, GiftPointsEntry.created_at < end,
        )
    ) or 0)
    earned = int(await session.scalar(
        select(func.coalesce(func.sum(GiftPointsEntry.points), 0)).where(
            GiftPointsEntry.country_code == country, GiftPointsEntry.points > 0,
            GiftPointsEntry.kind.in_(("ride", "referral", "challenge", "package")),
            GiftPointsEntry.created_at >= start, GiftPointsEntry.created_at < end,
        )
    ) or 0)
    orders = int(await session.scalar(
        select(func.count()).select_from(GiftOrder).where(
            GiftOrder.country_code == country, GiftOrder.created_at >= start, GiftOrder.created_at < end, GiftOrder.status != "cancelled"
        )
    ) or 0)
    cards = taxo_cards.kind_totals(await taxo_cards.batch_figures(session, country)).get("points", {})
    committed = await commitment_left(session, country, now)
    return {
        "committed_left_value": committed["value"], "committed_left_items": committed["items"],
        "fund_left_total": fund.left("rider") + fund.left("captain"),
        "currency": currency_for_country(country).value,
        "revenue_last_month": fund.revenue, "fund_total": fund.total,
        "fund_rider": fund.share["rider"], "fund_captain": fund.share["captain"],
        "spent_rider": fund.spent["rider"], "spent_captain": fund.spent["captain"],
        "left_rider": fund.left("rider"), "left_captain": fund.left("captain"),
        "outstanding_points": outstanding, "earned_points_month": earned, "referrals_month": referrals, "orders_month": orders,
        "points_cards_issued_value": cards.get("issued_value", Decimal("0")),
        "points_cards_redeemed_value": cards.get("redeemed_value", Decimal("0")),
        "points_cards_outstanding_value": cards.get("outstanding_value", Decimal("0")),
    }


async def orders_for_country(session: AsyncSession, country: CountryCode, *, status: str | None = None, limit: int = 200) -> list[GiftOrder]:
    stmt = select(GiftOrder).where(GiftOrder.country_code == country)
    if status:
        stmt = stmt.where(GiftOrder.status == status)
    return list((await session.scalars(stmt.order_by(GiftOrder.created_at.desc()).limit(limit))).all())


async def alerts(session: AsyncSession, country: CountryCode, *, limit: int = 100) -> list[GiftPointsAlert]:
    return list((await session.scalars(
        select(GiftPointsAlert).where(GiftPointsAlert.country_code == country).order_by(GiftPointsAlert.created_at.desc()).limit(limit)
    )).all())


async def review_alert(session: AsyncSession, *, alert_id: uuid.UUID, actor: User) -> GiftPointsAlert:
    row = await session.scalar(select(GiftPointsAlert).where(GiftPointsAlert.id == alert_id).with_for_update())
    if row is None:
        raise NotFound("التنبيهُ غيرُ موجود")
    if row.reviewed_at is None:
        row.reviewed_at = _now()
        row.reviewed_by = actor.id
    return row

