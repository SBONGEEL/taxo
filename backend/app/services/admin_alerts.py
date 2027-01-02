"""**إشعاراتُ المالك بنشاط المستخدمين** (SPEC §٨١، أمرُ المالك ٢٠٢٦-١٠-٢٠) — الفهرسُ والكتابةُ والجمعُ والإرسالُ والقراءة.

## الطريقُ كلُّه

١. **الالتقاط** في `services/alert_capture.py`: بعد الالتزام يُدفع ما وقع إلى قائمةٍ في Redis — **ولا ينتظره أحد**.
٢. **العاملُ كلَّ خمس ثوانٍ** (`drain`): يقرأ القائمةَ ويحلّ كلَّ حدثٍ من صفِّه **بعد الالتزام** (سوقُه ومبلغُه وسجلُّه)، **فما رُجع
   عنه أو حُذف لا يُكتب** — ثمّ يكتب `admin_alerts` **ويجمع** ثمّ يرسل.
٣. **الجمع**: حدثٌ يصل ونظيرُه (النوعُ والسوق) كُتب قبل أقلَّ من نافذته **يُضمّ إليه** — يكبر عددُه ومجموعُه، ويُستبدل إشعارُه على
   الجهاز بالمفتاح نفسِه (`tag`) **بلا صوتٍ ثانٍ**. فطلباتُ الذروة إشعارٌ واحدٌ يقول «١٢ طلبَ رحلة · الأردن».
٤. **الإرسال** لمن يملك `activity_alerts.receive` (المالكُ افتراضاً، وغيرُه بمنحٍ من المصفوفة) **بإعداد كلِّ واحد**: النوعُ لكلِّ قناة.

## ونصُّ القفل لا يحمل إنساناً

**العنوانُ نوعُ الحدث وسوقُه، والنصُّ المبلغُ وما يشبهه** (الطريقة · من ألغى · عددُ النجوم · «ضيف») — **لا اسمَ ولا رقمَ هاتف**؛
التفاصيلُ في سجلّها باللوحة بعد الدخول. **و`data` خامٌ** إلا `title`/`body` لما يرسمه الجهازُ بنفسه (بياناتٌ وحدَها) — كـ`channels.for_level`.
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import re
import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from redis.asyncio import Redis
from sqlalchemy import and_, delete, event, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session as _SyncSession

from app.core.config import settings
from app.core.i18n import current_language
from app.core.redis_client import get_redis_client
from app.core.currency import COUNTRY_NAME, CURRENCY_LABEL, amount_text, currency_for_country
from app.core.exceptions import InvalidInput, NotFound
from app.models.admin_alert import AdminAlert, AdminAlertRead, AdminAlertSettings
from app.models.device import DeviceToken
from app.models.enums import (
    AdminPermission,
    CountryCode,
    Currency,
    DevicePlatform,
    DocumentType,
    PaymentMethod,
    PaymentRequestPurpose,
    UserRole,
    WalletOwnerType,
)
from app.models.user import User
from app.models.user_role_grant import has_role_clause
from app.services import alert_capture, cliq_pay, devices, permissions
from app.services.documents import DOCUMENT_TYPE_LABEL
from app.services.push import PushMessage, get_push_provider_or_none

logger = logging.getLogger(__name__)

PERMISSION = AdminPermission.ACTIVITY_ALERTS_RECEIVE
#: **قيمٌ عامّةٌ لا تعداد** («phone» · «web») — تعدادٌ بها في الخلفية يدخل مجموعةَ `check:enums` الشاملةَ فيُسقط اتحاداتٍ لا شأنَ لها
#: في التطبيقين (`Field` و`Step`). **ومرآتُها في اللوحة يقابلها `admin-panel/scripts/check-enums.mjs → ALERT_MIRRORS`** قيمةً قيمة
CHANNELS = ("panel", "web", "phone")

# ═════════════════════════ الفهرس — بيتُ الأنواع الواحد


@dataclass(frozen=True, slots=True)
class AlertKind:
    kind: str
    #: **مجموعةُ العرض** — حساباتٌ · مالٌ · رحلاتٌ · دعم (مرشِّحُ «النوع» في القائمة، كما سمّاها المالك)
    category: str
    #: **فئةُ الصوت والقناة** — منها صوتُه ولونُه وأيقونتُه وقناةُ أندرويد
    tone: str
    label: str
    #: **صيغةُ الجمع بعدد** — «٣ طلبات رحلة»
    plural: str
    #: **نافذةُ الجمع بالثواني** — ما يصل في نافذة نظيره يُضمّ إليه
    window: int = 30


TONES: dict[str, str] = {
    # بنصِّ المالك: «رنّةُ نقودٍ لطيفة»
    "money_in": "مالٌ داخل",
    # **فئتان لم يسمّهما الأمرُ بصوت**: المالُ الخارجُ والمعلَّقُ (سحبٌ · استرداد · تسوية · إلغاء) — **ليس داخلاً ولا مشكلة**
    "money_out": "مالٌ خارج أو معلَّق",
    # بنصِّه: «نغمةٌ خفيفةٌ ناعمة»
    "account": "حسابٌ جديد",
    # بنصِّه: «تنبيهٌ مميّزٌ غيرُ حادّ» — دفعةٌ فشلت · شكوى · تقييمُ ١–٢ · سقفُ الدَّين
    "problem": "مشكلة",
    # بنصِّه: «نقرةٌ هادئة، فلا تصخب الذروة»
    "ride": "رحلات",
    # **والثانية**: رسائلُ «أرسل ملاحظة» — كلامُ إنسانٍ لا مالٌ ولا مشكلةٌ بالضرورة
    "feedback": "ملاحظات",
}

CATEGORIES: dict[str, str] = {
    "accounts": "الحسابات",
    "money": "المال",
    "rides": "الرحلات",
    "support": "الدعم",
}

_KINDS: tuple[AlertKind, ...] = (
    AlertKind("rider_signup", "accounts", "account", "راكبٌ جديد", "ركّاب جدد"),
    AlertKind("captain_signup", "accounts", "account", "كابتنٌ جديد", "كباتن جدد"),
    AlertKind("documents_submitted", "accounts", "account", "وثائقُ كابتنٍ أُرسلت", "وثائقُ كباتن أُرسلت"),
    # **كبتنٌ رفع كلَّ المطلوب** (أمرُ المالك الحادي عشر ٢٠٢٦-١١-٢٥) — «أكمل وثائقه ويحتاج مراجعة»، ولا سيّما «المعتمدُ دون وثائق»
    AlertKind("documents_completed", "accounts", "account", "كابتنٌ أكمل وثائقه — يحتاج مراجعة", "كباتن أكملوا وثائقهم — يحتاجون مراجعة"),
    AlertKind("documents_approved", "accounts", "account", "وثائقُ كابتنٍ قُبلت", "وثائقُ كباتن قُبلت"),
    AlertKind("documents_rejected", "accounts", "account", "وثائقُ كابتنٍ رُفضت", "وثائقُ كباتن رُفضت"),
    AlertKind("payment_succeeded", "money", "money_in", "دفعةٌ ناجحة", "دفعات ناجحة"),
    AlertKind("wallet_topup", "money", "money_in", "شحنُ محفظة", "عمليات شحن"),
    AlertKind("subscription_purchased", "money", "money_in", "اشتراكٌ جديد", "اشتراكات جديدة"),
    AlertKind("topup_requested", "money", "money_out", "طلبُ شحنٍ ينتظر", "طلبات شحن تنتظر"),
    # **إشعاراتٌ ماليّةٌ كاملة** (إضافةُ المالك ١٨/١٢ إلى أمر كليك): دفعةٌ يدويّةٌ تنتظر الاعتمادَ بغرضها — اشتراكُ كابتنٍ أو باقةُ راكب —
    # وطلبٌ ماليٌّ متروكٌ فوق مدّته (`payment_settings.finance_stale_hours`)، ودفعةُ بطاقةٍ نجحت من وسيطٍ مفعّل
    AlertKind("subscription_payment_pending", "money", "money_out", "دفعةُ اشتراكٍ تنتظر الاعتماد", "دفعات اشتراك تنتظر الاعتماد"),
    AlertKind("package_payment_pending", "money", "money_out", "دفعةُ باقةٍ تنتظر الاعتماد", "دفعات باقات تنتظر الاعتماد"),
    AlertKind("finance_request_stale", "money", "problem", "طلبٌ ماليٌّ بلا معالجةٍ منذ مدّة", "طلبات ماليّة بلا معالجة", window=600),
    AlertKind("card_payment_succeeded", "money", "money_in", "دفعةُ بطاقةٍ نجحت", "دفعات بطاقة نجحت"),
    AlertKind("withdrawal_requested", "money", "money_out", "طلبُ سحب", "طلبات سحب"),
    AlertKind("withdrawal_paid", "money", "money_out", "سحبٌ صُرف", "عمليات سحب صُرفت"),
    AlertKind("withdrawal_rejected", "money", "money_out", "سحبٌ رُفض", "عمليات سحب رُفضت"),
    AlertKind("payment_cancelled", "money", "money_out", "دفعةٌ أُلغيت", "دفعات أُلغيت"),
    AlertKind("payment_expired", "money", "money_out", "دفعةٌ انتهت مهلتُها", "دفعات انتهت مهلتُها"),
    AlertKind("refund", "money", "money_out", "استرداد", "عمليات استرداد"),
    AlertKind("manual_adjustment", "money", "money_out", "تسويةٌ يدويّة", "تسويات يدويّة"),
    AlertKind("payment_failed", "money", "problem", "دفعةٌ فشلت", "دفعات فشلت"),
    # **دفعُ الجزائر بأمان** (SPEC §٨٢) — وسيطٌ توقّف وعاد، ودفعةٌ وصلت ولم تُفعَّل، ودفعٌ مكرَّر، وقراراتُ مراجعة التحويل
    AlertKind("gateway_down", "money", "problem", "وسيطُ الدفع متوقّف", "انقطاعاتُ وسيط الدفع", window=0),
    AlertKind("gateway_up", "money", "money_in", "وسيطُ الدفع عاد", "عوداتُ وسيط الدفع", window=0),
    AlertKind("payment_stuck", "money", "problem", "دفعةٌ وصلت ولم تُفعَّل", "دفعات وصلت ولم تُفعَّل"),
    # **حمايةُ الدفع** (SPEC §٨٧) — طريقةٌ أُخفيت آليّاً بعد إخفاقاتٍ متتالية، وافتراقٌ في المطابقة اليوميّة
    AlertKind("payment_method_hidden", "money", "problem", "طريقةُ دفعٍ أُخفيت آليّاً", "طرقُ دفعٍ أُخفيت آليّاً", window=0),
    AlertKind("reconciliation_mismatch", "money", "problem", "افتراقٌ في المطابقة اليوميّة", "افتراقاتٌ في المطابقة", window=0),
    AlertKind("payment_extra", "money", "money_out", "دفعٌ مكرَّر — الزائدُ في المحفظة", "دفعات مكرَّرة"),
    # **دفعةٌ وصلت الوسيطَ ولا طلبَ عندنا يطابقها** (Freemius: بريدٌ بُدّل في صفحته، أو خطّةٌ لا تطابق مبلغاً) — خطأٌ تقنيٌّ لا استرداد:
    # **يُعالجه المالكُ يدويّاً**، ولا يُردّ مالٌ ولا يُنقل آليّاً (قرارُ المالك ٢٠٢٦-١١-٢٧)
    AlertKind("payment_unmatched", "money", "problem", "دفعةٌ وصلت ولا طلبَ يطابقها — تُعالَج يدويّاً", "دفعات بلا طلب"),
    AlertKind("transfer_duplicate", "money", "problem", "رقمُ تحويلٍ مكرَّر", "أرقامُ تحويلٍ مكرَّرة"),
    AlertKind("transfer_approved", "money", "money_in", "تحويلٌ اعتُمد", "تحويلات اعتُمدت"),
    AlertKind("transfer_rejected", "money", "money_out", "تحويلٌ رُفض", "تحويلات رُفضت"),
    AlertKind("debt_cap_reached", "money", "problem", "كابتنٌ بلغ سقفَ الدَّين", "كباتن بلغوا سقفَ الدَّين"),
    # **باقةُ كيلومتراتٍ خسرت فعلاً في أسبوع** (أمرُ المالك ١٤/١٢ مساءً، البند ٢) — ما قبضه الكباتنُ عن رحلاتها فوق قيمة ما حُسم منها
    AlertKind("package_loss", "money", "problem", "باقةٌ خسرت هذا الأسبوع", "باقاتٌ خسرت هذا الأسبوع", window=0),
    # **موعدُ دفع الخادم** (أمرُ المالك ١٥/١٢ الثاني، ٦، `services/server_billing.py`) — قبل ٧ و٣ ثمّ كلَّ يومٍ من يومٍ قبله حتى «دفعتُ»؛
    # **للمالك وحدَه** (لا في `WORK`)، بلا نافذة جمع
    AlertKind("server_payment_due", "money", "problem", "موعدُ دفع الخادم قريب", "تذكيراتُ دفع الخادم", window=0),
    AlertKind("ride_requested", "rides", "ride", "طلبُ رحلة", "طلبات رحلة", window=120),
    AlertKind("ride_accepted", "rides", "ride", "رحلةٌ قُبلت", "رحلات قُبلت", window=120),
    AlertKind("ride_completed", "rides", "ride", "رحلةٌ اكتملت", "رحلات اكتملت", window=120),
    AlertKind("ride_cancelled", "rides", "ride", "رحلةٌ أُلغيت", "رحلات أُلغيت", window=120),
    AlertKind("complaint", "support", "problem", "شكوى", "شكاوى"),
    AlertKind("low_rating", "support", "problem", "تقييمٌ منخفض", "تقييمات منخفضة"),
    AlertKind("feedback", "support", "feedback", "ملاحظةٌ جديدة", "ملاحظات جديدة"),
    # **زرُّ الطوارئ** (البند ٧، ٢٠٢٦-١١-١٠) — **بلا نافذة جمع**: كلُّ ضغطةٍ إشعارٌ وحدَها، فلا تُبتلع حالةٌ في عدّاد
    AlertKind("emergency", "support", "problem", "طوارئ — افتح اللوحة الآن", "حالات طوارئ", window=0),
    # **مراقبةُ الوصول من الخارج** (`services/uptime.py`، أمرُ المالك ٢٠٢٦-١١-٠٥) — رابطٌ عامٌّ ساقطٌ دقيقتين، ثمّ عودتُه
    AlertKind("service_down", "support", "problem", "التطبيقُ لا يُبلَغ من الإنترنت", "انقطاعاتُ الوصول", window=0),
    AlertKind("service_up", "support", "account", "التطبيقُ عاد يُبلَغ", "عوداتُ الوصول", window=0),
    # **خرائطُ Google** (٢٠٢٦-١١-١٥) — فشل فعمل Mapbox مكانَه آليّاً، ثمّ عاد
    AlertKind("maps_fallback", "support", "problem", "خرائطُ Google متوقّفة — يعمل Mapbox", "رجوعاتٌ إلى Mapbox", window=0),
    AlertKind("maps_restored", "support", "account", "خرائطُ Google عادت", "عوداتُ Google", window=0),
    # **قنواتُ رمز التحقّق** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٦، `services/otp_channels.py`) — مكتبةُ واتساب أو قناةٌ سقطت فتحوّل الرمزُ
    # إلى ما بعدها، ثمّ عادت. **مرّةً لكلِّ سقوط**، ومعه بريدٌ إلى المالك
    AlertKind("otp_channel_switch", "support", "problem", "قناةُ رمز التحقّق تعذّرت — تحوّل الرمز", "تحوّلاتُ قنوات الرمز", window=0),
    AlertKind("otp_channel_restored", "support", "account", "قناةُ رمز التحقّق عادت", "عوداتُ قنوات الرمز", window=0),
    AlertKind("whatsapp_engine_down", "support", "problem", "مكتبةُ واتساب انفصلت", "انفصالاتُ واتساب", window=0),
    # **المراقب** (أمرُ المالك ٢٠٢٦-١٢-١٣): أرقامٌ كثيرةٌ قُفلت عن الرمز في دولةٍ في دقائق — انقطاعٌ عندنا أو هجمة (`otp_limits._watch_burst`)
    AlertKind("otp_locks_burst", "support", "problem", "أرقامٌ كثيرةٌ قُفلت عن رمز التحقّق", "موجاتُ أقفال الرمز", window=0),
    # **إشعاراتُ الطاقم** (أمرُ المالك ٢٠٢٦-١٢-١٣، المهمّة ٣/ج): صندوقُ الدعم — طلبٌ أو ردٌّ من صاحبه ينتظرنا، وبلاغُ مفقودات، وشكوى
    # من «تواصل معنا»؛ وخطأُ تطبيقٍ جديدٌ من المراقب؛ ورحلةٌ عالقة (`stuck_rides`). **ونافذةُ الجمع تجعل موجةً سطراً واحداً**
    AlertKind("support_message", "support", "feedback", "رسالةُ دعمٍ تنتظر ردّاً", "رسائلُ دعمٍ تنتظر ردّاً", window=120),
    AlertKind("lost_item", "support", "problem", "بلاغُ مفقودات", "بلاغاتُ مفقودات", window=60),
    AlertKind("app_error", "support", "problem", "خطأُ تطبيقٍ جديد", "أخطاءُ تطبيقٍ جديدة", window=300),
    # **تطبيقٌ يُغلق فجأةً عند أكثر من مستخدمٍ خلال ساعة** (أمرُ المالك ١/١/٢٠٢٧، `error_reports._watch_closings`)
    AlertKind("app_closing", "support", "problem", "تطبيقٌ يُغلق فجأةً عند أكثر من مستخدم", "إغلاقاتٌ مفاجئة", window=0),
    AlertKind("ride_stuck", "rides", "problem", "رحلةٌ عالقة", "رحلاتٌ عالقة", window=600),
    # **راكبٌ ينتظر ولا كابتنَ يُرسل إليه** (أمرُ المالك ٢/١/٢٠٢٧، `captain_sends.watch_unserved`) — فورَه وبسببه، بلا نافذة جمع
    AlertKind("ride_unserved", "rides", "problem", "راكبٌ ينتظر ولا كابتنَ يُرسل إليه", "ركّابٌ ينتظرون ولا كابتنَ لهم", window=0),
)
CATALOG: dict[str, AlertKind] = {item.kind: item for item in _KINDS}

# ═════════════════════════ أعمالُ الطاقم — من يستلم ماذا (أمرُ المالك ٢٠٢٦-١٢-١٣، المهمّة ٣/ج)
#
# «لا يصل فئةً إلا من تغطّيها صلاحيّاتُه؛ المالكُ والكاملُ يتلقّون الكلَّ افتراضاً». **فالاستلامُ صار طبقتين**:
# * **`activity_alerts.receive`** (المالكُ، ومن مُنحها بالاسم) — كلُّ الفهرس كما كان، رحلاتٍ ومالاً وحسابات.
# * **أعمالُ الطاقم** (`WORK`) — ما ينتظر يداً: نوعٌ ⇐ الصلاحيّاتُ التي تفتح بابَه (تكفي واحدة). **والمشرفُ الكاملُ يستلمها كلَّها**،
#   والدعمُ ما تغطّيه صلاحيّاتُه، و`None` لما بابُه لكلِّ موظّف (صندوقُ الدعم: `StaffUser` في `admin_support_tickets`).
# ثمّ **إعدادُ كلِّ واحد** (تشغيل/إطفاء لكلِّ نوعٍ وقناة) فوق ذلك، و**نطاقُ دولته** (`permissions.allowed_countries`) — فمن حُصر في
# الأردن لا يصله إشعارُ ليبيا. **ولا يُوسَّع بهذا بابٌ**: من يستلم إشعاراً يفتح صفحةً تحرسها صلاحيّتُها كما كانت.
_P = AdminPermission
WORK: dict[str, frozenset[AdminPermission] | None] = {
    "support_message": None,
    "lost_item": None,
    "emergency": None,
    "complaint": frozenset({_P.PAYMENTS_RESOLVE}),
    "low_rating": frozenset({_P.PAYMENTS_RESOLVE, _P.USERS_MANAGE}),
    "captain_signup": frozenset({_P.USERS_MANAGE}),
    "documents_submitted": frozenset({_P.USERS_MANAGE}),
    "documents_completed": frozenset({_P.USERS_MANAGE}),
    "withdrawal_requested": frozenset({_P.FINANCE_MANAGE}),
    "topup_requested": frozenset({_P.FINANCE_MANAGE}),
    # **الإشعاراتُ الماليّة** (إضافةُ المالك ١٨/١٢): «لكلِّ الحسابات المتّصلة التي لها صلاحيّةٌ ماليّةٌ فقط»
    "subscription_payment_pending": frozenset({_P.FINANCE_MANAGE}),
    "package_payment_pending": frozenset({_P.FINANCE_MANAGE}),
    "finance_request_stale": frozenset({_P.FINANCE_MANAGE}),
    "card_payment_succeeded": frozenset({_P.FINANCE_MANAGE}),
    "payment_failed": frozenset({_P.FINANCE_MANAGE, _P.PAYMENTS_RESOLVE}),
    "payment_stuck": frozenset({_P.FINANCE_MANAGE, _P.PAYMENTS_RESOLVE}),
    "payment_unmatched": frozenset({_P.FINANCE_MANAGE}),
    "package_loss": frozenset({_P.FINANCE_MANAGE}),
    "transfer_duplicate": frozenset({_P.FINANCE_MANAGE}),
    "app_error": frozenset({_P.ERRORS_READ}),
    "app_closing": frozenset({_P.ERRORS_READ}),
    "ride_stuck": frozenset({_P.USERS_MANAGE, _P.PAYMENTS_RESOLVE}),
    "ride_unserved": frozenset({_P.CAPTAIN_SEND}),
    "otp_channel_switch": frozenset({_P.PROVIDERS_MANAGE, _P.SECURITY_MANAGE}),
    "whatsapp_engine_down": frozenset({_P.PROVIDERS_MANAGE, _P.SECURITY_MANAGE}),
    "otp_locks_burst": frozenset({_P.SECURITY_MANAGE, _P.USERS_MANAGE}),
}


#: **ما يصل المالكَ بدوره وحدَه** — «دفعُ الخادم… للمالك وحده، ولا يراه أي مشرف آخر حتى لو كانت صلاحياته كاملة» (أمرُ المالك ٢٠٢٦-١٢-١٦)
OWNER_ONLY_KINDS = frozenset({"server_payment_due"})


#: **صلاحيّاتُ المال** — «من لا يملك صلاحيّةً ماليّةً لا يرى المبالغَ ولا الإشعارات» (إضافةُ المالك ١٨/١٢). **وحسمُ نزاعات الدفع
#: منها** (`payments.resolve`): الدعمُ يملكه افتراضاً ويستلم «دفعةٌ فشلت» و«وصلت ولم تُفعَّل» كما كان — وما يستلمه يحدّده `WORK` لا هذا
FINANCE_PERMISSIONS = frozenset({_P.FINANCE_MANAGE, _P.FINANCE_SUMMARY_READ, _P.PAYMENTS_RESOLVE})


def has_finance(held: frozenset[AdminPermission]) -> bool:
    return permissions.is_full(held) or bool(FINANCE_PERMISSIONS & held)


def entitled(held: frozenset[AdminPermission]) -> frozenset[str]:
    """**الأنواعُ التي يحقّ لصاحب هذه الصلاحيّات استلامُها** — قبل إعداده هو. **وفئةُ المال لمن له صلاحيّةٌ ماليّة وحدَه**،
    ولو مُنح استلامَ كلِّ النشاط (`activity_alerts.receive`)."""
    full = permissions.is_full(held)
    if PERMISSION in held:
        kinds = frozenset(CATALOG)
    else:
        kinds = frozenset(kind for kind, need in WORK.items() if full or need is None or bool(need & held))
    if has_finance(held):
        return kinds
    return frozenset(kind for kind in kinds if CATALOG[kind].category != "money")

METHOD_LABEL = {"cash": "نقداً", "cliq": "كليك", "card": "بطاقة", "wallet": "المحفظة"}
CANCELLED_BY_LABEL = {"rider": "ألغاها الراكب", "driver": "ألغاها الكابتن", "no_driver": "لم يُعثر على كابتن"}
COMPLAINT_SOURCE_LABEL = {
    "dispute": "نزاعٌ على دفعة", "chat": "بلاغٌ على رسالة", "photo": "بلاغٌ على صورة", "ticket": "من «تواصل معنا»",
}
#: **أيُّ تطبيقٍ وقع فيه الخطأ** (`ClientApp`) — لإشعار «خطأُ تطبيقٍ جديد»
ERROR_APP_LABEL = {"rider": "تطبيقُ الراكب", "driver": "تطبيقُ الكابتن", "panel": "اللوحة وتطبيقُ المشرف"}
_SUPPORT_KINDS = {"support_message", "lost_item", "complaint"}
#: الرابطان اللذان يراقبهما `services/uptime.py` — **بما يقرؤه المالك** لا باسم المفتاح
UPTIME_TARGET_LABEL = {"api": "الخادم (api.tajora.ly)", "app": "تطبيقُ الراكب (app.tajora.ly)"}
REVIEWED_BY_LABEL = {"reviewer": "بيد المراجع", "owner": "بيد المالك", "staff": "بيد الماليّة"}
#: **ما الطلبُ المتروك** (`finance_request_stale`)
STALE_LABEL = {"payment": "دفعةٌ تنتظر الاعتماد", "withdrawal": "طلبُ سحب", "topup": "طلبُ شحن", "claim": "دفعةُ كليك قديمة"}
_EXPIRED = re.compile(r"expire|انته|مهلة|timeout", re.IGNORECASE)

# ═════════════════════════ الحلّ — من حدثٍ ملتقطٍ إلى مسوّدة


@dataclass(slots=True)
class Draft:
    kind: str
    country: CountryCode | None
    amount: Decimal | None = None
    currency: Currency | None = None
    record_type: str | None = None
    record_id: str | None = None
    data: dict[str, Any] = field(default_factory=dict)
    #: **مفتاحُ التفرّد داخل الدفعة** — وثائقُ كبتنٍ واحدٍ في معاملةٍ واحدةٍ حدثٌ واحد
    dedupe: str | None = None


async def _person(session: AsyncSession, user_id: uuid.UUID, owner_type: str | None = None) -> tuple[str, str]:
    """**السجلُّ الذي يُفتح لصاحب حساب** — ملفُّ الكبتن إن كان المالُ مالَ كبتن، وإلا الراكب."""
    from app.models.driver import Driver

    if owner_type != WalletOwnerType.RIDER.value:
        driver_id = await session.scalar(select(Driver.id).where(Driver.user_id == user_id))
        if driver_id is not None:
            return "driver", str(driver_id)
    return "rider", str(user_id)


def _short_name(user: User | None) -> dict[str, str]:
    """**اسمٌ مختصر** — الاسمُ الأوّلُ وحدَه، بلا رقمٍ ولا اسمٍ كامل (إضافةُ المالك ١٨/١٢: «النوع والمبلغ والبلد واسمٌ مختصر»)."""
    if user is None or not (user.name or "").strip():
        return {}
    return {"name": user.name.strip().split()[0][:16]}


def _money(country: CountryCode | None, amount: Decimal | None) -> tuple[Decimal | None, Currency | None]:
    if amount is None or country is None:
        return None, None
    return amount, currency_for_country(country)


async def _resolve(session: AsyncSession, item: dict[str, Any]) -> Draft | None:
    """**حدثٌ واحدٌ من صفّه بعد الالتزام** — و`None` لما لم يعد موجوداً (رُجع عنه بنقطة حفظ) أو لا يُشعَر به."""
    from app.models.driver import Driver, DriverDocument
    from app.models.feedback import AppFeedback
    from app.models.guest import GuestSession
    from app.models.payment import Payment
    from app.models.payment_request import PaymentRequest, PayMethod
    from app.models.photo_report import UserPhotoReport
    from app.models.provider_order import ProviderOrder
    from app.models.rating import Rating
    from app.models.ride import Ride
    from app.models.rider_subscription import RiderSubscription
    from app.models.subscription import DriverSubscription
    from app.models.support import EmergencyAlert
    from app.models.trip_chat import RideMessage, RideMessageReport
    from app.models.wallet import WalletTopupRequest, WalletTransaction, WithdrawalRequest
    from app.services import debts

    kind, model, extra = item["k"], item["m"], item.get("x") or {}
    if kind not in CATALOG:
        return None
    # **طلبٌ ماليٌّ متروك** (`stale_finance`) — يُحلّ كحدث «ينتظر» من صفّه نفسِه، ثمّ يُسمّى باسمه ومدّته
    if kind == "finance_request_stale":
        inner = await _resolve(session, {**item, "k": "withdrawal_requested" if model == "withdrawal" else "topup_requested"})
        if inner is None:
            return None
        inner.kind = kind
        inner.data = inner.data | {"stale_what": extra.get("what"), "hours": extra.get("hours")}
        inner.dedupe = f"stale:{model}:{item['id']}"
        return inner
    pk = uuid.UUID(item["id"])

    if model == "user":
        user = await session.get(User, pk)
        if user is None:
            return None
        return Draft(kind, user.country_code, record_type="rider", record_id=str(user.id), data={"test": user.is_test})

    if model == "driver":
        driver = await session.get(Driver, pk)
        if driver is None:
            return None
        user = await session.get(User, driver.user_id)
        country = user.country_code if user else None
        draft = Draft(kind, country, record_type="driver", record_id=str(driver.id), data={"test": bool(user and user.is_test)})
        if kind == "debt_cap_reached":
            draft.amount, draft.currency = _money(country, await debts.outstanding_of(session, driver.id))
        return draft

    if model == "document":
        document = await session.get(DriverDocument, pk)
        if document is None:
            return None
        driver = await session.get(Driver, document.driver_id)
        user = await session.get(User, driver.user_id) if driver else None
        return Draft(
            kind,
            user.country_code if user else None,
            record_type="driver",
            record_id=str(document.driver_id),
            data={"doc_type": document.doc_type.value, "test": bool(user and user.is_test)},
            dedupe=f"{kind}:{document.driver_id}",
        )

    if model == "payment":
        payment = await session.get(Payment, pk)
        if payment is None:
            return None
        ride = await session.get(Ride, payment.ride_id)
        rider = await session.get(User, ride.rider_id) if ride else None
        data: dict[str, Any] = {"method": payment.method.value, "test": bool(rider and rider.is_test)}
        if kind == "complaint":
            data["source"] = "dispute"
        # **دفعةُ البطاقة الناجحة تصل الماليّة باسمها** (إضافةُ المالك ١٨/١٢) — والكاشُ وكليكُ الرحلة يبقيان «دفعةً ناجحة» لمن يستلم كلَّ النشاط
        if kind == "payment_succeeded" and payment.method is PaymentMethod.CARD:
            kind = "card_payment_succeeded"
        return Draft(
            kind,
            ride.country_code if ride else None,
            amount=payment.amount,
            currency=payment.currency,
            record_type="ride",
            record_id=str(payment.ride_id),
            data=data,
            dedupe=f"payment:{payment.id}",
        )

    if model == "order":
        order = await session.get(ProviderOrder, pk)
        if order is None:
            return None
        if kind == "payment_failed" and order.failure_reason and _EXPIRED.search(order.failure_reason):
            kind = "payment_expired"
        user = await session.get(User, order.user_id)
        if order.ride_id is not None:
            record = ("ride", str(order.ride_id))
        else:
            record = await _person(session, order.user_id, order.opened_from_app if order.opened_from_app in ("rider", "driver") else None)
        return Draft(
            kind,
            order.country_code,
            amount=order.amount,
            currency=order.currency,
            record_type=record[0],
            record_id=record[1],
            data={"purpose": order.purpose.value, "provider": order.provider.value, "test": bool(user and user.is_test)}
            | ({"method": "cliq"} if order.provider.value == "cliq_acquirer" else {})
            | _short_name(user),
            # **دفعةُ البطاقة تسقط مع طلبها في المعاملة نفسِها** — فيُقرأ الطلبُ وتُسقط الدفعةُ من الدفعة نفسِها
            dedupe=f"payment:{order.payment_id}" if order.payment_id else None,
        )

    if model == "ledger":
        entry = await session.get(WalletTransaction, pk)
        if entry is None:
            return None
        user = await session.get(User, entry.owner_id)
        country = user.country_code if user else None
        amount, currency = _money(country, abs(entry.amount))
        record = await _person(session, entry.owner_id, entry.owner_type.value)
        return Draft(
            kind, country, amount=amount, currency=currency, record_type=record[0], record_id=record[1],
            data={"owner": entry.owner_type.value, "test": bool(user and user.is_test)},
            # **ردُّ دفعةٍ يكتب قيدَ تسوية** — فيُقرأ ردّاً من دفعته ويسقط قيدُه هنا (`resolve_all`)
            dedupe=f"ledger:{entry.id}",
        )

    if model == "signal":
        # **حدثٌ لا صفَّ له** (SPEC §٨٢): وسيطٌ توقّف أو عاد، أو رقمُ تحويلٍ مكرَّرٌ رُدّ قبل أن يُكتب — سوقُه وما يُقال عنه من الحدث نفسِه
        country_value = extra.get("country")
        return Draft(
            kind,
            CountryCode(country_value) if country_value else None,
            data={key: extra[key] for key in ("gateway", "provider", "target", "minutes") if extra.get(key)},
        )

    if model == "payment_request":
        request = await session.get(PaymentRequest, pk)
        if request is None:
            return None
        method = await session.get(PayMethod, request.provider_id)
        if kind == "topup_requested" and method is not None and method.integration:
            return None
        if kind == "card_payment_succeeded" and (method is None or not method.integration):
            return None
        # **دفعةٌ يدويّةٌ تنتظر بغرضها** (إضافةُ المالك ١٨/١٢): اشتراكٌ أو باقةٌ أو شحن
        if kind == "topup_requested":
            if request.purpose is PaymentRequestPurpose.SUBSCRIPTION:
                kind = "subscription_payment_pending"
            elif request.package_plan_id is not None:
                kind = "package_payment_pending"
        # **قرارُ إنسانٍ على تحويلٍ يدويّ يُشعَر به باسمه** (`transfer_rejected`) — فلا «دفعةٌ فشلت» ثانيةٌ للحدث نفسِه
        if kind == "payment_failed" and method is not None and not method.integration and request.reviewed_by is not None:
            return None
        if kind == "payment_cancelled" and request.cancel_reason and _EXPIRED.search(request.cancel_reason):
            kind = "payment_expired"
        user = await session.get(User, request.user_id)
        return Draft(
            kind,
            request.country_code,
            amount=request.amount,
            currency=request.currency,
            # **تحويلُ BaridiMob يفتح صفحةَ مراجعته** (SPEC §٨٢-ب/٤) — لا «نظام الدفع» العامّ؛ **وكليكُ الأردن قائمتَه** (أمرُ المالك ١٨/١٢)
            record_type=(
                "transfer" if method is not None and method.code == "baridimob"
                else "cliq" if method is not None and cliq_pay.is_cliq(method)
                else "payment_request"
            ),
            record_id=str(request.id),
            data={"purpose": request.purpose.value, "pay_kind": request.kind.value, "test": bool(user and user.is_test)}
            | ({"by": extra["by"]} if extra.get("by") in ("reviewer", "owner", "staff") else {})
            | ({"method": "cliq"} if method is not None and cliq_pay.is_cliq(method) else {})
            | _short_name(user),
            dedupe=(
                f"ledger:{request.refund_transaction_id}" if kind == "refund" and request.refund_transaction_id
                # **الاعتمادُ يُقرأ من قراره لا من قيده** — فلا «شحنُ محفظة» ثانٍ للحدث نفسِه
                else f"ledger:{request.transaction_id}" if kind == "transfer_approved" and request.transaction_id
                else None
            ),
        )

    if model == "topup_request":
        request = await session.get(WalletTopupRequest, pk)
        if request is None:
            return None
        user = await session.get(User, request.owner_id)
        country = user.country_code if user else None
        amount, currency = _money(country, request.amount)
        return Draft(
            kind, country, amount=amount, currency=currency, record_type="topup_request", record_id=str(request.id),
            data={"method": request.method.value, "test": bool(user and user.is_test)} | _short_name(user),
        )

    if model == "withdrawal":
        request = await session.get(WithdrawalRequest, pk)
        if request is None:
            return None
        driver = await session.get(Driver, request.driver_id)
        user = await session.get(User, driver.user_id) if driver else None
        country = user.country_code if user else None
        amount, currency = _money(country, request.amount)
        return Draft(
            kind, country, amount=amount, currency=currency, record_type="withdrawal", record_id=str(request.id),
            data={"method": request.method.value, "test": bool(user and user.is_test)} | _short_name(user),
        )

    if model == "subscription":
        row = await session.get(DriverSubscription, pk)
        if row is None:
            return None
        driver = await session.get(Driver, row.driver_id)
        user = await session.get(User, driver.user_id) if driver else None
        country = user.country_code if user else None
        amount, currency = _money(country, row.amount_paid)
        return Draft(
            kind, country, amount=amount, currency=currency, record_type="driver", record_id=str(row.driver_id),
            data={"who": "captain", "method": row.payment_method.value, "test": bool(user and user.is_test)},
        )

    if model == "rider_subscription":
        row = await session.get(RiderSubscription, pk)
        if row is None:
            return None
        user = await session.get(User, row.rider_id)
        amount, currency = _money(row.country_code, row.amount_paid)
        return Draft(
            kind, row.country_code, amount=amount, currency=currency, record_type="rider", record_id=str(row.rider_id),
            data={"who": "rider", "test": bool(user and user.is_test)},
        )

    if model == "ride":
        ride = await session.get(Ride, pk)
        if ride is None:
            return None
        rider = await session.get(User, ride.rider_id)
        fare = ride.final_fare if kind == "ride_completed" and ride.final_fare is not None else ride.estimated_fare
        data = {"category": ride.vehicle_category, "type": ride.ride_type, "test": bool(rider and rider.is_test)}
        if extra.get("by"):
            data["by"] = extra["by"]
        if kind == "ride_unserved":
            # **السببُ وحدَه** — المبلغُ لا يقول ما يُفعل
            data["why"] = str(extra.get("why") or "")[:160]
            return Draft(kind, ride.country_code, record_type="ride", record_id=str(ride.id), data=data)
        return Draft(
            kind, ride.country_code, amount=fare, currency=ride.currency, record_type="ride", record_id=str(ride.id), data=data,
        )

    if model == "rating":
        row = await session.get(Rating, pk)
        if row is None:
            return None
        ride = await session.get(Ride, row.ride_id)
        rater = await session.get(User, row.rater_id)
        return Draft(
            kind, ride.country_code if ride else None, record_type="ride", record_id=str(row.ride_id),
            data={"stars": row.stars, "rater": row.rater_type.value, "test": bool(rater and rater.is_test)},
        )

    if model == "feedback":
        row = await session.get(AppFeedback, pk)
        if row is None:
            return None
        country: CountryCode | None = None
        test = False
        if row.user_id is not None:
            user = await session.get(User, row.user_id)
            country, test = (user.country_code, user.is_test) if user else (None, False)
        elif row.guest_session_id is not None:
            guest = await session.get(GuestSession, row.guest_session_id)
            region = (guest.network_region or "").upper() if guest else ""
            country = CountryCode(region) if region in {code.value for code in CountryCode} else None
        return Draft(
            kind, country, record_type="feedback", record_id=str(row.id),
            data={"app": row.app, "guest": row.guest_session_id is not None, "test": test},
        )

    if model == "emergency":
        row = await session.get(EmergencyAlert, pk)
        if row is None:
            return None
        user = await session.get(User, row.user_id)
        return Draft(
            kind, row.country_code, record_type="emergency", record_id=str(row.id),
            data={"who": "captain" if row.role == "driver" else "rider", "test": bool(user and user.is_test)},
        )

    if model == "message_report":
        row = await session.get(RideMessageReport, pk)
        if row is None:
            return None
        message = await session.get(RideMessage, row.message_id)
        ride = await session.get(Ride, message.ride_id) if message else None
        return Draft(
            kind, ride.country_code if ride else None, record_type="chat_report", record_id=str(row.id), data={"source": "chat"},
        )

    if model == "photo_report":
        row = await session.get(UserPhotoReport, pk)
        if row is None:
            return None
        ride = await session.get(Ride, row.ride_id)
        return Draft(
            kind, ride.country_code if ride else None, record_type="photo_report", record_id=str(row.id), data={"source": "photo"},
        )

    # **إشعاراتُ الطاقم** (أمرُ المالك ١٣/١٢، ٣/ج) — صندوقُ الدعم، وأخطاءُ المراقب، والرحلاتُ العالقة
    if model == "support_ticket":
        from app.models.support_ticket import SupportTicket

        row = await session.get(SupportTicket, pk)
        if row is None:
            return None
        user = await session.get(User, row.user_id)
        info: dict[str, Any] = {"app": row.app, "test": bool(user and user.is_test)}
        if kind == "complaint":
            info["source"] = "ticket"
        if extra.get("reply"):
            info["reply"] = True
        return Draft(kind, row.country_code, record_type="support_ticket", record_id=str(row.id), data=info)

    if model == "error_group":
        from app.models.error_report import ErrorGroup

        row = await session.get(ErrorGroup, pk)
        if row is None:
            return None
        app_name = str(getattr(row.app, "value", row.app))
        return Draft(kind, None, record_type="error_group", record_id=str(row.id),
                     data={"error_app": app_name, "regressed": bool(extra.get("regressed"))})

    return None


async def resolve_all(session: AsyncSession, items: list[dict[str, Any]]) -> list[Draft]:
    """**كلُّ دفعةٍ بلا تكرار**: وثائقُ كبتنٍ واحدٍ حدثٌ واحد، **والدفعةُ التي سقطت مع طلب بطاقتها تُقرأ من الطلب**."""
    resolved: list[tuple[str, Draft]] = []
    for item in items:
        try:
            draft = await _resolve(session, item)
        except Exception:  # pragma: no cover - حدثٌ تالفٌ لا يُسقط الدفعة
            logger.exception("تعذّر حلُّ حدثٍ لإشعارات المالك: %s", item)
            continue
        if draft is not None:
            resolved.append((item["m"], draft))
    order_payments = {draft.dedupe for model, draft in resolved if model == "order" and draft.dedupe}
    request_ledgers = {draft.dedupe for model, draft in resolved if model == "payment_request" and draft.dedupe}
    drafts: list[Draft] = []
    seen: dict[str, Draft] = {}
    for model, draft in resolved:
        if model == "payment" and draft.dedupe in order_payments:
            continue
        if model == "ledger" and draft.dedupe in request_ledgers:
            continue
        if model == "document" and draft.dedupe:
            if draft.dedupe in seen:
                first = seen[draft.dedupe]
                first.data["count_docs"] = int(first.data.get("count_docs", 1)) + 1
                continue
            seen[draft.dedupe] = draft
        drafts.append(draft)
    return drafts


# ═════════════════════════ الكتابةُ والجمع


def group_key(kind: str, country: CountryCode | None) -> str:
    return f"{kind}:{country.value if country else '-'}"


def _absorb(alert: AdminAlert, drafts: list[Draft]) -> None:
    """**يضمّ مسوّداتٍ إلى صفٍّ** — العددُ والمجموعُ (إن اتّحدت العملة)، **والسجلُّ يُفرَّغ** فيفتح الصفُّ القائمة."""
    for draft in drafts:
        if alert.amount is not None and draft.amount is not None and alert.currency == draft.currency:
            alert.amount = alert.amount + draft.amount
        elif alert.count > 0 and (draft.amount is not None or alert.amount is not None):
            alert.amount = None
            alert.currency = None
        alert.count += 1
    alert.record_type = None
    alert.record_id = None
    test = bool(alert.data.get("test")) or any(d.data.get("test") for d in drafts)
    alert.data = {"grouped": True, "test": test}


async def record(
    session: AsyncSession, drafts: list[Draft], *, now: datetime | None = None
) -> list[tuple[AdminAlert, bool]]:
    """يكتب ويجمع — ويعيد `(الصفّ، أضُمّ إلى قائم؟)` لكلِّ ما تغيّر. **والالتزامُ على المنادي.**"""
    moment = now or datetime.now(UTC)
    buckets: dict[str, list[Draft]] = defaultdict(list)
    for draft in drafts:
        buckets[group_key(draft.kind, draft.country)].append(draft)

    touched: list[tuple[AdminAlert, bool]] = []
    for key, items in buckets.items():
        spec = CATALOG[items[0].kind]
        existing = await session.scalar(
            select(AdminAlert)
            .where(AdminAlert.group_key == key, AdminAlert.last_event_at >= moment - timedelta(seconds=spec.window))
            .order_by(AdminAlert.last_event_at.desc())
            .limit(1)
        )
        if existing is not None:
            _absorb(existing, items)
            existing.last_event_at = moment
            # **عاد غيرَ مقروء** لمن قرأه قبل أن يكبر — الجديدُ فيه لم يُقرأ
            await session.execute(delete(AdminAlertRead).where(AdminAlertRead.alert_id == existing.id))
            touched.append((existing, True))
            continue
        first = items[0]
        alert = AdminAlert(
            kind=first.kind,
            category=spec.category,
            tone=spec.tone,
            country_code=first.country,
            count=1,
            amount=first.amount,
            currency=first.currency,
            record_type=first.record_type,
            record_id=first.record_id,
            data=dict(first.data),
            group_key=key,
            last_event_at=moment,
        )
        if len(items) > 1:
            _absorb(alert, items[1:])
        session.add(alert)
        touched.append((alert, False))
    await session.flush()
    if touched:
        _touch(session)
    return touched


# ═════════════════════════ نصُّ الدرج — العنوانُ والسطرُ على شاشة القفل


def tray_text(alert: AdminAlert) -> tuple[str, str]:
    """**نوعُ الحدث وسوقُه، والمبلغُ وما يشبهه** — ولا رقمَ أبداً؛ **والاسمُ الأوّلُ وحدَه في إشعار المال** لحدثٍ واحد
    (إضافةُ المالك ١٨/١٢: «فقط النوع والمبلغ والبلد واسم مختصر»)، وما عداه بلا اسم كما كان."""
    spec = CATALOG[alert.kind]
    country = COUNTRY_NAME.get(alert.country_code, "") if alert.country_code else ""
    head = f"{alert.count} {spec.plural}" if alert.count > 1 else spec.label
    title = f"{head} · {country}" if country else head
    if alert.data.get("test"):
        title = f"تجربة · {title}"

    parts: list[str] = []
    if alert.amount is not None and alert.currency is not None:
        parts.append(f"{amount_text(alert.amount, alert.currency)} {CURRENCY_LABEL[alert.currency]}")
    data = alert.data
    if data.get("method") in METHOD_LABEL:
        parts.append(METHOD_LABEL[data["method"]])
    if data.get("by") in CANCELLED_BY_LABEL:
        parts.append(CANCELLED_BY_LABEL[data["by"]])
    if "stars" in data:
        parts.append("نجمةٌ واحدة" if data["stars"] == 1 else "نجمتان")
    if data.get("source") in COMPLAINT_SOURCE_LABEL:
        parts.append(COMPLAINT_SOURCE_LABEL[data["source"]])
    if data.get("doc_type"):
        try:
            label = DOCUMENT_TYPE_LABEL[DocumentType(data["doc_type"])]
        except (ValueError, KeyError):
            label = ""
        docs = int(data.get("count_docs", 1))
        if label:
            parts.append(label if docs == 1 else f"{docs} وثائق")
    if alert.kind == "feedback":
        parts.append("من ضيف" if data.get("guest") else ("من كابتن" if data.get("app") == "driver" else "من راكب"))
    elif alert.kind in _SUPPORT_KINDS and data.get("app") in ("driver", "rider"):
        parts.append("من كابتن" if data["app"] == "driver" else "من راكب")
        if data.get("reply"):
            parts.append("ردٌّ في محادثةٍ قائمة")
    if data.get("error_app"):
        parts.append(ERROR_APP_LABEL.get(str(data["error_app"]), str(data["error_app"])))
        if data.get("regressed"):
            parts.append("عاد بعد حسمه")
    if data.get("gateway"):
        parts.append(str(data["gateway"]).capitalize())
    if data.get("target") in UPTIME_TARGET_LABEL:
        parts.append(UPTIME_TARGET_LABEL[data["target"]])
        if data.get("minutes"):
            parts.append(f"{data['minutes']} دقيقة")
    if data.get("by") in REVIEWED_BY_LABEL:
        parts.append(REVIEWED_BY_LABEL[data["by"]])
    if data.get("who") == "rider":
        parts.append("راكب")
    elif data.get("who") == "captain":
        parts.append("كابتن")
    if data.get("stale_what") in STALE_LABEL:
        parts.append(STALE_LABEL[data["stale_what"]])
    if data.get("why"):
        parts.append(str(data["why"]))
    if data.get("hours"):
        parts.append(f"منذ {data['hours']} ساعة")
    # **اسمٌ مختصرٌ في إشعار المال وحدَه** (إضافةُ المالك ١٨/١٢) — الاسمُ الأوّل، ولحدثٍ واحدٍ لا لمجموعة
    if spec.category == "money" and alert.count == 1 and data.get("name"):
        parts.append(str(data["name"]))
    body = " · ".join(parts) if parts else "افتح اللوحة للتفاصيل"
    return title, body


# ═════════════════════════ المستلمون وإعدادُهم


async def recipients(session: AsyncSession) -> list[User]:
    """**من يحقّ له شيءٌ من الفهرس** — المالكُ ومن مُنح `activity_alerts.receive` (الكلّ)، **والطاقمُ بأعمال صلاحيّاتهم** (`WORK`،
    أمرُ المالك ١٣/١٢). **ومحظورٌ أو مُغلَقٌ لا يستلم.** وما يصل كلَّ واحدٍ منه يقرّره `prefs_of` (حقُّه ثمّ إعدادُه ثمّ دولتُه)."""
    rows = await session.scalars(
        select(User).where(
            User.is_blocked.is_(False),
            User.deactivated_at.is_(None),
            has_role_clause(UserRole.ADMIN, UserRole.SUPPORT, UserRole.OWNER),
        )
    )
    found: list[User] = []
    for user in rows:
        if entitled(await permissions.for_user(session, user)):
            found.append(user)
    return found


@dataclass(frozen=True, slots=True)
class Prefs:
    kinds: dict[str, dict[str, bool]]
    sounds: dict[str, bool]
    #: **ما يحقّ له** (`entitled`) — نوعٌ خارجَه لا يصله على أيِّ قناةٍ ولا يُعرض في جرسه، مهما قال إعدادُه
    allowed: frozenset[str] = frozenset(CATALOG)
    #: **دولُه** — `None` كلُّها؛ وإشعارٌ بلا دولةٍ (وسيطٌ توقّف، قناةُ رمز) يصل الجميعَ
    countries: frozenset[str] | None = None

    def on(self, kind: str, channel: str) -> bool:
        return kind in self.allowed and bool(self.kinds.get(kind, {}).get(channel, True))

    def covers(self, country: CountryCode | str | None) -> bool:
        if self.countries is None or country is None:
            return True
        return str(getattr(country, "value", country)) in self.countries


def _full(
    kinds: dict[str, Any] | None,
    sounds: dict[str, Any] | None,
    *,
    allowed: frozenset[str] = frozenset(CATALOG),
    countries: frozenset[str] | None = None,
) -> Prefs:
    """**ما غاب مشغَّل** — بنصِّ المالك «الافتراضيُّ: الكلُّ مشغَّل». ومفتاحٌ لا يعرفه الفهرسُ يُهمل."""
    kinds = kinds or {}
    sounds = sounds or {}
    full_kinds = {
        kind: {channel: bool((kinds.get(kind) or {}).get(channel, True)) for channel in CHANNELS} for kind in CATALOG
    }
    full_sounds = {tone: bool(sounds.get(tone, True)) for tone in TONES}
    return Prefs(full_kinds, full_sounds, allowed, countries)


async def scope_of(session: AsyncSession, user_id: uuid.UUID) -> tuple[frozenset[str], frozenset[str] | None]:
    """**حقُّه ودولُه** من صلاحيّاته الفعليّة — ومن لا صفَّ له لا حقَّ له."""
    user = await session.get(User, user_id)
    if user is None or user.is_blocked or user.deactivated_at is not None:
        return frozenset(), None
    held = await permissions.for_user(session, user)
    allowed = entitled(held)
    if not user.has_role(UserRole.OWNER):
        # **أنواعُ المالك بدوره وحدَه** (أمرُ المالك ٢٠٢٦-١٢-١٦، ٣أ) — لا تصل نظيرَه الكامل ولا من مُنح استلامَ الكلّ
        allowed = allowed - OWNER_ONLY_KINDS
    return allowed, permissions.allowed_countries(held)


async def prefs_of(session: AsyncSession, user_id: uuid.UUID) -> Prefs:
    row = await session.get(AdminAlertSettings, user_id)
    allowed, countries = await scope_of(session, user_id)
    return _full(row.kinds if row else None, row.sounds if row else None, allowed=allowed, countries=countries)


async def save_prefs(
    session: AsyncSession, user_id: uuid.UUID, *, kinds: dict[str, dict[str, bool]], sounds: dict[str, bool]
) -> Prefs:
    unknown = (set(kinds) - set(CATALOG)) | (set(sounds) - set(TONES))
    if unknown:
        raise InvalidInput(f"نوعٌ غيرُ معروف: {', '.join(sorted(unknown))}")
    allowed, countries = await scope_of(session, user_id)
    prefs = _full(kinds, sounds, allowed=allowed, countries=countries)
    statement = insert(AdminAlertSettings).values(user_id=user_id, kinds=prefs.kinds, sounds=prefs.sounds)
    await session.execute(
        statement.on_conflict_do_update(
            index_elements=[AdminAlertSettings.user_id],
            set_={"kinds": statement.excluded.kinds, "sounds": statement.excluded.sounds, "updated_at": func.now()},
        )
    )
    _touch(session)
    return prefs


# ═════════════════════════ الإرسال

#: **تطبيقُ الإدارة الذي يرسم إشعاراتِه بنفسه** — قنواتُه الستُّ وخدمتُه الأصليّة (`AdminAlertService.java`). **بعيدٌ عن ٢ و٣**
#: (مجموعتا قنوات الراكب والكبتن) وتحت سقف الحقل (٩٩، `schemas/device.py`)، **ويبلّغ به التطبيقُ حين يجد قنواتِه على الجهاز**
#: (`admin-panel/src/lib/push.ts`). **و`channels.level_of` يقرؤه ثالثةً** — فإشعاراتُ اللوحة القائمة (`cliq_claim_declared`) تصله كما هي
ADMIN_NATIVE = 51


def read_receipt(user_id: uuid.UUID, alert_id: uuid.UUID) -> str:
    """**إذنٌ بفعلٍ واحد**: «اجعل هذا مقروءاً لهذا المستلم» — يحمله زرُّ «مقروء» في الإشعار ولا يفتح غيرَه."""
    message = f"admin-alert-read:{user_id}:{alert_id}".encode()
    return hmac.new(settings.jwt_secret.encode(), message, hashlib.sha256).hexdigest()[:40]


def payload_for(alert: AdminAlert, *, user_id: uuid.UUID | None, bumped: bool, sample: bool = False) -> dict[str, str]:
    title, body = tray_text(alert)
    if sample:
        title = f"معاينة · {title}"
    data = {
        "type": "admin_alert",
        "alert_id": str(alert.id) if alert.id else "",
        "kind": alert.kind,
        "category": alert.category,
        "tone": alert.tone,
        "country": alert.country_code.value if alert.country_code else "",
        "count": str(alert.count),
        "amount": str(alert.amount) if alert.amount is not None else "",
        "currency": alert.currency.value if alert.currency else "",
        "record_type": alert.record_type or "",
        "record_id": alert.record_id or "",
        "tag": alert.group_key,
        "bumped": "1" if bumped else "0",
        # **للجهاز الذي يرسم بنفسه** — كـ`channels.for_level`: نصٌّ واحدٌ في الخادم لا نسخةٌ في كلِّ تطبيق
        "title": title,
        "body": body,
    }
    if user_id is not None and alert.id and not sample:
        data["read_receipt"] = read_receipt(user_id, alert.id)
        data["user_id"] = str(user_id)
    if sample:
        data["sample"] = "1"
    return data


async def _targets(session: AsyncSession, user_id: uuid.UUID) -> list[tuple[str, DevicePlatform, int | None]]:
    rows = await session.execute(
        select(DeviceToken.token, DeviceToken.platform, DeviceToken.push_channels).where(
            DeviceToken.user_id == user_id, DeviceToken.is_active.is_(True)
        )
    )
    return [(token, platform, level) for token, platform, level in rows.all()]


async def send_to(
    session: AsyncSession,
    user: User,
    alerts: list[tuple[AdminAlert, bool]],
    *,
    prefs: Prefs | None = None,
    sample: bool = False,
) -> dict[str, int]:
    """**لكلِّ جهازٍ رسالتُه**: المتصفّحُ وتطبيقُ الإدارة الجديدُ بياناتٍ وحدَها يرسمانها بأيقونتها وأزرارها، **والأقدمُ إشعارٌ يرسمه
    النظام** كما يصله اليومَ. **وفشلُ الإرسال يُعدّ ولا يُرمى.**"""
    provider = await get_push_provider_or_none(session)
    counts = {"web": 0, "phone": 0, "failed": 0}
    if provider is None:
        return counts
    prefs = prefs or await prefs_of(session, user.id)
    targets = await _targets(session, user.id)
    dead: list[str] = []
    for alert, bumped in alerts:
        if not sample and not prefs.covers(alert.country_code):
            continue  # **دولةٌ ليست من دوله** (أمرُ المالك ١٣/١٢)
        data = payload_for(alert, user_id=user.id, bumped=bumped, sample=sample)
        title, body = data["title"], data["body"]
        for token, platform, level in targets:
            channel = "web" if platform is DevicePlatform.WEB else "phone"
            if not sample and not prefs.on(alert.kind, channel):
                continue
            native = platform is DevicePlatform.WEB or (level or 0) >= ADMIN_NATIVE
            if native:
                message = PushMessage(title=title, body=body, data=data, data_only=True, high_priority=True)
            else:
                plain = {key: value for key, value in data.items() if key not in ("title", "body")}
                message = PushMessage(title=title, body=body, data=plain)
            try:
                result = await provider.send([token], message)
            except Exception:  # pragma: no cover - مزوّدٌ خارجيّ
                logger.warning("تعذّر إرسالُ إشعار المالك", exc_info=True)
                counts["failed"] += 1
                continue
            counts[channel] += result.delivered
            counts["failed"] += result.failed
            dead.extend(result.invalid_tokens)
    if dead:
        await devices.deactivate_tokens(session, dead)
        await session.commit()
    return counts


async def deliver(session: AsyncSession, touched: list[tuple[AdminAlert, bool]]) -> None:
    if not touched:
        return
    # **ما وُسم «تجربة» يبقى في الجرس ولا يُدفع إلى هاتف موظّفٍ أبداً** — كان هذا وقتَ اختبار الحِمل وحدَه (أمرُ المالك
    # ٢٠٢٦-١٢-١٣)، **وصار دائماً بأمره ٢٠٢٦-١٢-١٥**: «الأفضل أن حسابات التجربة لا ترسل إشعارات للموظفين». فيُرى في اللوحة موسوماً، ولا صوتَ له
    touched = [(alert, bumped) for alert, bumped in touched if not alert.data.get("test")]
    if not touched:
        return
    for user in await recipients(session):
        try:
            await send_to(session, user, touched)
        except Exception:  # pragma: no cover - مستلمٌ تعطّل لا يحجب غيرَه
            logger.exception("تعذّر إرسالُ إشعارات المالك إلى %s", user.id)


# ═════════════════════════ العامل — يقرأ القائمةَ ويكتب ويرسل

BATCH = 500
_LOCK_KEY = "admin_alerts:drain_lock"


async def drain(session: AsyncSession, redis: Redis, *, now: datetime | None = None, push: bool = True) -> int:
    """**دورةٌ واحدة** — وقفلٌ في Redis يمنع دورتين معاً (عاملان في عمليّتين)، فلا يُضمّ حدثٌ مرّتين ولا يُكتب صفّان لجمعٍ واحد."""
    if not await redis.set(_LOCK_KEY, "1", nx=True, ex=60):
        return 0
    try:
        async with redis.pipeline(transaction=True) as pipe:
            pipe.lrange(alert_capture.QUEUE_KEY, 0, BATCH - 1)
            pipe.ltrim(alert_capture.QUEUE_KEY, BATCH, -1)
            raw, _ = await pipe.execute()
        if not raw:
            return 0
        items: list[dict[str, Any]] = []
        for entry in raw:
            try:
                items.append(json.loads(entry))
            except (TypeError, ValueError):
                continue
        drafts = await resolve_all(session, items)
        touched = await record(session, drafts, now=now)
        await session.commit()
        if push:
            await deliver(session, touched)
        return len(drafts)
    finally:
        await redis.delete(_LOCK_KEY)


#: **تسعون يوماً** — ما بعدها يُقرأ من سجلّه لا من الجرس
#: **رحلةٌ عالقة** (أمرُ المالك ١٣/١٢، ٣/ج) — قُبلت ولم تبدأ **ساعتين**، أو بدأت ولم تنتهِ **ستَّ ساعات** (أطولُ مشوارٍ بين المدن داخلها).
#: **إشعارٌ واحدٌ لكلِّ رحلة** (مفتاحٌ في Redis أسبوعاً) — والإغلاقُ بيد الطاقم من صفحة الرحلة، **لا يُغلق هنا شيء**
STUCK_ACCEPTED = timedelta(hours=2)
STUCK_STARTED = timedelta(hours=6)
_STUCK_KEY = "admin_alerts:stuck:{}"


async def stuck_rides(session: AsyncSession, redis: Redis, *, now: datetime | None = None) -> int:
    """يقرأ ولا يكتب: الرحلاتُ العالقةُ التي لم يُشعَر بها بعدُ ⇐ حدثٌ لكلٍّ في قائمة الإشعارات."""
    from app.models.enums import RideStatus
    from app.models.ride import Ride

    now = now or datetime.now(UTC)
    rows = await session.scalars(
        select(Ride.id)
        .where(
            or_(
                and_(Ride.status.in_([RideStatus.ACCEPTED, RideStatus.ARRIVED]), Ride.accepted_at < now - STUCK_ACCEPTED),
                and_(Ride.status == RideStatus.IN_PROGRESS, Ride.started_at < now - STUCK_STARTED),
            )
        )
        .limit(200)
    )
    shipped = 0
    for ride_id in rows.all():
        if await redis.set(_STUCK_KEY.format(ride_id), "1", nx=True, ex=7 * 86400):
            alert_capture.ship_after_commit(None, "ride_stuck", "ride", ride_id)
            shipped += 1
    return shipped


_STALE_KEY = "admin_alerts:stale:{}:{}"


async def stale_finance(session: AsyncSession, redis: Redis, *, now: datetime | None = None) -> int:
    """**«تنبيهٌ إذا بقي طلبٌ بلا معالجةٍ مدّةً طويلة»** (إضافةُ المالك ١٨/١٢) — يقرأ ولا يكتب: دفعةٌ يدويّةٌ تنتظر الاعتماد، وطلبُ سحب،
    وطلبُ شحنٍ بالقناة القديمة، ودفعةُ كليك قديمة — أقدمُ من ساعات دولتها (`payment_settings.finance_stale_hours`) ⇐ إشعارٌ **مرّةً لكلِّ طلب**."""
    from app.models.enums import (
        PaymentProvider,
        PaymentRequestStatus,
        ProviderOrderStatus,
        TopupRequestStatus,
        WithdrawalStatus,
    )
    from app.models.driver import Driver
    from app.models.payment_request import PaymentRequest, PayMethod
    from app.models.payment_setting import PaymentSetting
    from app.models.provider_order import ProviderOrder
    from app.models.wallet import WalletTopupRequest, WithdrawalRequest

    now = now or datetime.now(UTC)
    configured = {row.country_code: row.finance_stale_hours for row in (await session.scalars(select(PaymentSetting))).all()}
    shipped = 0
    for country in CountryCode:
        hours = configured.get(country, 6)
        cutoff = now - timedelta(hours=hours)
        found: list[tuple[str, str, uuid.UUID]] = []
        found += [("payment_request", "payment", pk) for pk in (await session.scalars(
            select(PaymentRequest.id).join(PayMethod, PayMethod.id == PaymentRequest.provider_id).where(
                PaymentRequest.country_code == country, PaymentRequest.status == PaymentRequestStatus.PENDING,
                PayMethod.integration.is_(None), PaymentRequest.created_at < cutoff,
            ).limit(200)
        )).all()]
        found += [("withdrawal", "withdrawal", pk) for pk in (await session.scalars(
            select(WithdrawalRequest.id).join(Driver, Driver.id == WithdrawalRequest.driver_id).join(User, User.id == Driver.user_id)
            .where(User.country_code == country, WithdrawalRequest.status == WithdrawalStatus.PENDING, WithdrawalRequest.created_at < cutoff)
            .limit(200)
        )).all()]
        found += [("topup_request", "topup", pk) for pk in (await session.scalars(
            select(WalletTopupRequest.id).join(User, User.id == WalletTopupRequest.owner_id)
            .where(User.country_code == country, WalletTopupRequest.status == TopupRequestStatus.PENDING, WalletTopupRequest.created_at < cutoff)
            .limit(200)
        )).all()]
        found += [("order", "claim", pk) for pk in (await session.scalars(
            select(ProviderOrder.id).where(
                ProviderOrder.country_code == country, ProviderOrder.provider == PaymentProvider.CLIQ_ACQUIRER,
                ProviderOrder.status == ProviderOrderStatus.CREATED, ProviderOrder.created_at < cutoff,
            ).limit(200)
        )).all()]
        for model, what, pk in found:
            if await redis.set(_STALE_KEY.format(model, pk), "1", nx=True, ex=30 * 86400):
                alert_capture.ship_after_commit(None, "finance_request_stale", model, pk, what=what, hours=hours)
                shipped += 1
    return shipped


RETENTION_DAYS = 90


async def trim(session: AsyncSession, *, now: datetime | None = None) -> int:
    cutoff = (now or datetime.now(UTC)) - timedelta(days=RETENTION_DAYS)
    result = await session.execute(delete(AdminAlert).where(AdminAlert.last_event_at < cutoff))
    if result.rowcount:
        _touch(session)
    return result.rowcount or 0


# ═════════════════════════ القراءة — الجرسُ والقائمة


def _visible(prefs: Prefs) -> list[str]:
    return [kind for kind in CATALOG if prefs.on(kind, "panel")]


def _real_money():
    """**إشعارُ مالٍ من حساب تجربةٍ لا يُعرض** (أمرُ المالك ١٩/١٢: «يُخفى … من الإشعارات المالية») — والوسمُ `data.test` يكتبه
    `_resolve` من علامة الحساب لحظةَ الحدث، فكلُّ دفعةٍ من حساب تجربةٍ بعد اليوم تُخفى تلقائيّاً. **وما ليس مالاً كما كان** (موسوماً
    «تجربة» في الجرس، ولا يُدفع إلى هاتفٍ أبداً — `deliver`)."""
    return or_(AdminAlert.category != "money", func.coalesce(AdminAlert.data["test"].as_boolean(), False).is_(False))


def _seen(prefs: Prefs, *, include_test: bool = False):
    """**ما يُعرض له**: نوعٌ مشغَّلٌ في لوحته ويحقّ له، **وفي دولةٍ من دوله** (أو بلا دولة) — الجرسُ والقائمةُ والعدُّ بشرطٍ واحد.
    **و`include_test`** يُدخل إشعاراتِ مال التجربة — **والراوتر لا يمرّره إلا لمن يرى ما يراه المالك**."""
    clause = AdminAlert.kind.in_(_visible(prefs))
    if not include_test:
        clause = and_(clause, _real_money())
    if prefs.countries is None:
        return clause
    codes = [CountryCode(code) for code in sorted(prefs.countries)]
    return and_(clause, or_(AdminAlert.country_code.is_(None), AdminAlert.country_code.in_(codes)))


# ═════════════════════════ الجرسُ بلا قاعدةٍ ما لم يتغيّر شيء (أمرُ المالك ٢٠/١٢ «الكاش وقاعدةُ البيانات» أ٤)
#
# **اللوحةُ تسأل الجرسَ كلَّ عشر ثوانٍ لكلِّ مشرفٍ مفتوح** — وكلُّ سؤالٍ كان يقرأ تفضيلاتِه ونطاقَه (الأدوارَ والصلاحيّات)
# وآخرَ ثمانيةٍ وعددَ غير المقروء: قِيس ٢٠/١٢ نحو ٦٧ ألفَ مسحٍ كاملٍ لجدولَي الإشعارات وقراءاتها.
#
# **فالجوابُ يُحفظ لكلِّ مشرفٍ تحت «رقمِ نسخة»** يكبر **بعد التزام** أيِّ معاملةٍ كتبت إشعاراً أو قراءةً أو تفضيلاً أو قلّمت —
# فلا يُسأل الجدولُ إلا حين تغيّر فيه شيء، **ولا يُرى عددٌ قديمٌ**: النسخةُ تُقرأ **قبل** البيانات، فما حُفظ تحتها قديمٌ تتجاوزه
# النسخةُ التالية. **والرفعُ بعد الالتزام لا قبله** (`after_commit`): رفعٌ قبله يدع قارئاً يحفظ ما قبل الالتزام تحت النسخة الجديدة.
# **وعمرٌ أقصى دقيقة** — لما لا يرفع النسخة: تغيّرُ دول المشرف أو صلاحيّاته (والإذنُ نفسُه يُفحص في كلِّ طلبٍ قبل الحفظ).
# **ولا رصيدَ ولا محفظةَ هنا** — نصُّ إشعارٍ ومبلغُ حدثه كما كُتب، لا مالٌ يُحسب.
SUMMARY_VERSION_KEY = "admin_alerts:version"
SUMMARY_TTL_SECONDS = 60
_DIRTY = "admin_alerts_dirty"


def _touch(session: AsyncSession) -> None:
    """**هذه المعاملةُ غيّرت ما يقرؤه الجرس** — ترفع النسخةَ عند التزامها وحدَه."""
    session.sync_session.info[_DIRTY] = True


@event.listens_for(_SyncSession, "after_commit")
def _bump_after_commit(sync_session: _SyncSession) -> None:
    if not sync_session.info.pop(_DIRTY, False):
        return
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    task = loop.create_task(bump_summary_version())
    _PENDING.add(task)
    task.add_done_callback(_PENDING.discard)


@event.listens_for(_SyncSession, "after_rollback")
def _forget_after_rollback(sync_session: _SyncSession) -> None:
    sync_session.info.pop(_DIRTY, None)


#: مهامُّ الرفع الجارية — مرجعٌ يمنع جامعَ المهملات من إسقاطها قبل أن تنتهي
_PENDING: set[asyncio.Task[None]] = set()


async def bump_summary_version() -> None:
    try:
        await get_redis_client().incr(SUMMARY_VERSION_KEY)
    except Exception:  # Redis ساقط ⇒ الجرسُ يُحسب من القاعدة كما كان (`cached_summary` لا يجد شيئاً)
        logger.warning("admin_alerts: summary version bump failed", exc_info=True)


def _summary_key(user_id: uuid.UUID, version: str, include_test: bool) -> str:
    return f"admin_alerts:summary:{user_id}:{version}:{int(include_test)}:{current_language()}"


async def summary_version() -> str | None:
    try:
        raw = await get_redis_client().get(SUMMARY_VERSION_KEY)
    except Exception:
        return None
    return raw.decode() if isinstance(raw, bytes) else str(raw or "0")


async def cached_summary(user_id: uuid.UUID, version: str | None, *, include_test: bool = False) -> str | None:
    if version is None:
        return None
    try:
        raw = await get_redis_client().get(_summary_key(user_id, version, include_test))
    except Exception:
        return None
    return raw.decode() if isinstance(raw, bytes) else raw


async def keep_summary(user_id: uuid.UUID, version: str | None, body: str, *, include_test: bool = False) -> None:
    if version is None:
        return
    try:
        await get_redis_client().set(_summary_key(user_id, version, include_test), body, ex=SUMMARY_TTL_SECONDS)
    except Exception:
        logger.warning("admin_alerts: summary cache write failed", exc_info=True)


def _unread_clause(user_id: uuid.UUID):
    read = select(AdminAlertRead.alert_id).where(
        AdminAlertRead.user_id == user_id, AdminAlertRead.alert_id == AdminAlert.id
    )
    return ~read.exists()


async def page(
    session: AsyncSession,
    user: User,
    *,
    category: str | None = None,
    kind: str | None = None,
    country: CountryCode | None = None,
    since: datetime | None = None,
    until: datetime | None = None,
    unread_only: bool = False,
    limit: int = 50,
    before: datetime | None = None,
    include_test: bool = False,
) -> tuple[list[tuple[AdminAlert, bool]], int]:
    prefs = await prefs_of(session, user.id)
    conditions = [_seen(prefs, include_test=include_test)]
    if category:
        conditions.append(AdminAlert.category == category)
    if kind:
        conditions.append(AdminAlert.kind == kind)
    if country:
        conditions.append(AdminAlert.country_code == country)
    if since:
        conditions.append(AdminAlert.last_event_at >= since)
    if until:
        conditions.append(AdminAlert.last_event_at < until)
    if before:
        conditions.append(AdminAlert.last_event_at < before)
    if unread_only:
        conditions.append(_unread_clause(user.id))
    is_read = (
        select(AdminAlertRead.alert_id)
        .where(AdminAlertRead.user_id == user.id, AdminAlertRead.alert_id == AdminAlert.id)
        .exists()
    )
    rows = await session.execute(
        select(AdminAlert, is_read).where(and_(*conditions)).order_by(AdminAlert.last_event_at.desc()).limit(limit)
    )
    unread = await unread_count(session, user, prefs=prefs, include_test=include_test)
    return [(alert, bool(read)) for alert, read in rows.all()], unread


async def unread_count(
    session: AsyncSession, user: User, *, prefs: Prefs | None = None, include_test: bool = False
) -> int:
    prefs = prefs or await prefs_of(session, user.id)
    total = await session.scalar(
        select(func.count()).select_from(AdminAlert).where(_seen(prefs, include_test=include_test), _unread_clause(user.id))
    )
    return int(total or 0)


async def mark_read(session: AsyncSession, user: User, *, ids: list[uuid.UUID] | None = None, everything: bool = False) -> int:
    if everything:
        prefs = await prefs_of(session, user.id)
        chosen = select(AdminAlert.id).where(_seen(prefs), _unread_clause(user.id))
        ids = list(await session.scalars(chosen))
    if not ids:
        return 0
    # **ما لا وجودَ له لا يُكتب** — معرّفٌ قديمٌ في لسانٍ مفتوحٍ بعد التقليم يكسر القيدَ ويُسقط الطلبَ كلَّه
    ids = list(await session.scalars(select(AdminAlert.id).where(AdminAlert.id.in_(ids))))
    if not ids:
        return 0
    statement = insert(AdminAlertRead).values([{"alert_id": alert_id, "user_id": user.id} for alert_id in ids])
    result = await session.execute(statement.on_conflict_do_nothing())
    _touch(session)
    return result.rowcount or 0


async def mark_read_by_receipt(session: AsyncSession, *, alert_id: uuid.UUID, user_id: uuid.UUID, receipt: str) -> None:
    """**زرُّ «مقروء» في الإشعار** — بلا جلسة: الإذنُ في الإيصال، **ولا يفعل إلا هذا** لهذا المستلم وهذا الصفّ."""
    if not hmac.compare_digest(read_receipt(user_id, alert_id), receipt or ""):
        raise NotFound("الإشعار غير موجود")
    if await session.get(AdminAlert, alert_id) is None:
        raise NotFound("الإشعار غير موجود")
    await session.execute(
        insert(AdminAlertRead).values(alert_id=alert_id, user_id=user_id).on_conflict_do_nothing()
    )
    _touch(session)


# ═════════════════════════ المعاينة — إشعارٌ بكلِّ نوعٍ إلى أجهزة المالك وحدَها، ولا يُكتب شيء

SAMPLE_AMOUNT = {CountryCode.JO: Decimal("4.750"), CountryCode.LY: Decimal("15.000"), CountryCode.DZ: Decimal("650")}
SAMPLE_DATA: dict[str, dict[str, Any]] = {
    "payment_succeeded": {"method": "cash"},
    "payment_failed": {"method": "card"},
    "ride_cancelled": {"by": "rider"},
    "low_rating": {"stars": 1, "rater": "rider"},
    "complaint": {"source": "dispute"},
    "feedback": {"guest": True, "app": "rider"},
    "documents_submitted": {"doc_type": "driving_license"},
    "documents_approved": {"doc_type": "national_id"},
    "documents_rejected": {"doc_type": "vehicle_registration"},
    "subscription_purchased": {"who": "captain", "method": "wallet"},
    "emergency": {"who": "rider"},
}
_SAMPLE_WITH_AMOUNT = {spec.kind for spec in _KINDS if spec.category == "money" or spec.kind == "ride_completed"}


def sample_alert(kind: str, country: CountryCode = CountryCode.JO, *, count: int = 1) -> AdminAlert:
    spec = CATALOG.get(kind)
    if spec is None:
        raise NotFound("نوعٌ غيرُ معروف")
    amount = SAMPLE_AMOUNT[country] * count if kind in _SAMPLE_WITH_AMOUNT else None
    return AdminAlert(
        id=uuid.uuid4(),
        kind=kind,
        category=spec.category,
        tone=spec.tone,
        country_code=country,
        count=count,
        amount=amount,
        currency=currency_for_country(country) if amount is not None else None,
        record_type=None,
        record_id=None,
        data=dict(SAMPLE_DATA.get(kind, {})) if count == 1 else {"grouped": True},
        group_key=f"sample:{kind}",
    )
