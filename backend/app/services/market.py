"""**ما يراه الزبون: المتاجرُ القريبة، وصفحةُ المتجر، وسعرُ السلّة** — `SPEC-DELIVERY.md` §D1.5 و§D1.8 و§D16.

* **سؤالٌ واحدٌ لكلِّ باب**: القائمةُ والصفحةُ والسلّة — والطلبُ بعدها — تقرأ الفرعَ من `_near` والتوفّرَ من `merchant_menu.is_orderable`
  والمالَ من `delivery_pricing`؛ فلا يعرض بابٌ ما يردّه الآخر.
* **النطاقُ خطٌّ مستقيم، والرسمُ مسافةُ طريق**: الأوّلُ يُسأل لكلِّ متجرٍ في القائمة فلا يُشترى له مسار، والثاني يدفعه الزبون.
* **لا عمولةَ ولا صافيَ متجرٍ في شيءٍ ممّا يخرج من هنا إلى الزبون.**
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from geoalchemy2 import Geography
from redis.asyncio import Redis
from sqlalchemy import Row, cast, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country
from app.core.exceptions import AppError, Conflict, InvalidInput, NotFound, RoutingFailed, RoutingUnavailable
from app.models.enums import CountryCode, Currency
from app.models.menu import ItemOption, ItemOptionGroup, MenuCategory, MenuItem
from app.models.merchant import TAXOEAT_CATEGORIES, Branch, Merchant
from app.services import branch_hours, delivery_eta, delivery_pricing, delivery_settings, directions, merchant_menu, merchants, rounding, stats
from app.services.delivery_settings import DeliveryRules

#: أقصى ما يُقرأ من الفروع حول عنوانٍ واحد — ثمّ يُرتَّب ويُقسَّم صفحات
MAX_BRANCHES_NEAR = 500
#: مسافةُ الطريق بين فرعٍ وعنوانٍ تُحفظ قليلاً: السلّةُ تُسعَّر مع كلِّ ضغطة «+»، والطريقُ لم يتغيّر
ROAD_TTL_SECONDS = 1800


class DeliveryDisabledInCountry(AppError):
    status_code = 403
    code = "delivery_disabled_in_country"
    message = "خدمةُ التوصيل لم تبدأ في بلدك بعد"


class OutOfDeliveryRadius(AppError):
    status_code = 422
    code = "out_of_delivery_radius"
    message = "عنوانُك خارج نطاق توصيل هذا المتجر"


class ItemUnavailable(Conflict):
    code = "item_unavailable"
    message = "هذا الصنفُ غيرُ متوفّرٍ الآن"


class OptionSelectionInvalid(AppError):
    status_code = 422
    code = "option_selection_invalid"
    message = "راجع خياراتِ هذا الصنف"


@dataclass(frozen=True, slots=True)
class Clock:
    now: datetime
    local: datetime


@dataclass(frozen=True, slots=True)
class NearStore:
    merchant: Merchant
    branch: Branch
    distance_km: Decimal
    is_open: bool


async def clock_of(session: AsyncSession, country: CountryCode) -> Clock:
    return Clock(now=datetime.now(UTC), local=await stats.country_now(session, country))


async def open_rules(session: AsyncSession, country: CountryCode) -> DeliveryRules:
    """شروطُ الدولة — **والتوصيلُ المطفأُ يُرفض هنا**، فلا بابَ للزبون ينساه."""
    rules = await delivery_settings.rules_for(session, country)
    if not rules.delivery_enabled:
        raise DeliveryDisabledInCountry()
    return rules


# ------------------------------------------------------------------ القريب


async def _near(
    session: AsyncSession, *, country: CountryCode, rules: DeliveryRules, lat: float, lng: float, where: Sequence[Any] = ()
) -> Sequence[Row[tuple[Merchant, Branch, float]]]:
    """فروعُ المتاجر العاملة التي **يصل توصيلُها إلى هذا العنوان**، الأقربُ أوّلاً. ونطاقُ الفرع لا يتجاوز سقفَ الدولة."""
    here = cast(merchants.point(lat, lng), Geography(geometry_type="POINT", srid=4326))
    ceiling = rules.delivery_max_distance_km
    metres = func.ST_Distance(Branch.location, here)
    conditions = [
        Merchant.country_code == country,
        Merchant.status == "active",
        Branch.status != "closed",
        # الأوّلُ يستعمل الفهرسَ المكانيّ، والثاني نطاقُ كلِّ فرع
        func.ST_DWithin(Branch.location, here, float(ceiling) * 1000),
        metres <= func.least(func.coalesce(Branch.delivery_radius_km, ceiling), ceiling) * 1000,
        *where,
    ]
    if not rules.pharmacy_enabled:
        conditions.append(Merchant.category != "pharmacy")
    stmt = (
        select(Merchant, Branch, metres)
        .join(Branch, Branch.merchant_id == Merchant.id)
        .where(*conditions)
        .order_by(metres, Branch.id)
        .limit(MAX_BRANCHES_NEAR)
    )
    return (await session.execute(stmt)).all()


def _as_near(row: Row[tuple[Merchant, Branch, float]], clock: Clock) -> NearStore:
    merchant, branch, metres = row
    return NearStore(
        merchant=merchant,
        branch=branch,
        distance_km=(Decimal(str(metres)) / 1000).quantize(Decimal("0.1")),
        is_open=branch_hours.is_open(branch, now=clock.now, local_now=clock.local),
    )


def _best_branches(rows: Sequence[Row[tuple[Merchant, Branch, float]]], clock: Clock) -> list[NearStore]:
    """**متجرٌ واحدٌ بطاقةٌ واحدة**: أقربُ فرعٍ مفتوح، وإلا أقربُ فرع. ثمّ المفتوحُ قبل المغلق، والأقربُ أوّلاً."""
    best: dict[uuid.UUID, NearStore] = {}
    for row in rows:
        found = _as_near(row, clock)
        held = best.get(found.merchant.id)
        if held is None or (found.is_open and not held.is_open):
            best[found.merchant.id] = found
    return sorted(best.values(), key=lambda store: (not store.is_open, store.distance_km))


def eta_of(store: NearStore, rules: DeliveryRules) -> delivery_eta.Window:
    return delivery_eta.for_store(rules, prep_min=store.branch.prep_time_default_min, straight_km=store.distance_km)


def _like(text: str) -> str:
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


async def stores_near(
    session: AsyncSession,
    *,
    country: CountryCode,
    lat: float,
    lng: float,
    section: str | None = None,
    query: str | None = None,
    sort: str = "nearest",
    open_now: bool = False,
    limit: int = 30,
    offset: int = 0,
) -> tuple[list[NearStore], int, DeliveryRules, Clock]:
    """**المفتوحُ قبل المغلق في كلِّ ترتيب** — و«الأسرعُ» من الموعد الذي تعرضه البطاقةُ نفسُها، والأقربُ عند التساوي."""
    rules = await open_rules(session, country)
    clock = await clock_of(session, country)
    # **متجرٌ بلا صنفٍ واحدٍ لا يُعرض** — بطاقةٌ تفتح على صفحةٍ فارغة
    where: list[Any] = [exists().where(MenuItem.merchant_id == Merchant.id, MenuItem.is_active.is_(True))]
    if section == "taxoeat":
        where.append(Merchant.category.in_(TAXOEAT_CATEGORIES))
    elif section is not None:
        where.append(Merchant.category == section)
    if query:
        pattern = _like(query)
        where.append(
            or_(
                Merchant.name.ilike(pattern),
                exists().where(MenuItem.merchant_id == Merchant.id, MenuItem.is_active.is_(True), MenuItem.name.ilike(pattern)),
            )
        )
    stores = _best_branches(await _near(session, country=country, rules=rules, lat=lat, lng=lng, where=where), clock)
    if open_now:
        stores = [store for store in stores if store.is_open]
    if sort == "fastest":
        stores.sort(key=lambda store: (not store.is_open, eta_of(store, rules).first, store.distance_km))
    return stores[offset : offset + limit], len(stores), rules, clock


async def store_at(
    session: AsyncSession, *, country: CountryCode, lat: float, lng: float, merchant_id: uuid.UUID, branch_id: uuid.UUID | None = None
) -> tuple[NearStore, DeliveryRules, Clock]:
    """متجرٌ بعينه **كما يصل إلى هذا العنوان** — والبعيدُ يُقال له «خارج النطاق»، وغيرُ العامل «غيرُ موجود»."""
    rules = await open_rules(session, country)
    clock = await clock_of(session, country)
    where: list[Any] = [Merchant.id == merchant_id]
    if branch_id is not None:
        where.append(Branch.id == branch_id)
    found = _best_branches(await _near(session, country=country, rules=rules, lat=lat, lng=lng, where=where), clock)
    if found:
        return found[0], rules, clock
    known = await session.scalar(
        select(Merchant.category).where(Merchant.id == merchant_id, Merchant.country_code == country, Merchant.status == "active")
    )
    if known is None or (known == "pharmacy" and not rules.pharmacy_enabled):
        raise NotFound("المتجر غير موجود")
    raise OutOfDeliveryRadius()


# ------------------------------------------------------------------ القائمة

Groups = list[tuple[ItemOptionGroup, list[ItemOption]]]


def can_be_chosen(groups: Groups) -> bool:
    """**مجموعةٌ إلزاميّةٌ نفدت خياراتُها توقف الصنفَ كلَّه** — وإلا دخل الزبونُ صفحةً لا يستطيع إتمامَها."""
    return all(sum(option.is_available for option in options) >= group.min_select for group, options in groups)


@dataclass(frozen=True, slots=True)
class ShownItem:
    item: MenuItem
    groups: Groups
    is_available: bool


async def menu_for(session: AsyncSession, store: NearStore, clock: Clock) -> list[tuple[MenuCategory, list[ShownItem]]]:
    """أقسامٌ فيها ما يُعرض. **الموقوتُ خارج نافذته لا يظهر، والنافدُ يظهر معلَّماً** (§D16، اللحظة ٢)."""
    unavailable = await merchant_menu.unavailable_in(session, store.branch.id)
    items = [
        item
        for item in await merchant_menu.items_of(session, store.merchant.id)
        if item.is_active and branch_hours.in_daily_window(item.available_from, item.available_to, clock.local.time())
    ]
    options = await merchant_menu.options_of(session, [item.id for item in items])
    shown: dict[uuid.UUID, list[ShownItem]] = {}
    for item in items:
        groups = options.get(item.id, [])
        ready = merchant_menu.is_orderable(item, now=clock.now, local_now=clock.local, unavailable=unavailable) and can_be_chosen(groups)
        shown.setdefault(item.category_id, []).append(ShownItem(item=item, groups=groups, is_available=ready))
    return [
        (category, shown[category.id])
        for category in await merchant_menu.categories_of(session, store.merchant.id)
        if category.is_active and category.id in shown
    ]


#: كم متجراً يُؤخذ منه طبقُ الرئيسيّة — والرأسُ يعرضها بالتناوب
FEATURED_STORES = 6


async def featured(
    session: AsyncSession, *, country: CountryCode, lat: float, lng: float
) -> tuple[list[tuple[NearStore, ShownItem]], DeliveryRules, Clock]:
    """**طبقٌ واحدٌ مصوَّرٌ يُطلب الآن من كلِّ متجرٍ مفتوحٍ قريب** — لرأس الرئيسيّة. وأوّلُ القائمة أوّلاً: ترتيبُها قرارُ صاحبها."""
    rules = await open_rules(session, country)
    clock = await clock_of(session, country)
    pictured = [MenuItem.is_active.is_(True), MenuItem.image_path.is_not(None)]
    rows = await _near(
        session, country=country, rules=rules, lat=lat, lng=lng, where=[exists().where(MenuItem.merchant_id == Merchant.id, *pictured)]
    )
    stores = [store for store in _best_branches(rows, clock) if store.is_open][:FEATURED_STORES]
    items: dict[uuid.UUID, list[MenuItem]] = {}
    for item in await session.scalars(
        select(MenuItem)
        .join(MenuCategory, MenuCategory.id == MenuItem.category_id)
        .where(MenuItem.merchant_id.in_([store.merchant.id for store in stores]), MenuCategory.is_active.is_(True), *pictured)
        .order_by(MenuCategory.sort_order, MenuItem.sort_order, MenuItem.created_at)
    ):
        items.setdefault(item.merchant_id, []).append(item)
    options = await merchant_menu.options_of(session, [item.id for held in items.values() for item in held])
    found: list[tuple[NearStore, ShownItem]] = []
    for store in stores:
        unavailable = await merchant_menu.unavailable_in(session, store.branch.id)
        for item in items.get(store.merchant.id, []):
            groups = options.get(item.id, [])
            if merchant_menu.is_orderable(item, now=clock.now, local_now=clock.local, unavailable=unavailable) and can_be_chosen(groups):
                found.append((store, ShownItem(item=item, groups=groups, is_available=True)))
                break
    return found, rules, clock


# ------------------------------------------------------------------ السلّة


@dataclass(frozen=True, slots=True)
class CartLine:
    item_id: uuid.UUID
    qty: int
    option_ids: tuple[uuid.UUID, ...] = ()


@dataclass(frozen=True, slots=True)
class PricedLine:
    """**لقطةٌ لا مرجع**: الاسمُ والسعرُ والخياراتُ كما كانت لحظةَ الحساب."""

    item_id: uuid.UUID
    item_name: str
    qty: int
    unit_price: Decimal
    line_total: Decimal
    options: tuple[dict[str, str], ...]


@dataclass(frozen=True, slots=True)
class PricedCart:
    store: NearStore
    lines: tuple[PricedLine, ...]
    money: delivery_pricing.OrderMoney
    distance_km: Decimal
    currency: Currency
    #: كم ينقص الأصنافَ عن أقلِّ طلبٍ للمتجر — صفرٌ إن بلغته
    shortfall: Decimal
    rules: DeliveryRules


def _chosen(groups: Groups, option_ids: tuple[uuid.UUID, ...], field: str) -> list[tuple[ItemOptionGroup, ItemOption]]:
    wanted = set(option_ids)
    if len(wanted) != len(option_ids):
        raise OptionSelectionInvalid("خيارٌ مكرَّر", field=field)
    picked: list[tuple[ItemOptionGroup, ItemOption]] = []
    for group, options in groups:
        mine = [option for option in options if option.id in wanted]
        if not group.min_select <= len(mine) <= group.max_select:
            raise OptionSelectionInvalid(f"راجع اختيارَك في «{group.name}»", field=field)
        if any(not option.is_available for option in mine):
            raise ItemUnavailable("خيارٌ ممّا اخترته لم يعد متوفّراً", field=field)
        picked += [(group, option) for option in mine]
    if len(picked) != len(wanted):
        # خيارٌ حُذف من القائمة، أو ليس لهذا الصنف
        raise OptionSelectionInvalid("خيارٌ لم يعد موجوداً", field=field)
    return picked


async def _priced_lines(session: AsyncSession, store: NearStore, clock: Clock, lines: Sequence[CartLine]) -> tuple[PricedLine, ...]:
    ids = {line.item_id for line in lines}
    items = {
        item.id: item
        for item in await session.scalars(
            select(MenuItem)
            .join(MenuCategory, MenuCategory.id == MenuItem.category_id)
            .where(MenuItem.id.in_(ids), MenuItem.merchant_id == store.merchant.id, MenuCategory.is_active.is_(True))
        )
    }
    options = await merchant_menu.options_of(session, list(items))
    unavailable = await merchant_menu.unavailable_in(session, store.branch.id)
    priced: list[PricedLine] = []
    for index, line in enumerate(lines):
        field = f"items[{index}]"
        item = items.get(line.item_id)
        if item is None or not merchant_menu.is_orderable(item, now=clock.now, local_now=clock.local, unavailable=unavailable):
            raise ItemUnavailable(f"«{item.name}» غيرُ متوفّرٍ الآن" if item else None, field=field)
        picked = _chosen(options.get(item.id, []), line.option_ids, f"{field}.options")
        unit = item.base_price + sum((option.price_delta for _, option in picked), Decimal("0.000"))
        priced.append(
            PricedLine(
                item_id=item.id,
                item_name=item.name,
                qty=line.qty,
                unit_price=unit,
                line_total=unit * line.qty,
                options=tuple({"group": group.name, "option": option.name, "price_delta": str(option.price_delta)} for group, option in picked),
            )
        )
    return tuple(priced)


async def road_km(session: AsyncSession, redis: Redis, *, country: CountryCode, branch: Branch, lat: float, lng: float) -> Decimal:
    """مسافةُ الطريق من الفرع إلى العنوان. **والمفتاحُ يحمل موقعَ الفرع** — فرعٌ نُقل لا يُسعَّر من موضعه القديم."""
    point = func.geometry(Branch.location)
    from_lat, from_lng = (await session.execute(select(func.ST_Y(point), func.ST_X(point)).where(Branch.id == branch.id))).one()
    key = f"delivery:road:{from_lat:.5f},{from_lng:.5f}:{lat:.4f},{lng:.4f}"
    held = await redis.get(key)
    if held is not None:
        return Decimal(held.decode() if isinstance(held, bytes) else held)
    route = await directions.route_between(
        session, directions.Coordinates(from_lat, from_lng), directions.Coordinates(lat, lng), country
    )
    distance = Decimal(route.distance_km).quantize(Decimal("0.01"))
    await redis.set(key, str(distance), ex=ROAD_TTL_SECONDS)
    return distance


async def _distance(session: AsyncSession, redis: Redis, *, country: CountryCode, store: NearStore, lat: float, lng: float, fee_is_flat: bool) -> Decimal:
    """**ومزوّدُ الطرق الساقطُ لا يُسقط السلّة حين يكون الرسمُ ثابتاً** — المبلغُ هو هو قربَ المتجرُ أو بعُد، فالمسافةُ للعلم وحدَه.

    وحين يتغيّر الرسمُ بالمسافة: لا مبلغَ يُخمَّن، ويُردّ الطلب. و«لا طريقَ بين النقطتين» جوابٌ لا سقوط.
    """
    try:
        return await road_km(session, redis, country=country, branch=store.branch, lat=lat, lng=lng)
    except (RoutingUnavailable, RoutingFailed) as problem:
        answered = isinstance(problem, RoutingFailed) and problem.message != RoutingFailed.message
        if answered or not fee_is_flat:
            raise
        return (store.distance_km * delivery_eta.DETOUR).quantize(Decimal("0.01"))


async def price_cart(
    session: AsyncSession,
    redis: Redis,
    *,
    country: CountryCode,
    merchant_id: uuid.UUID,
    branch_id: uuid.UUID,
    lat: float,
    lng: float,
    lines: Sequence[CartLine],
) -> PricedCart:
    """**سعرُ السلّة كما سيُدفع** — يناديه بابُ السلّة وبابُ الطلب معاً. والفرعُ مُسمّىً: الزبونُ اختار منه."""
    if not lines:
        raise InvalidInput("السلّةُ فارغة", field="items")
    store, rules, clock = await store_at(session, country=country, lat=lat, lng=lng, merchant_id=merchant_id, branch_id=branch_id)
    priced = await _priced_lines(session, store, clock, lines)
    currency = currency_for_country(country)
    policy = await rounding.policy_for(session, country)
    flat = delivery_pricing.flat_delivery_fee(rules, currency, policy) is not None
    distance = await _distance(session, redis, country=country, store=store, lat=lat, lng=lng, fee_is_flat=flat)
    subtotal = sum((line.line_total for line in priced), Decimal("0.000"))
    money = delivery_pricing.money_of(
        merchant=store.merchant,
        rules=rules,
        subtotal=subtotal,
        distance_km=distance,
        currency=currency,
        policy=policy,
        now=clock.now,
    )
    return PricedCart(
        store=store,
        lines=priced,
        money=money,
        distance_km=distance,
        currency=currency,
        shortfall=max(store.merchant.min_order_amount - subtotal, Decimal("0.000")),
        rules=rules,
    )
