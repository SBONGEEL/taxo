"""**الشكلُ الثامن**: بابان ينشران الشيءَ نفسَه، وكلٌّ صادقٌ وحدَه.

**وقع مرتين مقيستين.** خصمُ الاشتراك حُسب في `GET /subscriptions/plans` ونُسي في
`GET /subscriptions/me` — **والشاشةُ تقرأ الثاني**، فلم تُرسم تخفيضاتٌ والـAPI
تجيب بها صحيحةً إن سُئلت مباشرة؛ و**ستةَ عشرَ اختباراً أخضر** لأن لكلِّ بابٍ
اختبارَه وكلٌّ صادقٌ عن نفسِه. ثم وقع ثانيةً في 2026-08-20 في
`WalletTransactionOut.commission_percent`: مُلئ في باب الكبتن ونُسي في باب
اللوحة، فيقرأ المشرفُ كشفَ الكبتن بلا نسبة.

**ولا حارسَ بناءٍ يراه**: الحمولةُ نموذجٌ **واحد**، فالأنواعُ متطابقةٌ بالتعريف
و`check:config` يرى مرآةً واحدةً سليمة. **الفرقُ ليس في الشكل بل في أيِّ الحقول
يُملأ** — ولا يظهر إلا بمقارنة الردّين.

**والعلاجُ الأولُ بانٍ واحد** (`commission_view.rows_with_percent`)، وهذا
الملفُّ هو العلاجُ الثاني: **حارسٌ يمنع بابين جديدين من الافتراق**، ويجبر كلَّ
حمولةٍ متعددةِ الأبواب تحمل حقولاً محسوبةً على أن تُصنَّف.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from httpx import AsyncClient

from tests.helpers import (
    RIDER,
    approved_driver,
    auth,
    bring_online,
    completed_ride,
    pay_ride,
    register,
    set_commission,
    topup_wallet,
)


async def test_both_wallet_doors_publish_the_same_transaction(
    client: AsyncClient,
    session_factory,
    admin_headers: dict,
    jordan_settings: None,
    jordan_wallet: None,
) -> None:
    """**كشفُ الكبتن كما يراه هو، وكما تراه اللوحة — حقلاً حقلاً.**

    ولا يكفي أن يجيب كلٌّ بمائتين: الافتراقُ يقع في **قيمةِ حقلٍ** لا في شكلِ
    الرد، وهو ما لا يراه اختبارٌ يسأل باباً واحداً.
    """
    # **العمولةُ قبل إنشاء الرحلة** — تُجمَّد لحظتَها، وهي القيدُ الذي يحمل
    # النسبةَ التي افترق فيها البابان
    await set_commission(session_factory, "10.00")
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver)
    rider = auth(await register(client, RIDER))
    # **الشحنُ قبل الدفع**: رحلةٌ نقديةٌ تكتب `commission` مديناً بلا
    # `ride_earning` (§9)، فتحتاج محفظتُه رصيداً يكفيها وإلا رُفضت التسوية
    await topup_wallet(client, admin_headers, driver["user_id"], "50.000")
    ride = await completed_ride(client, rider, driver)
    # **القيدُ يُكتب عند التسوية لا عند الإنهاء** — ورحلةٌ منتهيةٌ بلا دفعٍ لا
    # تترك في الدفتر شيئاً يُقارَن. والكاشُ يكتب `commission` بلا `ride_earning`
    # (§9)، وهو بالضبط القيدُ الذي يحمل النسبة
    paid = await pay_ride(client, rider, ride["id"], "cash")
    assert paid.status_code == 201, paid.text
    # الردُّ حمولةُ الرحلة لا صفَّ الدفعة — دفعتان على رحلةٍ ممكنتان (§6)
    payments = paid.json()["payments"]
    assert len(payments) == 1, payments
    payment = payments[0]
    confirmed = await client.post(
        f"/payments/{payment['id']}/confirm", headers=driver["headers"]
    )
    assert confirmed.status_code == 200, confirmed.text

    user_id = driver["user_id"]

    mine = (
        await client.get(
            "/wallet/me/transactions?wallet=driver", headers=driver["headers"]
        )
    ).json()
    theirs = (
        await client.get(f"/admin/wallets/{user_id}/transactions", headers=admin_headers)
    ).json()

    assert mine, "لا قيود — الاختبار لا يقيس شيئاً"
    by_id = {row["id"]: row for row in theirs}
    for row in mine:
        other = by_id.get(row["id"])
        assert other is not None, f"قيدٌ يراه صاحبُه ولا تراه اللوحة: {row['id']}"
        # **حقلاً حقلاً** — لا مقارنةَ مفاتيحَ وحدَها: الشكلُ الثامن يفترق في
        # القيمة لا في الاسم
        assert row == other, (
            "بابان ينشران القيدَ نفسَه ويفترقان: "
            f"{ {k: (row.get(k), other.get(k)) for k in row if row.get(k) != other.get(k)} }"
        )


def test_every_multi_door_computed_payload_is_classified() -> None:
    """**ما يُنشر من بابين ويحمل حقولاً محسوبةً — يُصنَّف أو يفشل البناء.**

    والتصنيفُ نصٌّ لا سكوت: `SHARED_BUILDER` لِما وُحّد بانِيه،
    و`COMPARED` لِما يقارنه اختبار، و`SINGLE_SOURCE` لِما يُقرأ من الصفِّ كلَّه
    فلا شيءَ فيه يُنسى. **وقائمةٌ يُضاف إليها بلا سبب تصير قائمةَ أعذار**، فكلُّ
    مدخلٍ يحمل علّتَه.
    """
    from app.main import app

    schema = app.openapi()

    def refs(node, out):
        if isinstance(node, dict):
            if "$ref" in node:
                out.add(node["$ref"].split("/")[-1])
            for value in node.values():
                refs(value, out)
        elif isinstance(node, list):
            for value in node:
                refs(value, out)

    doors: dict[str, set[str]] = {}
    for path, operations in schema["paths"].items():
        for verb, operation in operations.items():
            found: set[str] = set()
            refs(operation.get("responses", {}), found)
            for name in found:
                doors.setdefault(name, set()).add(f"{verb.upper()} {path}")

    components = schema["components"]["schemas"]
    unclassified = []
    for name, routes in doors.items():
        if len(routes) < 2 or name == "HTTPValidationError":
            continue
        model = components.get(name, {})
        # **حقلٌ محسوب**: يقبل `null` وليس مطلوباً — أي أن بانياً قد يتركه
        computed = [
            field
            for field, spec in model.get("properties", {}).items()
            if field not in model.get("required", [])
            and "anyOf" in spec
            and any(part.get("type") == "null" for part in spec["anyOf"])
        ]
        if computed and name not in CLASSIFIED:
            unclassified.append((name, len(routes), computed[:4]))

    assert not unclassified, (
        "حمولاتٌ تُنشر من أكثر من باب وتحمل حقولاً محسوبةً ولم تُصنَّف — "
        "وحّد بانِيها أو قارن الردّين، ثم صنّفها بعلّتها:\n"
        + "\n".join(f"  {n} (أبواب={d}) حقول={c}" for n, d, c in unclassified)
    )


#: التصنيفُ بعلّته — والعلّةُ نصٌّ يُقرأ لا مجرّد وجودٍ في قائمة.
CLASSIFIED: dict[str, str] = {
    "InviteGoalOut": "بانٍ واحدٌ للبابين (`invite_goals._shown`): بابُ العرض الواحد لنسخةٍ منشورةٍ قبل العرضين، وبابُ القائمة لما بعدها",
    "ApproachOut": "بابان لسؤالين: مسارُ العرض قبل القبول (وفيه `awaiting_seconds` — ينتظر موافقةَ الراكب) ومسارُ الاقتراب بعده، ولا انتظارَ فيه فيبقى فارغاً",
    "CancellationFeesOut": "بانٍ واحدٌ للبابين (`cancellation_fees.read`): القراءةُ وجوابُ الحفظ دالّةٌ واحدة",
    # **«طلب قريب»** (أمرُ المالك ٢٩/١٢ ليلاً): بابُ الفتح يملأ البطاقةَ لـ`open`، وبابُ القبول يعيد الرحلةَ المقبولة
    "NearbyAlertOut": (
        "حالان لا بانيان: `open` يحمل البطاقةَ ومسافتَها ومهلتَها وصافيَها، و`accept` يحمل الرحلةَ وحدَها بعد القبول — "
        "وما سوى `open` و`accepted` حالٌ بلا بطاقةٍ بقصد (`taken` و`cancelled` و`far` و`ended`)."
    ),
    # **رحلةُ بين المدن** (0263): `cash_due` و`to_wallet` للكبتن وحدَه، وأبوابُه الخمسةُ وبابُ الراكب كلُّها من بانٍ واحد (`intercity_common.trip_out`)
    "TripOut": (
        "بانٍ واحد: `intercity_common.trip_out` ⇐ `intercity.captain_money` — وفارغان في باب الراكب بقصد"
    ),
    # ✅ بانٍ واحد — «الفئات والتسعيرة» (أمرُ المالك ١٩/١٢)
    "ChangeOut": (
        "بانٍ واحد: `services.category_board._change_out` يبني كلَّ صفِّ سجلٍّ لأبوابه الخمسة (السجلّ، والإطفاء، والإشعال، والتراجع، "
        "والقرارُ الجماعيّ) — و`actor_id` و`undo_of` و`undone_at` أعمدةٌ مخزَّنةٌ فارغُها «لم يحدث»، و`actor_name` يُملأ في السجلّ وحدَه "
        "لأنّ أبوابَ الكتابة تردّ تغييرَ من كتب الآن."
    ),
    # ✅ بانٍ واحد — نقاطُ الهدايا (أمرُ المالك ١٦/١٢ السادس)
    "app__schemas__gift_points__SettingsOut": (
        "بانٍ واحد: `routers.admin_gift_points._settings_out` يخدم بابَي القراءة والحفظ، ويقرأ الصفَّ بعد الكتابة — **و`points_per_unit` عمودٌ "
        "مخزَّن** فارغُه «لم تُضبط النسبةُ بعد» لا حسابٌ يُترك."
    ),
    "AdminProductOut": (
        "بانٍ واحد: `routers.admin_gift_points._product_out` لأبواب القائمة والإضافة والتعديل؛ و`description` و`min_captain_rating` "
        "و`denomination_id` أعمدةٌ مخزَّنةٌ فارغُها اختيارٌ لا حسابٌ يُترك."
    ),
    "OrderOut": (
        "بانٍ واحد: `routers.gift_points._order_out` لأبواب الاستبدال والقائمة؛ و`card_amount` و`card_serial` يُملآن من صفِّ البطاقة نفسِه "
        "حين للطلب بطاقة، وفارغان للهدية العينيّة في البابين معاً."
    ),
    # ✅ بانٍ واحد — تفضيلاتُ الرحلة في اللوحة (أمرُ المالك ٢٠٢٦-١٢-١٣، SPEC §١٦٦)
    "AdminTripPreferenceOut": (
        "بانٍ واحد: `routers.trip_preferences._admin_view` يخدم بابَي القراءة والحفظ (`GET`/`PUT /admin/settings/trip-preferences`)، "
        "وكلاهما يقرأ القائمةَ من `trip_preferences.options_for` بعد الكتابة — **و`label_fr` عمودٌ مخزَّن** لا يُحسب في أيٍّ منهما."
    ),
    # ✅ بانٍ واحد — بابا الدخول (التاسع/A، SPEC §١٥٤)
    "LoginResponse": (
        "بابا الدخول بالكلمة (`/auth/login`) وبالرمز (`/auth/login/otp`) يبنيان الجوابَ بالطريق نفسِه حرفاً: `UserOut.model_validate(user)` "
        "و`_issue` (`token_service.issue_token_pair`) للجلسة، أو `totp.start_challenge` للعامل الثاني — **لا حقلَ يُحسب في أحدهما دون الآخر**."
    ),
    "SignatureOut": (
        "«توقيع المالك» (§١٤٩): بابُ القراءة وبابُ الرفع يقرآن الصفَّ نفسَه بلا حساب — `updated_at` عمودٌ لا حقلٌ محسوب"
    ),
    # ✅ بانٍ واحد — إعدادُ التذكير بالوثائق (SPEC §١٤٠ و§١٤١-ب)
    "ReminderSettingsOut": (
        "بانٍ واحد: `document_reminders.settings_for` يخدم بابَي القراءة والحفظ (`GET`/`PUT /admin/document-reminders/{country}`) — "
        "والحفظُ يعيد قراءةَ الصفّ بعد الكتابة. **و`test_accounts_until` عمودٌ مخزَّن** يكتبه أوّلُ تشغيلٍ آليّ، لا يُحسب في أيٍّ منهما."
    ),
    # ✅ بانٍ واحد — قنواتُ رمز التحقّق (SPEC §١٣٧)
    "OtpChannelsOut": (
        "بانٍ واحد: `otp_channels.overview` يخدم بابَي القراءة والحفظ (`GET`/`PUT /admin/providers/otp-channels/{country}`). "
        "**و`sms` حالُ هاتف البوّابة تُقرأ لحظتَها** لا تُحسب، **وفراغُه حال**: لا عقدَ رسائل."
    ),
    # ✅ بانٍ واحد — وضعُ الثلج في الافتتاحيّة (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً)
    "SnowSettingOut": (
        "بانٍ واحد: `admin_seasonal._overview` يخدم بابَي القراءة والحفظ (`GET`/`PUT /admin/seasonal/snow`)، والحفظُ يعيد قراءةَ الصفّ "
        "بعد الكتابة. **و`starts_on`/`ends_on`/`updated_at` أعمدةٌ مخزَّنة** وفراغُها حال (بلا تاريخ، أو لا صفَّ = مطفأ) — لا يُحسب شيءٌ "
        "في أحدهما دون الآخر."
    ),
    # ✅ مصدرٌ واحد — بطاقةُ الاعتماد الاستثنائيّ (SPEC §١٢٣/٤)
    "ExceptionalOut": (
        "بانٍ واحد: `admin_exceptional._out` يخدم أبوابَه الستّة (القراءة والاعتماد والإكمال والتجميد وفكُّه والمتابعة). "
        "**و`expires_at` يُقرأ من `drivers.approval_expires_at`** لا يُحسب، **وفراغُه حال**: اعتمادٌ دائمٌ أو لا اعتمادَ استثنائيّ."
    ),
    # ✅ مصدرٌ واحد — خصمُ الكباتن (SPEC §١١٣-ب)
    "CaptainDiscountOut": (
        "بانٍ واحد: `GET` و`PUT /admin/taxo-cards/captain-discount` يقرأ `captain_cards.state` والكتابةُ تردّ القيمةَ التي حفظها `captain_cards.save_discount` نفسَها — حقلٌ واحد. "
        "**و`captain_discount_percent` فارغٌ بقصد** = «البيعُ مغلق» حتى يضبطه المالك، لا حقلٌ نسيه بانٍ."
    ),
    "SubscriptionOut": (
        "بانٍ واحد: `SubscriptionOut.from_subscription` يخدم أبوابَه الأربعة — و`custom_days` "
        "(SPEC §١١١-د/٤) عمودٌ يُقرأ من الصفّ لا يُحسب، **وفراغُه حال**: اشتراكٌ بخطّةٍ لا بأيّام"
    ),
    # ✅ بانٍ واحد — تقريبُ الأسعار وعرضُها (أمرُ المالك ٢٠٢٦-١١-١٩)
    "FareRoundingOut": (
        "بانٍ واحد: `GET` و`PUT /admin/settings/fare-rounding/{country}` كلاهما يردّ `admin_settings._fare_out` من `fare_rounding.current` "
        "أو القيمة المحفوظة نفسِها. **و`step` فارغٌ بقصد** = «بلا تقريب» (دقيق)، لا حقلٌ نسيه بانٍ."
    ),
    # ✅ مصدرٌ واحد — إعداداتُ كلِّ دولة (قرارُ المالك ٢٠٢٦-١١-١٨: صفٌّ غائبٌ أخفى عمولةَ الجزائر)
    "CommissionSettingOut": (
        "مصدرٌ واحد: `country_settings.for_every_country` يقرأ الصفَّ كلَّه في القائمة، والتعديلُ يردّ الصفَّ المكتوب نفسَه. **و`id` و`updated_at` فارغٌ حال** (قرارُ المالك ٢٠٢٦-١١-١٨): دولةٌ بلا صفٍّ تُعرض بما يسري فيها فعلاً، ولا صفَّ يُخترع بالقراءة"
    ),
    "CancellationSettingOut": (
        "مصدرٌ واحد: `country_settings.for_every_country` يقرأ الصفَّ كلَّه في القائمة، والتعديلُ يردّ الصفَّ المكتوب نفسَه. **و`updated_at` فارغٌ حال** (قرارُ المالك ٢٠٢٦-١١-١٨): دولةٌ بلا صفٍّ تُعرض بما يسري فيها فعلاً، ولا صفَّ يُخترع بالقراءة"
    ),
    "MapSettingOut": (
        "مصدرٌ واحد: `country_settings.for_every_country` يقرأ الصفَّ كلَّه في القائمة، والتعديلُ يردّ الصفَّ المكتوب نفسَه. **و`updated_at` فارغٌ حال** (قرارُ المالك ٢٠٢٦-١١-١٨): دولةٌ بلا صفٍّ تُعرض بما يسري فيها فعلاً، ولا صفَّ يُخترع بالقراءة"
    ),
    "OtpSettingOut": (
        "مصدرٌ واحد: `country_settings.for_every_country` يقرأ الصفَّ كلَّه في القائمة، والتعديلُ يردّ الصفَّ المكتوب نفسَه. **و`updated_at` فارغٌ حال** (قرارُ المالك ٢٠٢٦-١١-١٨): دولةٌ بلا صفٍّ تُعرض بما يسري فيها فعلاً، ولا صفَّ يُخترع بالقراءة"
    ),
    # ✅ بانٍ واحد — منتقي الدول (قرارُ المالك ٢٠٢٦-١١-١٨)
    "SignupCountryRow": (
        "بانٍ واحد: `admin_markets.list_signup_countries` في القائمة، والتعديلُ يردّ نداءها نفسَه، من صفِّ الدولة كلِّه. "
        "**و`visible_message` فارغٌ حال**: دولةٌ «ظاهرة» بالنصِّ الافتراضيّ أو في غير حال «ظاهرة»"
    ),
    # ✅ بانٍ واحد — سجلُّ الإصدارات (SPEC §١٠٥/٥، ٢٠٢٦-١١-١٦)
    "AppReleaseOut": (
        "بانٍ واحد: `admin_releases._out` في القائمة والإنشاء والتعديل، من صفِّ الإصدار كلِّه. "
        "**و`open_map_min_build` فارغٌ حال**: لا غلافَ تُرسم فيه الخريطةُ المفتوحة بعد"
    ),
    # ✅ بانٍ واحد — بحثُ الأماكن (SPEC §«الخرائطُ والبحثُ ببياناتٍ مفتوحة»/١١، ٢٠٢٦-١١-١٥)
    "PlaceSearchOut": (
        "بانٍ واحد: `place_search.place_search_out` في بابي الراكب واللوحة. "
        "**و`attribution_text` فارغٌ حال**: جوابٌ ليس من البيانات المفتوحة (Google أو Mapbox لهما نسبتُهما في الواجهة)"
    ),
    # ✅ بانٍ واحد — بطاقاتُ TAXO (SPEC §١٠٠-ب، ٢٠٢٦-١١-١٤)
    "CardBatchOut": (
        "بانٍ واحد: `admin_taxo_cards._batch_out` في كلِّ أبوابها (القائمةُ، وما يردّ دفعةً واحدةً عبر `_one_batch`، وقائمةُ ما يقترب انتهاؤه) من صفِّ الدفعة وأرقامها. "
        "**و`buyer_company` و`buyer_tax_number` و`invoice_number` فارغةٌ حال**: دفعةٌ ليست لشركة (§١٠٠-ب/٧)"
    ),
    "TaxoCardOut": (
        "بانٍ واحد: `admin_taxo_cards._card_out` في الأبواب الثلاثة (بطاقاتُ الدفعة والبحثُ والإلغاء)، والمصدرُ إلزاميٌّ فيه. "
        "**و`shop_name` و`issued_by_name` فارغان حال**: دفعةٌ بلا محلّ، أو مُصدِرٌ حُذف اسمُه؛ و`issued_at` وقتُ إنشاء الدفعة لا يفرغ"
    ),
    # ✅ مصدرٌ واحد — الحملات (البند ١٩، ٢٠٢٦-١١-١٠)
    "CampaignOut": (
        "مصدرٌ واحد: `CampaignOut.model_validate(row)` من صفِّ `notification_campaigns` كلِّه في الأبواب الأربعة (القائمةُ والإنشاءُ "
        "والتعديلُ والإلغاء). **و`zone_id` و`activity` فارغان حال**: حملةٌ بلا مرشِّح مدينةٍ أو حال — لا بانيَ يملؤهما فينساه آخر"
    ),
    # ✅ بانٍ واحد — طرقُ الدفع وطابورُ الماليّة بحقول دفع الجزائر (SPEC §٨٢، 2026-10-22)
    "AdminPaymentMethodOut": (
        "بانٍ واحد: `admin_payment_requests.method_admin_out` في الأبواب الأربعة (القائمةُ والإنشاءُ والتعديلُ ورمزُ QR) — من صفِّ "
        "الطريقة كلِّه. **و`account_holder_latin` و`min_amount` و`max_amount` فارغةٌ حال**: طريقةٌ بلا اسمٍ لاتينيٍّ ولا حدّين"
    ),
    "AdminPaymentRequestOut": (
        "بانٍ واحد: `admin_payment_requests._rows_out` في الأبواب الخمسة (القائمةُ والاعتمادُ والرفضُ والردُّ والإلغاء). "
        "**و`transfer_date` فارغٌ حال**: طلبُ وسيطٍ أو كاشٍ بلا تاريخ تحويل؛ و`public_ref` مشتقٌّ من المعرّف لا يفرغ"
    ),
    # ✅ بانٍ واحد — إعداداتُ بثّ الموقع (SPEC §٧٥-ج، 2026-10-13)
    "BroadcastSettingsOut": (
        "بانٍ واحد: `admin_settings._broadcast_out` في البابين (القراءةُ والتعديل) — يقرأ الصفَّ والحالَ الحيّةَ والسجلّ معاً. "
        "**و`updated_at` فارغٌ حال**: صفٌّ أُنشئ ولم يُقرأ ختمُه بعد"
    ),
    "BroadcastLiveOut": (
        "بانٍ واحد: `admin_settings._broadcast_out` نفسُه. **وفراغُ `online` و`checked_at` و`changed_at` حالٌ لا نسيان**: الطورُ "
        "الآليُّ لم يدُر بعد منذ أُعيد تشغيلُ Redis"
    ),
    # ✅ بانٍ واحد — النصُّ الفرنسيُّ للوثيقة (SPEC §٧٤-ل/١، 2026-10-13)
    "PolicyVersionOut": (
        "بانٍ واحد: `admin_policies._row` في الأبواب الأربعة (القائمةُ والإنشاءُ والنشرُ والسحب) — من صفِّ `privacy_policies` كلِّه. "
        "**و`body_fr` فارغٌ حال**: وثيقةٌ لسوقٍ لا فرنسيّةَ فيه (الأردن وليبيا)"
    ),
    # ✅ بانٍ واحد — مناطقُ التسعير (SPEC §٧٤-أ/٥، 2026-10-13)
    "PricingZonesOut": (
        "بانٍ واحد: `admin_pricing_zones._out` في الأبواب الثلاثة (القائمةُ وتعديلُ المنطقة وجدولُها) — يعيد المناطقَ كلَّها بعد الكتابة. "
        "**و`attribution` فارغٌ حال**: سوقٌ لا ملفَّ حدودٍ له في الشجرة (فلا مناطقَ ولا مصدرَ يُسند)"
    ),
    # ✅ بانٍ واحد — سحبُ الكابتن الجزائريّ (SPEC §٧٣-هـ المرحلة ٤، 2026-10-11)
    "WithdrawalOut": (
        "بانٍ واحد: `WithdrawalOut.model_validate(request)` من صفِّ `withdrawal_requests` في الأبواب الخمسة (طلبُ الكابتن وقائمتُه، "
        "واعتمادُ اللوحة ورفضُها وتعليمُ الدفع). **وفراغُ `payout_account` و`payout_holder` حالٌ لا نسيان**: طلبٌ أردنيٌّ أو ليبيٌّ "
        "(كليك والبنكُ بلا وجهةٍ هنا)، أو كاشٌ من المكتب"
    ),
    # ✅ بانٍ واحد — فئاتُ الرحلة (SPEC §٦٧، 2026-10-10)
    "VehicleOut": (
        "بانٍ واحد: `VehicleOut.model_validate(vehicle)` من صفِّ `vehicles` في كلِّ باب (`from_attributes`). **وفراغُ `body_type` و`fuel` "
        "و`seats` حالٌ لا نسيان**: مركبةٌ لم يراجع المشرفُ صفاتِها — وفارغةً لا تستوفي شرطَ فئةٍ جديدة (§٦٧-ج/٥)"
    ),
    "RideCategoryOut": (
        "بانٍ واحد: `RideCategoryOut.model_validate(row)` من صفِّ `ride_categories` في الأبواب الثلاثة. **و`description` فارغٌ حال**: "
        "فئةٌ بلا وصف"
    ),
    "CategoryAccessOut": (
        "بانٍ واحد: `admin_categories.list_access` — و`PUT …/access` يعيده هو بعينه بعد الكتابة. **والاسمُ والرقمُ فارغان حال**: "
        "حسابٌ مُحي اسمُه"
    ),
    # ✅ بانٍ واحد — أماكنُ الخريطة (SPEC §٧١-د، 2026-10-09)
    "MapPlaceOut": (
        "بانٍ واحد: `routers/map_places._out` يخدم ما يُرسم (`GET /map-places`) وما يُبحث (`/map-places/search`) من "
        "`map_places.Spot` نفسِه. **و`distance_m` فارغٌ حالٌ لا نسيان**: لا نقطةَ بحثٍ في الرسم، ولا في بحثٍ بلا موقع"
    ),
    # ✅ بانٍ واحد — محادثةُ الرحلة ومكالمتُها (SPEC §٦٦، 2026-10-08)
    "RideCallOut": (
        "بانٍ واحد: `RideCallOut.of` يخدم أبوابَ المكالمة الخمسة (الحال والرفض والإنهاء والإقرار والتسجيل) "
        "وسطرَ `active_call` في المحادثة. **و`null` حالٌ لا نسيان**: لم يُردّ عليها بعد، أو لم تنتهِ"
    ),
    "AdminChatReportOut": (
        "بانٍ واحد: `AdminChatReportOut.of` من صفِّ `trip_chat._report_rows` نفسِه — يخدم القائمةَ وبابَ المعالجة. "
        "و`handled_*` فارغةٌ لبلاغٍ مفتوح، و`reporter_*` لمُبلِّغٍ حُذف حسابُه"
    ),
    # ✅ بانٍ واحد
    "CliqClaimOut": (
        "بانٍ واحد: `cliq_claims.claim_row` يخدم الأربعة — القائمتين "
        "والتأكيدَ والرفض. **ويجلب الدافعَ بنفسه** فلا يعتمد على ترتيب "
        "المستدعي، وقد سقط مرّتين حين اعتمد عليه (`MissingGreenlet`)"
    ),
    "VerificationCampaignOut": (
        "بانٍ واحد: `admin_verification_campaigns._out` يخدم الأبوابَ الأربعة "
        "كلَّها — القراءةَ والإنشاءَ والإطلاقَ والإلغاء. و`scope_size` "
        "والعدّاداتُ تُحسب فيه وحدَه، **فلا بابَ يملؤها وينساها آخر**"
    ),
    "SubscriptionPlanOut": "بانٍ واحد: `subscriptions._plans_with_offers` يخدم /plans و/me",
    "WalletTransactionOut": "بانٍ واحد: `commission_view.rows_with_percent` يخدم بابَي الكشف",
    # ✅ بانٍ واحد — مسارُ Chargily بعد مراجعة المالك (SPEC §٧٦-ع/٢، 2026-10-17)
    "MyPaymentRequestOut": (
        "بانٍ واحد: `routers/payment_requests.mine_out` في الأبواب كلِّها (قائمتي والإلغاءُ والسؤالُ وصفحةُ الوسيط). **وفراغُ "
        "`gateway_name` و`plan_id` حال**: طريقةٌ يدويّة بلا وسيط، وشحنٌ بلا خطّة"
    ),
    "PaymentCheckoutOut": (
        "بانٍ واحد: `routers/payment_requests.checkout_out` لفتح صفحة الوسيط واستئنافها. **وفراغُ الرسوم حال**: TAXO تحملها"
    ),
    "NearbyDriverOut": (
        "بانٍ واحد: `NearbyDriverOut.of` يخدم بابَي REST ومقبسَ `nearby_drivers` — "
        "و`skin` هو الحقلُ الذي أوجب التصنيف، وغيابُه ليس نسياناً بل حالةٌ واحدةٌ "
        "مسمّاة (لا بديلَ منشورٌ في الكتالوج) تقع على الجميع سواءً، فلا يُقاس فرق"
    ),
    # ✅ بانٍ واحد (تُبع 2026-08-30)
    "DebtClaimOut": (
        "بانٍ واحد: `cliq_debts.claim_out` يخدم أبوابَها الأربعة — بابَي الكابتن "
        "وبابَي اللوحة. **وكان بابا اللوحة يتركان `qr_url` و`alias` فارغَين** "
        "فيقرأ المشرفُ مطالبةً بلا حسابٍ ولا رمز، ولا شيءَ يفشل — فوُحِّد"
    ),
    "CliqSubscriptionOut": (
        "بانٍ واحد: `cliq_subscriptions.claim_out` يخدم بابَي الفتح والقائمة "
        "(وُحِّد 2026-08-30). **وكان بابُ القائمة يكتب `qr_url=None` نصّاً** — "
        "فيرى الكابتنُ الباركودَ لحظةَ الفتح ولا يراه إن عاد من قائمته، وشاشتُه "
        "تقول «لم يُرفع الرمزُ بعد» وهو مرفوع"
    ),
    "PaymentSettingOut": (
        "مصدرٌ واحد: أبوابُه الثلاثةُ كلُّها `PaymentSettingOut.model_validate(row)` "
        "— **الصفُّ كلُّه لا حقولٌ تُملأ بيد**، فلا شيءَ فيه يُنسى في بابٍ ويُذكر "
        "في آخر. و`cliq_alias` و`cliq_qr_path` و`driver_debt_ceiling` أعمدةٌ تُقرأ"
    ),
    "AdminServiceTileOut": (
        "مصدرٌ واحد: أبوابُه الثلاثةُ (القائمة والإنشاء والتعديل) كلُّها "
        "`AdminServiceTileOut.model_validate(row)` — **الصفُّ كلُّه لا حقولٌ "
        "تُملأ بيد**. و`subtitle` و`destination` و`new_until` أعمدةٌ تُقرأ، "
        "**و`null` فيها حالٌ مقصودةٌ لا نسيان**: «قريباً» بلا مقصدٍ عن قصد، "
        "وبلاطةٌ بلا مدّةِ «جديد» ليست جديدةً — والقيدُ في القاعدة يمنع "
        "الفعّالةَ بلا مقصد، فالفراغُ محروسٌ لا مُهمَل"
    ),
    "AdminPromoBannerOut": (
        "مصدرٌ واحد: أبوابُه الثلاثةُ كلُّها `model_validate(row)` من صفِّ "
        "`promo_banners`. و`body` و`icon` و`link` أعمدةٌ تُقرأ — **و`link` "
        "فراغُه محروسٌ بقيدٍ**: `link_kind='none'` أو عنوانٌ مبنيّ، فلا "
        "لافتةَ تفتح شاشةً لا وجودَ لها"
    ),
    "AdminDebtOut": (
        "مصدرٌ واحد: كلُّ حقوله من `driver_debts` وصاحبِه في ضمٍّ واحد، "
        "و`driver_phone` و`ride_id` عمودان يُقرآن لا يُحسبان. **وبابان لا "
        "يفترقان**: القائمةُ والشطبُ يبنيانه ببانٍ واحد (`admin_users._debt_out`، "
        "وُحِّد 2026-10-08 مع `driver_is_test`) من الصفِّ نفسِه بعد التغيير"
    ),
    # ✅ يقارنه اختبار
    "LaunchCampaignOut": "بانٍ واحد: `launch_campaign.view` يخدم بابَي اللوحة (GET/PATCH) وبابَ الكابتن؛ وحقولُ الكابتن فارغةٌ في اللوحة بقصد (لا كابتن)",
    "PromoCodeOut": "بانٍ واحد: `admin_promo._out` يخدم الإنشاءَ والتعديلَ والقائمة؛ و`points_per_ride` عمودٌ في الصفّ يُنقل كما هو",
    "RideOut": "تقارنه `test_ws.py` و`test_rides.py` عبر أبوابه، و`from_ride` بانيه الوحيد",
    # ✅ مصدرٌ واحد: كلُّ حقوله من الصفِّ نفسِه، فلا شيءَ «يُملأ» ليُنسى
    "UserOut": "من صفِّ `users` كلُّه — لا حقلَ يحسبه راوتر",
    "WhatsAppSessionOut": "من `/status` البوابة كلِّه عبر `session.describe`",
    "ChallengeResponse": "يبنيه `verification.challenge` وحدَه",
    "TotpStatusOut": "يبنيه `totp.status_for` وحدَه",
    "RidePaymentsOut": "يبنيه `payments.summary_for` وحدَه",
    "BadgeOut": "من صفِّ `driver_badges` كلِّه",
    "BookingOut": "من صفِّ `ride_bookings` كلِّه",
    "RouteLineOut": "من `rides.route_polyline` وحدَه",
    "GrantOut": "من صفِّ المنح كلِّه",
    "MissionOut": "يبنيه `levels.missions_for` وحدَه",
    "ReferralSettingsOut": "من صفِّ `referral_settings` كلِّه",
    # ✅ بانٍ واحد — «تقييمك يهمّنا» (SPEC §١٦٢)
    "AppRatingSettingsOut": (
        "بانٍ واحد: `admin_app_rating._settings` يخدم بابَي القراءة والحفظ (`GET`/`PUT /admin/app-rating/settings`)، والحفظُ يعيد "
        "قراءةَ الصفّ بعد الكتابة — **و`updated_at` عمودٌ مخزَّن** لا حقلٌ يُحسب."
    ),
    # ✅ بانٍ واحد — «تابعنا» (SPEC §١٦٣)
    "SocialLinkOut": (
        "بانٍ واحد: `services/social_links.shape(row)` يخدم أبوابَ اللوحة الأربعة (القائمة والإضافة والتعديل والترتيب)، وكلُّها تعيد "
        "قراءةَ الصفّ بعد الكتابة — **و`updated_at` عمودٌ مخزَّن** لا حقلٌ يُحسب."
    ),
    "AdminFeedbackOut": (
        "بانٍ واحد: `admin_feedback._out(FeedbackRow)` يخدم القائمةَ و«عولجت» و«قيد المعالجة» و«الردّ» — والأبوابُ الثلاثةُ للصفِّ الواحد "
        "تبني `FeedbackRow` بالطريق نفسِه (الصفُّ واسمُ مرسله ورقمُه من `users`)، **و`app_version` عمودٌ مخزَّن** من الهاتف لا يُحسب."
    ),
    # ✅ من الصفِّ كلِّه — التسعيرةُ الليليّة (SPEC §١٦٨)
    "PricingRuleOut": (
        "من صفِّ `pricing_rules` كلِّه: الأبوابُ الثلاثة (`GET`/`POST /admin/settings/pricing` و`PATCH …/{rule_id}`) تبنيه "
        "بـ`PricingRuleOut.model_validate(rule)` وحدَه — **و`night_*` أعمدةٌ مخزَّنة** (الترحيلة 0230) فارغُها «سعرُ النهار»، لا حقولٌ تُحسب."
    ),
    # ✅ بانٍ واحد — «متجر المركبات» وقسمُ «التأثيرات» (أمرا المالك ١٦/١٢)
    "AdminSkinOut": (
        "بانٍ واحد: `admin_vehicle_skins._rows` يخدم القائمةَ والإنشاءَ والتعديلَ ورفعَي الرسم — كلُّ بابٍ يبني الكتالوجَ كلَّه ثمّ يأخذ صفَّه "
        "منه. **و`collection_tier` و`map_effect` و`perk` و`badge` و`kind` أعمدةٌ مخزَّنة** (0234/0235) فارغُها «سيارةٌ قديمة» أو «بلا تأثير»."
    ),
    "FounderCarOut": (
        "بانٍ واحد: `vehicle_skins.founder_car_for` يخدم `GET /vehicle-skins/founder-car` و`POST …/claim` — **وفراغُ `number` "
        "و`claimed_skin_id` حال**: كابتنٌ ليس مؤسِّساً، أو مؤسِّسٌ لم يطلب سيارتَه بعد."
    ),
}
