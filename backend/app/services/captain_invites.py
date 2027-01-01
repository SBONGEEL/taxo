"""**دعوةُ الركّاب عبر الكباتن** (أمرُ المالك ٢٠٢٦-١٢-٢٢، `design/OWNER-2026-12-22-CAPTAIN-INVITES-RIDERS.md`).

**لا مالَ هنا ولا نقاط**: الإسنادُ في `referrals.attach` والنقاطُ في `gift_points._earn_referrals` — **كما هما، بقيمتهما وسقفهما وحماياتهما**.
وهذا الملفُّ يقرأ وحدَه، إلا عدَّ فتحات الرابط (إحصاءٌ بلا عنوانٍ ولا زائر):

* `count_open` — فتحةٌ لرابط `/i/<الرمز>` في يومها، **لرمزٍ موجودٍ وحدَه** (رمزٌ مجهولٌ لا يُعدّ فلا يمتلئ الجدولُ بقمامة).
* `leaderboard` — لكلِّ كابتنٍ دعا: فتحوا الرابط · سجّلوا · كمّلوا أوّل مشوارٍ مدفوع · النقاطُ التي أخذها. **والتجميعُ في الخلفية** (§١٤).

**«كمّل أوّل مشوار» هو أوّلُ شروط النقاط**: رحلةٌ مكتملةٌ بأجرةٍ موجبةٍ ودفعٍ مؤكَّد (`gift_points._paid`). **وعمودُ النقاط يُقرأ من القيود
نفسِها** — فمدعوٌّ كمّل مشوارَه مع الكابتن الداعي نفسِه، أو من جهازه، أو فوق السقف، **يُعدّ في «كمّل» ولا نقاطَ له**، ويرى المشرفُ الفرقَ بعينه.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime

from sqlalchemy import String, and_, cast, exists, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.catalog import City
from app.models.driver import Driver
from app.models.enums import CountryCode, RideStatus
from app.models.gift_points import GiftPointsEntry
from app.models.invite_stats import InviteOpenDaily
from app.models.referral import REFERRAL_TYPE_RIDER, Referral
from app.models.ride import Ride
from app.models.user import User
from app.services import first_ride as first_ride_offer
from app.services import referrals, test_accounts
from app.services.gift_points import _paid

#: الرابطُ الذي يُشارَك ويُطبع في QR — **النطاقُ العامّ** الذي يوثّقه `assetlinks.json`، كـ`customer-app/src/lib/invite.ts`
INVITE_BASE = "https://taxo.tajora.ly/i/"
#: وجهةُ الرابط لمن ليس عنده التطبيق — **نفسُ تحويل `landing/nginx.conf`** (والرمزُ في `referrer` يعيده مُحيلُ التثبيت)
PLAY_URL = "https://play.google.com/store/apps/details?id=ly.tajora.rider&referrer=taxo_ref%3D{code}"
#: **والآيفونُ إلى رابطه** (أمرُ المالك ٢٠٢٧-٠١-٠١، SPEC §١٩٢) — كان يُرسَل إلى متجرٍ لا يعمل عنده. والرمزُ في العنوان فيُملأ الحقلُ وحدَه
IPHONE_URL = "https://app.tajora.ly/?ref={code}"


def invite_target(code: str, agent: str | None) -> str:
    """أين يذهب من فتح رابطَ دعوة: متجرُ أندرويد، أو نسخةُ الآيفون لمن يحمله."""
    apple = any(word in (agent or "") for word in ("iPhone", "iPad", "iPod"))
    return (IPHONE_URL if apple else PLAY_URL).format(code=code)


LEADERBOARD_LIMIT = 500


def invite_url(code: str) -> str:
    return f"{INVITE_BASE}{referrals.normalize(code)}"


async def count_open(session: AsyncSession, code: str, *, today: date | None = None) -> bool:
    """فتحةٌ واحدة — **ذرّيّةٌ في القاعدة** (`ON CONFLICT DO UPDATE`)؛ ورمزٌ لا صاحبَ له لا يُعدّ."""
    code = referrals.normalize(code)
    owner = await referrals.by_code(session, code)
    if owner is None:
        return False
    day = today or datetime.now(UTC).date()
    statement = insert(InviteOpenDaily).values(day=day, code=code, country_code=owner.country_code, opens=1)
    await session.execute(
        statement.on_conflict_do_update(
            index_elements=[InviteOpenDaily.day, InviteOpenDaily.code],
            set_={"opens": InviteOpenDaily.opens + 1},
        )
    )
    return True


@dataclass(frozen=True)
class CaptainInviteRow:
    rank: int
    driver_id: uuid.UUID
    user_id: uuid.UUID
    name: str
    code: str | None
    city: str | None
    opens: int
    registered: int
    first_ride: int
    points: int
    city_id: uuid.UUID | None = None


def _first_paid_ride():
    """**المدعوُّ كمّل أوّلَ مشوارٍ مدفوع** — شرطُ `gift_points._earn_referrals` حرفاً."""
    return exists().where(
        Ride.rider_id == Referral.referred_user_id,
        Ride.status == RideStatus.COMPLETED,
        Ride.final_fare > 0,
        _paid(),
        ~first_ride_offer.was_free(),
    )


async def leaderboard(
    session: AsyncSession,
    country: CountryCode,
    *,
    city_id: uuid.UUID | None = None,
    since: datetime | None = None,
    include_test: bool = False,
) -> list[CaptainInviteRow]:
    """**الكباتنُ الذين دعوا ركّاباً** مرتَّبين: من كمّل أوّلَ مشوار، ثمّ التسجيلات، ثمّ الفتحات.

    `since` يحدّ التسجيلاتِ والنقاطَ والفتحاتِ بالفترة؛ و`include_test` للتحقّق بحسابات التجربة وحدَه — **والعدُّ الافتراضيُّ بلا تجربة**.
    """
    referrer = User.__table__.alias("referrer")
    conditions = [
        Referral.referral_type == REFERRAL_TYPE_RIDER,
        referrer.c.country_code == country,
    ]
    if since is not None:
        conditions.append(Referral.created_at >= since)
    if not include_test:
        conditions += [test_accounts.real_user(Referral.referrer_user_id), test_accounts.real_user(Referral.referred_user_id)]
    if city_id is not None:
        conditions.append(Driver.city_id == city_id)

    points_key = func.concat("referral:", cast(Referral.id, String))
    points = (
        select(func.coalesce(func.sum(GiftPointsEntry.points), 0))
        .where(GiftPointsEntry.idempotency_key == points_key, GiftPointsEntry.kind == "referral")
        .correlate(Referral)
        .scalar_subquery()
    )
    rows = (
        await session.execute(
            select(
                Driver.id,
                Driver.user_id,
                referrer.c.name,
                referrer.c.referral_code,
                City.name_ar,
                func.count(Referral.id),
                func.count(Referral.id).filter(_first_paid_ride()),
                func.coalesce(func.sum(points), 0),
                Driver.city_id,
            )
            .select_from(Referral)
            .join(referrer, referrer.c.id == Referral.referrer_user_id)
            .join(Driver, Driver.user_id == Referral.referrer_user_id)
            .outerjoin(City, City.id == Driver.city_id)
            .where(and_(*conditions))
            .group_by(Driver.id, Driver.user_id, referrer.c.name, referrer.c.referral_code, City.name_ar, Driver.city_id)
            # **الترتيبُ قبل الحدّ** — حدٌّ بلا ترتيبٍ يقصّ خمسمئةً أيَّها اتّفق، فقد يسقط الأوّل
            .order_by(func.count(Referral.id).filter(_first_paid_ride()).desc(), func.count(Referral.id).desc(), Driver.id)
            .limit(LEADERBOARD_LIMIT)
        )
    ).all()

    codes = [row[3] for row in rows if row[3]]
    opens: dict[str, int] = {}
    if codes:
        open_filter = [InviteOpenDaily.code.in_(codes)]
        if since is not None:
            open_filter.append(InviteOpenDaily.day >= since.date())
        opens = {
            code: int(total)
            for code, total in (
                await session.execute(
                    select(InviteOpenDaily.code, func.sum(InviteOpenDaily.opens)).where(*open_filter).group_by(InviteOpenDaily.code)
                )
            ).all()
        }

    ordered = sorted(
        rows,
        key=lambda r: (-int(r[6]), -int(r[5]), -opens.get(r[3] or "", 0), r[2] or ""),
    )
    return [
        CaptainInviteRow(
            rank=index,
            driver_id=driver_id,
            user_id=user_id,
            name=name or "",
            code=code,
            city=city,
            opens=opens.get(code or "", 0),
            registered=int(registered),
            first_ride=int(first_ride),
            points=int(earned),
            city_id=city_ref,
        )
        for index, (driver_id, user_id, name, code, city, registered, first_ride, earned, city_ref) in enumerate(ordered, start=1)
    ]


async def city_name(session: AsyncSession, city_id: uuid.UUID | None) -> str | None:
    if city_id is None:
        return None
    return await session.scalar(select(City.name_ar).where(City.id == city_id))


#: كم مدعوّاً يُعرض في «ادعُ واربح» — الأحدثُ أوّلاً، والعدّاداتُ فوقها تحمل الكلّ
FRIENDS_LIMIT = 50


@dataclass(frozen=True)
class InvitedFriend:
    #: **الاسمُ الأوّل وحدَه** — كـ«أصدقائي» في النقاط (`gift_points`)؛ لا رقمَ ولا اسمَ كاملاً
    name: str
    #: `registered` سجّل · `first_ride` كمّل أوّل مشوارٍ مدفوع
    state: str
    #: نقاطُه وصلت الكابتنَ فعلاً (قيدُ `referral:<id>`) — وقد يكمّل بلا نقاطٍ لحمايةٍ أو سقف، فيُقال كما هو
    points: int


@dataclass(frozen=True)
class OwnInvites:
    registered: int
    first_ride: int
    points: int
    friends: tuple[InvitedFriend, ...] = ()


async def own_stats(session: AsyncSession, user_id: uuid.UUID) -> OwnInvites:
    """**عدّاداتُ الكابتن نفسِه** في «ادعُ واربح» — بالتعريف نفسِه الذي تعدّ به اللوحة (ركّابٌ سجّلوا بكوده) — **ومن دعاهم وحالُهم**."""
    mine = [Referral.referrer_user_id == user_id, Referral.referral_type == REFERRAL_TYPE_RIDER]
    registered, first_ride = (
        await session.execute(
            select(func.count(Referral.id), func.count(Referral.id).filter(_first_paid_ride())).where(*mine)
        )
    ).one()
    points = await session.scalar(
        select(func.coalesce(func.sum(GiftPointsEntry.points), 0)).where(
            GiftPointsEntry.user_id == user_id,
            GiftPointsEntry.kind == "referral",
            GiftPointsEntry.idempotency_key.in_(
                select(func.concat("referral:", cast(Referral.id, String))).where(*mine)
            ),
        )
    )
    earned = (
        select(func.coalesce(func.sum(GiftPointsEntry.points), 0))
        .where(
            GiftPointsEntry.user_id == user_id,
            GiftPointsEntry.kind == "referral",
            GiftPointsEntry.idempotency_key == func.concat("referral:", cast(Referral.id, String)),
        )
        .scalar_subquery()
    )
    rows = (
        await session.execute(
            select(User.name, _first_paid_ride().label("rode"), earned.label("points"))
            .select_from(Referral)
            .join(User, User.id == Referral.referred_user_id)
            .where(*mine)
            .order_by(Referral.created_at.desc())
            .limit(FRIENDS_LIMIT)
        )
    ).all()
    friends = tuple(
        InvitedFriend(name=((name or "").split() or [""])[0], state="first_ride" if rode else "registered", points=int(got or 0))
        for name, rode, got in rows
    )
    return OwnInvites(registered=int(registered), first_ride=int(first_ride), points=int(points or 0), friends=friends)


async def sticker_captains(
    session: AsyncSession,
    country: CountryCode,
    *,
    city_id: uuid.UUID | None = None,
    driver_id: uuid.UUID | None = None,
    include_test: bool = False,
) -> list[tuple[str, str, str | None]]:
    """**(الاسم، الرمز، المدينة) لكلِّ كابتنٍ معتمدٍ في الدولة** — لملصقات اللوحة دفعةً واحدة. ومن لا رمزَ له لا ملصقَ له."""
    from app.models.enums import DriverStatus

    conditions = [User.country_code == country, Driver.status == DriverStatus.APPROVED, User.referral_code.is_not(None)]
    if city_id is not None:
        conditions.append(Driver.city_id == city_id)
    if driver_id is not None:
        conditions.append(Driver.id == driver_id)
    if not include_test:
        conditions.append(test_accounts.real_user(User.id))
    rows = (
        await session.execute(
            select(User.name, User.referral_code, City.name_ar)
            .join(Driver, Driver.user_id == User.id)
            .outerjoin(City, City.id == Driver.city_id)
            .where(*conditions)
            .order_by(User.name)
        )
    ).all()
    return [(name or "", code, city) for name, code, city in rows]


__all__ = ["INVITE_BASE", "IPHONE_URL", "PLAY_URL", "CaptainInviteRow", "count_open", "invite_target", "invite_url", "leaderboard", "sticker_captains"]
