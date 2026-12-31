"""**ما يراه التطبيقان من لوحة العروض** (أمرُ المالك ١٢/١٢ الثالث وقرارُه) — العروضُ الفعّالةُ وحدَها، بأرقامها المضبوطة، **ولا وعدَ قبل القبول**.

* الراكب: عروضُ الخصم بـ`on_accept` («الخصم يُطبَّق عند قبول كابتنٍ مشارك») ما لم تتحمّلها TAXO، والشارات، و«سجّلي اهتمامكِ» والخدمةُ «قريباً».
* الكابتن: عروضُه الفعّالةُ والمجدولة، وتقدّمُه فيها، والأيّامُ التي استحقّها.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.driver import Driver
from app.models.enums import RideStatus
from app.models.offer import BEARER_COMPANY, CaptainOfferPrefs, CaptainRewardGrant, Offer, WomenServiceInterest
from app.models.ride import Ride
from app.models.user import User
from app.services import offer_board as board


#: **ما انتهى يُرى شهراً** في «المستعمل والمنتهي» ثمّ يغيب
ENDED_SHOWN = timedelta(days=30)


def _num(value) -> str | None:
    return None if value is None else str(value)


async def rider_items(session: AsyncSession, rider: User, *, completed: int) -> tuple[list[dict], dict]:
    country = rider.country_code
    women = await board.women_state(session, country)
    rows = (
        await session.scalars(
            select(Offer).where(Offer.country_code == country, Offer.audience == "riders", Offer.is_enabled.is_(True))
            .order_by(Offer.sort_order)
        )
    ).all()
    items: list[dict] = []
    #: **القادمُ والمستعملُ والمنتهي** (أمرُ المالك ١٨/١٢ «عروضي»: «المتاحُ الآن أوّلاً، ثمّ القادم، ثمّ المستعملُ والمنتهي») — قائمةٌ ثانيةٌ
    #: **لا تمسّ `offers`**: نسخةٌ قديمةٌ لا تعرفها لا ترسمها متاحة. **عرضٌ للقراءة لا شرط**: الاستحقاقُ في `offer_apply` كما هو حرفاً
    later: list[dict] = []
    interest_open = False
    from app.services import offer_apply

    now = datetime.now(UTC)
    for row in rows:
        if board.unlisted(row):
            continue
        status = board.status_of(row, women=women, now=now)
        if status == board.STATUS_ACTIVE:
            state = "available"
        elif status == board.STATUS_SCHEDULED:
            state = "upcoming"
        elif status == board.STATUS_ENDED and row.ends_at is not None and now - row.ends_at <= ENDED_SHOWN:
            state = "ended"
        else:
            continue
        if row.key == board.WOMEN_INTEREST:
            if state != "available":
                continue
            interest_open = True
        discount = row.key in board.DISCOUNT_KEYS and row.value is not None
        item = {
            "kind": "board",
            "key": row.key,
            "label": row.title,
            "subtitle": row.subtitle,
            "rules": row.rules,
            "starts_at": row.starts_at.isoformat() if row.starts_at else None,
            "ends_at": row.ends_at.isoformat() if row.ends_at else None,
            "discount_type": row.value_type if discount else "badge",
            "discount_value": _num(row.value) if discount else "0",
            "max_discount": _num(row.max_discount) if discount else None,
            "on_accept": discount and row.bearer_mode != BEARER_COMPANY,
            "badge": not discount,
            "state": state,
        }
        # **الرمزُ يُنسخ** — رمزُ الصفحة («اكتب TAXOJO في تأكيد المشوار») كما ضبطه المالك
        code = (row.params or {}).get("code") if row.key == board.PAGE_CODE else None
        if code:
            item["code"] = str(code)
        if discount and state == "available":
            if row.key == board.FIRST_TWO:
                # **المؤهَّلةُ وحدَها** (`completed` = `first_rides_done`): رحلةٌ تحت الحدّ لا تأكله
                item["progress"] = {"done": min(completed, 2), "need": 2}
                if completed >= 2:
                    item["state"] = "used"
            elif row.key == board.STAMP_CARD and row.promo_code_id is not None:
                # **الأختامُ كما يعدّها الاستحقاق** (`offer_apply._eligible`): مكتملةُ الشهر ناقصاً ما استُعمل منها
                every = int((row.params or {}).get("every") or 5)
                start, end = board.month_bounds(country, now)
                done = await offer_apply._completed(session, rider.id, since=start, until=end)
                used = await offer_apply._uses(session, row.promo_code_id, rider.id, since=start)
                item["progress"] = {"done": max(0, min(every, done - every * used)), "need": every}
            elif row.per_user_limit and row.promo_code_id is not None:
                if await offer_apply._uses(session, row.promo_code_id, rider.id) >= row.per_user_limit:
                    item["state"] = "used"
        (items if item["state"] == "available" else later).append(item)
    registered = bool(
        await session.scalar(select(func.count()).select_from(WomenServiceInterest).where(WomenServiceInterest.user_id == rider.id))
    )
    return items, {"state": women, "open": interest_open, "registered": registered, "later": later}


async def captain_items(session: AsyncSession, driver: Driver) -> dict:
    """**عروضُ الكابتن وتقدّمُه** — للشاشة «عروضي» في تطبيق الكابتن."""
    user = await session.get(User, driver.user_id)
    country = user.country_code
    women = await board.women_state(session, country)
    rows = (
        await session.scalars(
            select(Offer).where(Offer.country_code == country, Offer.audience == "captains", Offer.is_enabled.is_(True))
            .order_by(Offer.sort_order)
        )
    ).all()
    grants = (
        await session.execute(
            select(CaptainRewardGrant.offer_key, func.count(), func.coalesce(func.sum(CaptainRewardGrant.days), 0))
            .where(CaptainRewardGrant.driver_id == driver.id)
            .group_by(CaptainRewardGrant.offer_key)
        )
    ).all()
    earned = {key: {"count": int(n), "days": int(d)} for key, n, d in grants}
    items = []
    for row in rows:
        status = board.status_of(row, women=women)
        if status in (board.STATUS_OFF, board.STATUS_ENDED):
            continue
        items.append(
            {
                "key": row.key,
                "title": row.title,
                "subtitle": row.subtitle,
                "rules": row.rules,
                "status": status,
                "status_label": board.STATUS_LABEL[status],
                "starts_at": row.starts_at.isoformat() if row.starts_at else None,
                "ends_at": row.ends_at.isoformat() if row.ends_at else None,
                "days": int(row.value or 0) if row.value_type == "days" else 0,
                "progress": await _progress(session, row, driver),
                "earned": earned.get(row.key, {"count": 0, "days": 0}),
            }
        )
    prefs = await session.get(CaptainOfferPrefs, driver.id)
    return {
        "offers": items,
        "spotlight_consent": bool(prefs and prefs.spotlight_consent),
        "pending_days": sum(v["days"] for v in earned.values()),
    }


async def _progress(session: AsyncSession, row: Offer, driver: Driver) -> dict | None:
    """تقدّمٌ بالأرقام لما له عدّاد — `{done, target}`؛ وغيرُه `None`."""
    params = row.params or {}

    async def count(since=None, until=None) -> int:
        stmt = select(func.count()).select_from(Ride).where(Ride.driver_id == driver.id, Ride.status == RideStatus.COMPLETED)
        if since is not None:
            stmt = stmt.where(Ride.completed_at >= since)
        if until is not None:
            stmt = stmt.where(Ride.completed_at < until)
        return int(await session.scalar(stmt) or 0)

    if row.key == board.LAUNCH_MISSIONS:
        return {"done": await count(row.starts_at, row.ends_at), "target": int(params.get("rides") or 30)}
    if row.key == board.NO_CANCEL:
        last = await session.scalar(
            select(func.max(Ride.cancelled_at)).where(Ride.driver_id == driver.id, Ride.status == RideStatus.CANCELLED_BY_DRIVER)
        )
        since = max(filter(None, [last, row.starts_at, row.created_at]))
        target = int(params.get("rides") or 50)
        return {"done": (await count(since)) % target, "target": target}
    if row.key == board.INVITE_CAPTAIN or row.key == board.AMBASSADOR:
        from app.services import offer_rewards

        qualified = await offer_rewards.invitees_of(session, driver.id)
        target = int(params.get("threshold") or 100) if row.key == board.AMBASSADOR else None
        return {"done": qualified, "target": target}
    if row.key == board.CAPTAIN_OF_WEEK:
        return {"done": None, "target": int(params.get("min_rides") or 25)}
    return None


async def is_distinguished(session: AsyncSession, rider: User) -> bool | None:
    """**«راكبٌ مميّز»** من لوحة العروض: N مشواراً مكتملاً **بلا إلغاء** — أو `None` إن كان العرضُ مطفأً (فيُقرأ إعدادُ المزايا القديم)."""
    row = await board.is_live(session, rider.country_code, board.DISTINGUISHED)
    if row is None:
        return None
    need = int((row.params or {}).get("rides") or 20)
    done = int(
        await session.scalar(
            select(func.count()).select_from(Ride).where(Ride.rider_id == rider.id, Ride.status == RideStatus.COMPLETED)
        )
        or 0
    )
    if done < need:
        return False
    cancelled = int(
        await session.scalar(
            select(func.count()).select_from(Ride).where(
                Ride.rider_id == rider.id, Ride.status == RideStatus.CANCELLED_BY_RIDER, Ride.driver_id.is_not(None)
            )
        )
        or 0
    )
    return cancelled == 0
