"""إعداد Celery ومهامه الدورية (SPEC القسم 2/8).

**ما يدخل هنا وما لا يدخل**: Celery لما يحتمل التأجيل — انتهاء الاشتراكات
والإشعارات والتقارير. توزيعُ الرحلة ليس منها: تفاعليٌّ بمقياس الثواني والراكبُ
ينتظر على الشاشة، فمكانه مهمةُ asyncio داخل عملية التطبيق (`services/dispatch`).

الوسيط Redis نفسه الذي يحمل الحضور والعروض: بنيةٌ تحتية واحدة أقل مما يُدار
ويُراقَب، والمهام هنا قليلة وخفيفة.

**عملية العامل ليست عملية التطبيق**، فلا حلقة أحداث تعمل فيها أصلاً. `run_async`
يفتح حلقةً واحدة لكل عملية ويُبقيها: مجمّع اتصالات asyncpg يرتبط بالحلقة التي
فُتح فيها، فحلقةٌ جديدة لكل مهمة تترك خلفها اتصالات لا يملكها أحد.
"""

from __future__ import annotations

import asyncio
from collections.abc import Coroutine
from pathlib import Path
from typing import Any

from celery import Celery, bootsteps
from celery.signals import worker_process_init
from celery.schedules import crontab

from app.core.config import settings
# **مراقبةُ كتابات الإعداد في العامل أيضاً** (أمرُ المالك ٢٠/١٢ أ٣) — مهمّةٌ تكتب جدولاً يقرؤه `/config` ترفع نسختَه كالخادم
from app.services import public_config_cache  # noqa: F401

# دورة الكنس. أقصر من نافذة تنبيه الـ 24 ساعة بكثير فلا يضيع تنبيه، وأطول من
# أن تُثقل القاعدة. تعليم المنتهي ليس سباقاً مع الوقت أصلاً: الأهلية تُقرأ
# بالساعة في التوزيع، فمرورُ المهمة يُصلح الجدول لا يحرس المال.
SWEEP_INTERVAL_SECONDS = 300

# دورة إرسال الحملات (المرحلة 8). دقيقةٌ واحدة: الحملة تُجدول بدقةِ الدقيقة،
# ودورةٌ أطول تجعل «أرسلها الثامنة» تعني «بين الثامنة والثامنة وخمس دقائق».
# والدورة رخيصة حين لا حملة مستحقة — استعلامٌ واحد على فهرس الحالة والموعد.
CAMPAIGN_INTERVAL_SECONDS = 60

# دورة كنس مهل تأكيد كليك (القسم 6.2/6). خمسُ دقائق كدورة الاشتراكات: المهلة
# نفسها بالساعات، فدقّةُ الدقيقة لا تشتري شيئاً — والتأخرُ خمس دقائق في فتح
# نزاعٍ أهونُ من استعلامٍ كل دقيقة على جدول الدفعات.
STOP_WAIT_INTERVAL_SECONDS = 60.0
VERIFICATION_CAMPAIGN_INTERVAL_SECONDS = 900
CLIQ_SWEEP_INTERVAL_SECONDS = 300
GATEWAY_CHECKOUT_SWEEP_SECONDS = 900
#: **تسويةُ دفعات الوسيط وفحصُ صحّته** (SPEC §٨٢-أ/٥ و٦) — «every few minutes»: كلَّ دقيقتين
GATEWAY_RECONCILE_SECONDS = 120
BROADCAST_TICK_SECONDS = 30  # = broadcast.TICK_SECONDS — يُختبر تساويهما (test_broadcast.py)

# دورةُ مكافآت الإحالة (المرحلة 12-ح). عشرُ دقائق: الاستحقاقُ يقع بإكمال رحلةٍ
# أو باعتماد حساب، وكلاهما لا ينتظره أحدٌ على شاشة — ومكافأةٌ تصل بعد عشر دقائق
# مكافأةٌ وصلت. والدورةُ رخيصةٌ حين لا مستحقّ: استعلامٌ واحدٌ على فهرس
# `rewarded_at IS NULL`
REFERRAL_INTERVAL_SECONDS = 600

# كنسُ الطلبات المعلّقة (المرحلة 12، الصيانة). عشرُ دقائق: مهلةُ إعادة السؤال
# عشرون دقيقة، فدورةٌ أسرعُ لا تجد ما تسأل عنه — ودورةٌ أبطأُ تُطيل حبسَ راكبٍ
# دفعتُه المعلّقة تحجز أجرةَ رحلته
ORDER_SWEEP_INTERVAL_SECONDS = 600

# تقليمُ صندوق الوارد. **يوميّاً لا كلَّ دقيقة**: مدةُ الحفظ تسعون يوماً، وما
# يتجاوزها في يومٍ يُحذف في دورةٍ واحدة. والدفعةُ مسقوفةٌ فالأولى بعد التشغيل
# تأخذ أياماً — وذلك مقصودٌ لا عجز. **وبساعةٍ ثابتة** (02:05 UTC) كأخواتها أدناه
NOTIFICATION_TRIM_SCHEDULE = crontab(hour=2, minute=5)

# دورةُ الرحلات المجدولة (المرحلة 12-ط). **دقيقةٌ واحدة**: الموعدُ بالدقيقة،
# ودورةٌ أطول تجعل «حجزَ السابعة» يعني «بين السابعة وبعدها بخمس» — ومن حجز
# موعدَ طائرةٍ لا يقبل ذلك. والدورةُ رخيصةٌ حين لا مستحقّ: استعلامٌ على فهرسٍ جزئي
BOOKING_INTERVAL_SECONDS = 60

# دورةُ رسوم الإلغاء (`design/CANCELLATION-FEE.md`). عشرُ دقائق كالسلف: مهلةُ
# الحامل بالساعات ومدّةُ الدَّين بالأيام، فدقّةُ الدقيقة لا تشتري شيئاً — ولا
# ينتظرها **رفعُ** المنع، فهو يقع في مسار الشحن نفسِه
CANCELLATION_INTERVAL_SECONDS = 600

# دورةُ مراقبة جلسة واتساب الذاتية. **دقيقةٌ واحدة**: الجلسةُ حين تسقط توقف
# تسجيلَ المستخدمين الجدد كلَّهم، والفرقُ بين دقيقةٍ وخمسٍ هو أربعُ دقائقَ من
# بابٍ مغلقٍ لا يعلم به أحد
WHATSAPP_WATCH_INTERVAL_SECONDS = 60

#: **إشعاراتُ المالك** (SPEC §٨١) — ما وقع يصل في ثوانٍ
ADMIN_ALERTS_INTERVAL_SECONDS = 5.0

celery_app = Celery(
    "taxo",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=[
        "app.tasks.notifications",
        "app.tasks.weekly_digest",
        "app.tasks.quality",
        "app.tasks.founders",
        "app.tasks.offers",
        "app.tasks.surcharges",
        "app.tasks.savings",
        "app.tasks.cosmetic_gifts",
        "app.tasks.rider_packages",
        "app.tasks.server_billing",
        "app.tasks.pickup_spots",
        "app.tasks.driver_goals",
        "app.tasks.points_launch",
        "app.tasks.loyalty",
        "app.tasks.gift_points",
        "app.tasks.bookings",
        "app.tasks.maintenance",
        "app.tasks.payments",
        "app.tasks.uptime",
        "app.tasks.advances",
        "app.tasks.backups",
        "app.tasks.pauses",
        "app.tasks.cancellation",
        "app.tasks.levels",
        "app.tasks.referrals",
        "app.tasks.stops",
        "app.tasks.subscriptions",
        "app.tasks.document_expiry",
        "app.tasks.whatsapp",
        "app.tasks.verification_campaign",
        "app.tasks.error_reports",
        "app.tasks.accounts",
        "app.tasks.ride_for_other",
        "app.tasks.guarantees",
        "app.tasks.commute",
        "app.tasks.intercity",
        "app.tasks.activity",
        "app.tasks.cashback",
        "app.tasks.unconfirmed_payments",
        "app.tasks.trip_comms",
        "app.tasks.delivery",
        "app.tasks.broadcast",
        "app.tasks.capacity",
        "app.tasks.admin_alerts",
        "app.tasks.facebook",
        "app.tasks.site_stats",
        "app.tasks.signup_countries",
        "app.tasks.traffic",
        "app.tasks.live_heat",
        "app.tasks.demand_stats",
        "app.tasks.trip_invoices",
        "app.tasks.document_reminders",
    ],
)

celery_app.conf.update(
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    # مهمةٌ عالقة على نداءٍ خارجي لا تُبقي العامل مشغولاً إلى الأبد
    task_time_limit=300,
    task_soft_time_limit=240,
    beat_schedule={
        # **الازدحامُ المجهول** (أمرُ المالك ١٨/١١ السابع ٣-٢) — يجمع ويمحو العيّنات كلَّ خمس دقائق
        "aggregate-traffic": {
            "task": "app.tasks.traffic.aggregate_traffic",
            "schedule": 300.0,
        },
        # **الوصولُ من الخارج كلَّ دقيقة** (`services/uptime.py`) — والإشعارُ بعد دقيقتين من السقوط
        "uptime-probe": {
            "task": "app.tasks.uptime.probe_public_urls",
            "schedule": 60.0,
        },
        "sweep-subscriptions": {
            "task": "app.tasks.subscriptions.sweep_subscriptions",
            "schedule": SWEEP_INTERVAL_SECONDS,
        },
        "dispatch-campaigns": {
            "task": "app.tasks.notifications.dispatch_campaigns",
            "schedule": CAMPAIGN_INTERVAL_SECONDS,
        },
        # **حملةُ تأكيد الأرقام** (قرارُ المالك 2026-08-31): المهلُ أيامٌ
        # والتذكيراتُ يوميّةٌ الحبّة، **فربعُ ساعةٍ سخيّ** — والدقّةُ التي
        # تُطلب هنا دقّةُ يومٍ لا دقيقة. **وأثقلُ ما تفعله دفعةُ مئتين**،
        # فدورةٌ كلَّ دقيقةٍ تكرّر مسحاً لا جديدَ فيه.
        "sweep-verification-campaign": {
            "task": "tasks.verification_campaign.sweep",
            "schedule": VERIFICATION_CAMPAIGN_INTERVAL_SECONDS,
        },
        "sweep-cliq-confirmations": {
            "task": "app.tasks.payments.sweep_cliq_confirmations",
            "schedule": CLIQ_SWEEP_INTERVAL_SECONDS,
        },
        # **صفحاتُ الوسيط بمهلة ٢٤ ساعة** (§٧٤-ي/٥) — فربعُ ساعةٍ سخيّ، ودورةٌ لا جديدَ فيها تسأل الوسيطَ عن لا شيء
        # **الطورُ الآليُّ لبثّ الموقع** (§٧٥-ج): نصفُ دقيقةٍ يكفي — الصعودُ فوريٌّ عند الدورة، والنزولُ يشترط خمسَ دقائق أصلاً
        "broadcast-tick": {
            "task": "app.tasks.broadcast.tick",
            "schedule": float(BROADCAST_TICK_SECONDS),
        },
        # **إنذارُ السعة** (SPEC §٧٦/٢): كلَّ دقيقةٍ يُعدّ المتّصلون — والإشعارُ مرّةً كلَّ نصف ساعةٍ ما دام العددُ فوق العتبة
        "capacity-check": {
            "task": "app.tasks.capacity.check",
            "schedule": 60.0,
        },
        "expire-gateway-checkouts": {
            "task": "app.tasks.payments.expire_gateway_checkouts",
            "schedule": GATEWAY_CHECKOUT_SWEEP_SECONDS,
        },
        "reconcile-gateway-payments": {
            "task": "app.tasks.payments.reconcile_gateway_payments",
            "schedule": GATEWAY_RECONCILE_SECONDS,
        },
        # **المطابقةُ اليوميّة** (SPEC §٨٧/٣) — يومٌ بنافذة يومين، فدفعةُ الليل تُرى ولو حُسمت بعد منتصفه.
        # **ساعةٌ ثابتةٌ لا فترةُ ٢٤ ساعة** (قِيس ٢٠٢٦-١٠-٢٩): الفترةُ تبدأ من إقلاع beat وكلُّ رفعٍ يعيده — فثلاثُ رفعاتٍ في يومٍ
        # تركت الجدولَ فارغاً ولم تجرِ مطابقةٌ واحدة. 00:17 UTC = 01:17 في الجزائر، بعد منتصف ليل الأسواق الثلاثة
        # **درجةُ الجودة** (البند ٣) — يوميّاً 01:30 UTC، بعد منتصف ليل السوقين
        # **ذكرى المؤسِّس** (§١٤٤/٩) — 21:10 UTC = 00:10 عمّان؛ والخدمةُ ترسل يومَ ١/١ وحدَه ومرّةً في السنة
        # **الذروةُ كلَّ دقيقة والطقسُ كلَّ ربع ساعة** (§١٤٥) — لا يفعلان شيئاً والمفاتيحُ مطفأة
        "surcharge-peak": {
            "task": "app.tasks.surcharges.peak",
            "schedule": 60.0,
        },
        "surcharge-weather": {
            "task": "app.tasks.surcharges.weather",
            "schedule": 900.0,
        },
        # **تذكيراتُ السيّارة** (§١٤٦) — كلَّ ساعة، وكلُّ تذكيرٍ مرّةً واحدة
        "savings-car-reminders": {
            "task": "app.tasks.savings.car_reminders",
            "schedule": 3600.0,
        },
        # **باقاتُ الكيلومترات** (§١٦٧): تذكيرُ التجديد قبل يوم، والانتهاءُ والتجديدُ والترحيل — كلَّ ربع ساعة
        "rider-packages-cycle": {
            "task": "app.tasks.rider_packages.cycle",
            "schedule": 900.0,
        },
        # **خسارةُ باقةٍ فعليّةٌ في أسبوع** (أمرُ المالك ١٤/١٢ مساءً، البند ٢) — السبت 06:15 UTC = 09:15 عمّان، بعد أسبوعٍ ينتهي بالجمعة
        "rider-packages-week-losses": {
            "task": "app.tasks.rider_packages.week_losses",
            "schedule": crontab(day_of_week="sat", hour=6, minute=15),
        },
        # **موعدُ دفع الخادم** (أمرُ المالك ١٥/١٢ الثاني، ٦) — 06:00 UTC = 09:00 عمّان، مرّةً في اليوم
        "server-billing-check": {
            "task": "app.tasks.server_billing.check",
            "schedule": crontab(hour=6, minute=0),
        },
        "founder-anniversary": {
            "task": "app.tasks.founders.anniversary",
            "schedule": crontab(hour=21, minute=10),
        },
        "score-drivers-daily": {
            "task": "app.tasks.quality.score_drivers",
            "schedule": crontab(hour=1, minute=30),
        },
        # **خلايا الالتقاط** (البند ١١) — كلَّ ليلةٍ من الرحلات المكتملة آخرَ ٩٠ يوماً
        "pickup-spots-nightly": {
            "task": "app.tasks.pickup_spots.rebuild",
            "schedule": crontab(hour=2, minute=10),
        },
        # **أهدافُ الكبتن** (البند ١٦) — كلَّ عشر دقائق، ومطفأً لا يصرف شيئاً
        "driver-goals-sweep": {
            "task": "app.tasks.driver_goals.sweep",
            "schedule": 600.0,
        },
        # **نقاطُ الالتزام وحملةُ الإطلاق** (§١١٤) — كلَّ عشر دقائق، ومطفأتين لا تكتبان شيئاً
        "commitment-sweep": {
            "task": "app.tasks.points_launch.commitment_sweep",
            "schedule": 600.0,
        },
        "launch-campaign-sweep": {
            "task": "app.tasks.points_launch.campaign_sweep",
            "schedule": 600.0,
        },
        # **نقاطُ الولاء** (البند ١٤) — المكتملةُ تكسب كلَّ عشر دقائق، مطفأً لا شيء
        "loyalty-sweep": {
            "task": "app.tasks.loyalty.sweep",
            "schedule": 600.0,
        },
        # **نقاطُ الهدايا** (أمرُ المالك ١٦/١٢ السادس) — الكسبُ والدمجُ والانتهاءُ والتنبيه كلَّ عشر دقائق؛ مطفأً لا شيء
        "gift-points-sweep": {
            "task": "app.tasks.gift_points.sweep",
            "schedule": 600.0,
        },
        # **ملخّصُ أسبوع الكبتن** (البند ١٧، ٢٠٢٦-١١-١٠) — السبت 06:00 UTC = 09:00 عمّان · 07:00 الجزائر، بعد أسبوعٍ ينتهي بالجمعة
        "send-weekly-digest": {
            "task": "app.tasks.weekly_digest.send_weekly_digest",
            "schedule": crontab(day_of_week="sat", hour=6, minute=0),
        },
        # **كابتنُ الأسبوع** (لوحةُ العروض ١٢/١٢) — الأحد 05:30 UTC = 08:30 عمّان، بعد أسبوعٍ (الأحد–السبت) انتهى
        "offers-captain-of-week": {
            "task": "app.tasks.offers.captain_of_week",
            "schedule": crontab(day_of_week="sun", hour=5, minute=30),
        },
        "reconcile-gateways-daily": {
            "task": "app.tasks.payments.reconcile_gateways_daily",
            "schedule": crontab(hour=0, minute=17),
        },
        # **مراقبةُ SofizPay** (§٨٧/٤) — عشرون ثانيةً كـ`check_interval` في الـSDK؛ ولا نداءَ حين لا عقدَ ولا طريقةَ مفعَّلة
        "watch-sofizpay": {
            "task": "app.tasks.payments.watch_sofizpay",
            "schedule": 20.0,
        },
        # كل دقيقة: السقفُ يُقاس بالدقائق، ودورةٌ كل خمسٍ تجعل تنبيهاً عن
        # تجاوزٍ يصل بعد خمس دقائق من وقوعه — والراكب واقفٌ يقرأ عدّاده
        "sweep-stop-waiting": {
            "task": "app.tasks.stops.sweep_stop_waiting",
            "schedule": STOP_WAIT_INTERVAL_SECONDS,
        },
        # السلف (البند ١٥): الإيقافُ بانقضاء المهلة وتنبيهُ اقترابها. وكلُّ
        # عشر دقائق تكفي — المهلةُ أيامٌ لا دقائق، ورفعُ الإيقاف لا ينتظر هذه
        # الدورة أصلاً بل يقع في مسار السداد نفسِه
        # **حذفُ الحسابات بعد المهلة** (SPEC §59-د): المهلةُ ثلاثون يوماً، فساعةٌ
        # دقّةٌ كافية — ومن حلّ موعدُه ينتظر ساعةً على الأكثر
        "anonymize-due-accounts": {
            "task": "app.tasks.accounts.anonymize_due",
            "schedule": 3600.0,
        },
        "sweep-advances": {
            "task": "app.tasks.advances.sweep_advances",
            "schedule": 600.0,
        },
        "pay-referral-rewards": {
            "task": "app.tasks.referrals.pay_referral_rewards",
            "schedule": REFERRAL_INTERVAL_SECONDS,
        },
        # **كلَّ ربع ساعةٍ تسأل عن الموعد** (خطةُ النسخ §٣): الموعدُ بيانٌ في
        # القاعدة والدورةُ ثابتةٌ في الكود — و`cron` النظام مرفوضٌ لأنه مصدرُ
        # حقيقةٍ ثانٍ للموعد يفترق عن اللوحة أوّلَ تعديل
        # **كلَّ دقيقة كسقف المحطات** — والتنبيهُ يُنبِّه ولا يُنهي رحلة
        "sweep-pause-limits": {
            "task": "app.tasks.pauses.sweep_pause_limits",
            "schedule": 60.0,
        },
        # **يوميّاً**: العتبةُ ثلاثون يوماً (2026-09-20)، ودورةٌ أسرعُ لا تجد ما تحذف.
        # **والمهامُّ اليوميّةُ كلُّها بساعةٍ ثابتة** (قِيس ٢٠٢٦-١٠-٢٩): فترةُ ٨٦٤٠٠ ثانيةٍ تُعدّ من إقلاع beat، وكلُّ رفعٍ
        # يعيده — فمن يرفع كلَّ يومٍ لا تجري مهمّتُه اليوميّةُ أبداً. ويحرسه `tests/test_beat_daily_fixed_hour.py`
        "sweep-error-reports": {
            "task": "app.tasks.error_reports.sweep_error_reports",
            "schedule": crontab(hour=1, minute=5),
        },
        # **أرقامُ «أعلمني» بعد ١٢ شهراً** — وعدُ سياسة الخصوصيّة المنشور (١٨/١١)، يوميّاً بساعةٍ ثابتة
        "sweep-launch-interests": {
            "task": "app.tasks.signup_countries.sweep_launch_interests",
            "schedule": crontab(hour=1, minute=15),
        },
        "run-due-backup": {
            "task": "app.tasks.backups.run_due_backup",
            "schedule": 900.0,
        },
        # **كلَّ ساعة** (قرارُ المالك ٥): المستوى حكمٌ على أداء شهرٍ كامل، ودورةٌ
        # أسرعُ تُعيد حسابَ ألفِ صفٍّ لتغيّرٍ لا يراه أحد
        # **إشعاراتُ المالك** (SPEC §٨١): **كلَّ خمس ثوانٍ** — ما وقع يصل الهاتفَ في ثوانٍ، والدورةُ الفارغةُ طولُ قائمةٍ لا غير
        "drain-admin-alerts": {
            "task": "app.tasks.admin_alerts.drain_admin_alerts",
            "schedule": ADMIN_ALERTS_INTERVAL_SECONDS,
        },
        "trim-admin-alerts": {
            "task": "app.tasks.admin_alerts.trim_admin_alerts",
            "schedule": crontab(hour=1, minute=25),
        },
        # **الرحلاتُ العالقة** (أمرُ المالك ١٣/١٢، ٣/ج) — إشعارٌ للطاقم، واحدٌ لكلِّ رحلة
        "watch-stuck-rides": {
            "task": "app.tasks.admin_alerts.watch_stuck_rides",
            "schedule": 600.0,
        },
        # **الطلباتُ الماليّةُ المتروكة** (إضافةُ المالك ١٨/١٢) — مدّتُها من `payment_settings.finance_stale_hours` لكلِّ دولة
        "watch-stale-finance": {
            "task": "app.tasks.admin_alerts.watch_stale_finance",
            "schedule": 600.0,
        },
        "reevaluate-driver-levels": {
            "task": "app.tasks.levels.reevaluate_driver_levels",
            "schedule": 3600.0,
        },
        "sweep-provider-orders": {
            "task": "app.tasks.maintenance.sweep_provider_orders",
            "schedule": ORDER_SWEEP_INTERVAL_SECONDS,
        },
        "run-due-bookings": {
            "task": "app.tasks.bookings.run_due_bookings",
            "schedule": BOOKING_INTERVAL_SECONDS,
        },
        # **كنسُ ملفاتِ الوثائق اليتيمة** — أسبوعياً لا يومياً: لا مسارَ حذفٍ
        # للكبتن اليوم، واليتيمُ يقع باستبدالٍ انقطع بين الملفِّ والصفّ. ومسحُ
        # مجلدٍ فيه آلافُ الملفات عملٌ لا يُكرَّر بلا سبب
        # **مرّةً في اليوم لا كلَّ دقيقة** (البند ج): العتبةُ يومٌ لا لحظة،
        # ودورةٌ كلَّ دقيقةٍ تسأل القاعدةَ ١٤٤٠ مرّةً عن سؤالٍ جوابُه يتغيّر
        # مرّةً. **والساعةُ 02:30 UTC = 05:30 بعمّان** — بعد منتصف ليل السوقين
        # بساعاتٍ، فيقع التعليقُ في يومه لا قبله.
        "sweep-document-expiry": {
            "task": "app.tasks.document_expiry.sweep_document_expiry",
            "schedule": crontab(hour=2, minute=30),
        },
        # **محوُ الراكب الفعليّ بعد ٣٠ يوماً** (§٦٣-ج/١) — يومياً: الوعدُ في سياسة الخصوصية بالأيام، وكنسٌ أسبوعيٌّ يكسره
        # **الحجزُ المضمون كلَّ دقيقة** (§٦٣-ج/٣): مهلةُ التأكيد عشرُ دقائق، ودورةٌ أبطأُ منها تخون المهلة
        # **المشوارُ الثابت كلَّ ساعة** (§٦٣-ج/٦): حجوزُ الغد متكرّرةٌ بلا ضرر، ودورةٌ يوميّةٌ تفوتها ساعةُ عطلٍ تُفوّت يوماً على من دفع
        # **مهلةُ «بين المدن» كلَّ خمس دقائق** (§٦٣-ج/٧): رحلةٌ لم تبلغ حدَّها تُلغى ويُردّ لركّابها قبل أن يخرجوا
        # **تذكيراتُ الاسترداد كلَّ ربع ساعة** (§٦٣-ج/٨): ساعاتُها الثلاث بتوقيت كلِّ سوق، ومفتاحٌ يمنع التكرار
        "remind-cashback": {
            "task": "app.tasks.cashback.remind_cashback",
            "schedule": 900.0,
        },
        # **المدفوعاتُ غيرُ المؤكَّدة كلَّ خمس دقائق** (`design/PAYMENTS-UNCONFIRMED.md` §٣/§٢-٥، SPEC §٦٤-ج): التذكيراتُ
        # مختومةٌ على الصفّ فلا تتكرّر، والإتمامُ الآليُّ بمفتاحه المستقلّ. ومطفأَين لا يقرآن إلا صفَّ المفتاح
        "remind-unconfirmed-payments": {
            "task": "app.tasks.unconfirmed_payments.remind_unconfirmed_payments",
            "schedule": 300.0,
        },
        "auto-confirm-cash": {
            "task": "app.tasks.unconfirmed_payments.auto_confirm_cash",
            "schedule": 300.0,
        },
        # **ساعاتُ العمل** (§٦٢-ج/٣٧): دقيقةٌ كلَّ دقيقة — ومفتاحُ الدقيقة يمنع عدَّها مرّتين
        # **عيّنةُ الحضور للخريطة الحراريّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/٢) — كلَّ خمس دقائق، من فهرس GEO لا من تيّار المواقع
        "sample-live-presence": {
            "task": "app.tasks.live_heat.sample_presence",
            "schedule": 300.0,
        },
        # **ملخّصا الطلب والاتصال** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §٤) — كلَّ ساعة، الساعاتُ الثلاثُ الأخيرة وحدَها
        "refresh-demand-stats": {
            "task": "app.tasks.demand_stats.refresh_hourly",
            "schedule": 3600.0,
        },
        # **فواتيرُ الرحلات المكتملة** (أمرُ المالك ١٩/١٢) — كلَّ عشر دقائق، مئتان على الأكثر، الدولُ المفعَّلةُ وحدَها
        "issue-trip-invoices": {
            "task": "app.tasks.trip_invoices.issue_pending",
            "schedule": 600.0,
        },
        # **التذكيرُ اليوميُّ بالوثائق الناقصة** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ٩) — كلَّ ربع ساعة يسأل «أحان وقتُ الدولة؟»، ويُرسل مرّةً في يومها
        "daily-missing-documents": {
            "task": "app.tasks.document_reminders.daily_missing_documents",
            "schedule": 900.0,
        },
        "record-activity-minute": {
            "task": "app.tasks.activity.record_activity_minute",
            "schedule": 60.0,
        },
        # **وما جاوز ثلاثةَ عشرَ شهراً يُجمع شهرياً** — مرّةً في اليوم تكفي
        "roll-up-activity": {
            "task": "app.tasks.activity.roll_up_activity",
            "schedule": crontab(hour=1, minute=45),
        },
        "sweep-intercity": {
            "task": "app.tasks.intercity.sweep_intercity",
            "schedule": 300.0,
        },
        "run-commutes": {
            "task": "app.tasks.commute.run_commutes",
            "schedule": crontab(minute=7),
        },
        "sweep-guarantees": {
            "task": "app.tasks.guarantees.sweep_guarantees",
            "schedule": 60.0,
        },
        "purge-ride-passengers": {
            "task": "app.tasks.ride_for_other.purge_passengers",
            "schedule": crontab(hour=3, minute=10),
        },
        "sweep-orphan-documents": {
            "task": "app.tasks.maintenance.sweep_orphan_documents",
            "schedule": crontab(hour=4, minute=20, day_of_week=5),
        },
        "trim-notifications": {
            "task": "app.tasks.maintenance.trim_notifications",
            "schedule": NOTIFICATION_TRIM_SCHEDULE,
        },
        # **جلساتُ الدخول المُبطَلةُ بعد تسعين يوماً** (قرارُ المالك ٢٠٢٦-١٢-٢٠ ب١) — ليلاً بعد تقليم الصندوق، والحيّةُ لا تُمسّ
        "purge-ended-sessions": {
            "task": "app.tasks.maintenance.purge_ended_sessions",
            "schedule": crontab(hour=2, minute=35),
        },
        # رسومُ الإلغاء (`design/CANCELLATION-FEE.md` §6-أ و§10): منعُ حاملٍ
        # انقضت مهلتُه، ومآلُ دَينٍ لم يعد صاحبُه. **وعشرُ دقائق كالسلف**:
        # المهلتان ساعاتٌ وأيام، ورفعُ المنع لا ينتظر هذه الدورة أصلاً بل يقع
        # في مسار الشحن نفسِه
        "sweep-cancellation-charges": {
            "task": "app.tasks.cancellation.sweep_cancellation_charges",
            "schedule": CANCELLATION_INTERVAL_SECONDS,
        },
        # جلسةُ واتساب الذاتية — **كلَّ دقيقة**: سقوطُها يوقف تسجيلَ المستخدمين
        # الجدد كلَّهم، ودورةٌ كلَّ خمسٍ تعني خمسَ دقائقَ من تسجيلٍ واقفٍ بلا أن
        # يعلم أحد. والدورةُ رخيصةٌ: نداءٌ واحدٌ داخل الشبكة، ولا تنبيهَ إلا
        # على **تحوّل** الحال
        # **قناةُ فيسبوك** (SPEC §٩٤/٢): حالُ المجدول ورابطُه بعد النشر وأرقامُ تفاعله — كلَّ نصف ساعة
        "sync-facebook": {
            "task": "app.tasks.facebook.sync_facebook",
            "schedule": 1800,
        },
        # **«الإحصاءات»**: تقاريرُ Play تتحدّث يوميّاً بتأخّر أيّام — فاستيرادٌ كلَّ ستِّ ساعاتٍ يكفي ويلحق أوّلَ نسخة
        "import-play-stats": {
            "task": "app.tasks.site_stats.import_play",
            # **ساعاتٌ ثابتة لا فترةٌ من الإقلاع** (`test_beat_daily_fixed_hour`): كلُّ رفعٍ يعيد العدّ فيضيع الاستيرادُ
            "schedule": crontab(minute=41, hour="*/6"),
        },
        "watch-whatsapp-session": {
            "task": "app.tasks.whatsapp.watch_whatsapp_session",
            "schedule": WHATSAPP_WATCH_INTERVAL_SECONDS,
        },
        # **وصولُ الرموز نفسُه كلَّ دقيقة** (حادثةُ ٢٠٢٦-١٢-١٢): فشلٌ بلا نجاحٍ أكثرَ من خمس دقائق ⇐ تنبيهُ المالك، ومكتبةٌ تفشل ⇐ تُعاد
        "watch-otp-delivery": {
            "task": "app.tasks.whatsapp.watch_otp_delivery",
            "schedule": WHATSAPP_WATCH_INTERVAL_SECONDS,
        },
        # **محادثةُ الرحلة ومكالمتُها** (SPEC §٦٦): الحذفُ في موعده **يوميّاً** («بمهمّةٍ يوميّة» — التصميمُ المُقَرّ §١)، بعد كنس
        # الراكب الفعليّ بنصف ساعة فلا يتزاحمان. **والرنينُ الفائتُ كلَّ دقيقة**: المهلةُ ثلاثون ثانية، والحكمُ الكسولُ يسبق المهمّة
        "sweep-trip-comms": {
            "task": "app.tasks.trip_comms.sweep_trip_comms",
            "schedule": crontab(hour=3, minute=40),
        },
        # **طلبُ توصيلٍ لم يردّ عليه المتجر** (`SPEC-DELIVERY.md` §D3) — استعلامٌ على فهرسٍ جزئيٍّ فارغٍ ما دام التوصيلُ مطفأ
        "expire-unanswered-delivery-orders": {
            "task": "app.tasks.delivery.expire_unanswered_orders",
            "schedule": 20.0,
        },
        # **طلبٌ ينتظر كابتناً** (§D1.3) — فهرسٌ جزئيٌّ فارغٌ ما دام التوصيلُ مطفأ
        "offer-waiting-delivery-orders": {
            "task": "app.tasks.delivery.offer_waiting_orders",
            "schedule": 5.0,
        },
        # **ما لم يُبلَّغ به أطرافُه من أحداث الطلب** — فهرسٌ جزئيٌّ فارغٌ ما دام التوصيلُ مطفأ
        "tell-delivery-order-parties": {
            "task": "app.tasks.delivery.tell_order_parties",
            "schedule": 5.0,
        },
        # **مكالمةُ الطلب** — فهرسٌ جزئيٌّ فارغٌ ما دام التوصيلُ مطفأ. وسجلُّها يُكنس بعد سجلِّ الرحلات
        "expire-delivery-order-calls": {
            "task": "app.tasks.delivery.expire_order_calls",
            "schedule": 30.0,
        },
        "purge-delivery-order-calls": {
            "task": "app.tasks.delivery.purge_order_calls",
            "schedule": crontab(hour=3, minute=50),
        },
        # **«نبّهني حين يفتح»** — ولا يُسأل إلا عن متجرٍ ينتظره أحد
        "tell-opened-stores": {
            "task": "app.tasks.delivery.tell_opened_stores",
            "schedule": 60.0,
        },
        # **مستحقّاتُ المتاجر** (§D18.2) — ولا متجرَ في محفظته حركةٌ ما دام التوصيلُ مطفأ
        "close-merchant-settlement-periods": {
            "task": "app.tasks.delivery.close_settlement_periods",
            "schedule": crontab(minute=40),
        },
        # **عمولةٌ أو رسمُ خدمةٍ مؤجَّلٌ حلّ موعدُه** (§D1.9) — صفٌّ واحدٌ لكلِّ دولة
        "apply-scheduled-delivery-terms": {
            "task": "app.tasks.delivery.apply_scheduled_terms",
            "schedule": 300.0,
        },
        # **قاعدةُ اليوم التالي** (§D18.1) — مطفأةٌ في كلِّ دولةٍ حتى يشعلها المالك
        "block-unsettled-captains": {
            "task": "app.tasks.delivery.block_unsettled_captains",
            "schedule": 600.0,
        },
        "expire-ringing-calls": {
            "task": "app.tasks.trip_comms.expire_ringing_calls",
            "schedule": 60.0,
        },
        # **الهدايا الشكليّةُ المؤقّتة** (أمرُ المالك ١٧/١٢ السابع): ما انتهى يُنزع من التركيب ويعود ما قبله — ولا صفَّ يُحذف
        "sweep-cosmetic-gifts": {
            "task": "app.tasks.cosmetic_gifts.sweep_expired",
            "schedule": 900.0,
        },
    },
)


@worker_process_init.connect
def _capture_in_worker(**_kwargs: Any) -> None:
    """**ما يكتبه العاملُ يُلتقط أيضاً** (SPEC §٨١) — الكنسُ يُسقط الدفعات ويُنشئ رحلاتِ الحجز.

    **وبنداءٍ مقطوعٍ لا بمهمّة** (`alert_capture.SYNC_SHIP`): حلقةُ العامل تقف بين مهمّةٍ وأخرى، فمهمّةٌ تُنشأ بعد آخر التزامٍ تبقى
    معلّقةً حتى المهمّة التالية."""
    from app.services import alert_capture

    alert_capture.SYNC_SHIP = True
    alert_capture.install()


def run_async(coro: Coroutine[Any, Any, Any]) -> Any:
    """يشغّل مهمةً غير متزامنة على حلقة هذه العملية الواحدة."""
    try:
        loop = asyncio.get_event_loop_policy().get_event_loop()
        if loop.is_closed():
            raise RuntimeError
    except RuntimeError:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
    return loop.run_until_complete(coro)


# ── علامةُ الحياة لفحص الحاوية (SPEC §٧٦/١، ٢٠٢٦-١٠-١٤) ──
#
# **كان الفحصُ `celery … inspect ping` كلَّ ٣٠ ثانية** — عمليّةُ بايثون جديدةٌ تستورد التطبيقَ كلَّه: **٢–٢٫٥ ثانيةٍ بنواةٍ كاملة مرّتين
# في الدقيقة** (مقيسٌ على الإنتاج بعيّناتٍ كلَّ نصف ثانية: عمليّةٌ جديدةٌ كلَّ ~٣٣ ثانية، والعاملُ نفسُه شبهُ ساكن)، **فمتوسّطُ الحاوية ١٠٫٣٪
# من نواةٍ وهي خاملة** — وهو «العاملُ نواةٌ كاملةٌ بحِملٍ خفيف» الذي ظهر ذروةً في مراقب اختبار الحمل.
#
# **والبديلُ يحفظ ما كان الفحصُ يقيسه**: المؤقّتُ هنا **مؤقّتُ المستهلك** — الحلقةُ نفسُها التي تستقبل المهام — فإن توقّفت توقّف اللمس،
# **وإن انقطع الوسيطُ أوقف المستهلكُ خطواتِه** فيبيتُ الملفّ. والفحصُ في compose **سطرُ صدفةٍ يقرأ عمرَ الملفّ** بلا بايثون ولا استيراد.
LIVENESS_FILE = Path("/tmp/taxo-worker-alive")
LIVENESS_EVERY_SECONDS = 15.0


def touch_liveness(path: Path = LIVENESS_FILE) -> None:
    path.touch()


class LivenessStep(bootsteps.StartStopStep):
    """يلمس `LIVENESS_FILE` كلَّ `LIVENESS_EVERY_SECONDS` من مؤقّت المستهلك، ويكفّ حين يتوقّف المستهلك."""

    def __init__(self, parent: Any, **kwargs: Any) -> None:
        super().__init__(parent, **kwargs)
        self._tref: Any = None

    def start(self, parent: Any) -> None:
        touch_liveness()
        self._tref = parent.timer.call_repeatedly(LIVENESS_EVERY_SECONDS, touch_liveness, priority=10)

    def stop(self, parent: Any) -> None:
        if self._tref is not None:
            self._tref.cancel()
            self._tref = None


celery_app.steps["consumer"].add(LivenessStep)
