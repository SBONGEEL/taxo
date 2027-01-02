"""**كلُّ ميزةٍ تحتاج نسخةً — بيتُها الواحد** (أمرُ المالك ٢/١/٢٠٢٧، SPEC §١٩٦).

راكبٌ على أحدث نسخةٍ قيل عنه «تطبيقه قديم» فاختفى زرُّ الإرسال أمام المالك. **فالقاعدةُ من هنا**:

* **رقمُ أوّل نسخةٍ تفهم الميزةَ يُكتب هنا وحدَه** — ورقمٌ في خدمةٍ أخرى يُسقط `tests/test_app_features.py`.
* **ومعه ما يحدث لمن نسختُه أقدم** (`fallback`) **واختبارٌ يثبته** (`proof`): ميزةٌ توقف الراكبَ أو الكابتنَ أو المالكَ بلا بديلٍ لا تُنشر.
* **ومن لا تُعرف نسختُه ليس قديماً** (`rider_versions.supports`) — الظنُّ لا يمنع أحداً.
* **وحين تظهر نسخةٌ جديدةٌ في المتجر وفيها ميزةٌ جديدة**: يُرفع `update_force.FORCED_BUILD` إليها في الرفع نفسِه.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Feature:
    app: str
    #: أوّلُ نسخةٍ تفهمها
    since: int
    #: في الحزمة الأصليّة — أو في الشاشات، فيحملها التحديثُ المباشر
    native: bool
    fallback: str
    #: `ملف::اختبار` يثبت أن البديلَ يعمل
    proof: str


FEATURES: dict[str, Feature] = {
    "far_answer": Feature(
        "rider", 2405, False,
        "المشرفُ يتّصل بالراكب ثمّ يؤكّد عنه «وافق الراكب، أرسل الكابتن» — ويُسجَّل من أكّد ومتى",
        "test_rider_versions.py::test_a_rider_who_cannot_answer_is_called_and_the_captain_goes",
    ),
    "captain_wake": Feature(
        "captain", 2422, True,
        "يصله إشعارُ «طلب قريب» العاديّ ويفتح بطاقتَه منه",
        "test_captain_sends.py::test_an_offline_captain_is_told_and_his_twenty_seconds_start_when_he_opens",
    ),
}


#: **كلُّ رسالةٍ تقول لأحدٍ إن نسختَه قديمة — ومخرجُها**: رمزُ الخطأ ⇐ ما يفعله قارئُها بضغطة. ورسالةٌ ليست هنا تُسقط الاختبار
STOPS: dict[str, str] = {
    "update_to_go_online": "زرُّ التحديث في تطبيق الكابتن يفتح Google Play — والنسخةُ المطلوبةُ فيه (`releases` ترفض حدّاً فوق المنشور)",
    "update_to_order": "يحدّث من Google Play ويعيد الطلب — وما كان جارياً يبقى",
    "captain_needs_rider_ok": "«اتصل بالراكب» ثمّ «وافق الراكب، أرسل الكابتن»",
}


def since(name: str) -> int:
    return FEATURES[name].since
