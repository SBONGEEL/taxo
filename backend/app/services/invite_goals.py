"""**«ادعُ 100 صديق»** — العدُّ والمراجعةُ والمكافأة (أمرُ المالك ٣١/١٢/٢٠٢٦ الثالث، SPEC §١٧٩).

* **الدعوةُ هي الدعوةُ القائمة**: رابطُ الراكب ورمزُه نفسُهما (`referrals`)، والصديقُ يُربط عند فتح حسابه وحدَه — فلا حسابَ قديماً يُحسب.
* **ويُحسب من أكّد رقمَه، وهاتفٌ واحدٌ يُحسب مرّة**: لا من هاتف الداعي، ولا من هاتفٍ فيه حسابٌ أقدم، ولا حسابان من هاتف. وكلُّ ما لم يُحسب معدودٌ بسببه.
* **بلغ العددَ ⇐ ينتظر المالك** (`waiting`) بشروط لحظته مجمَّدة؛ وافق ⇐ تُفتح المكافأةُ أيّاماً معلومة ويصله إشعارٌ له وحدَه؛ رفض ⇐ بسببٍ قصير.
* **والمكافأةُ من باب «رحلة مجانية علينا» نفسِه** (`first_ride`): تتحمّلها TAXO، والكابتنُ يأخذ أجرتَه كاملةً ولا يرى أن الرحلة بخصم، ولا يجتمع معها
  خصمٌ آخر. **ومن له الرحلةُ المجانيّةُ الأولى تُستعمل هي أوّلاً**.
* **مطفأٌ في كلِّ دولةٍ حتى يشعله المالك**. وحساباتُ التجربة ترى نفسَها وحدَها.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from redis.asyncio import Redis
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict, InvalidInput, NotFound
from app.models.auth_session import AuthSession
from app.models.device import DeviceToken
from app.models.enums import AuditAction, CountryCode, RideStatus
from app.models.first_ride import USE_INVITE, USE_INVITE_SMALL, FirstRideUse
from app.models.invite_goal import APPROVED, BIG, OFFERS, REJECTED, SMALL, WAITING, InviteGoal, InviteGoalSetting
from app.models.referral import REFERRAL_TYPE_DRIVER, Referral
from app.models.ride import Ride
from app.models.user import User
from app.services import pricing
from app.services.promo import COUNTED_STATUSES

#: أرقامُ المالك لكلِّ عرضٍ حيث لم تُضبط — `big` من أمره الثالث ٣١/١٢، و`small` من بديله (٢٠ صديقاً إلى التطبيق نفسِه)
DEFAULTS = {
    BIG: {"friends": 100, "percent": Decimal("100"), "max_amount": Decimal("3.000"), "rides": 5, "valid_days": 30},
    SMALL: {"friends": 20, "percent": Decimal("20"), "max_amount": Decimal("1.000"), "rides": 1, "valid_days": 14},
}
#: أيُّ مكافأةٍ حملتها الرحلة — في دفتر الرحلات المجانيّة
USE_OF = {BIG: USE_INVITE, SMALL: USE_INVITE_SMALL}

EDITABLE = ("enabled", "friends", "percent", "max_amount", "rides", "valid_days")


def _now() -> datetime:
    return datetime.now(UTC)


async def settings_for(session: AsyncSession, country: CountryCode, offer: str = BIG) -> InviteGoalSetting:
    """افتراضاتُ المالك لدولةٍ لم تُضبط — **مطفأ**، ولا يُكتب صفٌّ بقراءة."""
    row = await session.scalar(select(InviteGoalSetting).where(InviteGoalSetting.country_code == country, InviteGoalSetting.offer == offer))
    return row or InviteGoalSetting(country_code=country, offer=offer, enabled=False, started_at=None, **DEFAULTS[offer])


async def save(session: AsyncSession, country: CountryCode, values: dict, *, owner: User, offer: str = BIG) -> InviteGoalSetting:
    from app.services import audit

    row = await session.scalar(
        select(InviteGoalSetting).where(InviteGoalSetting.country_code == country, InviteGoalSetting.offer == offer).with_for_update()
    )
    if row is None:
        row = await settings_for(session, country, offer)
        session.add(row)
    changes = {}
    for name in EDITABLE:
        if name in values and values[name] is not None and getattr(row, name) != values[name]:
            changes[name] = {"before": str(getattr(row, name)), "after": str(values[name])}
            setattr(row, name, values[name])
    # **الدعواتُ من يوم التشغيل**: من دعا قبل العرض لم يُوعد بشيء
    if row.enabled and row.started_at is None:
        row.started_at = _now()
    await session.flush()
    if changes:
        await audit.record(
            session, actor=owner, action=AuditAction.UPDATE, entity_type="invite_goal_settings", entity_id=row.id,
            details={"country_code": country.value, "offer": offer}, changes=changes,
        )
    return row


# ------------------------------------------------------------ العدّ


@dataclass
class Tally:
    counted: int = 0
    #: لم تُحسب — بأسبابها
    unconfirmed: int = 0
    same_phone: int = 0
    old_phone: int = 0
    #: لعين المالك وقت المراجعة
    rode: int = 0
    busiest_hour: int = 0
    counted_ids: list[uuid.UUID] = field(default_factory=list)

    def shot(self) -> dict:
        return {name: getattr(self, name) for name in ("counted", "unconfirmed", "same_phone", "old_phone", "rode", "busiest_hour")}


async def _devices(session: AsyncSession, users) -> dict[str, set[uuid.UUID]]:
    """الهاتفُ ← حساباتُه — من الجلسات وأجهزة الإشعار، كما في `first_ride._devices_of`."""
    out: dict[str, set[uuid.UUID]] = {}
    for model in (AuthSession, DeviceToken):
        for device, user_id in await session.execute(select(model.device_id, model.user_id).where(model.user_id.in_(users), model.device_id.is_not(None))):
            out.setdefault(device, set()).add(user_id)
    return out


async def tally(session: AsyncSession, inviter: User, setting: InviteGoalSetting) -> Tally:
    since = setting.started_at
    found = Tally()
    if since is None and not inviter.is_test:
        return found
    rows = (
        await session.execute(
            select(User.id, User.created_at, User.phone_verified_at)
            .join(Referral, Referral.referred_user_id == User.id)
            .where(
                Referral.referrer_user_id == inviter.id, Referral.referral_type.is_distinct_from(REFERRAL_TYPE_DRIVER),
                User.deleted_at.is_(None), User.is_test.is_(inviter.is_test), *([Referral.created_at >= since] if since is not None else []),
            )
            .order_by(User.created_at, User.id)
        )
    ).all()
    if not rows:
        return found
    ids = [row[0] for row in rows]
    of_device = await _devices(session, [*ids, inviter.id])
    phones: dict[uuid.UUID, set[str]] = {}
    for device, users in of_device.items():
        for user_id in users:
            phones.setdefault(user_id, set()).add(device)
    # **من سكن الهاتفَ قبلهم** — أقدمُ حسابٍ آخر على كلِّ هاتف
    first_on: dict[str, datetime] = {}
    if of_device:
        for model in (AuthSession, DeviceToken):
            for device, born in await session.execute(
                select(model.device_id, func.min(User.created_at)).join(User, User.id == model.user_id)
                .where(model.device_id.in_(list(of_device)), model.user_id.not_in(ids)).group_by(model.device_id)
            ):
                first_on[device] = min(born, first_on.get(device, born))
    mine = phones.get(inviter.id, set())
    seen: set[str] = set()
    times: list[datetime] = []
    for user_id, born, verified in rows:
        devices = phones.get(user_id, set())
        if verified is None:
            found.unconfirmed += 1
        elif devices & (mine | seen):
            found.same_phone += 1
        elif any(first_on.get(device, born) < born for device in devices):
            found.old_phone += 1
        else:
            found.counted += 1
            found.counted_ids.append(user_id)
            times.append(born)
        seen |= devices
    if found.counted_ids:
        found.rode = int(
            await session.scalar(
                select(func.count(func.distinct(Ride.rider_id))).where(Ride.rider_id.in_(found.counted_ids), Ride.status == RideStatus.COMPLETED)
            )
            or 0
        )
        start = 0
        for end, moment in enumerate(times):
            while moment - times[start] > timedelta(hours=1):
                start += 1
            found.busiest_hour = max(found.busiest_hour, end - start + 1)
    return found


async def goal_of(session: AsyncSession, user_id: uuid.UUID, offer: str = BIG) -> InviteGoal | None:
    return await session.scalar(select(InviteGoal).where(InviteGoal.user_id == user_id, InviteGoal.offer == offer))


def is_open(setting: InviteGoalSetting, *, test: bool = False) -> bool:
    return setting.enabled or test


@dataclass(frozen=True)
class Mine:
    """ما يراه الراكبُ من العرض — محسوبٌ هنا لا في الشاشة."""

    #: open · waiting · approved · rejected · used · expired
    state: str
    counted: int
    friends: int
    percent: Decimal
    max_amount: Decimal
    rides: int
    valid_days: int
    rides_left: int
    expires_at: datetime | None
    reason: str | None
    offer: str = BIG


async def all_mine(session: AsyncSession, rider: User) -> list[Mine]:
    """**العرضان معاً** — الأصدقاءُ أنفسُهم يُحسبون لكليهما: من بلغ العشرين فُتح له الأصغرُ (بعد المراجعة) ومضى إلى المئة."""
    return [found for offer in OFFERS if (found := await mine(session, rider, offer)) is not None]


async def mine(session: AsyncSession, rider: User, offer: str = BIG) -> Mine | None:
    """**حالُه في العرض** — و`None` حيث لا عرضَ له. وبلوغُ العدد يُكتب هنا بشروط لحظته، ولا يفتح شيئاً قبل موافقة المالك."""
    setting = await settings_for(session, rider.country_code, offer)
    goal = await goal_of(session, rider.id, offer)
    if goal is None:
        if not is_open(setting, test=rider.is_test) or not rider.phone_verified:
            return None
        found = await tally(session, rider, setting)
        if found.counted >= setting.friends:
            goal = InviteGoal(
                user_id=rider.id, offer=offer, country_code=rider.country_code, state=WAITING, counted=found.counted, friends=setting.friends, percent=setting.percent,
                max_amount=setting.max_amount, rides=setting.rides, valid_days=setting.valid_days, shot=found.shot(),
            )
            try:
                async with session.begin_nested():
                    session.add(goal)
                    await session.flush()
            except IntegrityError:
                goal = await goal_of(session, rider.id, offer)
        if goal is None:
            return Mine(
                state="open", counted=found.counted, friends=setting.friends, percent=setting.percent, max_amount=setting.max_amount,
                rides=setting.rides, valid_days=setting.valid_days, rides_left=0, expires_at=None, reason=None, offer=offer,
            )
    left = goal.rides - await used(session, goal) if goal.state == APPROVED else 0
    state = goal.state
    if state == APPROVED and left <= 0:
        state = "used"
    elif state == APPROVED and goal.expires_at is not None and goal.expires_at <= _now():
        state = "expired"
    return Mine(
        state=state, counted=max(goal.counted, goal.friends), friends=goal.friends, percent=goal.percent, max_amount=goal.max_amount, rides=goal.rides,
        valid_days=goal.valid_days, rides_left=max(0, left), expires_at=goal.expires_at, reason=goal.reason, offer=offer,
    )


# ------------------------------------------------------------ المكافأة


async def used(session: AsyncSession, goal: InviteGoal) -> int:
    """رحلاتٌ حملت المكافأةَ وهي جاريةٌ أو مكتملة — **والملغاةُ تعود لصاحبها** (كقاعدة الرحلة المجانيّة)."""
    return int(
        await session.scalar(
            select(func.count(FirstRideUse.id)).join(Ride, Ride.id == FirstRideUse.ride_id).where(
                FirstRideUse.rider_id == goal.user_id, FirstRideUse.kind == USE_OF[goal.offer], Ride.status.in_(COUNTED_STATUSES)
            )
        )
        or 0
    )


async def reward_for(session: AsyncSession, rider: User) -> InviteGoal | None:
    """**مكافأةٌ مفتوحةٌ الآن** — وافق عليها المالكُ ولم تنتهِ ولم تُستنفد. **ولا تتبع مفتاحَ العرض**: ما وُعد به يبقى له ولو أُوقف العرض."""
    rows = await session.scalars(
        select(InviteGoal).where(InviteGoal.user_id == rider.id, InviteGoal.state == APPROVED, InviteGoal.expires_at > _now())
        # **الأقربُ انتهاءً أوّلاً** — فلا تضيع مكافأةٌ والأخرى تنتظر
        .order_by(InviteGoal.expires_at)
    )
    for goal in rows:
        if await used(session, goal) < goal.rides:
            return goal
    return None


def cover_for(goal: InviteGoal, fare: Decimal, currency) -> Decimal:
    """**ما تتحمّله TAXO من أجرةٍ مقدَّرة** — النسبةُ حتى السقف؛ ويُجمَّد على الرحلة."""
    return min(goal.max_amount, pricing.round_money(fare * goal.percent / Decimal("100"), currency))


# ------------------------------------------------------------ المراجعة


async def waiting(session: AsyncSession, country: CountryCode, offer: str = BIG) -> list[tuple[InviteGoal, User]]:
    rows = await session.execute(
        select(InviteGoal, User).join(User, User.id == InviteGoal.user_id)
        .where(InviteGoal.country_code == country, InviteGoal.offer == offer, InviteGoal.state == WAITING).order_by(InviteGoal.created_at)
    )
    return [(row[0], row[1]) for row in rows.all()]


async def decide(session: AsyncSession, goal_id: uuid.UUID, *, approve: bool, reason: str | None, owner: User) -> InviteGoal:
    """**موافقٌ أو مرفوض** — مرّةً واحدة، تحت قفل الصفّ. والحفظُ ثمّ الإشعارُ على المستدعي (`tell`)."""
    from app.services import audit

    goal = await session.scalar(select(InviteGoal).where(InviteGoal.id == goal_id).with_for_update())
    if goal is None:
        raise NotFound("لا مكافأةَ بهذا المعرّف")
    if goal.state != WAITING:
        raise Conflict("حُسمت هذه المكافأة من قبل")
    text = " ".join((reason or "").split())
    if not approve and not text:
        raise InvalidInput("اكتب سبباً قصيراً للرفض", field="reason")
    goal.state = APPROVED if approve else REJECTED
    goal.reason = None if approve else text[:160]
    goal.decided_at, goal.decided_by = _now(), owner.id
    goal.expires_at = _now() + timedelta(days=goal.valid_days) if approve else None
    await audit.record(
        session, actor=owner, action=AuditAction.UPDATE, entity_type="invite_goal", entity_id=goal.id,
        details={"user_id": str(goal.user_id), "counted": goal.counted}, changes={"state": {"before": WAITING, "after": goal.state}},
    )
    await session.flush()
    return goal


async def tell(session: AsyncSession, redis: Redis, goal: InviteGoal) -> None:
    """**إشعارٌ لصاحبه وحدَه** — بعد أن التُزم القرار."""
    from app.services.notifications import PushMessage, _safe_notify

    if goal.state == APPROVED:
        message = PushMessage(
            title="خصمك جاهز", body=f"خصم {goal.percent.normalize():f}% على {"رحلة واحدة" if goal.rides == 1 else f"{goal.rides} رحلات"}، صالح {goal.valid_days} يوماً",
            data={"type": "invite_reward", "state": goal.state},
        )
    else:
        message = PushMessage(title="لم تُقبل دعواتك", body=goal.reason or "", data={"type": "invite_reward", "state": goal.state})
    await _safe_notify(session, redis, user_id=goal.user_id, message=message)


# ------------------------------------------------------------ أرقامُ اللوحة


@dataclass(frozen=True)
class Stats:
    started: int
    completed: int
    new_riders: int
    cost: Decimal


async def stats(session: AsyncSession, country: CountryCode, setting: InviteGoalSetting) -> Stats:
    """**من الدعوات والرحلات نفسِها** — وحساباتُ التجربة خارجَها."""
    started = joined = 0
    if setting.started_at is not None:
        started, joined = (
            await session.execute(
                select(func.count(func.distinct(Referral.referrer_user_id)), func.count(Referral.id)).join(User, User.id == Referral.referrer_user_id)
                .where(
                    User.country_code == country, User.is_test.is_(False), Referral.created_at >= setting.started_at,
                    Referral.referral_type.is_distinct_from(REFERRAL_TYPE_DRIVER),
                )
            )
        ).one()
    completed = await session.scalar(
        select(func.count(InviteGoal.id)).join(User, User.id == InviteGoal.user_id).where(InviteGoal.country_code == country, InviteGoal.offer == setting.offer, User.is_test.is_(False))
    )
    cost = await session.scalar(
        select(func.coalesce(func.sum(FirstRideUse.amount), 0)).join(User, User.id == FirstRideUse.rider_id)
        .where(FirstRideUse.country_code == country, FirstRideUse.kind == USE_OF[setting.offer], User.is_test.is_(False))
    )
    return Stats(started=int(started), completed=int(completed or 0), new_riders=int(joined), cost=pricing.as_money(Decimal(cost or 0)))
