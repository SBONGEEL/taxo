"""**مُنشئُ حملات الكباتن** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السادس/ب — SPEC §١٤٨-ب).

* **تُنشأ مسوّدةً** — من جديد أو **نسخاً** من حملةٍ قائمة. **والقيمُ** (الأيّام، العمولة، التواريخ) وتغييرُ الحال **للمالك أو لصلاحيّة
  «مال الحملات»** (`campaigns.money`)؛ والتسويقُ وحدَه يكتب الاسمَ والنصوصَ والجمهورَ في المسوّدة ولا يفعّل (البند ٩).
* **من يستحقّ** (`audience`): معتمدٌ بين تاريخين · كلُّ المعتمدين · المؤسّسون · غيرُ نشطٍ منذ N يوماً · قائمةٌ مختارة — داخل الدولة،
  ومدنٌ وفئاتٌ اختياريّة، **وحساباتُ التجربة خارجها دائماً**. **والمعاينةُ أعدادٌ لا أسماء.**
* **المنحة**: أيّامٌ مجّانيّة (تُضاف **بعد** تغطية الكابتن القائمة) **أو حتى تاريخ** (لا يُكتب شيءٌ إن بلغته تغطيتُه)، و/أو عمولةٌ صفرٌ أو
  مخفّضةٌ للمدّة نفسِها — **اشتراكٌ بصفر مالٍ من البابِ الواحد** (`subscriptions._create`) وقيدُ تدقيق؛ **ولا يُقصَّر أحدٌ أبداً.**
* **طريقةُ المنح**: آليّاً عند الاعتماد (`on_approval`) · لكلِّ مستحقٍّ عند البدء (`at_start`، يمنحه المسحُ اليوميّ) · يدويّاً (`manual`).
* **حدُّ التراكب** (البند ٨): لا يُمنح كابتنٌ سارياً في `max_stacked` حملةً (حملةُ الإطلاق منها) — **يُتخطّى ويُعدّ**.
* **التعديلُ يسري على المنح القادمة وحدَها** — المنحُ القائمةُ لا تُمسّ.
"""

from __future__ import annotations

import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import exists, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, Conflict, InvalidInput, NotFound, PermissionDenied
from app.models.captain_campaign import (
    AUDIENCES,
    COMMISSION_MODES,
    DELIVERIES,
    CaptainCampaign,
    CaptainCampaignGrant,
)
from app.models.driver import Driver
from app.models.enums import AdminPermission, AuditAction, CountryCode, DriverStatus, PaymentMethod
from app.models.founder import Founder
from app.models.launch_campaign import LaunchCampaignGrant
from app.models.user import User

REFERENCE = "حملةُ كباتن — {name}"
ENTITY = "captain_campaign"
GRANT_ENTITY = "captain_campaign_grant"
TEXT_KEYS = ("banner_ar", "banner_fr", "countdown_ar", "countdown_fr", "notification_ar", "notification_fr")
#: **القيم** — لا يكتبها إلا المالكُ أو «مال الحملات» (البند ٩)
VALUE_FIELDS = ("starts_on", "ends_on", "free_days", "free_until", "commission_mode", "commission_percent", "delivery")
#: **ما يكتبه التسويقُ في المسوّدة**
TEXT_FIELDS = (
    "name", "city_ids", "vehicle_categories", "audience", "approved_from", "approved_to", "inactive_days",
    "selected_driver_ids", "texts",
)
TRANSITIONS = {
    "draft": {"active", "ended"},
    "active": {"paused", "ended"},
    "paused": {"active", "ended"},
    "ended": set(),
}


def _now() -> datetime:
    return datetime.now(UTC)


async def can_money(session: AsyncSession, actor: User) -> bool:
    from app.services import permissions as permissions_service

    return await permissions_service.holds(session, actor, AdminPermission.CAMPAIGNS_MONEY)


async def _zone(session: AsyncSession, country: CountryCode) -> ZoneInfo:
    from app.services import stats

    return await stats._zone(session, country)


async def _day_start(session: AsyncSession, country: CountryCode, day: date) -> datetime:
    return datetime.combine(day, time(0, 0), await _zone(session, country)).astimezone(UTC)


def _snapshot(row: CaptainCampaign) -> dict:
    return {
        key: (str(value) if isinstance(value, (date, Decimal, uuid.UUID)) else value)
        for key in (*TEXT_FIELDS, *VALUE_FIELDS, "status", "country_code")
        for value in [getattr(row, key)]
    } | {"country_code": row.country_code.value}


def _validate(row: CaptainCampaign) -> None:
    if not row.name or not row.name.strip():
        raise InvalidInput("اسمُ الحملة مطلوب", field="name")
    if row.audience not in AUDIENCES:
        raise InvalidInput("جمهورٌ غيرُ معروف", field="audience")
    if row.commission_mode not in COMMISSION_MODES:
        raise InvalidInput("وضعُ عمولةٍ غيرُ معروف", field="commission_mode")
    if row.delivery not in DELIVERIES:
        raise InvalidInput("طريقةُ منحٍ غيرُ معروفة", field="delivery")
    if row.ends_on < row.starts_on:
        raise InvalidInput("النهايةُ لا تسبق البداية", field="ends_on")
    if row.free_days is not None and row.free_until is not None:
        raise InvalidInput("الميزةُ أيّامٌ **أو** حتى تاريخ — لا الاثنان", field="free_until")
    if row.free_days is not None and not 1 <= row.free_days <= 365:
        raise InvalidInput("الأيّامُ بين 1 و365", field="free_days")
    if row.free_until is not None and row.free_until < row.starts_on:
        raise InvalidInput("«حتى تاريخ» لا يسبق البداية", field="free_until")
    if row.commission_mode == "reduced":
        if row.commission_percent is None or not Decimal("0") <= row.commission_percent < Decimal("100"):
            raise InvalidInput("نسبةُ العمولة المخفّضة بين 0 و100", field="commission_percent")
    elif row.commission_percent is not None:
        row.commission_percent = None
    if row.audience == "approved_between" and (row.approved_from is None or row.approved_to is None or row.approved_to < row.approved_from):
        raise InvalidInput("«معتمدٌ بين تاريخين» يحتاج التاريخين", field="approved_from")
    if row.audience == "inactive" and (row.inactive_days is None or not 1 <= row.inactive_days <= 365):
        raise InvalidInput("«غيرُ نشط» يحتاج عددَ الأيّام (1–365)", field="inactive_days")
    if not isinstance(row.texts, dict) or any(k not in TEXT_KEYS or not isinstance(v, str) or len(v) > 300 for k, v in row.texts.items()):
        raise InvalidInput("النصوصُ: الشريطُ والعدّادُ والإشعارُ بالعربيّة والفرنسيّة، 300 حرفٍ لكلٍّ", field="texts")
    for key in ("city_ids", "selected_driver_ids"):
        values = getattr(row, key) or []
        try:
            setattr(row, key, [str(uuid.UUID(str(v))) for v in values])
        except ValueError as exc:
            raise InvalidInput("معرّفٌ غيرُ صالح", field=key) from exc
    row.vehicle_categories = [str(v) for v in (row.vehicle_categories or [])]


def _has_benefit(row: CaptainCampaign) -> bool:
    return row.free_days is not None or row.free_until is not None or row.commission_mode != "none"


async def get(session: AsyncSession, campaign_id: uuid.UUID, *, lock: bool = False) -> CaptainCampaign:
    query = select(CaptainCampaign).where(CaptainCampaign.id == campaign_id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    row = await session.scalar(query)
    if row is None:
        raise NotFound("لا حملةَ بهذا المعرّف")
    return row


async def list_for(session: AsyncSession, country: CountryCode | None) -> list[CaptainCampaign]:
    query = select(CaptainCampaign).order_by(CaptainCampaign.created_at.desc())
    if country is not None:
        query = query.where(CaptainCampaign.country_code == country)
    return list((await session.scalars(query)).all())


def _apply(row: CaptainCampaign, data: dict, *, money: bool) -> dict:
    diff: dict[str, dict] = {}
    for key, value in data.items():
        if key not in (*TEXT_FIELDS, *VALUE_FIELDS):
            continue
        old = getattr(row, key)
        if old == value:
            continue
        if key in VALUE_FIELDS and not money:
            raise PermissionDenied("قيمُ الحملة (الأيّام والعمولة والتواريخ وطريقةُ المنح) لصلاحيّة «مال الحملات» وحدَها")
        diff[key] = {"from": str(old) if old is not None else None, "to": str(value) if value is not None else None}
        setattr(row, key, value)
    return diff


async def _tracking_code(session: AsyncSession, *, name: str, country: CountryCode, actor: User) -> str:
    """**رابطُ التتبّع في «النتائج»** — رابطُ كباتن بعنوان الحملة؛ وإن تعذّر فرمزٌ محلّيٌّ لا يُكسر به الإنشاء."""
    from app.services import acquisition

    try:
        async with session.begin_nested():
            link, _ = await acquisition.create_link(
                session, label=f"حملة كباتن — {name}"[:120], app="captain", country=country,
                campaign_id=None, promo_code_id=None, actor=actor,
            )
            return link.code
    except (AppError, IntegrityError):
        return "cc-" + secrets.token_hex(6)


async def create(session: AsyncSession, *, actor: User, data: dict) -> CaptainCampaign:
    """**حملةٌ جديدةٌ مسوّدةً.** بلا «مال الحملات» تُكتب القيمُ بافتراضها (بلا ميزة، شهرٌ من اليوم) ولا تُقبل غيرُها."""
    money = await can_money(session, actor)
    country = CountryCode(data["country_code"])
    today = datetime.now(await _zone(session, country)).date()
    row = CaptainCampaign(
        name=str(data.get("name") or "").strip(),
        country_code=country,
        audience=data.get("audience") or "all_approved",
        starts_on=today,
        ends_on=today + timedelta(days=30),
        commission_mode="none",
        delivery="manual",
        status="draft",
        texts={},
        city_ids=[],
        vehicle_categories=[],
        selected_driver_ids=[],
        created_by=actor.id,
        tracking_code="pending",
    )
    _apply(row, {k: v for k, v in data.items() if k != "country_code"}, money=money)
    _validate(row)
    row.tracking_code = await _tracking_code(session, name=row.name, country=country, actor=actor)
    session.add(row)
    await session.flush()
    from app.services import audit

    await audit.record(session, actor=actor, action=AuditAction.CREATE, entity_type=ENTITY, entity_id=row.id, details=_snapshot(row))
    return row


async def copy(session: AsyncSession, *, actor: User, campaign_id: uuid.UUID) -> CaptainCampaign:
    """**«نسخ» حملةٍ قالباً** — كلُّ حقولها في مسوّدةٍ جديدة («نسخة من …»)، والحالُ مسوّدة، ورابطُ تتبّعٍ جديد. **النسخُ لا يفعّل شيئاً**،
    فيجوز للتسويق؛ وتغييرُ قيمِ النسخة بعده يحتاج «مال الحملات» كأيِّ حملة."""
    from app.services import audit

    source = await get(session, campaign_id)
    row = CaptainCampaign(
        name=f"نسخة من {source.name}"[:120],
        country_code=source.country_code,
        **{key: getattr(source, key) for key in (*TEXT_FIELDS, *VALUE_FIELDS) if key != "name"},
        status="draft",
        copied_from=source.id,
        created_by=actor.id,
        tracking_code="pending",
    )
    row.texts = dict(source.texts or {})
    row.tracking_code = await _tracking_code(session, name=row.name, country=row.country_code, actor=actor)
    session.add(row)
    await session.flush()
    await audit.record(
        session, actor=actor, action=AuditAction.CREATE, entity_type=ENTITY, entity_id=row.id,
        details=_snapshot(row) | {"copied_from": str(source.id)},
    )
    return row


async def update(session: AsyncSession, *, actor: User, campaign_id: uuid.UUID, data: dict) -> CaptainCampaign:
    """**التعديلُ يسري على المنح القادمة وحدَها** — لا يُمسّ اشتراكٌ ولا منحةٌ قائمة. والقيمُ لـ«مال الحملات»؛ والحملةُ المنتهيةُ لا تُحرَّر."""
    from app.services import audit

    row = await get(session, campaign_id, lock=True)
    if row.status == "ended":
        raise Conflict("الحملةُ منتهية — انسخها قالباً لحملةٍ جديدة")
    money = await can_money(session, actor)
    if row.status != "draft" and not money and any(k in data for k in TEXT_FIELDS if k not in ("name", "texts")):
        raise PermissionDenied("جمهورُ حملةٍ نشطةٍ أو موقوفةٍ لصلاحيّة «مال الحملات»")
    diff = _apply(row, data, money=money)
    _validate(row)
    if diff:
        await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type=ENTITY, entity_id=row.id, changes=diff)
    await session.flush()
    await session.refresh(row)
    return row


async def set_status(session: AsyncSession, *, actor: User, campaign_id: uuid.UUID, status: str) -> CaptainCampaign:
    """**مسوّدة ← نشطة ← موقوفة ← منتهية** — لـ«مال الحملات» وحدَها. **والتفعيلُ يشترط ميزة**؛ و«عند البدء» يمنح المسحُ يومَ البدء."""
    from app.services import audit

    if not await can_money(session, actor):
        raise PermissionDenied("تفعيلُ الحملة وإيقافُها وإنهاؤها لصلاحيّة «مال الحملات» وحدَها")
    row = await get(session, campaign_id, lock=True)
    if status not in TRANSITIONS.get(row.status, set()):
        raise Conflict(f"لا انتقالَ من «{row.status}» إلى «{status}»")
    if status == "active" and not _has_benefit(row):
        raise InvalidInput("الحملةُ بلا ميزة — أيّامٌ مجّانيّة أو عمولةٌ صفرٌ أو مخفّضة", field="free_days")
    before = row.status
    row.status = status
    await audit.record(
        session, actor=actor, action=AuditAction.UPDATE, entity_type=ENTITY, entity_id=row.id,
        changes={"status": {"from": before, "to": status}},
    )
    await session.flush()
    await session.refresh(row)
    return row


# ═══════════════════════════════════════════════════════ من يستحقّ


def _eligible_query(row: CaptainCampaign, now: datetime):
    from app.models.ride import Ride
    from app.models.vehicle import Vehicle

    query = (
        select(Driver)
        .join(User, User.id == Driver.user_id)
        .where(
            User.country_code == row.country_code,
            User.is_test.is_(False),
            Driver.status == DriverStatus.APPROVED,
            Driver.first_approved_at.is_not(None),
        )
    )
    if row.city_ids:
        query = query.where(Driver.city_id.in_([uuid.UUID(v) for v in row.city_ids]))
    if row.vehicle_categories:
        query = query.where(
            exists().where(Vehicle.driver_id == Driver.id, Vehicle.category.in_(list(row.vehicle_categories)))
        )
    if row.audience == "approved_between" and row.approved_from and row.approved_to:
        query = query.where(
            func.date(Driver.first_approved_at) >= row.approved_from,
            func.date(Driver.first_approved_at) <= row.approved_to,
        )
    elif row.audience == "founders":
        query = query.where(exists().where(Founder.driver_id == Driver.id))
    elif row.audience == "inactive" and row.inactive_days:
        since = now - timedelta(days=row.inactive_days)
        query = query.where(~exists().where(Ride.driver_id == Driver.id, Ride.created_at >= since))
    elif row.audience == "selected":
        ids = [uuid.UUID(v) for v in (row.selected_driver_ids or [])]
        query = query.where(Driver.id.in_(ids) if ids else Driver.id.is_(None))
    return query


async def _active_count(session: AsyncSession, driver_id: uuid.UUID, now: datetime) -> int:
    launch = await session.scalar(
        select(func.count()).select_from(LaunchCampaignGrant).where(
            LaunchCampaignGrant.driver_id == driver_id, LaunchCampaignGrant.ends_at > now
        )
    )
    mine = await session.scalar(
        select(func.count()).select_from(CaptainCampaignGrant).where(
            CaptainCampaignGrant.driver_id == driver_id, CaptainCampaignGrant.ends_at > now
        )
    )
    return int(launch or 0) + int(mine or 0)


async def _max_stacked(session: AsyncSession, country: CountryCode) -> int:
    from app.services import launch_campaign

    return int((await launch_campaign.get(session, country)).max_stacked or 1)


@dataclass(frozen=True, slots=True)
class Preview:
    """**أعدادٌ لا أسماء** (البند ٧)."""

    eligible: int
    already_granted: int
    over_stack_limit: int
    would_grant: int


async def preview(session: AsyncSession, campaign_id: uuid.UUID) -> Preview:
    row = await get(session, campaign_id)
    now = _now()
    drivers = (await session.scalars(_eligible_query(row, now))).all()
    granted = set(
        (await session.scalars(select(CaptainCampaignGrant.driver_id).where(CaptainCampaignGrant.campaign_id == row.id))).all()
    )
    cap = await _max_stacked(session, row.country_code)
    over = 0
    fresh = 0
    for driver in drivers:
        if driver.id in granted:
            continue
        if await _active_count(session, driver.id, now) >= cap:
            over += 1
        else:
            fresh += 1
    return Preview(eligible=len(drivers), already_granted=len(granted), over_stack_limit=over, would_grant=fresh)


# ═══════════════════════════════════════════════════════ المنحة


async def _window_end(session: AsyncSession, row: CaptainCampaign, start: datetime) -> datetime:
    if row.free_until is not None:
        return await _day_start(session, row.country_code, row.free_until + timedelta(days=1))
    if row.free_days is not None:
        return start + timedelta(days=row.free_days)
    # **عمولةٌ وحدَها** — للمدّة نفسِها: حتى آخر يومٍ في الحملة
    return await _day_start(session, row.country_code, row.ends_on + timedelta(days=1))


def _commission(row: CaptainCampaign) -> Decimal | None:
    if row.commission_mode == "zero":
        return Decimal("0")
    if row.commission_mode == "reduced" and row.commission_percent is not None:
        return Decimal(row.commission_percent)
    return None


async def grant(
    session: AsyncSession,
    *,
    campaign: CaptainCampaign,
    driver_id: uuid.UUID,
    source: str,
    actor: User | None,
    redis: object | None = None,
) -> CaptainCampaignGrant | None:
    """**يمنح كابتناً واحداً** — تحت قفل صفّه، مرّةً لكلِّ حملة، **ولا يقصّر أحداً**؛ ويعيد `None` إن لم يُكتب شيء (منحٌ سابق، حدُّ التراكب،
    خارج النافذة، أو تغطيتُه تبلغ «حتى تاريخ»)."""
    from app.services import audit, launch_campaign, subscriptions

    now = _now()
    starts = await _day_start(session, campaign.country_code, campaign.starts_on)
    ends = await _day_start(session, campaign.country_code, campaign.ends_on + timedelta(days=1))
    if campaign.status != "active" or not (starts <= now < ends):
        return None
    driver = await subscriptions._locked_driver(session, driver_id)
    if driver.status is not DriverStatus.APPROVED:
        return None
    if await session.scalar(
        select(CaptainCampaignGrant.id).where(
            CaptainCampaignGrant.campaign_id == campaign.id, CaptainCampaignGrant.driver_id == driver.id
        )
    ) is not None:
        return None
    if await _active_count(session, driver.id, now) >= await _max_stacked(session, campaign.country_code):
        return None
    plan = await launch_campaign._plan_for(session, campaign.country_code)
    override = _commission(campaign)
    reference = REFERENCE.format(name=campaign.name)[:200]
    subscription = None
    window_start = now
    if plan is not None and (campaign.free_days is not None or campaign.free_until is not None):
        try:
            async with session.begin_nested():
                if campaign.free_days is not None:
                    # **أيّامٌ تُضاف بعد التغطية القائمة** — لا يضيع يومٌ ولا يُقصَّر أحد
                    subscription = await subscriptions._create(
                        session, driver=driver, plan=plan, method=PaymentMethod.PROMO, amount_paid=Decimal("0.000"),
                        reference=reference, days=campaign.free_days, commission_override=override,
                    )
                    current = await subscriptions.current_subscription(session, driver.id)
                    driver.commission_percent_from_subscription = (
                        current.commission_percent_at_purchase if current is not None else None
                    )
                else:
                    target = await _window_end(session, campaign, now)
                    subscription = await launch_campaign.cover_until(
                        session, driver=driver, plan=plan, target=target, commission_override=override, reference=reference,
                    )
        except AppError:
            subscription = None
        if subscription is None and campaign.commission_mode == "none":
            return None  # **تغطيتُه تبلغ ما تعطيه الحملة** — لا شيءَ يُضاف ولا يُعدّ منحة
    if subscription is not None:
        window_start, window_end = subscription.starts_at, subscription.expires_at
    else:
        window_end = await _window_end(session, campaign, now)
    if window_end <= window_start:
        return None
    row = CaptainCampaignGrant(
        campaign_id=campaign.id,
        driver_id=driver.id,
        subscription_id=subscription.id if subscription is not None else None,
        starts_at=window_start,
        ends_at=window_end,
        source=source,
    )
    session.add(row)
    try:
        async with session.begin_nested():
            await session.flush()
    except IntegrityError:
        return None
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.CREATE,
        entity_type=GRANT_ENTITY,
        entity_id=row.id,
        details={
            "campaign_id": str(campaign.id),
            "driver_id": str(driver.id),
            "source": source,
            "starts_at": window_start.isoformat(),
            "ends_at": window_end.isoformat(),
            "subscription_id": str(subscription.id) if subscription is not None else None,
            "commission_mode": campaign.commission_mode,
            "commission_percent": str(campaign.commission_percent) if campaign.commission_percent is not None else None,
        },
    )
    body = str((campaign.texts or {}).get("notification_ar") or "").strip()
    if redis is not None and body:
        from app.services import notifications

        await notifications.publish_captain_campaign(
            session, redis, driver_user_id=driver.user_id, title=campaign.name, body=body, campaign_id=campaign.id
        )
    return row


async def grant_manual(
    session: AsyncSession, *, actor: User, campaign_id: uuid.UUID, driver_id: uuid.UUID, redis: object | None = None
) -> CaptainCampaignGrant:
    """**منحٌ يدويٌّ لكابتنٍ مستحقّ** — مالٌ يُعطى، فلـ«مال الحملات» وحدَها."""
    if not await can_money(session, actor):
        raise PermissionDenied("المنحُ لصلاحيّة «مال الحملات» وحدَها")
    campaign = await get(session, campaign_id)
    eligible = await session.scalar(_eligible_query(campaign, _now()).where(Driver.id == driver_id))
    if eligible is None:
        raise Conflict("الكابتنُ خارج جمهور الحملة")
    made = await grant(session, campaign=campaign, driver_id=driver_id, source="manual", actor=actor, redis=redis)
    if made is None:
        raise Conflict("لم يُمنح: الحملةُ غيرُ نشطةٍ الآن، أو مُنحها من قبل، أو بلغ حدَّ التراكب، أو تغطيتُه تبلغ ما تعطيه")
    return made


async def on_approval(session: AsyncSession, *, driver: Driver) -> None:
    """**حملاتُ «عند الاعتماد»** النشطةُ في دولة الكابتن — **ولا يُسقط الاعتمادَ خطأٌ هنا**."""
    country = await session.scalar(select(User.country_code).where(User.id == driver.user_id))
    if country is None:
        return
    try:
        async with session.begin_nested():
            campaigns = (
                await session.scalars(
                    select(CaptainCampaign).where(
                        CaptainCampaign.country_code == country,
                        CaptainCampaign.status == "active",
                        CaptainCampaign.delivery == "on_approval",
                    ).order_by(CaptainCampaign.created_at)
                )
            ).all()
            now = _now()
            for campaign in campaigns:
                hit = await session.scalar(_eligible_query(campaign, now).where(Driver.id == driver.id))
                if hit is not None:
                    await grant(session, campaign=campaign, driver_id=driver.id, source="approval", actor=None)
    except (AppError, IntegrityError):
        return


async def sweep(session: AsyncSession, *, batch: int = 200, redis: object | None = None) -> dict[str, int]:
    """**المسحُ اليوميّ**: «عند البدء» يمنح كلَّ مستحقٍّ في نافذة الحملة، **وما تجاوز نهايتَه يُعلَّم منتهياً.**"""
    from app.services import audit

    now = _now()
    done: dict[str, int] = {}
    rows = (await session.scalars(select(CaptainCampaign).where(CaptainCampaign.status.in_(("active", "paused"))))).all()
    for campaign in rows:
        ends = await _day_start(session, campaign.country_code, campaign.ends_on + timedelta(days=1))
        if now >= ends:
            campaign.status = "ended"
            await audit.record(
                session, actor=None, action=AuditAction.UPDATE, entity_type=ENTITY, entity_id=campaign.id,
                changes={"status": {"from": "active", "to": "ended"}}, details={"reason": "انقضت نهايتُها"},
            )
            continue
        if campaign.status != "active" or campaign.delivery != "at_start":
            continue
        granted = select(CaptainCampaignGrant.driver_id).where(CaptainCampaignGrant.campaign_id == campaign.id)
        drivers = (
            await session.scalars(
                _eligible_query(campaign, now).where(Driver.id.not_in(granted)).order_by(Driver.first_approved_at).limit(batch)
            )
        ).all()
        count = 0
        for driver in drivers:
            if await grant(session, campaign=campaign, driver_id=driver.id, source="start", actor=None, redis=redis) is not None:
                count += 1
        done[str(campaign.id)] = count
    await session.flush()
    return done


async def commission_override_now(session: AsyncSession, driver: Driver, now: datetime | None = None) -> Decimal | None:
    """**عمولةُ حملةٍ ساريةٌ الآن بلا اشتراك** (حملاتُ «العمولة وحدَها») — أدنى نسبةٍ بين المنح السارية، و`None` إن لا شيء."""
    moment = now or _now()
    rows = (
        await session.execute(
            select(CaptainCampaign.commission_mode, CaptainCampaign.commission_percent)
            .join(CaptainCampaignGrant, CaptainCampaignGrant.campaign_id == CaptainCampaign.id)
            .where(
                CaptainCampaignGrant.driver_id == driver.id,
                CaptainCampaignGrant.starts_at <= moment,
                CaptainCampaignGrant.ends_at > moment,
                CaptainCampaign.commission_mode != "none",
            )
        )
    ).all()
    values = [Decimal("0") if mode == "zero" else Decimal(percent) for mode, percent in rows if mode == "zero" or percent is not None]
    return min(values) if values else None


async def results(session: AsyncSession, campaign_id: uuid.UUID) -> dict:
    """**النتائج** — المنحُ بأعدادها ومصدرها، ورمزُ التتبّع الذي تقرؤه «النتائج». أعدادٌ لا أسماء."""
    row = await get(session, campaign_id)
    counts = dict(
        (
            await session.execute(
                select(CaptainCampaignGrant.source, func.count())
                .where(CaptainCampaignGrant.campaign_id == row.id)
                .group_by(CaptainCampaignGrant.source)
            )
        ).all()
    )
    active = await session.scalar(
        select(func.count()).select_from(CaptainCampaignGrant).where(
            CaptainCampaignGrant.campaign_id == row.id, CaptainCampaignGrant.ends_at > _now()
        )
    )
    return {
        "granted": int(sum(counts.values())),
        "by_source": {str(k): int(v) for k, v in counts.items()},
        "active_now": int(active or 0),
        "tracking_code": row.tracking_code,
    }


__all__ = [
    "copy", "create", "grant", "grant_manual", "list_for", "on_approval", "preview", "results", "set_status",
    "sweep", "update",
]
