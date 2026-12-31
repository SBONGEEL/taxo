from __future__ import annotations

import uuid
from collections.abc import Iterable
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from geoalchemy2 import Geography, Geometry
from geoalchemy2.elements import WKTElement
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    cast,
    func,
    text,
)
from sqlalchemy import Float
from sqlalchemy.dialects.postgresql import JSONB, UUID as PgUUID
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from app.models.base import MINUTE_RATE, MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import (
    PromoDiscountType,
    CountryCode,
    Currency,
    GenderPreference,
    PaymentMethod,
    RideStatus,
)

if TYPE_CHECKING:
    from app.models.driver import Driver
    from app.models.user import User

# حالات تعني «للراكب رحلة جارية» — يمنع طلب رحلة ثانية
ACTIVE_RIDER_STATUSES: tuple[RideStatus, ...] = (
    RideStatus.REQUESTED,
    RideStatus.SEARCHING,
    RideStatus.ACCEPTED,
    RideStatus.ARRIVED,
    RideStatus.IN_PROGRESS,
    # الوقوفُ عند محطةٍ رحلةٌ جارية لا فاصلٌ بينها وبين غيرها (المرحلة 12-ب):
    # راكبٌ ينتظر عند محطته لا يطلب رحلةً ثانية، وكبتنٌ واقفٌ لأجله ليس متاحاً
    RideStatus.AT_STOP,
)

# حالات تعني «الكبتن مشغول» — شرط التوزيع في المرحلة 4 يقرأ نفس القائمة
ACTIVE_DRIVER_STATUSES: tuple[RideStatus, ...] = (
    RideStatus.ACCEPTED,
    RideStatus.ARRIVED,
    RideStatus.IN_PROGRESS,
    RideStatus.AT_STOP,
)

# حالات نهائية لا يخرج منها انتقال
TERMINAL_STATUSES: tuple[RideStatus, ...] = (
    RideStatus.COMPLETED,
    RideStatus.CANCELLED_BY_RIDER,
    RideStatus.CANCELLED_BY_DRIVER,
    RideStatus.NO_DRIVER_FOUND,
)

# **مجموعاتُ «رحلاتي» (§٦١-ط/١)** — «ملغاة» هي الحالاتُ النهائيةُ غيرُ المكتملة، **تُشتقّ منها لا تُكتب ثانيةً**:
# حالةٌ نهائيةٌ جديدةٌ تدخل «ملغاة» وحدَها، ولا تغيب عن المرشّح لأن أحداً نسيها هنا
HISTORY_GROUPS: dict[str, tuple[RideStatus, ...]] = {
    "completed": (RideStatus.COMPLETED,),
    "cancelled": tuple(s for s in TERMINAL_STATUSES if s is not RideStatus.COMPLETED),
}

# WGS84 — نفس مرجع الإحداثيات الذي تُرسله الواجهات وتفهمه Mapbox
SRID = 4326


def _point_column() -> Geography:
    """`geography(POINT,4326)`.

    `spatial_index=False`: الاستعلامات الجغرافية اللحظية تمر على Redis GEO
    (SPEC القسم 2)، وهذه الأعمدة للتخزين والتقارير.
    """
    return Geography(geometry_type="POINT", srid=SRID, spatial_index=False)


def _latitude(column: Mapped[str]):
    """خط العرض مقروءاً من عمود geography — الحساب في القاعدة لا في بايثون."""
    return func.ST_Y(cast(column, Geometry(geometry_type="POINT", srid=SRID)))


def _longitude(column: Mapped[str]):
    return func.ST_X(cast(column, Geometry(geometry_type="POINT", srid=SRID)))


def _status_in(statuses: Iterable[RideStatus]) -> str:
    """شرط فهرس جزئي مبني من نفس الثوابت أعلاه حتى لا يفترقا."""
    return "status IN (" + ", ".join(f"'{s.value}'" for s in statuses) + ")"


# مقعدُ الراكب في مجموعة المشاركة: ١ للرحلة الأولى (وكلِّ رحلةٍ منفردة)، و٢
# لشريكها. **وهو ما يحمل الحارسَ، لا `share_group_id`** — انظر `__table_args__`.
SHARE_SEAT_LEAD = 1
SHARE_SEAT_PARTNER = 2


def make_point(lat: float, lng: float) -> WKTElement:
    """نقطة WKT — ترتيبها (خط الطول، خط العرض) عكس ما تُكتب به عادةً."""
    return WKTElement(f"POINT({lng} {lat})", srid=SRID)


class Ride(UUIDMixin, TimestampMixin, Base):
    """رحلة واحدة من الطلب حتى الإنهاء أو الإلغاء (SPEC القسم 4/5).

    `created_at` هو زمن الطلب؛ لكل انتقال حالة بعده عمود زمن خاص به.
    """

    __tablename__ = "rides"
    __table_args__ = (
        CheckConstraint(
            "discount_bearer IS NULL OR discount_bearer IN ('company', 'captain')", name="rides_discount_bearer"
        ),
        CheckConstraint(
            "distance_km >= 0 AND duration_min >= 0 AND estimated_fare >= 0 "
            "AND (final_fare IS NULL OR final_fare >= 0) "
            "AND (cancellation_fee IS NULL OR cancellation_fee >= 0)",
            name="ride_amounts_non_negative",
        ),
        CheckConstraint(
            "commission_percent_at_ride >= 0 AND commission_percent_at_ride <= 100",
            name="ride_commission_percent_range",
        ),
        # قيد مستقل لا توسيعٌ للقيد أعلاه: توسيعه يعني إسقاطه وإعادة إنشائه في
        # الترحيلة على جدولٍ فيه بيانات، والمكسب لا شيء
        CheckConstraint(
            "actual_distance_km IS NULL OR actual_distance_km >= 0",
            name="ride_actual_distance_non_negative",
        ),
        # المقعدُ الثاني لا يوجد بلا مجموعة: شريكٌ بلا من يشاركه تناقضٌ في
        # الحدّ، ولولا هذا القيدُ لأمكن حجزُ المقعد الثاني لرحلةٍ منفردة
        # فيحمل الكبتنُ رحلتين لا تجمعهما مشاركة
        CheckConstraint(
            "share_seat IN (1, 2) AND (share_seat = 1 OR share_group_id IS NOT NULL)",
            name="ride_share_seat_valid",
        ),
        CheckConstraint(
            "share_discount_percent_at_ride >= 0 "
            "AND share_discount_percent_at_ride <= 100",
            name="ride_share_discount_percent_range",
        ),
        # **رحلةٌ لغير صاحبها وحدَها تحمل راكباً آخرَ ودافعاً نقدياً** (§٦٣-ج/١): رحلةٌ عاديّةٌ باسم راكبٍ غريب
        # أو «يدفعها الراكبُ نقداً» تناقضٌ يفتح دفعةَ نقدٍ لا يقف أحدٌ عند السيارة ليدفعها
        # **والطردُ وحدَه يحمل مستلماً ودافعاً «المستلمُ نقداً»** (§٦٣-ج/٤، ترحيلة `0093`)
        CheckConstraint(
            "payer IN ('requester', 'passenger_cash', 'recipient_cash') "
            "AND (for_other OR (passenger_name IS NULL AND passenger_phone IS NULL)) "
            "AND (payer <> 'passenger_cash' OR for_other) "
            "AND (payer <> 'recipient_cash' OR ride_type = 'parcel') "
            "AND (ride_type = 'parcel' OR (recipient_name IS NULL AND recipient_phone IS NULL AND recipient_address IS NULL))",
            name="ride_for_other_fields",
        ),
        CheckConstraint("ride_type IN ('standard', 'parcel', 'hourly')", name="ride_type_valid"),
        # **«أحضر غرضي» طردٌ يدفعه صاحبُه** (§٧٢-ج/١، ترحيلة `0109`) — ووصفُ الغرض للطرد وحدَه. **ولا يُشترط الوصفُ على «أحضر غرضي»**:
        # الكنسُ يمحوه بعد ٣٠ يوماً والرحلةُ باقية
        CheckConstraint(
            "(NOT parcel_fetch OR (ride_type = 'parcel' AND payer = 'requester')) "
            "AND (parcel_item IS NULL OR ride_type = 'parcel')",
            name="ride_parcel_fetch",
        ),
        # **رحلةُ الساعة وحدَها تحمل ساعات** (§٦٣-ج/٥) — والمحجوزُ من المحفظة أو نقداً
        CheckConstraint(
            "(ride_type = 'hourly') = (hourly_hours IS NOT NULL) AND (hourly_prepay_method IS NULL OR hourly_prepay_method IN ('wallet', 'cash'))",
            name="ride_hourly_fields",
        ),
        CheckConstraint("captain_fees_at_ride >= 0", name="ride_captain_fees_not_negative"),
        # **سياسةُ التقريب للعرض مجمَّدةٌ معاً أو غائبةٌ معاً** (SPEC §٧٠-ج/٤، الترحيلة `0104`)
        CheckConstraint(
            "(rounding_unit_at_ride IS NULL) = (rounding_mode_at_ride IS NULL) "
            "AND (rounding_unit_at_ride IS NULL OR rounding_unit_at_ride > 0) "
            "AND (rounding_mode_at_ride IS NULL OR rounding_mode_at_ride IN ('nearest', 'up', 'down'))",
            name="ride_rounding_policy",
        ),
        # حارس ضد سباق طلبين متزامنين — الخدمة تفحص أيضاً لترجع رسالة مفهومة
        Index(
            "uq_rides_active_rider",
            "rider_id",
            unique=True,
            postgresql_where=text(_status_in(ACTIVE_RIDER_STATUSES)),
        ),
        # ------------------------------ حارسُ الكبتن بعد المشاركة (12-ي)
        #
        # **المقعدُ هو المفتاح، لا المجموعة.** اقترحت المواصفةُ أولاً
        # `(driver_id, COALESCE(share_group_id, id))`، وقياسُه في
        # `test_ride_sharing_index.py` أظهر أنه **مقلوبٌ تماماً**: يرفض
        # الرحلتين اللتين وُجد ليسمح بهما (مفتاحُهما واحدٌ لأن مجموعتهما
        # واحدة)، ويسمح بما وُجد ليمنعه — رحلتان منفردتان على كبتنٍ واحد
        # (مفتاحُ كلٍّ منهما مُعرِّفُها هي، فيختلفان)، ومجموعتان على كبتنٍ
        # واحد. أي أنه كان **يُلغي الحارسَ الذي جاء ليوسّعه** بلا أن يُسقط
        # اختباراً قائماً واحداً. والتصحيحُ مثبَّتٌ في SPEC §5.12.
        #
        # وما يحرسه هذا الفهرس: **كبتنٌ له مقعدٌ واحدٌ من كلِّ رقم**، أي رحلتان
        # نشطتان على الأكثر. والرحلةُ المنفردة مقعدُها ١ دائماً، فرحلتان
        # منفردتان تتنازعان المقعدَ نفسَه ويسقط الثانية — وهكذا **ينجو الحارسُ
        # القديم بحرفه** بدل أن يُستبدل.
        Index(
            "uq_rides_active_driver",
            "driver_id",
            "share_seat",
            unique=True,
            postgresql_where=text(_status_in(ACTIVE_DRIVER_STATUSES)),
        ),
        # **الكنسُ اليوميُّ يسأل هذا وحدَه** (§٦٣-ج/١): رحلاتٌ لغير أصحابها لم يُمحَ راكبُها بعد
        Index(
            "ix_rides_passenger_pending_erase",
            "created_at",
            postgresql_where=text("(for_other OR ride_type = 'parcel') AND passenger_erased_at IS NULL"),
        ),
        # وحدُّ المجموعة نفسِها: راكبان لا أكثر، ولو كانا على كبتنين بخطأ.
        Index(
            "uq_rides_active_share_group",
            "share_group_id",
            "share_seat",
            unique=True,
            postgresql_where=text(
                _status_in(ACTIVE_DRIVER_STATUSES) + " AND share_group_id IS NOT NULL"
            ),
        ),
    )

    rider_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        # RESTRICT لا CASCADE: الرحلة سجل مالي، لا يُمحى بمحو حساب
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    # فارغ قبل القبول (SPEC القسم 4)
    driver_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("drivers.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )

    # الدولة والفئة تُثبَّتان من حساب الراكب واختياره لحظة الطلب: منهما تُختار
    # تسعيرة `pricing_rules` وتُشتق العملة، فلا يغيّر تعديلٌ لاحقٌ رحلةً قائمة
    country_code: Mapped[CountryCode] = mapped_column(
        pg_enum(CountryCode, "country_code"), nullable=False, index=True
    )
    #: **مفتاحُ فئة الرحلة** (§٦٧، `ride_categories.key`) — نصٌّ لا نوعٌ منذ `0110`
    vehicle_category: Mapped[str] = mapped_column(String(32), nullable=False)

    pickup_point: Mapped[str] = mapped_column(_point_column(), nullable=False)
    pickup_address: Mapped[str | None] = mapped_column(String(255), nullable=True)
    dropoff_point: Mapped[str] = mapped_column(_point_column(), nullable=False)
    dropoff_address: Mapped[str | None] = mapped_column(String(255), nullable=True)

    status: Mapped[RideStatus] = mapped_column(
        pg_enum(RideStatus, "ride_status"),
        nullable=False,
        default=RideStatus.REQUESTED,
        index=True,
    )

    # موعدُ الحجز الذي وُلدت منه (المرحلة 12-ط) — و`NULL` لرحلةٍ فورية.
    #
    # **تجميدٌ لا بيتٌ ثانٍ** (قرارُ المالك 2026-08-13): الرحلةُ تحمل **ما عُرض
    # على الكبتن**، كما تحمل `commission_percent_at_ride` نسبةً لا تُعاد قراءتُها
    # من الإعدادات. والحجزُ أصلٌ قد يُعدَّل أو يُلغى، والعرضُ الذي قَبِله الكبتن
    # لا يتغيّر بعده.
    #
    # **وسببُه تشغيليٌّ قبل أن يكون معمارياً**: كبتنٌ يصل فيجد الراكبَ غير جاهز
    # يُلغي ويتذمّر — والشارةُ على بطاقة العرض («موعدها ٧:٠٠») تجعله يعرف قبل أن
    # يقبل. وهي تصله بلا استعلامٍ إضافي: إطارُ العرض تسلسلٌ خالصٌ من هذا الصف
    scheduled_for: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # من Mapbox Directions — تُستدعى من الخلفية حصراً (SPEC القسم 2)
    distance_km: Mapped[Decimal] = mapped_column(Numeric(8, 3), nullable=False)
    duration_min: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False)

    # المسافة المقطوعة فعلاً محسوبةً من `ride_route_points` عند الإنهاء
    # (SPEC القسم 5.7). فارغة حين لا يكفي المسار نقطتين — رحلةٌ صمت فيها
    # تطبيق الكبتن لا مسافة فعلية موثوقة لها، فيبقى المقدَّر هو الحكم.
    actual_distance_km: Mapped[Decimal | None] = mapped_column(
        Numeric(8, 3), nullable=True
    )

    estimated_fare: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    final_fare: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    # **تفصيلُ الأجرة مجمَّداً** (R10، §٦٢-ج/٢٥): أسطرُ `pricing.fare_breakdown` لحظةَ الطلب، **وتُستبدل عند الإنهاء** بأسطر
    # الأجرة النهائية (ومعها الانتظارُ والوقفات) — **ومجموعُها يساوي المبلغَ الذي بجانبها حرفاً** (`estimated_fare` ثمّ `final_fare`).
    # **ولمَ تُجمَّد لا تُعاد بنائها عند القراءة**: معدّلاتُ التسعيرة لا تُجمَّد على الرحلة، فتفصيلٌ يُبنى غداً من تسعيرةٍ عدّلها
    # المشرف لا يساوي سعراً جُمّد أمس. **و`NULL` رحلةٌ أقدمُ من العمود** — لا تفصيلَ يُرسم لها بدل تفصيلٍ مخترَع.
    fare_lines: Mapped[list[dict[str, str]] | None] = mapped_column(JSONB, nullable=True)
    cancellation_fee: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    # **ما قد يحمله كبتنُ هذه الرحلة لكبتنٍ آخر** (`CANCELLATION-FEE.md` §6-أ):
    # دَينُ إلغاءٍ على الراكب يُسلَّم نقداً مع الأجرة. **وهو تجميدٌ لا بيتٌ ثانٍ**:
    # المصدرُ `ride_cancellation_charges` ويتغيّر (قد يسدّده الراكبُ بشحنٍ قبل
    # أن يركب)، وهذا **ما عُرض على الكبتن قبل أن يقبل** — وعليه بُني رضاه، كما
    # يحمل `commission_percent_at_ride` نسبتَه و`scheduled_for` موعدَه.
    # **والبطاقةُ على العرض هي ما يجعل هذا مشاركةً لا إلزاماً**: من قَبِل وهو
    # يعرف لا يشتكي، ومن لم يُرد رفض العرضَ بلا عقوبة
    carried_cancellation_fee: Mapped[Decimal | None] = mapped_column(
        MONEY, nullable=True
    )
    currency: Mapped[Currency] = mapped_column(
        pg_enum(Currency, "currency"), nullable=False
    )

    # تُجمَّد لحظة الإنشاء ولا يُعاد حسابها بأثر رجعي أبداً (SPEC القسم 4/8)
    commission_percent_at_ride: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, default=Decimal("0.00")
    )

    # تفضيلُ جنس الكبتن **لهذه الرحلة** — يُنسخ من ملف الراكبة عند الطلب
    # ولا يُقرأ منه بعد ذلك: تغييرُ التفضيل في الملف يحكم الطلب القادم لا
    # طلباً يبحث له عن كبتنٍ الآن (نفس منطق `commission_percent_at_ride`)
    # **«الكبتن يقترب»** (§61-ي/١١): يُكتب مرّةً بتحديثٍ مشروطٍ حين يُرسل الإشعار — ولا يقرؤه التوزيعُ ولا انتقالُ الحالات
    approach_notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    #: **تفضيلاتُ الرحلة لقطةً** (SPEC §١٦٦، `0227`) — `{"items": [{"key", "label"}], "note"}` كما كانت لحظةَ الطلب؛ لا يقرؤها سعرٌ ولا توزيع
    preferences: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    gender_preference: Mapped[GenderPreference] = mapped_column(
        pg_enum(GenderPreference, "gender_preference"),
        nullable=False,
        default=GenderPreference.ANY,
        server_default=GenderPreference.ANY.value,
    )

    # ---------------------------------------- مشاركةُ الرحلة (المرحلة 12-ي)
    #
    # **الشكلُ (ب): رحلتان في مجموعةٍ واحدة** (SPEC القسم 5.12، قرارُ المالك ١):
    # يبقى كلُّ صفِّ رحلةٍ لراكبه بملكيته ودفعته وتقييمه ونزاعه كما هي، ويجمعهما
    # هذا العمود على كبتنٍ واحد. فلا قاعدةَ مالٍ تُعاد كتابتُها، ويبقى «من يملك
    # هذه الرحلة» سؤالاً بجوابٍ واحد — وهو السؤالُ الذي يحرس كلَّ منفذ (القسم 14).
    #
    # و`NULL` تعني **رحلةً منفردة**، وهي الحالُ الغالبة.
    share_group_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), nullable=True, index=True
    )
    # **نسبةُ خصم المشاركة مجمَّدةٌ لحظة الطلب** كالعمولة ورسومِ الانتظار
    # (12-ب): مشرفٌ يعدّل النسبة ورحلةٌ سائرةٌ الآن لا يتغيّر خصمُها تحت عين
    # راكبها. و**صفرٌ يعني رحلةً غيرَ مشتركة** — فلا عمودَ `share_requested`
    # ثانٍ يمكن أن يخالفه: وجودُ نسبةٍ هو الطلبُ والخصمُ معاً
    share_discount_percent_at_ride: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, default=Decimal("0.00"), server_default="0"
    )
    # **المقعدُ هو ما يحرسه الفهرس** لا المجموعة (انظر `__table_args__`):
    # ١ للرحلة الأولى وكلِّ رحلةٍ منفردة، و٢ لشريكها. وافتراضُه ١ يجعل كلَّ
    # صفٍّ قائمٍ في القاعدة صحيحاً بلا ترحيلِ بيانات
    share_seat: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=SHARE_SEAT_LEAD, server_default="1"
    )

    # --- تعدد الوجهات (المرحلة 12-ب) ---
    # عددُ المحطات الوسيطة: عمودٌ لا عدٌّ للجدول، لأنه يُقرأ في كل بطاقة عرضٍ
    # وكل صفٍّ في اللوحة — وعدُّ جدولٍ لكل صفٍّ هو ما تتجنبه بقية القوائم
    stops_count: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0"
    )
    # أيُّ ساقٍ يسير فيها الكبتن الآن، ومنها تُنسب نقاطُ المسار. **كاتبُها
    # واحدٌ لا غير** (`rides.resume_stop` تحت قفل صف الرحلة)
    current_leg: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0"
    )
    # ---------------------------------------------- شكلُ المسار (البند ٨)
    #
    # إحداثياتُ المسار كما قالها Mapbox، `[[lng, lat], …]` بصيغة JSON —
    # **تُطلب مرةً عند القبول وتُحفظ**، فلا نداءَ لكل فتحةِ شاشةٍ ولا لكل طرف.
    #
    # **ولا تُعاد قراءتُها بعد الكتابة**: المسارُ المعروضُ للطرفين واحدٌ، وطلبٌ
    # ثانٍ لاحقاً قد يعطي مساراً آخرَ (زحمةٌ تبدّلت) فيرى الراكبُ خطاً والكبتنُ
    # غيرَه على رحلةٍ واحدة. وهي قاعدةُ التجميد نفسُها التي تحكم العمولة
    # والانتظار: ما عُرض لا يتبدّل تحت عين صاحبه.
    #
    # **وفارغةٌ حالٌ مقبولة**: عقدُ Mapbox قد يكون مطفأً أو النداءُ فشل —
    # وخريطةٌ بلا خطٍّ أهونُ من رحلةٍ لا تُقبل. والتطبيقُ يرسم الدبوسين وحدهما.
    route_polyline: Mapped[str | None] = mapped_column(Text, nullable=True)
    # **تعليماتُ الملاحة بهندستها** (البند ٧) — تُجمَّد مع الخط ومنه، فلا
    # يفترقان: خطٌّ من نداءٍ وتعليماتٌ من آخر يعني سهماً يشير إلى غير ما يُرسم.
    #
    # **وعمودٌ مستقلٌّ لا حقلٌ داخل الخط**: الخطُّ يُقرأ في **كل** إطارٍ يرسمه
    # التطبيقان، والتعليماتُ يقرؤها الكبتنُ وحدَه وخلف مفتاح — فدمجُهما يحمّل
    # شاشةَ الراكب حمولةً لا يرسمها (٢٧٧ رأساً مقابل ٢١ — مقيس).
    #
    # **وفارغةٌ حالٌ مقبولة** كالخط: مفتاحٌ مطفأٌ، أو نداءٌ لم يُطلب فيه، أو
    # مسارٌ بلا خطواتٍ صالحة — والشريطُ لا يُرسم، ولا شيءَ يفشل.
    route_steps: Mapped[str | None] = mapped_column(Text, nullable=True)
    # **كم مرةً أُعيد رسمُ المسار** (البند ١٧-٤). وعمودٌ لا عدّادٌ في الذاكرة:
    # السقفُ يجب أن يبقى بعد إعادة تشغيل العامل وبين حاويتين، وعدّادٌ في عملية
    # يُصفَّر بأوّل نشر — فيصير السقفُ اقتراحاً. **وهو الشيءُ الوحيد الذي يعاود
    # نداءَ Directions**، فحفظُه هو ما يجعل الفاتورةَ محسوبةً سلفاً
    reroute_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    # **رمزُ الرحلة** (§٦٢-ج/٥) — أربعُ خاناتٍ تُولَّد عند القبول لرحلةٍ نسائيةٍ في سوقٍ أشعل مفتاحَه. **تراها الراكبةُ وحدَها**
    # (`GET /rides/{id}/start-code`) **ولا تصل الكبتنةَ في أيِّ تمثيل** — فهي ما تُدخله لتبدأ؛ و`RideOut` يحمل «أهو مطلوب» وحدَه.
    # **وعمودٌ لا مفتاحٌ في Redis**: رمزٌ يضيع بإعادة تشغيلٍ يحبس رحلةً لا تبدأ. و`NULL` = لا شرطَ على البدء
    start_code: Mapped[str | None] = mapped_column(String(4), nullable=True)
    # ---------------------------------------------- رحلةٌ لشخصٍ آخر (§٦٣-ج/١)
    #
    # **`for_other` يبقى صادقاً بعد المحو**: الكنسُ اليوميُّ يمحو الاسمَ والرقمَ بعد ٣٠ يوماً من انتهاء الرحلة
    # (`services/ride_for_other.purge_passengers`) ويكتب `passenger_erased_at` — **فالسجلُّ يقول ما كانت لا من كان**.
    # **ولا يصلان كبتناً قبل القبول** (`RideOut`): العرضُ يمرّ على كباتن يرفضونه، والرقمُ أُعطي ليتصل به من يأتي
    for_other: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    passenger_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    passenger_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    passenger_erased_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    #: من يدفع (`RidePayer`) — نصٌّ بقيدٍ لا `ENUM`، ويُقرأ في `payments.pay_ride` وعند الإنهاء
    # ---------------------------------------------- رسومُ الكبتن (§٦٣-ج/٢)
    #
    # **مجموعُ ما في الأجرة للكبتن كاملاً** (رسمُ المطار اليوم) — **مجمَّدٌ لحظةَ الإنشاء** كالعمولة، **وداخلٌ في
    # `estimated_fare`/`final_fare`** فيُحصَّل بقناة الأجرة نفسِها، **ويُطرح من وعاء العمولة** (`payments._commission_amount`)
    # **ومن وعاء الخصم** (الكوبونُ والمشاركة). وسطرُه في `fare_lines`. وصفرٌ لكلِّ رحلةٍ لا رسمَ عليها
    captain_fees_at_ride: Mapped[Decimal] = mapped_column(
        MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0")
    )
    # ---------------------------------------------- التقريب (SPEC §٧٠-ج/٤، الترحيلة `0104`)
    #
    # **سياسةُ السوق لحظةَ الطلب — للعرض وحدَه**: العدّادُ الحيُّ (`RideOut.current_fare`) يُبنى أيضاً في بثِّ المقبس **حيث
    # لا جلسةَ تقرأ الإعداد**، فتُجمَّد على الرحلة كالعمولة. **أمّا التقريبُ المحفوظُ فبإعداد لحظة الإنهاء** (§٧٠-ج/٧:
    # «الإنهاءُ هو المعاملة»؛ `rounding.apply_to_ride`)، فرحلةٌ طُلبت قبل الإشعال تُقرَّب عند إنهائها بعده. و`null` = مطفأ
    rounding_unit_at_ride: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    rounding_mode_at_ride: Mapped[str | None] = mapped_column(String(8), nullable=True)
    #: المرفقُ الذي جاء منه الرسم — يقرؤه التوزيعُ («طلبات المطار») وشارةُ «مطار» عند الكبتن
    facility_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("facilities.id"), nullable=True
    )
    #: **منطقةُ الانطلاق الوعرةُ التي سُعِّرت بها الرحلة** (SPEC §٧٤-أ/٥) — تُجمَّد لحظةَ الطلب كالمرفق، **فإعادةُ الحساب عند انحراف الطريق
    #: تسأل المنطقةَ نفسَها** لا التي يقع فيها الطرفُ الآن. و`None` = سعرٌ موحَّد
    pricing_zone_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("pricing_zones.id"), nullable=True
    )
    #: **تجربةُ الأسعار التي وقعت فيها الرحلة** (SPEC §٩٧/٤) وذراعُها (`test` · `control`) — تُجمَّد لحظةَ الطلب كالمنطقة،
    #: **فالإنهاءُ يعيد نسبةَ التجربة نفسِها** والمقارنةُ تعدّ الذراعين. و`None` = خارج كلِّ تجربة
    price_experiment_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("price_experiments.id"), nullable=True, index=True
    )
    price_experiment_arm: Mapped[str | None] = mapped_column(String(8), nullable=True)
    #: **مدينةُ التسعير ونسبُ الإضافة مجمَّدةً** (SPEC §١٤٥) — جدولُ المدينة لإعادة حساب الانحراف، و`{"night": "10.00", …}` بعد السقوف.
    #: **ومعرّفٌ بلا قيد** كمنطقة التسعير: المدينةُ إعدادٌ لا يُمسّ به سجلُّ رحلة
    pricing_city_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True)
    surcharges_at_ride: Mapped[dict[str, str] | None] = mapped_column(JSONB, nullable=True)
    # ---------------------------------------------- الطرد (§٦٣-ج/٤)
    #: **نوعُ الرحلة** — `standard` لكلِّ ما سبق، و`parcel` للطرد. نصٌّ بقيدٍ لا `ENUM`: «بالساعة» يضيف قيمةً بتعديل القيد
    ride_type: Mapped[str] = mapped_column(
        String(16), nullable=False, default="standard", server_default=text("'standard'")
    )
    # **المستلم** — يُرى بعد القبول وحدَه، **ويمحوه الكنسُ نفسُه بعد ٣٠ يوماً** (و`passenger_erased_at` يقول متى، للطرفين الثالثين معاً)
    recipient_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    recipient_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    recipient_address: Mapped[str | None] = mapped_column(String(255), nullable=True)
    #: **«أحضر غرضي»** (§٧٢-ج/١) — الطردُ معكوساً: **الاستلامُ من مكانٍ يسمّيه الراكب والتسليمُ إليه**. وفيه حقولُ المستلم الثلاثة
    #: **لمن يسلّم الغرضَ للكبتن** (اسمُه ورقمُه وعنوانُ الاستلام)، **والدافعُ صاحبُ الطلب وحدَه** — هو من يستلم
    parcel_fetch: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    #: **وصفُ الغرض** بكلمات الراكب — للطرد وحدَه، **ويمحوه الكنسُ مع المستلم بعد ٣٠ يوماً**
    parcel_item: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # ---------------------------------------------- بالساعة (§٦٣-ج/٥) — **مجمَّدةٌ لحظةَ الطلب** كالعمولة
    hourly_hours: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    hourly_rate_at_ride: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    hourly_km_per_hour_at_ride: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    hourly_cancel_minutes_at_ride: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    #: **من أين يُدفع المحجوزُ عند البدء** — `wallet` أو `cash`، ويبدّله الراكبُ قبل البدء إن لم يكفِ رصيدُه
    hourly_prepay_method: Mapped[str | None] = mapped_column(String(8), nullable=True)
    #: **«انتظري، نوسّع البحث»** (§٦٤-ج/٤-٣) — بحثٌ أوسعُ وأطولُ **بين الكبتنات وحدهنّ**؛ لا يكون إلا على طلبٍ نسائيّ
    search_widened: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    #: **رحلةُ تجربة** (قرارُ المالك ٢٠٢٦-١١-٢٠ الخامس، SPEC §٦٥-ج/٧): تخرج من التقارير والإحصاءات كما تخرج رحلاتُ حسابات التجربة.
    #: **يُختم عند الإنشاء من وسم الراكب**، ويُكتب يدويّاً لرحلةٍ حقيقيّةِ الحسابين قرّر المالكُ أنها تجربة — بنسخةٍ وقيدِ تدقيق
    is_test: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    #: **«تفاوض»** (§٩٢، `design/NEGOTIATE.md`): ما يعرضه الراكبُ الآن — **ووجودُه يعني رحلةً متفاوَضاً عليها**، فتوزيعُها تسلسليٌّ قسراً
    negotiation_offer: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    #: **السعرُ المتّفق عليه** — فارغٌ حتى يقبل أحدُ الطرفين، **ويحلّ محلَّ أجرة الطريق** في `rides._final_fare`
    negotiated_fare: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    #: **رحلةٌ من اشتراك المشوار الثابت** (§٦٣-ج/٦) — سعرُها المجمَّد، وتُدفع من المحفوظ عند اكتمالها
    commute_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("rider_subscriptions.id"), nullable=True)
    #: **رحلةٌ تُدفع من باقة كيلومترات** (§١٦٧) — تُحسم كيلومتراتُها من المسافة الفعليّة عند الإنهاء، **والكابتنُ يرى «محفظة» وحدَها**
    rider_package_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("rider_packages.id", ondelete="RESTRICT"), nullable=True
    )
    payer: Mapped[str] = mapped_column(
        String(16), nullable=False, default="requester", server_default=text("'requester'")
    )
    #: **طريقةُ الدفع التي اختارها الراكبُ في ورقة الطلب** (`design/PAYMENTS-UNCONFIRMED.md` §٢-١، SPEC §٦٤-ج) — **تُرسل مع
    #: الطلب ويراها الكبتنُ على بطاقة العرض**، ومنها يولد صفُّ الدفع عند الإنهاء للكاش وكليك. **وفارغةٌ** حين لا يرسلها
    #: التطبيق أو حين المفتاحُ `unconfirmed_payments_enabled` مطفأ — فالرحلةُ حينها كما كانت حرفاً
    payment_method_hint: Mapped[PaymentMethod | None] = mapped_column(
        pg_enum(PaymentMethod, "payment_method"), nullable=True
    )
    # أربعةُ حقولِ انتظارٍ مجمَّدةٌ لحظة الإنشاء كالعمولة (SPEC القسم 5.10):
    # مشرفٌ يرفع سعر الدقيقة ورحلةٌ واقفةٌ عند محطةٍ الآن لا يجوز أن يتغيّر
    # عدّادُها تحت عين راكبها
    # ---------------------------------------------- كوبونُ الخصم (12-ز)
    #
    # **القاعدةُ مجمَّدةٌ والمبلغُ لا** (SPEC القسم 6.6): المبلغُ يعتمد على
    # `final_fare` الذي لا يُعرف قبل الإنهاء (يُعاد حسابه على المسافة الفعلية)،
    # فيُحسب مرةً عند الإنهاء ويسكن في **صفِّ دفعة `promo`** — بيتٌ واحدٌ لا
    # بيتان، وقيمةٌ لها بيتان تفترقان (درسُ `waited_minutes` في 12-ب).
    #
    # والتجميدُ كتجميد العمولة: تعديلُ الرمز في اللوحة يحكم ما يأتي بعده لا
    # رحلةً رأى صاحبُها خصمَها على الشاشة قبل أن يطلب.
    promo_code_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("promo_codes.id", ondelete="SET NULL"), nullable=True, index=True
    )
    promo_type_at_ride: Mapped[PromoDiscountType | None] = mapped_column(
        pg_enum(PromoDiscountType, "promo_discount_type"), nullable=True
    )
    promo_value_at_ride: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    promo_cap_at_ride: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    # **من يتحمّل خصمَ العرض** (الترحيلة `0190`، §١١٤-د) — يُجمَّد عند قبول الكبتن: `captain` في فترته المجّانيّة إلزاماً
    # أو بقرار العرض بعدها، و`company` كما كان كلُّ كوبون. فارغٌ = لا خصم
    discount_bearer: Mapped[str | None] = mapped_column(String(16), nullable=True)
    # **ما تتحمّله TAXO من أوّل رحلةٍ للراكب** (`services/first_ride.py`) — يُجمَّد عند الطلب ثمّ عند القبول؛ وفارغٌ لكلِّ رحلةٍ سواها
    first_ride_cover_at_ride: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)

    stop_fee_at_ride: Mapped[Decimal] = mapped_column(
        MONEY, nullable=False, default=Decimal("0.000"), server_default="0"
    )
    stop_free_minutes_at_ride: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0"
    )
    stop_price_per_min_at_ride: Mapped[Decimal] = mapped_column(
        MINUTE_RATE, nullable=False, default=Decimal("0.000"), server_default="0"
    )
    # صفرٌ يعني **لا سقف** لا «سقفٌ مقداره صفر» — كصفر حدِّ التحويل
    stop_max_wait_minutes_at_ride: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0"
    )

    # --- الوقفةُ غير المخطَّطة (SPEC §5.10-ب) ---
    # **تُجمَّد على الرحلة كما تُجمَّد نسبةُ العمولة**، ثم تُنسخ منها إلى صفِّ كل
    # وقفةٍ لحظةَ الضغط. **ونسختان لا واحدة، والسببُ في الفرق**: الرحلةُ تحفظ ما
    # عُرض على الطرفين حين قُبلت، وصفُّ الوقفة يحفظ ما حُوسب به **تلك الوقفة** —
    # فلو بقيت الرحلةُ وحدَها مصدراً لَكفى تعديلٌ واحدٌ على صفِّها ليعيد تسعير
    # وقفةٍ وقعت ومضت
    pause_price_per_min_at_ride: Mapped[Decimal] = mapped_column(
        MINUTE_RATE, nullable=False, default=Decimal("0.000"), server_default="0"
    )
    arrival_free_minutes_at_ride: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0"
    )
    pause_max_minutes_at_ride: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0"
    )

    cancelled_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # سببٌ مصنَّف بجانب النص الحر (`CancelReasonCode`). نصٌّ محروسٌ في طبقة
    # Pydantic لا `ENUM` في القاعدة، كـ`feature_flags.feature_key`
    cancel_reason_code: Mapped[str | None] = mapped_column(String(32), nullable=True)

    accepted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    arrived_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    #: **متى بلغ الكابتنُ نقطةَ الراكب فعلاً** (بالموقع لا بالضغطة) — ومنه يُعدّ انتظارُ «الراكب غير موجود»
    pickup_reached_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    #: كم كان بُعدُه بالطريق ومدّتُه لحظةَ القبول — دليلٌ يبقى حين تُلغى الرحلة
    captain_km_at_accept: Mapped[Decimal | None] = mapped_column(Numeric(6, 1), nullable=True)
    captain_minutes_at_accept: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    #: **وأين كان لحظتَها** — تُرسم في خريطة الرحلة عند المشرف وحدَه
    captain_lat_at_accept: Mapped[float | None] = mapped_column(Float, nullable=True)
    captain_lng_at_accept: Mapped[float | None] = mapped_column(Float, nullable=True)

    # قيم محسوبة لا أعمدة — تُقرأ مع الصف بلا استعلام إضافي
    pickup_lat: Mapped[float] = column_property(_latitude(pickup_point))
    pickup_lng: Mapped[float] = column_property(_longitude(pickup_point))
    dropoff_lat: Mapped[float] = column_property(_latitude(dropoff_point))
    dropoff_lng: Mapped[float] = column_property(_longitude(dropoff_point))

    # `foreign_keys` صريحة: بين rides وdrivers مساران (driver_id و
    # drivers.current_ride_id) فلا يستطيع SQLAlchemy الاختيار وحده
    rider: Mapped["User"] = relationship("User", foreign_keys=[rider_id])
    driver: Mapped["Driver | None"] = relationship("Driver", foreign_keys=[driver_id])
    # المحطاتُ **مرتَّبةً بالترتيب** لا بالإدراج: القراءةُ الوحيدة لها هي
    # «ما هي محطاتُ هذه الرحلة بالتتابع»، وترتيبٌ يُترك للقاعدة يتغيّر
    stops: Mapped[list["RideStop"]] = relationship(
        "RideStop",
        order_by="RideStop.sequence",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    # **الوقفاتُ تصل مع الرحلة** كالمحطات (§5.10-ب): `RideOut` يُبنى في بثِّ
    # المقبس أيضاً، حيث لا جلسةَ تُحمِّل كسولاً — ونداءٌ كسولٌ هناك يرفع
    # `MissingGreenlet`، وهو الفخُّ الذي كلّف هذا المشروع مرتين
    pauses: Mapped[list["RidePause"]] = relationship(
        "RidePause",
        order_by="RidePause.started_at",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    @property
    def is_active(self) -> bool:
        return self.status in ACTIVE_RIDER_STATUSES

    def __repr__(self) -> str:  # pragma: no cover - تشخيصي
        return f"<Ride {self.id} ({self.status})>"


class RideRoutePoint(UUIDMixin, TimestampMixin, Base):
    """نقطة واحدة من المسار الفعلي أثناء `in_progress` (SPEC القسم 5.7).

    هذه هي الاستثناء الوحيد لقاعدة «الموقع اللحظي في Redis وحده»
    (`services/geo.py`): بثّ الكبتن متطايرٌ بعمر ستين ثانية، وله هنا غرضان لا
    يؤديهما المتطاير — المسافة الفعلية التي يُعاد عليها حساب `final_fare`،
    ودليلُ «أين سار ومتى» عند الفصل في نزاع من اللوحة (القسم 13.4).

    لا عمود `recorded_at`: حمولة البث `{lat, lng, heading}` بلا زمن، فزمن
    التسجيل هو `created_at` نفسه — وعمودان لزمنٍ واحد عمودان يفترقان. الترتيب
    الزمني للمسار يمر على الفهرس المركّب أدناه.

    الصف يُكتب ولا يُعدَّل. لا مُشغّل يمنع ذلك كما في دفتر المحفظة: هذه أدلةٌ
    لا قيودٌ مالية، وكلفةُ مُشغّلٍ على جدولٍ يستقبل نقطةً كل عشرين ثانية لكل
    رحلة جارية أعلى من فائدته.
    """

    __tablename__ = "ride_route_points"
    __table_args__ = (
        # المسار يُقرأ دائماً «كل نقاط رحلةٍ مرتّبةً زمنياً» — هذا شكله
        Index("ix_ride_route_points_ride_created", "ride_id", "created_at"),
    )

    ride_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        # RESTRICT كبقية ما يتعلق بالرحلة: دليلُ النزاع لا يُمحى بمحو غيره
        ForeignKey("rides.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    point: Mapped[str] = mapped_column(_point_column(), nullable=False)
    heading: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    # أيُّ ساقٍ من الرحلة (المرحلة 12-ب): صفرٌ من الانطلاق إلى المحطة الأولى،
    # ثم واحدٌ منها إلى التالية. **تُنسخ من `rides.current_leg`** لحظة
    # الالتقاط فلا يعرفها الملتقِط من عنده ولا تُحسب من الصفوف
    leg: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0"
    )

    lat: Mapped[float] = column_property(_latitude(point))
    lng: Mapped[float] = column_property(_longitude(point))

    def __repr__(self) -> str:  # pragma: no cover - تشخيصي
        return f"<RideRoutePoint {self.ride_id}>"


# أقصى ما يضيفه الراكب من محطاتٍ **وسيطة**: وجهتان وسيطتان والأخيرة
# `rides.dropoff_point` — أي ثلاثُ وجهاتٍ في الرحلة (SPEC القسم 5.10).
# ثابتُ كودٍ لا إعداد: الرقمُ قاعدةٌ في المواصفة كعدد محاولات التوزيع
MAX_INTERMEDIATE_STOPS = 2


class RideStop(UUIDMixin, TimestampMixin, Base):
    """محطةٌ وسيطة في رحلةٍ متعددة الوجهات (SPEC القسم 5.10، المرحلة 12-ب).

    **الوسيطةُ وحدها هنا**، والوجهةُ الأخيرة تبقى `rides.dropoff_point`: نقلُها
    إلى الجدول يعني إمّا تعديلَ كلِّ ما يقرؤها اليوم (التسعير والتوزيع وبطاقة
    العرض وسجل اللوحة وإطارات المقبس)، وإمّا إبقاءَ العمود **مرآةً** لآخر صفٍّ
    — ومرآةٌ تُكتب في مكانين تفترق يوماً.

    **ونافذةُ الانتظار عمودان لا ثلاثة**: `arrived_at` و`resumed_at`، والمدةُ
    تُشتق منهما. عمودُ `waited_minutes` كان سيصير زمناً ثانياً يفترق عن
    الأول — نفس سبب غياب `recorded_at` عن `ride_route_points`.

    **والزمنُ يُختم هنا لا في الواجهة** (SPEC القسم 14): مؤقتٌ في التطبيق
    يقيس ما تراه شاشةٌ لا ما وقع، ويُحتسب عليه مال.
    """

    __tablename__ = "ride_stops"
    __table_args__ = (
        # ترتيبُ المحطة في الرحلة — والقيدُ يمنع محطتين بنفس الترتيب
        UniqueConstraint("ride_id", "sequence", name="uq_ride_stops_ride_sequence"),
        CheckConstraint(
            f"sequence >= 1 AND sequence <= {MAX_INTERMEDIATE_STOPS}",
            name="ride_stop_sequence_range",
        ),
        # لا استئنافَ قبل وصول: القيدُ يمنع صفّاً يقول «انصرف ولم يصل»
        CheckConstraint(
            "resumed_at IS NULL OR arrived_at IS NOT NULL",
            name="ride_stop_resume_needs_arrival",
        ),
    )

    ride_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        # RESTRICT كبقية ما يتعلق بالرحلة: المحطة جزءٌ من فاتورة
        ForeignKey("rides.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    sequence: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    point: Mapped[str] = mapped_column(_point_column(), nullable=False)
    address: Mapped[str | None] = mapped_column(String(255), nullable=True)

    arrived_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    resumed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # لحظةُ تنبيه الطرفين ببلوغ السقف — **أثرٌ يمنع تكرار التنبيه** في كل
    # دورة كنس (نفس دور مفتاح Redis في تنبيه الاشتراك، وعمودٌ هنا لأن الصفَّ
    # قائمٌ أصلاً فلا يحتاج مفتاحاً ثانياً يعيش خارجه)
    notified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    lat: Mapped[float] = column_property(_latitude(point))
    lng: Mapped[float] = column_property(_longitude(point))

    def __repr__(self) -> str:  # pragma: no cover - تشخيصي
        return f"<RideStop {self.ride_id}#{self.sequence}>"
