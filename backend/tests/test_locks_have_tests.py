"""**البند ٢**: قفلُ صفٍّ بلا اختبارِ تزامنٍ يحرسه.

**والقاعدةُ مكتوبةٌ في `CLAUDE.md` منذ المرحلة ٥**: «مرحلةٌ تمسّ المالَ أو
انتقالَ حالٍ ليست منتهيةً بلا اختبارِ تزامن»، و«قفلٌ لا يُثبَت بحذفه لا
يُصدَّق». **ولم يكن لها حارس** — والقاعدةُ بلا حارسٍ تُطبَّق حتى تُنسى.

**وما يفحصه وما لا يفحصه — يُقال صراحةً**: يفحص أن لكلِّ خدمةٍ تأخذ قفلَ صفٍّ
**ملفَّ تزامنٍ يسمّيها**. **ولا يستطيع أن يفحص أن الاختبارَ يسقط بحذف القفل** —
ذلك يبقى شرطاً بشرياً مكتوباً في القاعدة. **وحارسٌ يوحي بتغطيةٍ لا يملكها أسوأُ
من غيابه**، فيُقال هنا ما يملكه بحدّه.

**والاستثناءُ يحمل علّتَه**: قفلٌ يحرسه اختبارُ **خدمةٍ أخرى** (المسارُ يمرّ
بها) يُسمّى بعلّته، لا يُسكت عنه.
"""

from __future__ import annotations

import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
SERVICES = ROOT / "app" / "services"
TESTS = pathlib.Path(__file__).resolve().parent

#: خدماتٌ تأخذ قفلاً ويحرسها اختبارُ تزامنٍ **باسمٍ آخر** — بعلّته.
COVERED_ELSEWHERE: dict[str, str] = {
    "invite_goals": "«ادعُ 100 صديق» (أمرُ المالك ٣١/١٢ الثالث) — يحرسه `test_invite_goals.py::test_the_owner_reviews_before_anything_opens`:"
    " قراران معاً على مكافأةٍ واحدة ⇐ `[200, 409]`",
    "app_updates": "التحديثُ المباشر (أمرُ المالك ٣١/١٢ الرابع) — يحرسه `test_app_updates.py::test_stop_and_revert_together_never_bring_it_back`:"
    " إيقافٌ ورجوعٌ وتشغيلٌ معاً ⇐ «أُرجع» يبقى",
    "captain_sends": "«أرسل لهذا الكابتن» (أمرُ المالك ٣١/١٢ الثاني) — يحرسه `test_captain_sends.py::test_two_staff_at_once_send_one_captain`:"
    " مشرفان معاً لكابتنين ⇐ `[201, 409]`، والقيدُ الجزئيُّ الفريدُ في القاعدة خلفه",
    "captain_range": "«نطاق الكباتن» (أمرُ المالك ٣٠/١٢) — يحرسه `test_captain_range.py::test_two_saves_at_once_queue_and_each_records_what_it_replaced`:"
    " حفظان معاً لدولةٍ بلا صفّ ⇐ `[200, 200]` و«ما كان» في الثاني ما كتبه الأوّل",
    "nearby_alerts": "«طلب قريب» (أمرُ المالك ٢٩/١٢ ليلاً) — يحرسه `test_nearby_alerts.py`: كابتنان يقبلان الطلبَ نفسَه معاً ⇐ واحدٌ وحدَه يأخذه"
    " والآخرُ «سبقك كابتن آخر» (سقط يومَ كُتب حتى أُعيدت قراءةُ صفِّ الرحلة بعد القفل)",
    "first_ride": "«رحلتك الأولى علينا» (أمرُ المالك ٢٣/١٢): القفلُ على صفِّ **الإعداد** وحدَه عند الحفظ من اللوحة، ويحفظ «قبل» و«من» في سطر"
    " التدقيق. **ورصيدُ الكابتن والراكب لا يحتاج قفلاً**: لكلِّ كابتنٍ ولكلِّ راكبٍ رحلةٌ جاريةٌ واحدة (`uq_rides_active_driver`"
    " و`uq_rides_active_rider`، ويحرسهما `test_ride_concurrency.py`)، ويُسأل الرصيدُ عند القبول تحت قفل صفِّ الرحلة",
    "gift_points": "«نقاطُ الهدايا» (أمرُ المالك ١٦/١٢ السادس) — يحرسه `test_gift_points.py`: `test_spending_never_exceeds_the_country_fund_even_at_once`"
    " (استبدالان معاً لهديتين مختلفتين من شخصين ⇐ `[201, 409]`؛ وبحذف قفل الصندوق `[201, 201]` ثلاثاً من ثلاث، قِيس ١٦/١٢)"
    " و`test_the_same_user_cannot_spend_the_same_points_twice_at_once`",
    "notification_templates": "قوالبُ الإشعارات (أمرُ المالك ١٠/١٢): القفلُ يرتّب `sort_order` لقوالبَ يكتبها المالكُ ومن يمنحه بالاسم، بلا مالٍ"
    " ولا حالِ مستخدم؛ وتزامنُ إضافتين لا يُنتج إلا ترتيباً متساوياً يُفصل بالمعرّف — فاختبارٌ يسقط بحذفه لا يقيس شيئاً يخسره أحد",
    "social_links": "«تابعنا» (SPEC §١٦٣، أمرُ المالك ١١/١٢) — حساباتُ تواصلٍ يكتبها التسويقُ أو الإعدادات من اللوحة، بلا مالٍ ولا حالِ"
    " مستخدم؛ والقفلُ يحفظ «من» في سطر التدقيق وترتيبَ دولةٍ واحدة، وتزامنُ إضافتين لا يُنتج إلا موضعاً متساوياً يُفصل بـ`created_at`"
    " — فاختبارٌ يسقط بحذفه لا يقيس شيئاً يخسره أحد",
    "signup_countries": "حالُ دولةٍ غيرِ سوقٍ في المُنتقي (البند ٥) — إعدادٌ يكتبه المالكُ ومن يمنحه بالاسم، بلا مالٍ ولا حالِ مستخدم؛"
    " والقفلُ يحفظ «من» في سطر التدقيق لا أكثر، فاختبارٌ يسقط بحذفه لا يقيس شيئاً يخسره أحد (٢٠٢٦-١١-١٠)",
    "campaigns": "تُقاد من `tasks/notifications`، ويحرس تقدّمَها"
    " `notification_deliveries` بفريدٍ على (campaign_id, user_id) لا بقفل",
    "card_gifts": "يحرسه `test_card_gifts.py::test_an_interleaved_second_scratch_waits_and_finds_it_scratched` — كشطٌ ثانٍ"
    " يبدأ والأوّلُ لم يلتزم؛ ويسقط بحذف القفل (قِيس ٢٠٢٦-١١-١٤)",
    "card_sellers": "يحرسه `test_card_sellers.py::test_the_daily_cap_holds_against_concurrent_sales` — أربعُ مبيعاتٍ معاً"
    " بسقفِ اثنتين؛ وبحذف القفل `Counter({201: 4})` (قِيس ٢٠٢٦-١١-١٤)",
    "cashback": "لا مساران متزامنان على سلسلةٍ واحدة: تُمدّ من `complete_ride` وحدَه وصفُّ الرحلة"
    " مقفول، **ولكلِّ راكبٍ رحلةٌ قائمةٌ واحدة** (`uq_rides_active_rider`) — وقيدُ الدفتر بمفتاح"
    " `cashback:<السلسلة>` لا يُكتب مرّتين. فاختبارٌ «يسقط بحذف القفل» لا يُبنى بصدق (٢٠٢٦-١٠-٠٧)",
    "cliq_topups": "يحرسه `test_stage8_concurrency.py` — جوابان متزامنان"
    " من المزوّد على طلبٍ واحد",
    "cosmetic_gifts": "«بطاقةُ الهديّة» (أمرُ المالك ١٧/١٢ «ثالثاً») — يحرسه `test_order_1712_gifts_effects.py::test_three_claims_at_once_own_once`"
    " (ثلاثُ لمساتٍ معاً على «ركّبه الآن» ⇐ `Counter({200: 3})` وملكيّةٌ واحدة؛ وبحذف قفل الكبتن تتسابق على `uq_driver_skin`)",
    "commitment": "«نقاط الالتزام» (§١١٤-ب) — يحرسه `test_commitment_points.py`: `test_two_concurrent_conversions_of_points_that_cover_one`"
    " (ثلاثةُ تحويلاتٍ معاً لنقاطٍ تكفي واحداً ⇐ `Counter({200: 1, 409: 2})` ورصيدٌ واحد) و`test_two_concurrent_evaluations_of_one_day_write_one_row_and_one_award`",
    "deactivation": "طلبُ إلغاءِ تفعيلٍ لا يمسّ مالاً، وفريدُ الطلب القائم"
    " يمنع الثاني في القاعدة",
    "dispatch": "العرضُ يحرسه Redis بـ`NX` لا قفلُ صفّ — و"
    "`test_ride_sharing_join_concurrency.py` يقيس المقعدَ الثاني",
    "documents": "يحرسه `test_driver_documents_concurrency.py`",
    "drivers": "يحرسه `test_vehicle_update_concurrency.py` — تعليقٌ يُلغى"
    " بتعديلِ مركبة",
    "launch_gift": "«منح هدية الحملة» (§١٣٩-ب) — يحرسه `test_launch_gift.py`: `test_two_taps_at_once_grant_once`"
    " (ثلاثُ لمساتٍ معاً ⇐ `Counter({200: 1, 409: 2})` واشتراكٌ واحدٌ وقيدُ تدقيقٍ واحد؛ قِيس أنه يسقط بحذف قفل الكبتن)",
    "offers": "يحرسه `test_subscriptions_concurrency.py` — عرضٌ بحدِّ استعمالٍ"
    " واحدٍ لا يُمنح مرتين",
    "posts": "منشوراتُ فيسبوك (`services/facebook/posts.py`) — يحرسه `test_facebook_channel.py`: موافقتان معاً"
    " بتداخلٍ مقصود ودفعتان معاً لموافقةٍ واحدة، وكلاهما يسقط بحذف القفل",
    "promo": "يحرسه `test_promo_concurrency.py`",
    "rides": "يحرسه `test_multi_stop_concurrency.py` و"
    "`test_ride_sharing_join_concurrency.py`",
    "subscriptions": "يحرسه `test_subscriptions_concurrency.py`",
    "topups": "يحرسه `test_wallet_concurrency.py` — تأكيدان على طلبٍ واحد",
    "withdrawals": "يحرسه `test_wallet_concurrency.py`",
}


def _locking_services() -> set[str]:
    return {
        path.stem
        for path in SERVICES.rglob("*.py")
        if "with_for_update" in path.read_text(encoding="utf-8")
    }


def _concurrency_text() -> str:
    return "\n".join(
        path.read_text(encoding="utf-8")
        for path in TESTS.glob("test_*concurrency*.py")
    )


def test_every_locking_service_has_a_concurrency_test() -> None:
    locking = _locking_services()
    # **إثباتُ الصمت** (قاعدةُ المِسبار ٥): مسحٌ لا يجد قفلاً واحداً يمرّ أخضرَ أبداً
    assert len(locking) >= 15, f"لم يُعثر إلا على {len(locking)} خدمةً تقفل — المسحُ أعمى"

    body = _concurrency_text()
    assert body, "لا ملفَّ تزامنٍ واحد — المسحُ أعمى"

    missing = sorted(
        name
        for name in locking
        if name not in COVERED_ELSEWHERE
        and not re.search(rf"\b{re.escape(name)}\b", body)
    )
    assert not missing, (
        "خدماتٌ تأخذ قفلَ صفٍّ ولا يسمّيها اختبارُ تزامن:\n  "
        + "\n  ".join(missing)
        + "\n\n  اكتب له اختبارَ تزامنٍ **يفشل بحذف القفل**، أو صنّفه في"
        "\n  `COVERED_ELSEWHERE` بعلّته إن كان يحرسه اختبارُ خدمةٍ أخرى."
    )


def test_no_stale_exemptions() -> None:
    """**استثناءٌ لخدمةٍ لم تعد تقفل يصير عذراً لا أحدَ يقلّمه.**"""
    locking = _locking_services()
    stale = sorted(name for name in COVERED_ELSEWHERE if name not in locking)
    assert not stale, (
        "استثناءاتٌ لخدماتٍ لم تعد تأخذ قفلاً — تُحذف:\n  " + "\n  ".join(stale)
    )
