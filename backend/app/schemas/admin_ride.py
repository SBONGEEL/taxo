"""سجل الرحلات في اللوحة (SPEC القسم 13/4).

مخططان لا واحد، والفرق بينهما مقصود:

- **`AdminRideRow`** صفٌّ في قائمةٍ يُقرأ ليُقرَّر «أيَّها أفتح». فيه اسمُ
  الطرفين وحالُ الدفع **مجموعاً في الاستعلام** — لا نداءَ لكل صف، كما في
  `AdminDriverRow`.
- **`AdminRideDetail`** ما يُفتح لرحلةٍ بعينها، ومعه **نقاط المسار**: هي دليلُ
  النزاع الذي وُجد `ride_route_points` لأجله (القسم 5.7)، ولا معنى لحملها في
  قائمةٍ من خمسين رحلة.

**ولا يُعاد استعمال `RideOut`** الذي يقرؤه الراكب والكبتن: ذاك يحمل بطاقةَ
الكبتن كما يراها راكبُه، وهذا يحمل الطرفين بهويتهما وأرقامهما — قرارُ من يرى
ماذا يُتخذ في المخطط لا بشرطٍ داخل دالةٍ واحدة (نفس سبب انفصال
`live_map.drivers_now` عن `drivers.nearby_available`).
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel

from app.schemas.party import DriverPartyOut, PartyOut
from app.schemas.ride import RideStopOut
from app.services.settlement import SettlementState
from app.models.enums import (
    CountryCode,
    Currency,
    GenderPreference,
    PaymentMethod,
    PaymentStatus,
    RatingRaterType,
    RideStatus,
)
from app.schemas.category import CategoryKey


# **الطرفانِ نُقلا إلى `schemas/party.py`** (٢٠٢٦-٠٩-٠٤، §٤٧٫١٩) باسمَي
# `PartyOut` و`DriverPartyOut`: صار يستعملهما صفُّ الدفعة وصفُّ طلب الصرف
# معاً، **واسمٌ يبدأ بـ`Ride` على صفِّ طلبِ صرفٍ يُقرأ خطأً**.
#
# **ونُقلا ولم يُترك لهما اسمٌ مستعارٌ هنا**: `RidePartyOut = PartyOut` كانت
# ستُبقي اسمين لشيءٍ واحد — **وهو بعينه ما يمنعه درسُ «ثلاثُ تسمياتٍ لشيءٍ
# واحد»**، فيُكتب الجديدُ بأحدهما والقديمُ بالآخر ويفترقان في القراءة لا في
# السلوك. **فالمستدعيان عُدّلا، وصفرُ اسمٍ ثانٍ بقي.**


class AdminRideRow(BaseModel):
    id: uuid.UUID
    status: RideStatus
    country_code: CountryCode
    vehicle_category: CategoryKey
    currency: Currency

    rider: PartyOut
    driver: DriverPartyOut | None

    pickup_address: str | None
    dropoff_address: str | None

    distance_km: Decimal
    actual_distance_km: Decimal | None
    estimated_fare: Decimal
    #: **«تفاوض»** (SPEC §٩٢-ج) — ما اتّفق عليه الطرفان، **وهو `estimated_fare` نفسُها بعد القبول**؛ يُنشر ليُقال «سعر متفاوض عليه»
    negotiated_fare: Decimal | None = None
    final_fare: Decimal | None
    cancellation_fee: Decimal | None

    # قنواتُ الدفع على هذه الرحلة — **جمعٌ لا قناة**: الدفعُ المختلط صفّان
    # (محفظة + كاش)، فعمودٌ واحد يخفي نصفَ الواقعة
    payment_methods: list[PaymentMethod]
    # مجموعُ ما تأكّد فعلاً — يُقارَن بالأجرة لتُقرأ الرحلةُ غيرَ مسدَّدة
    paid_amount: Decimal
    has_open_dispute: bool
    # حالُ السداد من المصدر الواحد (`services/settlement.py`) — لا مقارنةٌ في
    # الجدول: كان `Number(fare) > Number(paid_amount)` يقرأ دفعةً منتظِرةً
    # «غيرَ مسدَّدة» ورحلةً ملغاةً «مسدَّدة»
    settlement: SettlementState

    created_at: datetime
    completed_at: datetime | None
    cancelled_at: datetime | None
    #: **لماذا لم يجد كابتناً** (أمرُ المالك ١/١/٢٠٢٧): `far` لا كابتن قريب · `declined` رفض · `no_answer` لم يرد · `old_app` لم يحدّث تطبيقه
    search_reason: Literal["far", "declined", "no_answer", "old_app"] | None = None
    search_offered: int | None = None
    search_nearest_km: float | None = None
    #: **رحلةُ تجربة** (أمرُ المالك ٢٠٢٧-٠١-٠٢) — لا تصل إلا بمفتاح المالك «إظهار الرحلات التجريبية»، فتُرسم بعلامة «تجربة»
    is_test: bool = False


class RidePaymentOut(BaseModel):
    id: uuid.UUID
    method: PaymentMethod
    status: PaymentStatus
    amount: Decimal
    dispute_reason: str | None
    resolution: str | None
    created_at: datetime


class RideRatingOut(BaseModel):
    rater_type: RatingRaterType
    stars: int
    comment: str | None
    created_at: datetime


class RidePointOut(BaseModel):
    """نقطةٌ من المسار الفعلي — `created_at` هو زمنُها (لا عمود `recorded_at`)."""

    lat: float
    lng: float
    created_at: datetime


class CaptainAtAcceptOut(BaseModel):
    lat: float
    lng: float
    km: Decimal | None
    minutes: int | None


class PlannedLineOut(BaseModel):
    """الطريقُ المقدَّر `[[lng, lat]…]` — وفارغٌ إن تعذّر، فتبقى النقطتان."""

    points: list[list[float]]


class AdminRideDetail(AdminRideRow):
    pickup_lat: float
    pickup_lng: float
    dropoff_lat: float
    dropoff_lng: float

    duration_min: Decimal
    commission_percent_at_ride: Decimal
    gender_preference: GenderPreference
    cancelled_reason: str | None
    cancel_reason_code: str | None

    accepted_at: datetime | None
    arrived_at: datetime | None
    started_at: datetime | None

    # **ما يفسّر الفرقَ بين المقدَّر والنهائيّ ولا تراه المسافة** (§5.10 و
    # §5.10-ب): عددُ المحطات ورسمُها ورسمُ الانتظار والوقفات. **وبغيرها كان
    # المشرفُ يعيد الحسبةَ بيده** — وهو ما نفاه توثيقُ الشاشة نفسُه، فكان
    # وعداً لا يقع كلما وقف كبتنٌ عند محطة
    stops_count: int
    stop_fee: Decimal
    stops_charge: Decimal
    waiting_charge: Decimal
    pause_charge: Decimal
    # **وفرقُ التقريب من سجلّه** (SPEC §٧٠-ج/٣ و٤): `money_roundings.difference` لهذه الرحلة — **القيدُ الصريحُ لكلِّ فلس**،
    # وهو مبلغُ سطر «تقريب» في تفصيلها بعينه. موجبٌ زاد ما دفعه الراكبُ وقبضه الكبتن، وسالبٌ نقصه. **و`null` بلا صفّ** (سوقٌ
    # مطفأ، أو فرقٌ صفريّ، أو رحلةٌ لم تنتهِ) — والسجلُّ لا يحمل صفراً. **يُقرأ من السجلّ لا يُحسب**: فرقُ «النهائيّة − المقدَّرة −
    # الرسوم» في الشاشة حسابُ مالٍ يمنعه §١٤، ويخلط التقريبَ بانحراف الطريق
    rounding_amount: Decimal | None = None
    # **والمحطاتُ بصفوفها لا بعددها** (عطبٌ مقيسٌ 2026-08-23): كانت اللوحةُ
    # تنشر `stops_count` والمالَ وحدَه، **فيفصل المشرفُ في نزاع انتظارٍ وهو
    # لا يرى عند أيِّ محطةٍ وقف ولا كم** — يرى المجموع. وهي `RideStopOut`
    # نفسُها التي يقرؤها التطبيقان، **بانٍ واحدٌ لا شكلٌ ثانٍ يشبهه**.
    stops: list[RideStopOut]

    payments: list[RidePaymentOut]
    ratings: list[RideRatingOut]
    # دليلُ «أين سار ومتى» (القسم 5.7/13.4) — مسقوفٌ كي لا تصير رحلةٌ طويلة
    # جواباً بآلاف الصفوف، و`route_truncated` يقول إن القصَّ وقع بدل أن يُقرأ
    # مسارٌ ناقصٌ مساراً كاملاً
    route: list[RidePointOut]
    route_truncated: bool
    #: **أين كان الكابتنُ لحظةَ قبل** (أمرُ المالك ٣١/١٢، خرائطُ اللوحة) — `None` لرحلةٍ قُبلت قبل أن يُسجَّل
    captain_at_accept: CaptainAtAcceptOut | None = None
