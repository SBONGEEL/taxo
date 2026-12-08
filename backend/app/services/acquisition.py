"""**نسبةُ النتائج إلى مصدرها** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثاني، البند ٢، SPEC §١٤١).

* **روابطُ التتبّع**: رمزٌ لكلِّ حملةٍ أو كوبونٍ أو قناة، **يُحفظ مع المستخدم عند التسجيل** (`users.signup_source`).
* **النتائج**: لكلِّ مصدرٍ كم تسجيلاً، وكم كابتناً معتمداً، وكم رحلةً مكتملة — **عدٌّ في الخلفيّة** (§14 في الأرقام كالمال)، ولا تُعدّ حساباتُ التجربة.
  - **رابطُ التتبّع**: من سجّل منه، ومن اعتُمد منهم كابتناً، ورحلاتُهم المكتملة (راكبين أو سائقين).
  - **الحملةُ (الإشعار)**: ما جاء من روابطها، **ورحلاتُ من فتح الإشعارَ في الأيّام السبعة بعد فتحه** — فالإشعارُ يصل مستخدماً قائماً لا يسجّل.
  - **الكوبون**: الرحلاتُ المكتملة التي استعملته ومن استعملها، وما جاء من روابطه.
  - **الإحالة**: من سجّل برمز إحالة، ومن اعتُمد منهم، ورحلاتُهم.

**لا يمسّ مالاً**: لا قيمةَ تُقرأ لتُكتب، ولا أثرَ للرابط على كوبونٍ أو عرض.
"""

from __future__ import annotations

import secrets
import uuid
from collections import defaultdict
from datetime import timedelta

from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput, NotFound
from app.models.driver import Driver
from app.models.enums import CampaignAudience, CountryCode, DriverStatus, RideStatus
from app.models.notification import NotificationCampaign, UserNotification
from app.models.promo import PromoCode
from app.models.referral import Referral
from app.models.ride import Ride
from app.models.tracking_link import TrackingLink
from app.models.user import User
from app.services.referrals import ALPHABET

#: **الرابطُ العامّ** — يحوّله الموقعُ إلى متجر التطبيق والرمزُ في `referrer` (`landing/nginx.conf`)
LINK_BASE = {"rider": "https://taxo.tajora.ly/c/", "captain": "https://taxo.tajora.ly/k/"}
CODE_LENGTH = 8
#: **ما يُحسب بعد فتح الإشعار** — أسبوعٌ من لحظة الفتح
OPEN_WINDOW = timedelta(days=7)
APPS = ("rider", "captain")


def clean(raw: str | None) -> str | None:
    code = (raw or "").strip().upper()
    return code if 4 <= len(code) <= 16 and all(ch in ALPHABET for ch in code) else None


def url_of(link: TrackingLink) -> str:
    return LINK_BASE.get(link.app, LINK_BASE["rider"]) + link.code


async def attach_source(session: AsyncSession, user: User, raw: str | None) -> None:
    """**عند التسجيل وحدَه**: رمزٌ معروفٌ يُكتب مع المستخدم، **ومجهولٌ يُهمَل ولا يُسقط التسجيل** — الرابطُ دعوى مصدرٍ لا شرطُ دخول."""
    code = clean(raw)
    if code is None or user.signup_source is not None:
        return
    if await session.scalar(select(TrackingLink.id).where(TrackingLink.code == code)) is not None:
        user.signup_source = code


async def _unique_code(session: AsyncSession) -> str:
    for _ in range(8):
        code = "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))
        if await session.scalar(select(TrackingLink.id).where(TrackingLink.code == code)) is None:
            return code
    raise InvalidInput("تعذّر توليدُ رمزٍ فريد — أعد المحاولة")


async def create_link(
    session: AsyncSession,
    *,
    label: str | None,
    app: str | None,
    country: CountryCode | None,
    campaign_id: uuid.UUID | None,
    promo_code_id: uuid.UUID | None,
    actor: User,
) -> tuple[TrackingLink, bool]:
    """رابطٌ جديد — **ولحملةٍ أو كوبونٍ رابطٌ واحدٌ لكلِّ تطبيق**: الطلبُ الثاني يعيد الموجودَ لا يصنع رابطاً ثانياً تتفرّق عليه الأرقام."""
    if campaign_id is not None and promo_code_id is not None:
        raise InvalidInput("الرابطُ لحملةٍ أو لكوبون، لا للاثنين")
    if campaign_id is not None:
        campaign = await session.get(NotificationCampaign, campaign_id)
        if campaign is None:
            raise NotFound("الحملة غير موجودة")
        app = app or ("captain" if campaign.audience is CampaignAudience.ALL_DRIVERS else "rider")
        country = country or campaign.country_code
        label = label or campaign.title
    if promo_code_id is not None:
        promo = await session.get(PromoCode, promo_code_id)
        if promo is None:
            raise NotFound("الكوبون غير موجود")
        app = app or "rider"
        country = country or promo.country_code
        label = label or promo.code
    if app not in APPS:
        raise InvalidInput("التطبيقُ راكبٌ أو كابتن")
    if country is None:
        raise InvalidInput("اختر دولةَ الرابط")
    if not (label or "").strip():
        raise InvalidInput("اسمُ الرابط مطلوب")
    if campaign_id is not None or promo_code_id is not None:
        existing = await session.scalar(
            select(TrackingLink).where(
                TrackingLink.app == app,
                TrackingLink.campaign_id == campaign_id if campaign_id else TrackingLink.promo_code_id == promo_code_id,
            )
        )
        if existing is not None:
            return existing, False
    link = TrackingLink(
        code=await _unique_code(session),
        label=label.strip()[:120],
        app=app,
        country_code=country,
        campaign_id=campaign_id,
        promo_code_id=promo_code_id,
        created_by=actor.id,
    )
    session.add(link)
    await session.flush()
    return link, True


async def links_for(session: AsyncSession, country: CountryCode | None) -> list[TrackingLink]:
    stmt = select(TrackingLink).order_by(TrackingLink.created_at.desc())
    if country is not None:
        stmt = stmt.where(TrackingLink.country_code == country)
    return list((await session.scalars(stmt)).all())


def _zero() -> dict[str, int]:
    return {"signups": 0, "verified_captains": 0, "rides": 0}


async def _by_source(session: AsyncSession, codes: list[str]) -> dict[str, dict[str, int]]:
    """لكلِّ رمز: من سجّل، ومن اعتُمد، ورحلاتُهم المكتملة — **أربعةُ نداءاتٍ للرموز كلِّها** لا لكلِّ رمز."""
    out: dict[str, dict[str, int]] = defaultdict(_zero)
    if not codes:
        return out
    real = and_(User.signup_source.in_(codes), User.is_test.is_(False))
    for code, n in (await session.execute(select(User.signup_source, func.count()).where(real).group_by(User.signup_source))).all():
        out[code]["signups"] = n
    for code, n in (
        await session.execute(
            select(User.signup_source, func.count(Driver.id))
            .join(Driver, Driver.user_id == User.id)
            .where(real, Driver.status == DriverStatus.APPROVED)
            .group_by(User.signup_source)
        )
    ).all():
        out[code]["verified_captains"] = n
    for code, n in (
        await session.execute(
            select(User.signup_source, func.count(Ride.id))
            .join(Ride, Ride.rider_id == User.id)
            .where(real, Ride.status == RideStatus.COMPLETED)
            .group_by(User.signup_source)
        )
    ).all():
        out[code]["rides"] += n
    for code, n in (
        await session.execute(
            select(User.signup_source, func.count(Ride.id))
            .join(Driver, Driver.user_id == User.id)
            .join(Ride, Ride.driver_id == Driver.id)
            .where(real, Ride.status == RideStatus.COMPLETED)
            .group_by(User.signup_source)
        )
    ).all():
        out[code]["rides"] += n
    return out


def _sum(rows: list[dict[str, int]]) -> dict[str, int]:
    total = _zero()
    for row in rows:
        for key in total:
            total[key] += row[key]
    return total


async def attribution(session: AsyncSession, country: CountryCode | None) -> dict:
    links = await links_for(session, country)
    per_code = await _by_source(session, [link.code for link in links])
    link_rows = [
        {
            "id": link.id,
            "code": link.code,
            "url": url_of(link),
            "label": link.label,
            "app": link.app,
            "country_code": link.country_code,
            "campaign_id": link.campaign_id,
            "promo_code_id": link.promo_code_id,
            "created_at": link.created_at,
            **per_code[link.code],
        }
        for link in links
    ]

    # ── الحملات: روابطُها، ورحلاتُ من فتح الإشعارَ في أسبوعه
    campaign_stmt = select(NotificationCampaign).order_by(NotificationCampaign.created_at.desc()).limit(50)
    if country is not None:
        campaign_stmt = campaign_stmt.where(
            or_(NotificationCampaign.country_code == country, NotificationCampaign.country_code.is_(None))
        )
    campaigns = list((await session.scalars(campaign_stmt)).all())
    after_open: dict[str, int] = defaultdict(int)
    opened: dict[str, int] = defaultdict(int)
    if campaigns:
        ids = [str(c.id) for c in campaigns]
        key = UserNotification.data["campaign_id"].astext
        base = and_(
            UserNotification.kind == "campaign",
            key.in_(ids),
            UserNotification.read_at.is_not(None),
        )
        for cid, n in (
            await session.execute(select(key, func.count()).where(base).group_by(key))
        ).all():
            opened[cid] = n
        in_window = and_(
            Ride.status == RideStatus.COMPLETED,
            Ride.created_at >= UserNotification.read_at,
            Ride.created_at < UserNotification.read_at + OPEN_WINDOW,
        )
        for cid, n in (
            await session.execute(
                select(key, func.count(Ride.id))
                .join(Ride, Ride.rider_id == UserNotification.user_id)
                .join(User, User.id == UserNotification.user_id)
                .where(base, in_window, User.is_test.is_(False))
                .group_by(key)
            )
        ).all():
            after_open[cid] += n
        for cid, n in (
            await session.execute(
                select(key, func.count(Ride.id))
                .join(Driver, Driver.user_id == UserNotification.user_id)
                .join(Ride, Ride.driver_id == Driver.id)
                .join(User, User.id == UserNotification.user_id)
                .where(base, in_window, User.is_test.is_(False))
                .group_by(key)
            )
        ).all():
            after_open[cid] += n
    campaign_rows = []
    for campaign in campaigns:
        mine = [row for row in link_rows if row["campaign_id"] == campaign.id]
        via = _sum(mine)
        campaign_rows.append(
            {
                "id": campaign.id,
                "title": campaign.title,
                "status": campaign.status,
                "audience": campaign.audience,
                "sent_count": campaign.sent_count,
                "opened": opened[str(campaign.id)],
                "links": [row["code"] for row in mine],
                **via,
                "rides_after_open": after_open[str(campaign.id)],
            }
        )

    # ── الكوبونات: رحلاتُها المكتملة ومن استعملها، وما جاء من روابطها
    promo_stmt = select(PromoCode).order_by(PromoCode.created_at.desc()).limit(50)
    if country is not None:
        promo_stmt = promo_stmt.where(PromoCode.country_code == country)
    promos = list((await session.scalars(promo_stmt)).all())
    promo_rides: dict[uuid.UUID, tuple[int, int]] = {}
    if promos:
        for pid, rides, riders in (
            await session.execute(
                select(Ride.promo_code_id, func.count(Ride.id), func.count(func.distinct(Ride.rider_id)))
                .join(User, User.id == Ride.rider_id)
                .where(
                    Ride.promo_code_id.in_([p.id for p in promos]),
                    Ride.status == RideStatus.COMPLETED,
                    User.is_test.is_(False),
                )
                .group_by(Ride.promo_code_id)
            )
        ).all():
            promo_rides[pid] = (rides, riders)
    promo_rows = []
    for promo in promos:
        via = _sum([row for row in link_rows if row["promo_code_id"] == promo.id])
        rides, riders = promo_rides.get(promo.id, (0, 0))
        promo_rows.append(
            {
                "id": promo.id,
                "code": promo.code,
                "is_active": promo.is_active,
                "signups": via["signups"],
                "verified_captains": via["verified_captains"],
                "rides": rides,
                "riders": riders,
            }
        )

    # ── الإحالات
    referred = and_(User.id == Referral.referred_user_id, User.is_test.is_(False))
    if country is not None:
        referred = and_(referred, User.country_code == country)
    signups = int(await session.scalar(select(func.count(Referral.id)).join(User, referred)) or 0)
    verified = int(
        await session.scalar(
            select(func.count(Driver.id))
            .select_from(Referral)
            .join(User, referred)
            .join(Driver, Driver.user_id == User.id)
            .where(Driver.status == DriverStatus.APPROVED)
        )
        or 0
    )
    rides = int(
        await session.scalar(
            select(func.count(Ride.id))
            .select_from(Referral)
            .join(User, referred)
            .join(Ride, Ride.rider_id == User.id)
            .where(Ride.status == RideStatus.COMPLETED)
        )
        or 0
    ) + int(
        await session.scalar(
            select(func.count(Ride.id))
            .select_from(Referral)
            .join(User, referred)
            .join(Driver, Driver.user_id == User.id)
            .join(Ride, Ride.driver_id == Driver.id)
            .where(Ride.status == RideStatus.COMPLETED)
        )
        or 0
    )

    return {
        "links": link_rows,
        "campaigns": campaign_rows,
        "promos": promo_rows,
        "referrals": {"signups": signups, "verified_captains": verified, "rides": rides},
    }
