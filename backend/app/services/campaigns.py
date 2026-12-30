"""حملات الإشعارات الإدارية/التسويقية (SPEC القسم 13 — المرحلة 8).

الفئة (ب) من نظام الإشعارات: بنيتُها تُبنى الآن وواجهتُها في اللوحة في
المرحلة 11. وكلُّ ما يميّزها عن المعاملاتي مكتوبٌ هنا لا هناك:

- **يملك المستخدم إطفاءها** (`users.marketing_push_enabled`). والمعاملاتي لا
  يقرأ هذا الحقل إطلاقاً.
- **ساعات هدوء per-country**: لا إرسال تسويقي داخلها، ويُؤجَّل إلى النافذة
  التالية — لا يُلغى ولا يُرسل ناقصاً. والتقسيم بالدولة لا بالحملة: حملةٌ
  للسوقين تُرسل في الأردن الآن وفي ليبيا بعد ساعة إن اختلفت نافذتاهما، وصفُّها
  يبقى `scheduled` حتى تنتهي كلُّ دولةٍ في نطاقها.
- **أولوية عادية**: إعلانٌ يوقظ هاتفاً في وضع توفير الطاقة إعلانٌ يُطفئه
  صاحبه ثم لا يعود.
- **على دفعات**: حملةٌ وطنية بحلقةٍ واحدة تحجز عاملاً طوال إرسالها وتسقط كلها
  إن سقط في منتصفها.

**عدم التكرار في القاعدة لا في المنطق**: `(campaign_id, user_id)` فريد، فمهمةٌ
أُعيد تشغيلها بعد سقوطٍ لا ترسل لمن وصله.
"""

from __future__ import annotations

import logging
import re
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime, time
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    Conflict,
    FeatureNotAvailable,
    InvalidInput,
    NotFound,
)
from app.models.device import DeviceToken
from app.models.enums import (
    AuditAction,
    CampaignAudience,
    CampaignStatus,
    CountryCode,
    DeliveryStatus,
    UserRole,
)
from app.models.notification import (
    OPEN_CAMPAIGN_STATUSES,
    NotificationCampaign,
    NotificationDelivery,
    NotificationSetting,
)
from app.models.user import User
from app.models.user_role_grant import has_role_clause
from app.services import admin_search, audit, devices, inbox
from app.services.push import PushMessage, PushProvider, get_push_provider_or_none

logger = logging.getLogger(__name__)

# دفعةُ مستخدمين واحدة. صغيرةٌ عمداً: كل مستخدمٍ نداءٌ للمزود، والمهمة يجب أن
# تُنهي دفعتها قبل `task_time_limit` وتترك أثرها في القاعدة قبل أي سقوط
BATCH_SIZE = 200

# نوعُ صفِّ صندوق الوارد وحمولةِ Push للحملات — قيمةٌ واحدة فلا يفترق ما
# يفتحه الضغط على الإشعار عمّا يفتحه الضغط على صفّه في الصندوق
CAMPAIGN_KIND = "campaign"

# ═══════════════════ «إرسال إشعار» من الرئيسيّة (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/٣ — SPEC §١٤٣)

#: **الشاشاتُ التي تفتحها النقرة** — قائمةٌ مغلقة: لكلِّ مسارٍ اسمُه والتطبيقان اللذان فيهما. مسارٌ ليس هنا يُرفض
LINKS: dict[str, tuple[str, frozenset[str]]] = {
    "/wallet": ("المحفظة", frozenset({"rider", "captain"})),
    "/account/referrals": ("ادعُ صديقاً", frozenset({"rider", "captain"})),
    "/offers": ("العروض", frozenset({"rider"})),
    "/loyalty": ("النقاط", frozenset({"rider"})),
    "/subscription": ("الاشتراك", frozenset({"captain"})),
    "/register/documents": ("الوثائق", frozenset({"captain"})),
    "/account/vehicle": ("المركبة", frozenset({"captain"})),
    # **«تقييمك يهمّنا»** (SPEC §١٦٢/٧): النقرُ يفتح التطبيقَ وبطاقةَ تقييم Google داخلَه — لا صفحةَ متجر، ولا شيءَ إن كان مطفأً
    "/rate": ("قيّم التطبيق", frozenset({"rider", "captain"})),
    # **قوالبُ الركّاب** (أمرُ المالك ١٥/١٢، ٤): الباقات، وطلبُ مشوار (الرئيسيّة)، ورحلاتي (الأمانُ والتقييمُ من الرحلة نفسِها)
    "/packages": ("الباقات", frozenset({"rider"})),
    "/": ("طلبُ مشوار", frozenset({"rider"})),
    "/rides": ("رحلاتي", frozenset({"rider"})),
}
#: **موضعٌ فارغٌ في قالب** (`{نسبة الخصم}`) — **لا يُرسل إشعارٌ وفيه موضعٌ لم يُملأ** (أمرُ المالك ١٠/١٢ الثالث/ب/٥)
PLACEHOLDER = re.compile(r"\{[^{}\n]{1,40}\}")


def reject_placeholders(*texts: str | None) -> None:
    for text in texts:
        found = PLACEHOLDER.search(text or "")
        if found:
            raise InvalidInput(f"املأ الموضعَ {found.group(0)} قبل الإرسال")


def check_image(image_id: uuid.UUID | None) -> uuid.UUID | None:
    """**صورةٌ رُفعت فعلاً** — معرّفٌ بلا ملفٍّ يُرفض قبل أن يُرسَل إشعارٌ بصورةٍ مكسورة (ب/٦)."""
    if image_id is None:
        return None
    from app.services import notification_images

    if not notification_images.exists(image_id):
        raise InvalidInput("الصورةُ غيرُ موجودة — ارفعها ثانيةً")
    return image_id


#: **المرشِّحاتُ الجاهزة** — ثلاثةٌ للكباتن، والغيابُ للدورين، و«مشتركو الباقات» للركّاب (أمرُ المالك ١٥/١٢، ٤)
PRESETS = ("missing_documents", "waiting_review", "approved", "inactive_7d", "inactive_30d", "package_holders")
CAPTAIN_PRESETS = ("missing_documents", "waiting_review", "approved")
RIDER_PRESETS = ("package_holders",)


def _package_holders():
    """**مشتركو الباقات**: راكبٌ له باقةٌ قائمةٌ لم تُغلق ولم تنقضِ — بلا باقات التجربة."""
    from app.models.rider_package import RiderPackage

    now = datetime.now(UTC)
    return select(RiderPackage.rider_id).where(
        RiderPackage.closed_at.is_(None),
        RiderPackage.starts_at <= now,
        RiderPackage.expires_at > now,
        RiderPackage.is_test.is_(False),
    )


def roles_of(audience: CampaignAudience) -> tuple[str, ...]:
    if audience is CampaignAudience.ALL_DRIVERS:
        return ("captain",)
    if audience is CampaignAudience.ALL_RIDERS:
        return ("rider",)
    return ("rider", "captain")


def quick_clause(audience: CampaignAudience, raw: dict):
    """**شرطُ المرشِّح الجاهز على `users`** — من استعلام «الجمهور» (`audience.statement`) لكلِّ دور، **والمدينةُ للدورين** (أ/٢-د): مدينةُ
    الكابتن في صفّه ومدينةُ الراكب في حسابه."""
    from sqlalchemy import or_

    from app.models.enums import DriverStatus
    from app.services import audience as audience_service

    preset = raw.get("preset")
    city_ids = [uuid.UUID(str(value)) for value in raw.get("city_ids") or []]
    clauses = []
    for role in roles_of(audience):
        if role == "rider" and preset in CAPTAIN_PRESETS:
            # **الراكبُ لا وثائقَ له** — فالجاهزُ الخاصُّ بالكباتن يُخرجه من الجمهور «الكلّ» لا يُدخله كلَّه
            continue
        if role == "captain" and preset in RIDER_PRESETS:
            continue
        f = audience_service.AudienceFilter(
            role="driver" if role == "captain" else "rider",
            city_ids=city_ids,
            documents={"missing_documents": "incomplete", "waiting_review": "pending_review"}.get(preset),
            driver_status=[DriverStatus.APPROVED] if preset == "approved" else [],
            inactive_for_days={"inactive_7d": 7, "inactive_30d": 30}.get(preset),
        )
        clause = User.id.in_(audience_service.statement(f))
        if preset == "package_holders":
            clause = clause & User.id.in_(_package_holders())
        clauses.append(clause)
    if not clauses:
        return User.id.is_(None)
    return or_(*clauses)


def check_quick(audience: CampaignAudience, raw: dict | None, link: str | None) -> tuple[dict | None, str | None]:
    """**يُطهَّر المرشِّحُ والرابط قبل الحفظ**: الجاهزُ الخاصُّ بالكباتن لا يُرسل إلى «الركّاب» وحدَهم (جمهورٌ فارغٌ بصمت)، والرابطُ من
    القائمة المغلقة **وفي تطبيقٍ من تطبيقات الجمهور**."""
    roles = roles_of(audience)
    cleaned: dict | None = None
    if raw:
        preset = raw.get("preset")
        city_ids = [str(value) for value in raw.get("city_ids") or []]
        if preset is not None and preset not in PRESETS:
            raise InvalidInput("مرشِّحٌ غيرُ معروف")
        if "captain" not in roles and preset in CAPTAIN_PRESETS:
            raise InvalidInput("هذا المرشِّحُ للكباتن — اختر «الكباتن» أو «الكلّ»")
        if "rider" not in roles and preset in RIDER_PRESETS:
            raise InvalidInput("هذا المرشِّحُ للركّاب — اختر «الركّاب» أو «الكلّ»")
        cleaned = {key: value for key, value in (("preset", preset), ("city_ids", city_ids)) if value} or None
    if link:
        entry = LINKS.get(link)
        if entry is None:
            raise InvalidInput("شاشةٌ غيرُ معروفة")
        if not entry[1] & set(roles):
            raise InvalidInput("هذه الشاشةُ ليست في تطبيق هذا الجمهور")
    return cleaned, (link or None)


async def count_audience(session: AsyncSession, campaign: NotificationCampaign) -> int:
    """**عددُ من ستصلهم** — بشروط الإرسال نفسِها (`_audience_filters`)، **عددٌ لا أسماء**. لا يُحسب سقفُ الأسبوع ولا الساعاتُ الهادئة:
    تلك تؤخّر أو تحجب عند الإرسال، وتظهر في «النتائج» (أُرسل)."""
    from sqlalchemy import func

    return int(await session.scalar(select(func.count(User.id)).where(*_audience_filters(campaign))) or 0)

# نافذة الهدوء الافتراضية، بتوقيت الدولة لا بـ UTC
DEFAULT_QUIET_START = time(22, 0)
DEFAULT_QUIET_END = time(8, 0)
DEFAULT_TIMEZONES: dict[CountryCode, str] = {
    CountryCode.JO: "Asia/Amman",
    CountryCode.LY: "Africa/Tripoli",
    # **UTC+1 بلا توقيتٍ صيفيّ** — وغيابُها كان يُنشئ صفَّ الجزائر بـ`UTC` فيتأخّر «يومُ الدولة» ساعة (SPEC §٧٣-ج/٩)
    CountryCode.DZ: "Africa/Algiers",
}
_FALLBACK_TIMEZONE = "UTC"


def _now() -> datetime:
    return datetime.now(UTC)


@dataclass(slots=True)
class DispatchResult:
    """حصيلةُ دورةٍ واحدة على حملة."""

    sent: int = 0
    skipped: int = 0
    failed: int = 0
    # دولٌ كانت في ساعات هدوئها فتُركت للنافذة التالية
    deferred_countries: list[CountryCode] = field(default_factory=list)
    completed: bool = False

    @property
    def deferred(self) -> bool:
        return bool(self.deferred_countries)


# ------------------------------------------------------------ ساعات الهدوء


async def get_settings(
    session: AsyncSession, country_code: CountryCode
) -> NotificationSetting | None:
    """قراءة فقط — `GET /config` مسارٌ عام لا يجوز أن يكتب صفَّ إعدادات."""
    return await session.scalar(
        select(NotificationSetting).where(
            NotificationSetting.country_code == country_code
        )
    )


async def get_or_create_settings(
    session: AsyncSession, country_code: CountryCode
) -> NotificationSetting:
    setting = await session.scalar(
        select(NotificationSetting).where(
            NotificationSetting.country_code == country_code
        )
    )
    if setting is None:
        setting = NotificationSetting(
            country_code=country_code,
            quiet_hours_start=DEFAULT_QUIET_START,
            quiet_hours_end=DEFAULT_QUIET_END,
            timezone=DEFAULT_TIMEZONES.get(country_code, _FALLBACK_TIMEZONE),
        )
        session.add(setting)
        await session.flush()
    return setting


def local_time(setting: NotificationSetting, moment: datetime) -> time:
    try:
        zone = ZoneInfo(setting.timezone)
    except (ZoneInfoNotFoundError, ValueError):  # pragma: no cover - إعداد خاطئ
        logger.warning("مِنطقة زمنية غير معروفة: %s", setting.timezone)
        zone = ZoneInfo(_FALLBACK_TIMEZONE)
    return moment.astimezone(zone).timetz().replace(tzinfo=None)


def within_quiet_hours(setting: NotificationSetting, moment: datetime) -> bool:
    """هل نحن داخل نافذة الهدوء بتوقيت الدولة؟

    النافذة الافتراضية تعبر منتصف الليل (22:00 → 08:00)، فلا تُقرأ بمقارنةِ
    مجالٍ واحد: `start <= t < end` تصف نافذةً نهارية، والليليةُ نقيضُها.
    وتساوي الطرفين يعني «لا هدوء» لا «هدوءٌ دائم» — إعدادٌ فارغ لا يُسكت
    المنصة إلى الأبد.
    """
    if setting.quiet_hours_start == setting.quiet_hours_end:
        return False

    now = local_time(setting, moment)
    if setting.quiet_hours_start < setting.quiet_hours_end:
        return setting.quiet_hours_start <= now < setting.quiet_hours_end
    return now >= setting.quiet_hours_start or now < setting.quiet_hours_end


# ------------------------------------------------------------------ القراءة


async def get_campaign(
    session: AsyncSession, campaign_id: uuid.UUID, *, for_update: bool = False
) -> NotificationCampaign:
    """`for_update` إلزامي لكل مسار يغيّر الحالة أو يرسل.

    بلا القفل قد تقرأ مهمتان دوريتان (أو مهمةٌ ومشرفٌ يلغي) نفسَ `scheduled`
    فترسلان معاً — والفريدُ على التسليم يمنع الإشعار المكرر لكنه لا يمنع
    حملةً أُلغيت من أن تُرسل.
    """
    stmt = select(NotificationCampaign).where(NotificationCampaign.id == campaign_id)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    campaign = await session.scalar(stmt)
    if campaign is None:
        raise NotFound("الحملة غير موجودة")
    return campaign


async def list_campaigns(
    session: AsyncSession,
    *,
    status: CampaignStatus | None,
    limit: int,
    offset: int,
    q: str | None = None,
) -> Sequence[NotificationCampaign]:
    stmt = select(NotificationCampaign).order_by(
        NotificationCampaign.created_at.desc()
    )
    if status is not None:
        stmt = stmt.where(NotificationCampaign.status == status)
    # **مرشِّحٌ فقط** (`services/admin_search.py`): العنوانُ والنصّ — ولا صاحبَ
    # لحملةٍ يُبحث باسمه
    term = admin_search.normalize(q)
    if term is not None:
        stmt = stmt.where(
            admin_search.text_clause(
                term, NotificationCampaign.title, NotificationCampaign.body
            )
        )
    return (await session.scalars(stmt.limit(limit).offset(offset))).all()


async def list_deliveries(
    session: AsyncSession,
    campaign_id: uuid.UUID,
    *,
    limit: int,
    offset: int,
    q: str | None = None,
) -> Sequence[NotificationDelivery]:
    # **مرشِّحٌ فقط** (`services/admin_search.py`) — من وصله الإشعار باسمه أو رقمه
    term = admin_search.normalize(q)
    extra = (
        [admin_search.user_clause(term, NotificationDelivery.user_id)]
        if term is not None
        else []
    )
    return (
        await session.scalars(
            select(NotificationDelivery)
            .where(NotificationDelivery.campaign_id == campaign_id, *extra)
            .order_by(NotificationDelivery.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
    ).all()


# ------------------------------------------------------------------ الكتابة


def _validate(
    *,
    audience: CampaignAudience,
    country_code: CountryCode | None,
    scheduled_at: datetime | None,
    status: CampaignStatus,
) -> None:
    if audience is CampaignAudience.SEGMENT:
        # الشرائح تُعرَّف مع ميزات المرحلة 12 — لا يُخترع لها معنى اليوم
        raise FeatureNotAvailable("الحملات حسب الشريحة تأتي مع ميزات المرحلة 12")
    if audience is CampaignAudience.BY_COUNTRY and country_code is None:
        raise InvalidInput("حدّد الدولة لجمهور «مستخدمو دولة»")
    if status is CampaignStatus.SCHEDULED and scheduled_at is None:
        raise InvalidInput("حملة مجدولة بلا موعد لا تُرسل أبداً")


async def create(
    session: AsyncSession,
    *,
    actor: User,
    title: str,
    body: str,
    audience: CampaignAudience,
    country_code: CountryCode | None,
    scheduled_at: datetime | None,
    zone_id: uuid.UUID | None = None,
    activity: str | None = None,
    audience_filter: dict | None = None,
    link: str | None = None,
    image_id: uuid.UUID | None = None,
) -> NotificationCampaign:
    """حملة جديدة — مسودّةٌ أو مجدولة. الـ commit مسؤولية الراوتر."""
    audience_filter, link = check_quick(audience, audience_filter, link)
    reject_placeholders(title, body)
    image_id = check_image(image_id)
    status = (
        CampaignStatus.SCHEDULED if scheduled_at is not None else CampaignStatus.DRAFT
    )
    _validate(
        audience=audience,
        country_code=country_code,
        scheduled_at=scheduled_at,
        status=status,
    )

    campaign = NotificationCampaign(
        title=title.strip(),
        body=body.strip(),
        audience=audience,
        country_code=country_code,
        status=status,
        scheduled_at=scheduled_at,
        created_by=actor.id,
        zone_id=zone_id,
        activity=activity,
        audience_filter=audience_filter,
        link=link,
        image_id=image_id,
    )
    session.add(campaign)
    await session.flush()

    await audit.record(
        session,
        actor=actor,
        action=AuditAction.CREATE,
        entity_type="notification_campaign",
        entity_id=campaign.id,
        details={
            "status": campaign.status.value,
            "audience": audience.value,
            **({"filter": audience_filter} if audience_filter else {}),
            **({"link": link} if link else {}),
            **({"image_id": str(image_id)} if image_id else {}),
        },
    )
    return campaign


async def update(
    session: AsyncSession,
    *,
    campaign: NotificationCampaign,
    actor: User,
    title: str | None = None,
    body: str | None = None,
    audience: CampaignAudience | None = None,
    country_code: CountryCode | None = None,
    scheduled_at: datetime | None = None,
    zone_id: uuid.UUID | None = None,
    activity: str | None = None,
) -> NotificationCampaign:
    """تعديلٌ قبل الإرسال وحده — ما أُرسل لا يُعدَّل نصُّه بعد وصوله."""
    if campaign.status not in OPEN_CAMPAIGN_STATUSES:
        raise Conflict("لا تُعدَّل حملة أُرسلت أو أُلغيت")
    reject_placeholders(title, body)

    if title is not None:
        campaign.title = title.strip()
    if body is not None:
        campaign.body = body.strip()
    if audience is not None:
        campaign.audience = audience
    if country_code is not None:
        campaign.country_code = country_code
    if scheduled_at is not None:
        campaign.scheduled_at = scheduled_at
        campaign.status = CampaignStatus.SCHEDULED
    if zone_id is not None:
        campaign.zone_id = zone_id
    if activity is not None:
        campaign.activity = activity

    _validate(
        audience=campaign.audience,
        country_code=campaign.country_code,
        scheduled_at=campaign.scheduled_at,
        status=campaign.status,
    )
    await session.flush()

    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="notification_campaign",
        entity_id=campaign.id,
        # أسماء الحقول المتغيّرة فقط لا قيمها (SPEC القسم 4)
        details={
            "changed_fields": sorted(
                key
                for key, value in {
                    "title": title,
                    "body": body,
                    "audience": audience,
                    "country_code": country_code,
                    "scheduled_at": scheduled_at,
                }.items()
                if value is not None
            )
        },
    )
    return campaign


async def cancel(
    session: AsyncSession, *, campaign: NotificationCampaign, actor: User
) -> NotificationCampaign:
    if campaign.status not in OPEN_CAMPAIGN_STATUSES:
        raise Conflict("لا تُلغى حملة أُرسلت أو أُلغيت")

    campaign.status = CampaignStatus.CANCELLED
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="notification_campaign",
        entity_id=campaign.id,
        details={"status": campaign.status.value},
    )
    return campaign


# ------------------------------------------------------------------ الإرسال


def _audience_filters(campaign: NotificationCampaign) -> list:
    """شروطُ جمهور الحملة على `users`.

    المحظورون خارج كل جمهور: حسابٌ موقوف لا يُسوَّق له.

    **وحسابا التجربة خارجه كذلك** (SPEC §٦٥-ج: «والحملات»): حملةٌ تُعدّ لهما
    ترفع «أُرسل إلى» بحسابين لا يقرآن عرضاً، وعرضٌ يصلهما قد يَعِد بمالٍ لا يدخل
    محفظتَهما أصلاً.
    """
    filters = [User.is_blocked.is_(False), User.is_test.is_(False)]

    # **الجمهورُ من يملك الدور** — ومن يحمل الدورين يدخل الحملتين معاً، وهو
    # الصواب: الحملةُ تخاطب صفةً لا تصنّف أشخاصاً
    if campaign.audience is CampaignAudience.ALL_RIDERS:
        filters.append(has_role_clause(UserRole.RIDER))
    elif campaign.audience is CampaignAudience.ALL_DRIVERS:
        filters.append(has_role_clause(UserRole.DRIVER))
    else:
        # مستخدمو دولة: الركاب والكباتن دون حسابات الموظفين
        filters.append(has_role_clause(UserRole.RIDER, UserRole.DRIVER))

    if campaign.country_code is not None:
        filters.append(User.country_code == campaign.country_code)
    # **المدينة/الولاية والحال** (البند ١٩) — من رحلاته راكباً أو كبتناً
    if campaign.zone_id is not None:
        filters.append(_last_ride_in_zone(campaign.zone_id))
    if campaign.activity is not None:
        filters.append(_activity_clause(campaign.activity))
    # **مرشِّحاتُ «إرسال إشعار» الجاهزة** (§١٤٣) — بمرشِّح «الجمهور» نفسِه، لكلِّ دورٍ في الجمهور
    if campaign.audience_filter:
        filters.append(quick_clause(campaign.audience, campaign.audience_filter))
    # **من حدّث وحدَه** (`widgets_only`، البند ٦) — جهازٌ نشطٌ غلافُه يحمل الودجات؛ ومن لا جهازَ كذلك له خارجُ الجمهور لا «تخطٍّ»
    if campaign.widgets_only:
        filters.append(
            select(DeviceToken.id)
            .where(DeviceToken.user_id == User.id, DeviceToken.is_active.is_(True), DeviceToken.shell_widgets.is_(True))
            .exists()
        )
    return filters


#: «نشط» = رحلةٌ (راكباً أو كبتناً) في هذه الأيام
ACTIVE_DAYS = 30


def _rides_of_user():
    """رحلاتُ المستخدم راكباً أو كبتناً — شرطٌ مترابطٌ على `User.id`."""
    from sqlalchemy import or_

    from app.models.driver import Driver
    from app.models.ride import Ride

    mine_as_driver = select(Driver.id).where(Driver.user_id == User.id).scalar_subquery()
    return Ride, or_(Ride.rider_id == User.id, Ride.driver_id == mine_as_driver)


def _last_ride_in_zone(zone_id: uuid.UUID):
    """**آخرُ رحلاته انطلقت في المنطقة** — المدينةُ تُستدلّ من الرحلات لا من حقلٍ يكتبه أحد."""
    from sqlalchemy import func

    from app.models.pricing_zone import PricingZone

    Ride, mine = _rides_of_user()
    last_pickup = (
        select(Ride.pickup_point).where(mine).order_by(Ride.created_at.desc()).limit(1).scalar_subquery()
    )
    return select(PricingZone.id).where(PricingZone.id == zone_id, func.ST_Covers(PricingZone.area, last_pickup)).exists()


def _activity_clause(activity: str):
    from datetime import timedelta

    from app.models.enums import RideStatus

    Ride, mine = _rides_of_user()
    since = _now() - timedelta(days=ACTIVE_DAYS)
    any_ride = select(Ride.id).where(mine, Ride.status == RideStatus.COMPLETED).exists()
    recent = select(Ride.id).where(mine, Ride.status == RideStatus.COMPLETED, Ride.created_at >= since).exists()
    if activity == "active":
        return recent
    if activity == "dormant":
        return any_ride & ~recent
    return ~any_ride


async def target_countries(
    session: AsyncSession, campaign: NotificationCampaign
) -> list[CountryCode]:
    """الدول التي فيها جمهورٌ فعلي لهذه الحملة.

    تُقرأ من المستخدمين لا من قائمة الدول: نافذةُ هدوءٍ لدولةٍ لا مستخدم لها
    تؤجّل الحملة كلها بلا سبب.
    """
    rows = await session.scalars(
        select(User.country_code).where(*_audience_filters(campaign)).distinct()
    )
    return list(rows)


async def _batch_user_ids(
    session: AsyncSession,
    campaign: NotificationCampaign,
    country_code: CountryCode,
    *,
    limit: int,
) -> list[uuid.UUID]:
    """دفعةُ من لم يُسجَّل لهم تسليمٌ بعد — التقدّم محفوظٌ في القاعدة.

    لا `offset`: كل دورةٍ تبدأ من حيث انتهت لأن الصفوف المُسلَّمة تخرج من
    النتيجة. فمهمةٌ سقطت في منتصف حملةٍ تُكملها التالية بلا عدٍّ محفوظٍ في
    الذاكرة.
    """
    delivered = select(NotificationDelivery.user_id).where(
        NotificationDelivery.campaign_id == campaign.id
    )
    stmt = (
        select(User.id)
        .where(
            *_audience_filters(campaign),
            User.country_code == country_code,
            User.id.not_in(delivered),
        )
        .order_by(User.created_at)
        .limit(limit)
    )
    return list(await session.scalars(stmt))


async def _tokens_by_user(
    session: AsyncSession, user_ids: list[uuid.UUID], *, widgets_only: bool = False
) -> dict[uuid.UUID, list[str]]:
    clauses = [DeviceToken.user_id.in_(user_ids), DeviceToken.is_active.is_(True)]
    # **وجهازُه القديمُ لا يصله** — لمن له هاتفان أحدُهما لم يُحدَّث
    if widgets_only:
        clauses.append(DeviceToken.shell_widgets.is_(True))
    rows = await session.execute(select(DeviceToken.user_id, DeviceToken.token).where(*clauses))
    grouped: dict[uuid.UUID, list[str]] = {}
    for user_id, token in rows:
        grouped.setdefault(user_id, []).append(token)
    return grouped


async def _send_batch(
    session: AsyncSession,
    provider: PushProvider,
    campaign: NotificationCampaign,
    user_ids: list[uuid.UUID],
    result: DispatchResult,
    cap: int = 3,
) -> None:
    """يرسل لدفعةٍ ويكتب سطر تسليمٍ لكل مستخدم فيها.

    السطر يُكتب حتى لمن لم يُرسل إليه: `skipped` تعني «لم نُرسل عمداً» —
    أطفأ التسويق أو لا جهاز مسجّل له. وهو ما يجعل احترامَ الإطفاء **مُثبَتاً**
    لا مزعوماً، ويمنع أن تُعاد محاولةُ من لا جهاز له في كل دورة.
    """
    opted_out = set(
        await session.scalars(
            select(User.id).where(
                User.id.in_(user_ids), User.marketing_push_enabled.is_(False)
            )
        )
    )
    # **الحدُّ الأسبوعيّ** (البند ١٩) — من وصلته حملاتٌ بعدد الحدِّ في سبعة أيام لا تصله أخرى؛ والحدُّ لدولة الحملة الجارية
    capped = await _weekly_capped(session, user_ids, cap)
    tokens = await _tokens_by_user(
        session,
        [user_id for user_id in user_ids if user_id not in opted_out and user_id not in capped],
        widgets_only=campaign.widgets_only,
    )
    # **الصورةُ الكبيرة** (ب/٦): رابطٌ عامٌّ يجلبه النظام، **ونفسُه في صندوق الوارد** (`data.image`) فيُرسم الصفُّ بصورته
    image_url = None
    if campaign.image_id is not None:
        from app.services import notification_images

        image_url = notification_images.public_url(campaign.image_id)
    message = PushMessage(
        title=campaign.title,
        body=campaign.body,
        data={
            "type": CAMPAIGN_KIND,
            "campaign_id": str(campaign.id),
            **({"link": campaign.link} if campaign.link else {}),
            **({"image": image_url} if image_url else {}),
        },
        image_url=image_url,
        # **الصورةُ يجلبها الهاتفُ لحظةَ الوصول** (قِيس على S21 ٣٠/١٢): بأولويّةٍ عاديّةٍ والهاتفُ في توفير الطاقة لا شبكةَ للتطبيق فيُرسم
        # النصُّ بلا صورته؛ والأولويّةُ العالية تفتح له الشبكةَ ثوانيَ تكفي
        high_priority=image_url is not None,
    )
    now = _now()

    for user_id in user_ids:
        user_tokens = tokens.get(user_id) or []
        reason: str | None = None
        if user_id in opted_out or user_id in capped or not user_tokens:
            status = DeliveryStatus.SKIPPED
            sent_at = None
            reason = "opted_out" if user_id in opted_out else "weekly_cap" if user_id in capped else "no_device"
        else:
            outcome = await provider.send(user_tokens, message)
            if outcome.invalid_tokens:
                await devices.deactivate_tokens(session, outcome.invalid_tokens)
            delivered = outcome.delivered > 0
            status = DeliveryStatus.SENT if delivered else DeliveryStatus.FAILED
            sent_at = now if delivered else None

        session.add(
            NotificationDelivery(
                campaign_id=campaign.id,
                user_id=user_id,
                status=status,
                sent_at=sent_at,
                skip_reason=reason,
            )
        )
        if status is DeliveryStatus.SENT:
            # صندوق الوارد **لمن أُرسل إليه فعلاً وحده** (المرحلة 9-ب): من
            # أطفأ إشعارات العروض أطفأها، وإدخالُها صندوقَه من بابٍ آخر
            # التفافٌ على إطفاءٍ صريح — و`skipped` تعني بالضبط «لم نُرسل
            # عمداً»
            await inbox.record(
                session,
                user_id=user_id,
                kind=CAMPAIGN_KIND,
                title=campaign.title,
                body=campaign.body,
                data=dict(message.data),
            )
            result.sent += 1
        elif status is DeliveryStatus.SKIPPED:
            result.skipped += 1
        else:
            result.failed += 1


async def _weekly_capped(session: AsyncSession, user_ids: list[uuid.UUID], cap: int) -> set[uuid.UUID]:
    from datetime import timedelta

    from sqlalchemy import func

    since = _now() - timedelta(days=7)
    rows = await session.execute(
        select(NotificationDelivery.user_id)
        .where(
            NotificationDelivery.user_id.in_(user_ids),
            NotificationDelivery.status == DeliveryStatus.SENT,
            NotificationDelivery.sent_at >= since,
        )
        .group_by(NotificationDelivery.user_id)
        .having(func.count() >= cap)
    )
    return set(rows.scalars())


async def stats(session: AsyncSession, campaign: NotificationCampaign) -> dict[str, int]:
    """**إحصاءُ الحملة** (البند ١٩) — من سطور التسليم ومن صندوق الوارد (ما قُرئ)، لا من عدّاد."""
    from sqlalchemy import func

    from app.models.notification import UserNotification

    rows = (
        await session.execute(
            select(NotificationDelivery.status, NotificationDelivery.skip_reason, func.count())
            .where(NotificationDelivery.campaign_id == campaign.id)
            .group_by(NotificationDelivery.status, NotificationDelivery.skip_reason)
        )
    ).all()
    out = {"sent": 0, "failed": 0, "skipped_opted_out": 0, "skipped_no_device": 0, "skipped_weekly_cap": 0}
    for status, reason, count in rows:
        if status is DeliveryStatus.SENT:
            out["sent"] += count
        elif status is DeliveryStatus.FAILED:
            out["failed"] += count
        else:
            # سطورٌ قبل البند ١٩ بلا سبب: لا جهازَ أو أطفأ — تُعدّ «لا جهاز» ولا يُخترع لها سبب
            out["skipped_opted_out" if reason == "opted_out" else "skipped_weekly_cap" if reason == "weekly_cap" else "skipped_no_device"] += count
    out["opened"] = int(
        await session.scalar(
            select(func.count())
            .select_from(UserNotification)
            .where(
                UserNotification.kind == CAMPAIGN_KIND,
                UserNotification.data["campaign_id"].astext == str(campaign.id),
                UserNotification.read_at.is_not(None),
            )
        )
        or 0
    )
    return out


async def dispatch(
    session: AsyncSession,
    campaign: NotificationCampaign,
    *,
    batch_size: int = BATCH_SIZE,
    now: datetime | None = None,
) -> DispatchResult:
    """يرسل ما يمكن إرساله الآن من حملةٍ مجدولة. الـ commit مسؤولية المستدعي.

    يُستدعى والصفُّ **مقفول** (`get_campaign(for_update=True)`)، فمهمتان
    متزامنتان لا تتقاسمان حملةً واحدة.
    """
    result = DispatchResult()
    if campaign.status is not CampaignStatus.SCHEDULED:
        raise Conflict("لا تُرسل إلا حملة مجدولة")

    provider = await get_push_provider_or_none(session)
    if provider is None:
        # لا عقد FCM: الحملة تبقى مجدولة حتى يُدخل العقد — تعليمُها «مُرسلة»
        # بصفر متلقٍّ كذبٌ في سجلٍّ يُقرأ لاحقاً
        logger.warning("حملة %s مؤجلة: لا مزود إشعارات مفعّل", campaign.id)
        result.deferred_countries = await target_countries(session, campaign)
        return result

    moment = now or _now()
    for country_code in await target_countries(session, campaign):
        setting = await get_or_create_settings(session, country_code)
        if within_quiet_hours(setting, moment):
            result.deferred_countries.append(country_code)
            continue

        while True:
            batch = await _batch_user_ids(
                session, campaign, country_code, limit=batch_size
            )
            if not batch:
                break
            await _send_batch(session, provider, campaign, batch, result, cap=setting.weekly_marketing_cap)
            await session.flush()

    campaign.sent_count += result.sent
    if not result.deferred_countries:
        campaign.status = CampaignStatus.SENT
        campaign.sent_at = moment
        result.completed = True

    await session.flush()
    return result


async def due_campaign_ids(
    session: AsyncSession, *, now: datetime | None = None, limit: int = 10
) -> list[uuid.UUID]:
    """الحملات التي حان موعدها — مُعرِّفاتٌ فقط.

    الصفوف تُقرأ ثم تُقفل واحدةً واحدة في `dispatch`: قراءةٌ مقفولةٌ لعشر
    حملاتٍ تحجزها كلها طوال إرسال أولاها.
    """
    stmt = (
        select(NotificationCampaign.id)
        .where(
            NotificationCampaign.status == CampaignStatus.SCHEDULED,
            NotificationCampaign.scheduled_at <= (now or _now()),
        )
        .order_by(NotificationCampaign.scheduled_at)
        .limit(limit)
    )
    return list(await session.scalars(stmt))


#: **نصُّ إشعار الودجات** (أمرُ المالك ٢١/١١ الثالث، البند ٦) — العنوانُ بحرفه من الأمر، والسطرُ يقول ما تفعله الودجةُ فعلاً
WIDGETS_ANNOUNCE_TITLE = "جديد: ودجات TAXO لشاشتك"
WIDGETS_ANNOUNCE_BODY = "أضف ودجت TAXO إلى شاشتك الرئيسيّة واطلب رحلتك بلمسة."


async def ensure_widgets_announce(
    session: AsyncSession, country_code: CountryCode, actor: User | None
) -> NotificationCampaign | None:
    """**حملةُ «جديد: ودجات TAXO لشاشتك» مرّةً لكلِّ دولة** — يُنشئها إشعالُ `widgets_announce` (`settings_service.set_flag`).

    مجدولةٌ الآن فيرسلها الموزّعُ القائمُ في دورته (`dispatch_campaigns`) بكلِّ قيوده: ساعاتُ الهدوء تؤجّلها، ومن أطفأ التسويقَ لا تصله،
    والحدُّ الأسبوعيّ. **لركّاب الدولة الذين غلافُهم يحمل الودجات وحدَهم** (`widgets_only`). **وإن وُجدت لهذه الدولة لا تُنشأ ثانيةً**:
    إطفاءُ المفتاح وإشعالُه لا يكرّر الإشعار. الـ commit مسؤوليةُ المستدعي.
    """
    existing = await session.scalar(
        select(NotificationCampaign).where(
            NotificationCampaign.widgets_only.is_(True), NotificationCampaign.country_code == country_code
        )
    )
    if existing is not None:
        return None
    campaign = NotificationCampaign(
        title=WIDGETS_ANNOUNCE_TITLE,
        body=WIDGETS_ANNOUNCE_BODY,
        audience=CampaignAudience.ALL_RIDERS,
        country_code=country_code,
        status=CampaignStatus.SCHEDULED,
        scheduled_at=_now(),
        created_by=actor.id if actor is not None else None,
        widgets_only=True,
    )
    session.add(campaign)
    await session.flush()
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.CREATE,
        entity_type="notification_campaign",
        entity_id=campaign.id,
        details={"status": campaign.status.value, "audience": campaign.audience.value, "widgets_only": True, "via": "widgets_announce"},
    )
    return campaign

