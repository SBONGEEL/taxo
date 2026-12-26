from fastapi import APIRouter

from app.routers import (
    admin_delivery,
    admin_delivery_ops,
    admin_merchants,
    delivery_captain,
    delivery_orders,
    customer_topups,
    delivery_reports,
    delivery_calls,
    delivery_shortages,
    delivery_stats,
    market,
    merchant,
    merchant_devices,
    merchant_dues,
    public_stores,
    admin_founders,
    admin_server_billing,
    admin_notification_templates,
    public_notification_images,
    public_gift_product_images,
    admin_founder_cards,
    admin_savings,
    admin_surcharges,
    savings,
    founder_me,
    founders,
    admin_account,
    admin_catalog,
    admin_document_auto,
    admin_document_requirements,
    admin_account_create,
    admin_audience,
    admin_staff_create,
    admin_subscription_bulk,
    admin_captain_map,
    admin_demand_stats,
    captain_invites,
    catalog,
    admin_campaigns,
    admin_countries,
    admin_exceptional,
    admin_heatmap,
    admin_eta,
    admin_quality,
    admin_support_tickets,
    support_tickets,
    emergency,
    admin_markets,
    admin_nav_bars,
    admin_seasonal,
    admin_app_rating,
    admin_social_links,
    social_links,
    app_rating,
    admin_pricing_zones,
    admin_city_boundaries,
    admin_finance_overview,
    admin_test_accounts,
    admin_errors,
    admin_cancellations,
    admin_feedback,
    admin_alerts,
    admin_guest,
    admin_photo_reports,
    admin_policies,
    admin_site,
    admin_vehicle_skins,
    admin_cosmetic_gifts,
    vehicle_skins,
    admin_live_map,
    admin_payments,
    admin_unconfirmed_payments,
    admin_first_ride,
    admin_offer_board,
    admin_offers,
    admin_promo,
    bookings,
    admin_backups,
    admin_missions,
    admin_referrals,
    admin_releases,
    admin_facebook,
    agent_facebook,
    admin_sharing,
    admin_providers,
    admin_rides,
    admin_search,
    admin_otp_templates,
    admin_security,
    admin_staff_devices,
    admin_app,
    admin_launch_gift,
    admin_categories,
    admin_category_board,
    trip_preferences,
    rider_packages,
    admin_accounts,
    admin_settings,
    admin_facilities,
    admin_driver_goals,
    admin_price_experiments,
    admin_rider_plans,
    rider_plans,
    admin_points_launch,
    admin_commission_launch,
    admin_captain_campaigns,
    points_launch,
    admin_loyalty,
    loyalty,
    admin_gift_points,
    gift_points,
    admin_map_community,
    admin_map_names,
    admin_map_places,
    airports,
    guarantees,
    commute,
    commute_driver,
    intercity,
    intercity_admin,
    intercity_driver,
    admin_activity,
    cashback,
    admin_stats,
    admin_subscriptions,
    admin_users,
    admin_marketing,
    admin_verification_campaigns,
    admin_wallets,
    admin_payment_protection,
    admin_card_pay,
    admin_whop,
    admin_payment_requests,
    admin_transfers,
    admin_cliq_pay,
    admin_finance_home,
    payment_requests,
    admin_taxo_cards,
    admin_cross_transfer,
    taxo_cards,
    account,
    auth,
    card_payments,
    config,
    devices,
    drivers,
    notifications,
    payments,
    map_community,
    map_places,
    place_search,
    pickup_spots,
    places,
    missions,
    referrals,
    rides,
    subscriptions,
    telemetry,
    feedback,
    guest,
    wallet,
    public_gifts,
    reseller,
    public_site,
    site_stats,
    storefront,
    trip_chat,
    quick_replies,
    ride_calls,
    admin_trip_chat,
    admin_ride_calls,
    admin_finance_summary,
    trip_invoices,
)
from app.ws.delivery import delivery_ws_router
from app.ws.routes import ws_router

api_router = APIRouter()
api_router.include_router(config.router)
api_router.include_router(storefront.router)
api_router.include_router(auth.router)
api_router.include_router(devices.router)
api_router.include_router(notifications.router)
api_router.include_router(account.router)
api_router.include_router(drivers.router)
api_router.include_router(bookings.router)
api_router.include_router(places.router)
api_router.include_router(map_places.router)
api_router.include_router(map_community.router)
api_router.include_router(place_search.router)
api_router.include_router(pickup_spots.router)
api_router.include_router(airports.router)
api_router.include_router(missions.router)
api_router.include_router(referrals.router)
# «ادعُ زبائنك» (أمرُ المالك ٢٢/١٢): رابطُ الكابتن وملصقُه، وفتحاتُ رابط الدعوة من نجينكس
api_router.include_router(captain_invites.router)
api_router.include_router(captain_invites.public)
api_router.include_router(rides.router)
# **محادثةُ الرحلة ومكالمتُها** (SPEC §٦٦) — موجّهٌ لكلِّ بابٍ في ملفِّه: الطرفان، واللوحة
api_router.include_router(trip_chat.router)
api_router.include_router(quick_replies.router)
api_router.include_router(ride_calls.router)
api_router.include_router(admin_trip_chat.router)
api_router.include_router(admin_ride_calls.router)
api_router.include_router(payments.router)
api_router.include_router(card_payments.router)
api_router.include_router(wallet.router)
api_router.include_router(subscriptions.router)
api_router.include_router(telemetry.router)
api_router.include_router(feedback.router)
# **«تقييمك يهمّنا» داخل التطبيق** (SPEC §١٦٢، ١١/١٢)
api_router.include_router(app_rating.router)
api_router.include_router(admin_errors.router)
api_router.include_router(admin_settings.router)
# **فئاتُ الرحلة** (SPEC §٦٧) — صفحتُها في اللوحة وصفاتُ المركبة
api_router.include_router(admin_categories.router)
# **«الفئات والتسعيرة»** (أمرُ المالك ١٩/١٢) — اللوحةُ والأثرُ والإطفاءُ والتراجعُ والسجلّ
api_router.include_router(admin_category_board.router)
api_router.include_router(trip_preferences.router)
# **باقاتُ الركّاب والحسابات** (SPEC §١٦٧)
api_router.include_router(rider_packages.router)
api_router.include_router(admin_accounts.router)
api_router.include_router(admin_facilities.router)
api_router.include_router(admin_map_places.router)
api_router.include_router(admin_map_names.router)
api_router.include_router(admin_map_community.router)
api_router.include_router(admin_driver_goals.router)
api_router.include_router(admin_price_experiments.router)
api_router.include_router(admin_rider_plans.router)
api_router.include_router(rider_plans.router)
api_router.include_router(admin_points_launch.router)
api_router.include_router(admin_commission_launch.router)
api_router.include_router(admin_captain_campaigns.router)
api_router.include_router(points_launch.router)
api_router.include_router(admin_loyalty.router)
api_router.include_router(loyalty.router)
api_router.include_router(admin_gift_points.router)
api_router.include_router(gift_points.router)
api_router.include_router(guarantees.router)
api_router.include_router(commute.router)
api_router.include_router(commute_driver.router)
api_router.include_router(intercity_admin.router)
api_router.include_router(intercity_driver.router)
api_router.include_router(intercity.router)
api_router.include_router(admin_activity.router)
api_router.include_router(cashback.router)
api_router.include_router(admin_verification_campaigns.router)
api_router.include_router(admin_providers.router)
api_router.include_router(admin_offers.router)
api_router.include_router(admin_offer_board.router)
api_router.include_router(admin_first_ride.router)
api_router.include_router(admin_promo.router)
api_router.include_router(admin_backups.router)
api_router.include_router(admin_missions.router)
api_router.include_router(admin_policies.router)
api_router.include_router(admin_site.router)
api_router.include_router(admin_referrals.router)
api_router.include_router(admin_releases.router)
api_router.include_router(admin_facebook.router)
# **بابُ وكيل فيسبوك بمفتاح خدمة** (§٩٤/٧) — قناةُ فيسبوك وحدَها
api_router.include_router(agent_facebook.router)
api_router.include_router(admin_sharing.router)
api_router.include_router(admin_wallets.router)
# **نظامُ الدفع الجديد** (SPEC §٧٣-هـ المرحلة ١) — طرقُ الدفع لكلِّ دولة وطابورُ الموظّف الماليّ، ووجهُه للراكب والكبتن والـwebhook
api_router.include_router(admin_payment_requests.router)
api_router.include_router(admin_card_pay.router)
api_router.include_router(admin_whop.router)
api_router.include_router(admin_payment_protection.router)
# **مراجعةُ تحويلات BaridiMob** (SPEC §٨٢-ب)
api_router.include_router(admin_transfers.router)
# **دفعاتُ كليك في الأردن بمراجعةٍ يدويّة** (أمرُ المالك ١٨/١٢)
api_router.include_router(admin_cliq_pay.router)
# **بطاقةُ المال في الرئيسية وزرُّ «المالية»** (إضافةُ المالك ١٨/١٢) — قراءةٌ لمن له صلاحيّةٌ ماليّة
api_router.include_router(admin_finance_home.router)
api_router.include_router(payment_requests.router)
# **بطاقاتُ شحن TAXO** (SPEC §٧٣-هـ المرحلة ٢) — إدارتُها في اللوحة، واستعمالُها للراكب والكبتن
api_router.include_router(admin_taxo_cards.router)
api_router.include_router(admin_cross_transfer.router)
api_router.include_router(taxo_cards.router)
api_router.include_router(admin_payments.router)
# **طابورُ المدفوعات غير المؤكَّدة** (SPEC §٦٤-ج) — موجّهٌ في ملفِّه لا ثانٍ في `admin_payments` (`check:contract`)
api_router.include_router(admin_unconfirmed_payments.router)
api_router.include_router(admin_live_map.router)
api_router.include_router(admin_search.router)
api_router.include_router(admin_stats.router)
# **الملخّصاتُ المالية** (SPEC §٦٥-د) — قراءةٌ وحدَها بصلاحيةٍ مستقلّة، **موجّهٌ في ملفِّه** لا ثانٍ في `admin_stats`
api_router.include_router(admin_finance_summary.router)
# **فاتورةُ الرحلة المفصّلة** (أمرُ المالك ١٩/١٢) — الراكبُ والكابتنُ على رحلتهما، واللوحةُ عرضاً وتصديراً وإعداداً
api_router.include_router(trip_invoices.router)
# **«المالية العامة» وأسعارُ الصرف** (SPEC §٧٤-أ/٩) — الدولُ متجاورةً كلٌّ بعملته، والمجموعُ التقريبيُّ الموسوم
api_router.include_router(admin_finance_overview.router)
# **قبل `/admin/subscriptions`** — مسارُ `bulk-days` لا يُقرأ معرّفَ اشتراك (البند ١٦)
api_router.include_router(admin_subscription_bulk.router)
api_router.include_router(admin_subscriptions.router)
api_router.include_router(admin_account.router)
api_router.include_router(admin_campaigns.router)
api_router.include_router(admin_countries.router)
# **«الدول» ومفتاحُ الحدود** (SPEC §٧٤-أ/٢–٣) — بابُ حال السوق الوحيد، والكتابةُ `markets.manage`
api_router.include_router(admin_markets.router)
# **أزرارُ الشريط العائم لكلِّ تطبيقٍ ودولة** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧) — `settings.write` وبقيد تدقيق
api_router.include_router(admin_nav_bars.router)
api_router.include_router(admin_seasonal.router)
api_router.include_router(admin_app_rating.router)
# **«تابعنا» — حساباتُ TAXO الرسميّة لكلِّ دولة** (SPEC §١٦٣، ١١/١٢)
api_router.include_router(social_links.router)
api_router.include_router(admin_social_links.router)
api_router.include_router(admin_exceptional.router)
api_router.include_router(admin_catalog.router)
api_router.include_router(catalog.router)
api_router.include_router(admin_document_requirements.router)
api_router.include_router(admin_document_auto.router)
api_router.include_router(admin_account_create.router)
api_router.include_router(admin_audience.router)
api_router.include_router(admin_staff_create.router)
api_router.include_router(admin_captain_map.router)
api_router.include_router(admin_demand_stats.router)
api_router.include_router(admin_heatmap.router)
api_router.include_router(admin_eta.router)
api_router.include_router(admin_quality.router)
api_router.include_router(admin_support_tickets.router)
api_router.include_router(support_tickets.router)
api_router.include_router(emergency.router)
# **«مناطق التسعير»** (SPEC §٧٤-أ/٥) — الحدودُ ووسمُ «وعرة» ونسبتُها أو جدولُها؛ والكتابةُ كالتسعيرة
api_router.include_router(admin_pricing_zones.router)
# **«حدود المدن»** (أمرُ المالك ١٩/١٢ «خريطة الأردن» §٣) — للإحصاءات والعرض وحدَهما، والكتابةُ `settings.write`
api_router.include_router(admin_city_boundaries.router)
# **حساباتُ التجربة** (SPEC §٧٤-أ/١٠) — قائمتُها وإعادةُ ملء رصيدها للمالك
api_router.include_router(admin_test_accounts.router)
api_router.include_router(admin_users.router)
api_router.include_router(admin_marketing.router)
api_router.include_router(admin_rides.router)
api_router.include_router(admin_otp_templates.router)
api_router.include_router(admin_security.router)
api_router.include_router(admin_staff_devices.router)
api_router.include_router(admin_app.router)
api_router.include_router(admin_launch_gift.router)
api_router.include_router(admin_cancellations.router)
api_router.include_router(admin_photo_reports.router)
api_router.include_router(admin_feedback.router)
# **إشعاراتُ المالك** (SPEC §٨١): الجرسُ والقائمةُ والإعداد — **و«مقروء» من زرِّ الإشعار بلا جلسة**، إذنُه في رمزه
api_router.include_router(admin_alerts.router)
api_router.include_router(admin_alerts.public_router)
# **وضعُ الضيف** (SPEC §٧٦-ن): بابا الضيف ومفتاحُه في اللوحة
api_router.include_router(admin_guest.router)
api_router.include_router(guest.router)
# **المركباتُ بابان**: بابُ الكبتن وبابُ اللوحة — ولا ثالثَ يكتب مِلكيّة
api_router.include_router(vehicle_skins.router)
api_router.include_router(admin_vehicle_skins.router)
# **هدايا التأثيرات والسيارات** (أمرُ المالك ١٧/١٢ السابع) — بابُ اللوحة بصلاحيّته المستقلّة، وبابُ الكبتن في `vehicle_skins`
api_router.include_router(admin_cosmetic_gifts.router)
# **الصفحةُ التعريفيةُ العامة** — قراءةٌ محضةٌ بلا جلسة (2026-08-21)
api_router.include_router(public_site.router)
api_router.include_router(public_gifts.router)
api_router.include_router(reseller.router)
# **«الإحصاءات»** — عدٌّ عامٌّ بلا IP وتقريرٌ بصلاحيّة `stats.view` (أمرُ المالك ٢٠٢٦-١١-٠٤)
api_router.include_router(site_stats.public)
api_router.include_router(site_stats.router)
# **«كابتن مؤسِّس»** (§١٤٤) — العامّ (المقاعد · الجدار · السفير) وبابُ الكابتن وبابُ اللوحة
api_router.include_router(founders.router)
api_router.include_router(founder_me.router)
api_router.include_router(admin_founders.router)
api_router.include_router(admin_server_billing.router)
api_router.include_router(admin_notification_templates.router)
api_router.include_router(public_notification_images.router)
api_router.include_router(public_gift_product_images.router)
api_router.include_router(admin_founder_cards.router)
api_router.include_router(admin_surcharges.router)
api_router.include_router(savings.router)
api_router.include_router(admin_savings.router)
# **TAXO Market Delivery** (`SPEC-DELIVERY.md`، أمرُ المالك ٢٥/١٢) — صاحبُ المتجر، واللوحةُ، وصورُ المتاجر العامّة. مطفأٌ في كلِّ دولةٍ حتى يفتحه المالك
api_router.include_router(merchant.router)
api_router.include_router(market.router)
api_router.include_router(delivery_orders.router)
api_router.include_router(delivery_reports.router)
api_router.include_router(delivery_shortages.router)
api_router.include_router(delivery_calls.router)
api_router.include_router(delivery_captain.router)
api_router.include_router(merchant_dues.router)
api_router.include_router(merchant_devices.router)
api_router.include_router(delivery_stats.router)
api_router.include_router(customer_topups.router)
api_router.include_router(admin_merchants.router)
api_router.include_router(admin_delivery.router)
api_router.include_router(admin_delivery_ops.router)
api_router.include_router(public_stores.router)
# مقابس التتبع تحت نفس بادئة الإصدار: /api/v1/ws/...
api_router.include_router(ws_router)
api_router.include_router(delivery_ws_router)

__all__ = ["api_router"]
