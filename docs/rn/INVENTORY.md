# جردُ التطبيقين الحاليّين — مرجعُ تسليم نسخة React Native

> **يُولَّد من الشيفرة بـ`node tools/rn-inventory.mjs` ولا يُحرَّر بيد.** الفروقُ بـ`--diff` قبل كلِّ تسليم، وجدولُ المقارنة بـ`--table`، وإثباتُ الاكتمال في `VERIFY.md`.

## العدد

| البند | الراكب | الكابتن | الخادم |
|---|---|---|---|
| إذن | 10 | 15 | — |
| باب خادم | 188 | 237 | — |
| حدث مباشر | 26 | 30 | — |
| حفظ على الجهاز | 72 | 70 | — |
| خانة | 76 | 80 | — |
| رابط | 30 | 24 | — |
| رابط عميق | 4 | 3 | — |
| زرّ | 549 | 617 | — |
| شاشة | 49 | 56 | — |
| صوت | 40 | 28 | — |
| قناة إشعار | 13 | 14 | — |
| كود خطأ | — | — | 221 |
| كود خطأ يعامله باسمه | 18 | 20 | — |
| لوح أو مكوّن | 180 | 172 | — |
| مفتاح | 4 | 2 | — |
| مفتاح إدارة | 139 | 139 | — |
| مكوّن أصليّ | 24 | 19 | — |
| نداءٌ بعنوانٍ مبنيّ | — | 1 | — |
| نداءٌ خارجيّ | 1 | 1 | — |
| نصٌّ أصليّ | 127 | 177 | — |
| نصٌّ من الخادم | — | — | 1036 |
| نصّ | 2340 | 2694 | — |
| نموذج | 6 | 9 | — |
| ودجة | 17 | 7 | — |
| وظيفة أصليّة | 33 | 47 | — |
| **المجموع 9665** | **3946** | **4462** | **1257** |

## مفاتيحُ الإدارة كلُّها (139) وأثرُ كلٍّ منها

| المفتاح | اسمُه في اللوحة | الراكب | الكابتن | الأثر |
|---|---|---|---|---|
| `cliq_enabled` | الدفع بكليك | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/payment.ts، screens/WalletTopup.tsx…) · الكابتن (components/WelcomeSheet.tsx، demo/engine.ts، screens/Earnings.tsx…) |
| `card_enabled` | الدفع بالبطاقة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/payment.ts، screens/WalletTopup.tsx…) · الكابتن (demo/engine.ts، screens/Subscription.tsx) |
| `wallet_enabled` | المحفظة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (components/home/useConfirmRide.ts، demo/engine.ts، lib/payment.ts…) · الكابتن (demo/engine.ts) |
| `wallet_transfer_enabled` | التحويل بين الركّاب | يقرؤه | — | يقرؤه التطبيق: الراكب (demo/engine.ts، screens/WalletTransfer.tsx، screens/t2/WalletT2.tsx) |
| `otp_verification_enabled` | التحقق من الرقم | — | — | عبر الخادم: مطفأً يُنشأ الحسابُ برقمٍ غير مُثبَت فلا تظهر شاشةُ رمز التحقّق عند التسجيل؛ مشغَّلاً (الحالُ العاديّة) تظهر |
| `pricing_writes_enabled` | الكتابة على التسعير | — | — | لا أثرَ له في التطبيقين: يجمّد تعديلَ الأسعار من اللوحة وحدَها، والرحلاتُ تُسعَّر بالقائم |
| `withdrawal_payout_enabled` | صرف السحوبات | — | يقرؤه | يقرؤه التطبيق: الكابتن (screens/Wallet.tsx) |
| `women_service_enabled` | خدمة التوصيل النسائي | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/brand.tsx، lib/multistop.ts…) · الكابتن (lib/brand.tsx، lib/garage.tsx، screens/Account.tsx…) |
| `multi_stop_enabled` | تعدد الوجهات | يقرؤه | — | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/multistop.ts) |
| `whatsapp_otp_enabled` | التحقق عبر واتساب | — | — | عبر الخادم: يحدّد القناةَ التي يصل بها رمزُ التحقّق (واتساب)، وشاشةُ الرمز تسمّي القناةَ كما يعيدها الخادم |
| `email_otp_enabled` | قناة البريد الاحتياطية | — | — | عبر الخادم: مشغَّلاً تعرض شاشةُ الرمز «أرسله إلى بريدي» حين تسقط قنواتُ الهاتف؛ مطفأً لا يظهر الخيار |
| `tips_enabled` | البقشيش | يقرؤه | يقرؤه | عبر الخادم: مشغَّلاً (ومبالغُه مضبوطة) تظهر أزرارُ البقشيش في شاشة تقييم الراكب، ويصل الكابتنَ قيدُ «بقشيش» في محفظته؛ مطفأً تختفي |
| `promo_codes_enabled` | رموز الخصم | يقرؤه | — | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/promo.ts) |
| `driver_referrals_enabled` | حافز إحالة السائقات | — | — | عبر الخادم: يحدّد هل تُحتسب مكافأةُ «ادعُ كابتناً» وما تعرضه شاشةُ «ادعُ واربح» للكابتن من شروطٍ وحال |
| `rider_referrals_enabled` | حافز إحالة الركاب | يقرؤه | — | عبر الخادم: يحدّد هل تُحتسب مكافأةُ «ادعُ صديقاً» وما تعرضه شاشةُ الدعوة للراكب من شروطٍ وحال |
| `referred_reward_enabled` | كوبون ترحيب للمُحال | — | — | عبر الخادم: مشغَّلاً يُطبَّق كوبونُ الترحيب تلقائيّاً على أوّل رحلةٍ لمن سجّل برمز دعوة، فيظهر الخصمُ في شاشة التأكيد |
| `scheduled_rides_enabled` | الرحلات المجدولة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/bookings.ts، lib/widget-feed.ts…) · الكابتن (demo/engine.ts) |
| `driver_map_nearby_enabled` | الكباتن على خريطة الكابتن | — | يقرؤه | يقرؤه التطبيق: الكابتن (demo/engine.ts، screens/Home.tsx) |
| `voice_order_enabled` | الطلب بالصوت | يقرؤه | — | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/voice-input.ts) |
| `driver_goals_enabled` | أهداف الكابتن بمكافأة | — | — | عبر الخادم: مشغَّلاً يرى الكابتنُ «أهدافي» في الأرباح وتصله مكافأتُها في المحفظة؛ مطفأً تعود القائمةُ فارغةً فلا يظهر القسم |
| `price_experiments_enabled` | تجارب الأسعار | — | — | عبر الخادم: يغيّر السعرَ المعروض لنسبةٍ من الركّاب في شاشة التأكيد؛ لا عنصرَ جديداً على الشاشة |
| `rider_plans_enabled` | اشتراكات الركّاب | يقرؤه | — | يقرؤه التطبيق: الراكب (screens/t2/WalletT2.tsx) |
| `loyalty_enabled` | نقاط الولاء | يقرؤه | — | يقرؤه التطبيق: الراكب (screens/t2/WalletT2.tsx) |
| `vehicle_skins_enabled` | مركبات الكراج والمتجر | — | يقرؤه | يقرؤه التطبيق: الكابتن (demo/engine.ts، lib/garage.tsx، screens/Garage.tsx…) |
| `vehicle_collection_enabled` | مجموعة 2026 في متجر المركبات | — | يقرؤه | عبر الخادم: مطفأً يظهر قسمُ السيّارات النادرة في متجر المركبات «قريباً»؛ مشغَّلاً تُعرض وتُباع |
| `vehicle_effects_enabled` | قسم «التأثيرات» في المتجر | — | يقرؤه | عبر الخادم: مطفأً يظهر قسمُ «التأثيرات» في متجر المركبات «قريباً»؛ مشغَّلاً يقتنيها الكابتنُ ويراها الراكبُ على السيّارة |
| `gift_points_enabled` | نقاط الهدايا ومتجر الهدايا | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (components/GiftShortcut.tsx، screens/t2/WalletT2.tsx) · الكابتن (components/GiftShortcut.tsx، demo/engine.ts، screens/t2/WalletT2.tsx) |
| `ride_sharing_enabled` | مشاركة الرحلة بين ركاب | يقرؤه | — | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/sharing.ts) |
| `country_visible` | السوقُ مفتوحٌ للعموم | — | — | عبر الخادم: دولةٌ مغلقةٌ لا تظهر في `/config` لغير حسابات التجربة — فلا تظهر في مُختار الدولة ولا يُطلب فيها |
| `subscription_offers_enabled` | عروض اشتراكات الكباتن | — | يقرؤه | عبر الخادم: مشغَّلاً تظهر عروضُ الخصم على باقات الاشتراك في شاشة اشتراك الكابتن؛ مطفأً تُعرض بسعرها الكامل |
| `next_instruction_enabled` | التعليمة التالية | — | يقرؤه | يقرؤه التطبيق: الكابتن (demo/engine.ts، screens/t2/SettingsT2.tsx) |
| `eta_enabled` | زمن الوصول | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/arrival.ts، lib/widget-feed.ts) · الكابتن (demo/engine.ts، screens/Home.tsx) |
| `ride_code_enabled` | رمز الرحلة | يقرؤه | يقرؤه | عبر الخادم: للرحلة النسائيّة وحدَها — مشغَّلاً ترى الراكبةُ رمزاً من أربع خاناتٍ بعد القبول، وتظهر للكابتنة خانةُ إدخاله قبل «بدء الرحلة» |
| `driver_advances_enabled` | سلف الكباتن | — | يقرؤه | يقرؤه التطبيق: الكابتن (demo/engine.ts، screens/Account.tsx، screens/t2/ServicesT2.tsx) |
| `driver_levels_enabled` | المهام والمستويات | — | يقرؤه | يقرؤه التطبيق: الكابتن (demo/engine.ts، screens/Account.tsx، screens/t2/ServicesT2.tsx) |
| `ride_for_other_enabled` | رحلة لشخص آخر | يقرؤه | — | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/for-other.ts) |
| `airport_enabled` | المطار | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/widget-feed.ts، screens/Home.tsx…) · الكابتن (demo/engine.ts، screens/Settings.tsx) |
| `guaranteed_booking_enabled` | الحجز المضمون | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/bookings.ts) · الكابتن (demo/engine.ts، lib/guarantees.ts) |
| `parcel_enabled` | الطرد | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/parcel.ts، screens/t2/ServiceRouteT2.tsx) · الكابتن (demo/engine.ts) |
| `parcel_fetch_enabled` | أحضر غرضي | يقرؤه | — | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/parcel.ts، screens/t2/ServiceRouteT2.tsx) |
| `delivery_enabled` | التوصيل — TAXO MARKET | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، screens/t2/RiderHomeT2.tsx) · الكابتن (demo/engine.ts) |
| `hourly_enabled` | بالساعة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/hourly.ts، screens/t2/ServiceRouteT2.tsx) · الكابتن (demo/engine.ts) |
| `rider_subscription_enabled` | المشوار الثابت | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/bookings.ts) · الكابتن (lib/guarantees.ts) |
| `intercity_enabled` | بين المدن | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/bookings.ts) · الكابتن (demo/engine.ts، lib/guarantees.ts) |
| `weekly_cashback_enabled` | الاسترداد الأسبوعي | يقرؤه | — | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/bookings.ts) |
| `work_hours_enabled` | ساعات العمل | — | يقرؤه | يقرؤه التطبيق: الكابتن (api/types.ts) |
| `unconfirmed_payments_enabled` | المدفوعات غير المؤكدة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (api/endpoints.ts، components/home/useConfirmRide.ts، components/payment/CliqPanel.tsx…) · الكابتن (api/endpoints.ts، demo/engine.ts، lib/attention.ts…) |
| `cash_auto_confirm_enabled` | الإتمام الآلي للكاش | — | — | عبر الخادم: مشغَّلاً يُؤكَّد الكاشُ الذي صمت عنه الكابتنُ آليّاً، فيتغيّر حالُ الدفعة في شاشة «مدفوعات غير مؤكّدة» ويصل إشعار |
| `trip_chat_enabled` | المحادثة داخل الرحلة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/comms.tsx) · الكابتن (demo/engine.ts، lib/comms.tsx) |
| `ride_calls_enabled` | المكالمة داخل التطبيق | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/comms.tsx) · الكابتن (demo/engine.ts، lib/comms.tsx) |
| `map_places_enabled` | أسماء الأماكن على الخريطة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (demo/engine.ts، lib/map-labels.ts، lib/open-map-style.ts) · الكابتن (lib/map-labels.ts، lib/open-map-style.ts) |
| `payment_requests_enabled` | نظام الدفع | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (App.tsx، api/endpoints.ts، components/wallet/TopupSheet.tsx…) · الكابتن (App.tsx، api/endpoints.ts، demo/engine.ts…) |
| `nowpay_card_enabled` | الدفع بالبطاقة المصرفية (الكباتن) | — | يقرؤه | يقرؤه التطبيق: الكابتن (App.tsx، demo/engine.ts، screens/Debt.tsx…) |
| `whop_card_enabled` | الدفع بالبطاقة المصرفية عبر Whop (الكباتن) | — | يقرؤه | يقرؤه التطبيق: الكابتن (demo/engine.ts، screens/Debt.tsx، screens/t2/SubscriptionT2.tsx) |
| `whop_rider_topup_enabled` | شحن محفظة الراكب بالبطاقة عبر Whop | يقرؤه | — | يقرؤه التطبيق: الراكب (demo/engine.ts، screens/t2/WalletT2.tsx) |
| `whop_rider_trip_enabled` | دفع الرحلة بالبطاقة عبر Whop | يقرؤه | — | يقرؤه التطبيق: الراكب (demo/engine.ts، screens/Payment.tsx) |
| `moonpay_driver_enabled` | الدفع بالعملات الرقمية عبر MoonPay Commerce (الكباتن) | — | يقرؤه | يقرؤه التطبيق: الكابتن (demo/engine.ts، screens/Debt.tsx، screens/t2/SubscriptionT2.tsx) |
| `moonpay_rider_enabled` | شحن محفظة الراكب بالعملات الرقمية | يقرؤه | — | يقرؤه التطبيق: الراكب (demo/engine.ts، screens/t2/WalletT2.tsx) |
| `polar_card_enabled` | اشتراك الكابتن الشهري بالبطاقة عبر Polar | — | يقرؤه | يقرؤه التطبيق: الكابتن (demo/engine.ts، screens/Debt.tsx، screens/t2/SubscriptionT2.tsx) |
| `digistore24_card_enabled` | الدفع بالبطاقة (Digistore24) في نسخة الموقع | — | يقرؤه | يقرؤه التطبيق: الكابتن (demo/engine.ts، screens/t2/CardPayT2.tsx) |
| `digistore24_card_play_enabled` | الدفع بالبطاقة في نسخة Play | — | يقرؤه | يقرؤه التطبيق: الكابتن (demo/engine.ts، screens/t2/CardPayT2.tsx) |
| `freemius_card_enabled` | الدفع بالبطاقة (Freemius) في نسخة الموقع | — | يقرؤه | يقرؤه التطبيق: الكابتن (demo/engine.ts، screens/t2/CardPayT2.tsx) |
| `dpay_topup_enabled` | شحن محفظة الراكب عبر Dpay | يقرؤه | — | يقرؤه التطبيق: الراكب (screens/t2/WalletT2.tsx) |
| `dpay_trip_enabled` | دفع الرحلة عبر Dpay | يقرؤه | — | يقرؤه التطبيق: الراكب (screens/Payment.tsx) |
| `dpay_subscription_enabled` | اشتراك الكابتن عبر Dpay | — | يقرؤه | يقرؤه التطبيق: الكابتن (screens/t2/SubscriptionT2.tsx) |
| `google_maps_display` | مزوّد الخرائط — العرض: Google | — | — | عبر الخادم: يحدّد مزوّدَ الخريطة الذي يعيده `/config` (Google أو المفتوح أو Mapbox)، فتُرسم الخريطةُ به |
| `google_places_search` | مزوّد الخرائط — البحث: Google | — | — | عبر الخادم: يغيّر مصدرَ نتائج البحث عن الأماكن وعنوانِ الدبوس؛ الشاشةُ نفسُها |
| `google_routes` | مزوّد الخرائط — المسارات: Google | — | — | عبر الخادم: يغيّر مصدرَ المسافة والمدّة وخطِّ الطريق وتعليماتِ الكابتن؛ الشاشةُ نفسُها |
| `open_places_search` | مزوّد الخرائط — البحث: بياناتٌ مفتوحة | — | — | عبر الخادم: يغيّر مصدرَ نتائج البحث عن الأماكن (بياناتٌ مفتوحةٌ من خادمنا)؛ الشاشةُ نفسُها |
| `open_map_display` | مزوّد الخرائط — العرض: بياناتٌ مفتوحة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/map-engine.ts) · الكابتن (lib/map-engine.ts) |
| `rider_order_sheet_v2` | ورقة طلب الراكب الجديدة | يقرؤه | — | يقرؤه التطبيق: الراكب (api/endpoints.ts، api/types.ts، lib/order-sheet.ts…) |
| `places_search_v2` | قائمة البحث عن الأماكن الجديدة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (components/home/DestinationSearch.tsx، components/home/PlaceSearchV2.tsx، lib/place-search.ts…) · الكابتن (lib/place-search.ts، screens/t2/DestinationSearchT2.tsx، screens/t2/HomeT2.tsx) |
| `destination_change_searching` | تعديل الوجهة — أثناء البحث عن كابتن | يقرؤه | — | يقرؤه التطبيق: الراكب (lib/destination-change.ts) |
| `destination_change_in_ride` | تعديل الوجهة — بعد قبول الكابتن وأثناء الرحلة | يقرؤه | — | يقرؤه التطبيق: الراكب (lib/destination-change.ts، lib/rider-bubble.ts) |
| `icons_v2` | الأيقونات الجديدة المتحرّكة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/icon-set.tsx، taxo2/Icon.tsx، taxo2/glyphs.ts…) · الكابتن (lib/icon-set.tsx، taxo2/Icon.tsx، taxo2/glyphs.ts…) |
| `permissions_center` | مركز الأذونات | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (App.tsx، lib/shell-features-core.ts، screens/Permissions.tsx…) · الكابتن (components/PermissionNotice.tsx، lib/permissions-report.ts، lib/shell-features-core.ts…) |
| `notification_tones_enabled` | نغمة الإشعارات | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (components/NotificationTones.tsx، lib/shell-features-core.ts) · الكابتن (components/NotificationTones.tsx، lib/shell-features-core.ts) |
| `quick_tile` | بلاطة «متصل» في الإعدادات السريعة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/launcher.ts، lib/shell-features-core.ts) |
| `home_widget` | أداة الكابتن على الشاشة الرئيسية | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/launcher.ts، lib/shell-features-core.ts) |
| `boot_resume` | تنبيه العودة بعد إعادة تشغيل الهاتف | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/launcher.ts، lib/shell-features-core.ts) |
| `app_shortcuts` | اختصارات أيقونة التطبيق | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/launcher.ts، lib/shell-features-core.ts) · الكابتن (lib/launcher.ts، lib/shell-features-core.ts) |
| `haptics` | اهتزاز خفيف عند اللمس | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/haptics.ts، lib/shell-features-core.ts، screens/Home.tsx) · الكابتن (lib/haptics.ts، lib/shell-features-core.ts، screens/t2/HomeT2.tsx) |
| `status_bubble` | فقاعة الحال العائمة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/launcher.ts، lib/shell-features-core.ts) |
| `native_location` | الموقع في الخلفية بفاصل لوحة البثّ (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/launcher.ts، lib/online-service.ts، lib/shell-features-core.ts) |
| `in_app_update` | «يوجد تحديث» من Google Play داخل التطبيق | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/native-flags.ts، lib/shell-features-core.ts، lib/update-gate.tsx) · الكابتن (lib/native-flags.ts، lib/shell-features-core.ts، lib/update-gate.tsx) |
| `in_app_review` | طلب تقييم المتجر بعد رحلة ناجحة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (api/types.ts، components/home/AdBoard.tsx، components/home/PromoBanners.tsx…) · الكابتن (api/types.ts، components/home/AdBoard.tsx، components/home/PromoBanners.tsx…) |
| `rate_prompt_rider` | «تقييمك يهمّنا» — تطبيق الراكب | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/rate-prompt.ts) · الكابتن (lib/rate-prompt.ts) |
| `rate_prompt_captain` | «تقييمك يهمّنا» — تطبيق الكابتن | — | يقرؤه | يقرؤه التطبيق: الكابتن (lib/rate-prompt.ts) |
| `rich_notifications` | إشعارات الكابتن الغنيّة (الراكب) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/shell-features-core.ts) |
| `display_accessibility` | النص الكبير والتباين العالي (التطبيقان) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/display.ts، lib/shell-features-core.ts) · الكابتن (lib/display.ts، lib/shell-features-core.ts) |
| `native_crash_reports` | تقارير تعطّل أندرويد الأصليّ (التطبيقان) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/native-crash.ts، lib/shell-features-core.ts) · الكابتن (lib/native-crash.ts، lib/shell-features-core.ts) |
| `bubble_demand_heat` | لون الطلب العالي في الفقاعة العائمة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/shell-features-core.ts، screens/t2/HomeT2.tsx) |
| `pickup_wait_timer` | مؤقّت الانتظار عند نقطة الالتقاط (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/shell-features-core.ts، screens/t2/HomeT2.tsx) |
| `smart_destination` | اقتراح الوجهة الذكيّ (الراكب) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts، lib/smart-destination.ts) · الكابتن (lib/shell-features-core.ts) |
| `native_call_ui` | مكالمة الرحلة كمكالمة حقيقيّة (التطبيقان) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/comms.tsx، lib/native-call.ts، lib/shell-features-core.ts) · الكابتن (lib/comms.tsx، lib/native-call.ts، lib/shell-features-core.ts) |
| `bubble_offer_card` | رفض الطلب من الفقاعة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/launcher.ts، lib/shell-features-core.ts) |
| `offer_tts` | نطق الطلب بالعربيّة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/launcher.ts، lib/shell-features-core.ts، screens/t2/SettingsT2.tsx) |
| `screen_secure` | منع لقطات الشاشة في المحفظة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/secure-screen.tsx، lib/shell-features-core.ts) · الكابتن (lib/secure-screen.tsx، lib/shell-features-core.ts) |
| `auto_night_keep_awake` | المظهر التلقائي والشاشة مضاءة أثناء الرحلة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/shell-features-core.ts، lib/theme.tsx، screens/t2/HomeT2.tsx…) |
| `motion_aware_location` | إرسال أقلّ حين يقف الكابتن | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/launcher.ts، lib/shell-features-core.ts) |
| `ride_live_notification` | إشعار الرحلة الحيّ (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/launcher.ts، lib/shell-features-core.ts) |
| `ride_live_tracking` | إشعار التتبّع الحيّ (الراكب) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/ride-live.ts، lib/shell-features-core.ts) · الكابتن (lib/shell-features-core.ts) |
| `mock_location_report` | بلاغ الموقع المزيّف (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/device-signals.ts، lib/shell-features-core.ts) |
| `root_report` | بلاغ الجهاز المعدَّل root (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/device-signals.ts، lib/shell-features-core.ts) |
| `volume_emergency` | زرّ الصوت للطوارئ (الراكب) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (components/VolumeEmergencySetting.tsx، lib/shell-features-core.ts، lib/volume-emergency.ts) · الكابتن (lib/shell-features-core.ts) |
| `ride_widget` | أداة «اطلب رحلة» على الشاشة الرئيسيّة (الراكب) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/launcher.ts، lib/shell-features-core.ts) · الكابتن (lib/shell-features-core.ts) |
| `weak_network_retry` | إعادة إرسال أفعال الرحلة عند ضعف الإنترنت (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/shell-features-core.ts، lib/until-sent.ts، screens/Home.tsx) |
| `sms_autofill` | ملء رمز التحقق من الرسالة تلقائياً (التطبيقان) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts، lib/sms-consent.ts) · الكابتن (lib/shell-features-core.ts، lib/sms-consent.ts) |
| `voice_ride_phrase` | الطلب بالصوت بجملة كاملة (الراكب) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts، lib/voice-input.ts) · الكابتن (lib/shell-features-core.ts) |
| `last_ride_mode` | وضع «آخر رحلة» (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/shell-features-core.ts، screens/t2/HomeT2.tsx) |
| `map_open_places` | الخريطة المفتوحة: أماكن ومبانٍ وصيانة (التطبيقان) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/open-layers.ts) · الكابتن (lib/open-layers.ts) |
| `map_place_suggestions` | «أضف مكاناً» و«اقترح تصحيحاً» (الراكب) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/open-layers.ts) · الكابتن (lib/open-layers.ts) |
| `map_live_traffic` | الازدحام من كباتننا (التطبيقان) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/open-layers.ts) · الكابتن (lib/open-layers.ts) |
| `map_road_reports` | بلاغات الطريق: صيانة · طريق مغلق · حادث · ازدحام | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/open-layers.ts) · الكابتن (lib/bubble-bridge.ts، lib/open-layers.ts) |
| `bubble_radial_menu` | القائمة الدائرية في الفقاعة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (components/t2/BubbleSettingsT2.tsx، lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `bubble_online_toggle` | إيقاف الاستقبال من الفقاعة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `bubble_today_card` | بطاقة اليوم في الفقاعة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `driver_break` | الاستراحة المؤقّتة 15 / 30 دقيقة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `bubble_busy_area` | أقرب منطقة مزدحمة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `bubble_last_ride` | «آخر رحلة» من الفقاعة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `bubble_goal_ring` | حلقة الهدف اليومي (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (components/t2/BubbleSettingsT2.tsx، lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `bubble_subscription_ring` | حلقة أيام الاشتراك (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `bubble_ride_panel` | لوحة الرحلة في الفقاعة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `quick_replies` | الردود السريعة بنقرة (التطبيقان) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/rider-bubble.ts، lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `bubble_wait_counter` | عدّاد الانتظار على الفقاعة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `bubble_road_report` | بلاغ الطريق من الفقاعة (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `bubble_sos` | الطوارئ بضغطة طويلة على الفقاعة (التطبيقان) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/rider-bubble.ts، lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `voice_offer_answer` | قبول العرض أو رفضه بالصوت (الكابتن) | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (components/t2/BubbleSettingsT2.tsx، lib/bubble-bridge.ts، lib/shell-features-core.ts) |
| `rider_bubble` | فقاعة الراكب العائمة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (components/RiderBubbleSetting.tsx، lib/rider-bubble.ts، lib/shell-features-core.ts) · الكابتن (lib/shell-features-core.ts) |
| `vehicle_inspection` | فحص المركبة | — | يقرؤه | يقرؤه التطبيق: الكابتن (screens/t2/PendingT2.tsx) |
| `driver_widgets_plus` | ودجات الكابتن الجديدة على الشاشة الرئيسيّة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/shell-features-core.ts) · الكابتن (lib/bubble-bridge.ts، lib/shell-features-core.ts، screens/t2/HomeT2.tsx…) |
| `rider_widgets_plus` | ودجات الراكب الجديدة على الشاشة الرئيسيّة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (lib/rider-bubble.ts، lib/shell-features-core.ts، lib/widget-feed.ts…) · الكابتن (lib/shell-features-core.ts) |
| `home_cars` | سيارات الرئيسية | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (screens/Home.tsx، screens/t2/HomeCarsT2.tsx، screens/t2/RiderHomeT2.tsx) · الكابتن (screens/t2/HomeT2.tsx، screens/t2/YourCarT2.tsx) |
| `widgets_announce` | إشعار «جديد: ودجات TAXO لشاشتك» | — | — | عبر الخادم: يرسل مرّةً إشعارَ «جديد: ودجات TAXO لشاشتك» للركّاب؛ يصل كأيِّ إشعار |
| `subscription_gifts` | «عدد أيام» و«سفير TAXO» في تسجيل الاشتراك | — | — | لا أثرَ له في التطبيقين مباشرةً: يفتح في اللوحة منحَ أيّام اشتراكٍ أو «سفير TAXO»، والكابتنُ يرى الاشتراكَ الناتجَ في شاشة اشتراكه |
| `taxo_cards_enabled` | «شحن ببطاقة TAXO» في المحفظة | يقرؤه | يقرؤه | يقرؤه التطبيق: الراكب (screens/t2/PackagesT2.tsx، screens/t2/WalletT2.tsx) · الكابتن (screens/t2/WalletT2.tsx) |
| `taxo_cards_captain_sales` | بيعُ الكباتن لبطاقات TAXO | — | يقرؤه | يقرؤه التطبيق: الكابتن (App.tsx، demo/engine.ts، lib/captain-services.ts…) |
| `cross_country_transfer_enabled` | التحويل بين الدول | يقرؤه | — | يقرؤه التطبيق: الراكب (screens/t2/TransferPhoneT2.tsx) |
| `launch_captain_bears_discounts` | حملة الإطلاق — الكابتن يتحمّل خصومات عروض الركّاب في فترته المجانية | — | — | عبر الخادم: مشغَّلاً يرى الكابتنُ في بطاقة الطلب سطرَ خصمٍ يتحمّله، ويُطلب منه مرّةً إقرارُ «شريك TAXO للإطلاق» |

## تطبيق الراكب (`customer-app`)

الشيفرة: 289 ملفّاً، 54819 سطراً، وCSS 12198 سطراً، والأصليّ 48 ملفّاً و5418 سطراً.

### الشاشات

| المسار | المكوّن | الملفّ |
|---|---|---|
| `/t/:token` | PublicTrackScreen | `screens/t2/PublicTrackT2` |
| `/login` | LoginScreen | `screens/Login` |
| `/register` | RegisterScreen | `screens/Register` |
| `/payments/card/return` | CardReturnScreen | `screens/CardReturn` |
| `/` | HomeScreen | `screens/Home` |
| `/rides` | RidesT2Screen | `screens/t2/RidesT2` |
| `/rides/:rideId` | RideDetailsScreen | `screens/RideDetails` |
| `/rides/:rideId/pay` | PaymentScreen | `screens/Payment` |
| `/payments/unconfirmed` | UnconfirmedT2Screen | `screens/t2/UnconfirmedT2` |
| `/rides/:rideId/rate` | RatingT2Screen | `screens/t2/RatingT2` |
| `/wallet` | WalletT2Screen | `screens/t2/WalletT2` |
| `/wallet/topup` | WalletTopupScreen | `screens/WalletTopup` |
| `/wallet/pay/return` | PayReturnT2Screen | `screens/t2/PayReturnT2` |
| `/wallet/pay/frame` | CheckoutFrameScreen | `lib/sofizpay-cvv` |
| `/redeem` | RedeemLink | `screens/t2/CardRedeemT2` |
| `/wallet/card` | CardRedeemT2Screen | `screens/t2/CardRedeemT2` |
| `/wallet/pay` | PayRequestT2Screen | `screens/t2/PayRequestT2` |
| `/wallet/transfer` | WalletTransferScreen | `screens/WalletTransfer` |
| `/account` | AccountT2Screen | `screens/t2/AccountT2` |
| `/account/places` | PlacesScreen | `screens/Places` |
| `/account/referrals` | ReferralsScreen | `screens/Referrals` |
| `/loyalty` | LoyaltyT2 | `screens/t2/LoyaltyT2` |
| `/gift-points` | GiftPointsT2 | `screens/t2/GiftPointsT2` |
| `/offers` | RiderOffersT2 | `screens/t2/RiderOffersT2` |
| `/plans` | PlansT2 | `screens/t2/PlansT2` |
| `/packages` | PackagesT2 | `screens/t2/PackagesT2` |
| `/support` | SupportListT2 | `screens/t2/SupportT2` |
| `/support/:ticketId` | SupportThreadT2 | `screens/t2/SupportT2` |
| `/rides/:rideId/report` | ReportRideT2 | `screens/t2/SupportT2` |
| `/account/bookings` | BookingsScreen | `screens/Bookings` |
| `/account/commute` | CommutePlanT2Screen | `screens/t2/CommuteT2` |
| `/account/commutes` | CommutesT2Screen | `screens/t2/CommuteT2` |
| `/services/:service` | ServiceRouteT2 | `screens/t2/ServiceRouteT2` |
| `/account/intercity` | IntercityT2Screen | `screens/t2/IntercityT2` |
| `/account/intercity/bookings` | IntercityBookingsT2Screen | `screens/t2/IntercityT2` |
| `/account/settings` | SettingsScreen | `screens/Settings` |
| `/account/permissions` | PermissionsScreen | `screens/Permissions` |
| `/account/notifications` | NotificationsT2Screen | `screens/t2/NotificationsT2` |
| `/account/cards` | CardsScreen | `screens/Cards` |
| `/account/delete` | DeleteAccountScreen | `screens/DeleteAccount` |
| `/account/legal` | LegalT2Screen | `screens/t2/LegalT2` |
| `/account/licenses` | LicensesT2Screen | `screens/t2/LicensesT2` |
| `/account/help` | HelpT2Screen | `screens/t2/HelpT2` |
| `/account/feedback` | FeedbackRouteT2 | `screens/t2/ShareFeedbackT2` |
| `/account/feedback/mine` | MyFeedbackT2Screen | `screens/t2/ShareFeedbackT2` |
| `/rate` | RateRoute | `screens/RateRoute` |
| `/account/profile` | ProfileScreen | `screens/Profile` |
| `/account/women` | WomenServiceT2Screen | `screens/t2/WomenServiceT2` |
| `*` | — | — |

### ألواحٌ ونوافذُ وبوّاباتٌ وبطاقاتٌ ليست مساراً (180)

- `App.tsx`: App
- `components/BottomNavT2.tsx`: BottomNavT2
- `components/ConnectionBanner.tsx`: ConnectionBanner
- `components/DemoBanner.tsx`: DemoBanner
- `components/DisplaySettings.tsx`: DisplaySettings
- `components/FollowUs.tsx`: FollowUs
- `components/GiftShortcut.tsx`: GiftShortcut
- `components/HelpImprove.tsx`: HelpImproveSection
- `components/NotificationTones.tsx`: NotificationTones، ToneSync
- `components/PackagesShortcut.tsx`: PackagesAccountCard، PackagesHomeTile
- `components/PermissionHint.tsx`: PermissionHint، ReadinessBar
- `components/PhonePendingNotice.tsx`: PhonePendingNotice
- `components/ProfilePhoto.tsx`: ProfilePhoto
- `components/QrCode.tsx`: QrCode
- `components/RateCard.tsx`: RateCard، RateCardHost
- `components/RiderBubbleSetting.tsx`: RiderBubbleSetting
- `components/StaleShellNotice.tsx`: StaleShellNotice
- `components/Toasts.tsx`: Toasts
- `components/VolumeEmergencySetting.tsx`: VolumeEmergencySetting
- `components/WomenModeNotice.tsx`: WomenModeNotice
- `components/account/PhotoCard.tsx`: PhotoCard
- `components/account/SignOutEverywhere.tsx`: SignOutEverywhereRow
- `components/city/CityField.tsx`: CitiesUnavailable، CityField، CitySetting
- `components/home/DestinationSearch.tsx`: DestinationSearch
- `components/home/MapCard.tsx`: MapCard
- `components/home/PlaceSearchV2.tsx`: PlaceSearchV2
- `components/home/PromoBanners.tsx`: BannerImage، OfferCard، PromoBanners
- `components/home/ServiceTiles.tsx`: ServiceTiles
- `components/home/StopsEditor.tsx`: StopsEditor
- `components/map/MapView.tsx`: MapView
- `components/map/PlaceSuggestSheet.tsx`: PlaceSuggestSheet
- `components/payment/CardChoice.tsx`: CardChoice
- `components/payment/CliqPanel.tsx`: CliqPanel، CopyRow
- `components/payment/PaymentPicker.tsx`: PaymentPicker
- `components/payment/PaymentsList.tsx`: PaymentsList
- `components/ride/DestinationChangeT2.tsx`: DestinationChangeT2
- `components/ride/DriverAvatar.tsx`: DriverAvatar
- `components/ride/EmergencyT2.tsx`: EmergencyRowT2
- `components/ride/PauseNotice.tsx`: PauseNotice
- `components/ride/RideComms.tsx`: RideComms
- `components/ride/RideOfferNoteT2.tsx`: RideOfferNoteT2
- `components/ride/StopProgress.tsx`: StopProgress
- `components/ride/TripInvoiceButton.tsx`: TripInvoiceButton
- `components/t2/AddWidgetCard.tsx`: AddWidgetCard
- `components/t2/BecomeButton.tsx`: BecomeDriverButton
- `components/t2/PolicyConsentT2.tsx`: PolicyConsentT2
- `components/t2/TestMarket.tsx`: TestMarketAuto، TestMarketSection
- `components/t2/VerifyCode.tsx`: VerifyCode
- `components/ui/Button.tsx`: Button
- `components/ui/Feedback.tsx`: Badge، EmptyState، ErrorNote، Spinner، SuccessNote
- `components/ui/Field.tsx`: Field
- `components/ui/Motion.tsx`: RouteTransition، Stagger، StaggerItem
- `components/ui/Screen.tsx`: Screen
- `components/ui/Sheet.tsx`: DrawerSheet، Sheet
- `components/wallet/TopupSheet.tsx`: TopupSheet
- `components/welcome/Welcome.tsx`: Welcome
- `lib/app-tour.tsx`: AppTour
- `lib/brand.tsx`: BrandProvider
- `lib/city-gate.tsx`: CityGate
- `lib/comms.tsx`: CommsProvider
- `lib/config.tsx`: ConfigProvider
- `lib/icon-set.tsx`: IconSetSwitch
- `lib/my-photo.tsx`: MyAvatarFace
- `lib/pay-return.tsx`: PayReturnLinks، PublicPayReturn
- `lib/places.tsx`: PlacesProvider
- `lib/reconsent-gate.tsx`: ReconsentGate
- `lib/ride.tsx`: RideProvider
- `lib/secure-screen.tsx`: SecureScreen
- `lib/session.tsx`: SessionProvider
- `lib/theme.tsx`: ThemeProvider
- `lib/update-gate.tsx`: UpdateGate
- `screens/RestoreAccount.tsx`: RestoreAccountScreen
- `screens/t2/CommsT2.tsx`: CommsButtonsT2، CommsLayerT2
- `screens/t2/ConfirmRideT2.tsx`: ConfirmRideT2
- `screens/t2/DrawerT2.tsx`: DrawerT2
- `screens/t2/FeedbackT2.tsx`: FeedbackT2Screen
- `screens/t2/FirstRideT2.tsx`: FirstRideBusyT2، FirstRideQuoteT2، FirstRideTicketT2
- `screens/t2/ForOtherT2.tsx`: ForOtherOptionT2، ForOtherSheetT2، ForOtherTrackT2، PhoneFieldsT2
- `screens/t2/HomeCarsT2.tsx`: HomeCategoriesT2، HomeSearchT2
- `screens/t2/HomeMapT2.tsx`: LocateButtonT2، MapHeaderT2، PickingSheetT2، PinT2، WhereToSheetT2
- `screens/t2/HourlyT2.tsx`: HourlySheetT2، HourlyTrackT2
- `screens/t2/KitT2.tsx`: BlankT2، LoaderT2، NoteT2، SubHeadT2
- `screens/t2/MoneyT2.tsx`: AmountCardT2، BannerT2، BusyLabel، HeadT2، QuickAmountsT2، SheetModalT2، UnitNoteT2، WaitT2
- `screens/t2/NegotiationT2.tsx`: NegotiateBlockT2، NegotiationTrackT2
- `screens/t2/OutcomeT2.tsx`: OutcomeSheetT2
- `screens/t2/PackageOptionT2.tsx`: PackageOptionT2
- `screens/t2/ParcelT2.tsx`: ParcelOptionT2، ParcelSheetT2، ParcelTrackT2
- `screens/t2/PayDz.tsx`: BaridiMobDetails، GatewayDownNote، PaymentEmailNote، SupportLine
- `screens/t2/RiderHomeT2.tsx`: RiderHomeT2
- `screens/t2/SheetT2.tsx`: SheetT2
- `screens/t2/TrackingT2.tsx`: ApproachChipT2، ThemeButtonT2، TrackingSheetT2، TripCardT2
- `screens/t2/TransferPhoneT2.tsx`: TransferPhoneT2
- `screens/t2/TripPrefsT2.tsx`: TripPrefsT2
- `screens/t2/WomenRideT2.tsx`: RideCodeCardT2، WomenApproachChipT2، WomenCaptainCardT2، WomenNoCaptainT2، WomenPausedChoiceT2، WomenRequestHeadT2
- `taxo2/Auth.tsx`: AuthAvatar، AuthBirth، AuthBlock، AuthChoice، AuthCode، AuthConditions، AuthConsent، AuthCountrySheet، AuthError، AuthInput، AuthKeypad، AuthOr، AuthPage، AuthPhone، AuthPlate، AuthSecret، AuthTitle، AuthTop، AuthTopV43، AuthWelcome، AuthWomenNote
- `taxo2/Celebrate.tsx`: Celebrate
- `taxo2/DateField.tsx`: DateField
- `taxo2/Edges.tsx`: ScreenEdges
- `taxo2/Flag.tsx`: Flag
- `taxo2/FloatBar.tsx`: FloatBar
- `taxo2/Fx.tsx`: FxSwatch
- `taxo2/Icon.tsx`: Icon
- `taxo2/Switch.tsx`: Switch
- `taxo2/ThemePicker.tsx`: ThemePicker
- `taxo2/W1.tsx`: WelcomeW1
- `taxo2/Wordmark.tsx`: Wordmark

### المزايا الأصليّة

**الأذونات**: ACCESS_COARSE_LOCATION · ACCESS_FINE_LOCATION · INTERNET · MANAGE_OWN_CALLS · MODIFY_AUDIO_SETTINGS · POST_NOTIFICATIONS · RECORD_AUDIO · SYSTEM_ALERT_WINDOW · USE_FULL_SCREEN_INTENT · VIBRATE

**الروابطُ العميقة**: `https://taxo.tajora.ly/i/` · `taxo-driver://handoff` · `taxo-rider://handoff` · `taxo-rider://pay`

**الودجات**: tw_info_current · tw_info_discount · tw_info_favorites · tw_info_home · tw_info_nearest · tw_info_offers · tw_info_on_the_way · tw_info_points · tw_info_quick · tw_info_recent · tw_info_request · tw_info_schedule · tw_info_services · tw_info_wallet · tw_info_work · widget_ride_info · widget_rider_quick_info

**قنواتُ الإشعار**: taxo.accepted · taxo.accepted.s2_5 · taxo.approaching · taxo.arrived · taxo.bubble.session · taxo.call · taxo.call.v2 · taxo.ended · taxo.general · taxo.general.beep · taxo.payment · taxo.ride.live · taxo.started

| المكوّن | النوع | ما يسمعه |
|---|---|---|
| .MainActivity | activity | MAIN، VIEW |
| androidx.core.content.FileProvider | provider | — |
| .CallMessagingService | service | MESSAGING_EVENT |
| .RideWidget | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .RiderQuickWidget | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Request | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$OnTheWay | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Quick | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Favorites | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Wallet | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Discount | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Schedule | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Services | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Current | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Home | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Work | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Points | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Recent | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Offers | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Nearest | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .CallDeclineReceiver | receiver | — |
| .TaxoConnectionService | service | ConnectionService |
| .HmsPushService | service | MESSAGING_EVENT |
| .RideNoticeProbe | receiver | SHOW_RIDE_NOTICE |

| الإضافة | النكهة | الوظائف |
|---|---|---|
| AppUpdate | gms | source، start |
| InAppReview | gms | request |
| SmsConsent | gms | listen، stop |
| AppUpdate | huawei | source، start |
| PushNotifications | huawei | register، unregister |
| HmsPush | huawei | getToken |
| InAppReview | huawei | request |
| SmsConsent | huawei | listen، stop |
| CallBridge | main | available، end، reportIncoming، setActive، startOutgoing |
| InstallReferrer | main | get |
| Launcher | main | consume، pinSupported، pinWidget، setPrefs، setShortcuts |
| NativeCrash | main | take |
| Permissions | main | open، request، status |
| RideLive | main | clear، show |
| RiderBubble | main | remember |
| ScreenSecure | main | keepOn، set |
| SecureFlush | main | flush |
| SpeechInput | main | listen |
| SystemBars | main | setLight |
| TextZoom | main | set |
| VolumeTrigger | main | arm |

**إضافاتٌ جاهزة**: @aparajita/capacitor-biometric-auth · @aparajita/capacitor-secure-storage · @capacitor/android · @capacitor/app · @capacitor/app-launcher · @capacitor/core · @capacitor/geolocation · @capacitor/ios · @capacitor/push-notifications · @capacitor/share

### الأزرارُ والخاناتُ والمفاتيحُ والروابط (665)


**App.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /login — في Guarded
- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى / — في Anonymous
- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى / — في App

**components/DemoBanner.tsx**

- زرّ: «خروج» — في DemoBanner

**components/DisplaySettings.tsx**

- زرّ: (بلا نصٍّ مكتوب) يبدّل بين تشغيلٍ وإطفاء — في Row
- زرّ: «نص كبير» — في DisplaySettings
- زرّ: «تباين عالٍ» — في DisplaySettings

**components/FollowUs.tsx**

- زرّ: (بلا نصٍّ مكتوب) يفتح رابطاً خارج التطبيق — في FollowUs، قرب «تابعنا»

**components/GiftShortcut.tsx**

- زرّ: «متجر الهدايا / نقاط الهدايا» — في GiftShortcut

**components/HelpImprove.tsx**

- زرّ: «بطاقة Google داخل التطبيق، بدون ما تطلع منه / قيّم التطبيق» — في HelpImproveSection
- زرّ: «بتوصل للدعم مباشرة وبخصوصيّة / شاركنا ملاحظاتك» — في HelpImproveSection

**components/NotificationTones.tsx**

- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في NotificationTones، قرب «استمع إلى {0}»
- زرّ: «استمع إلى {0}» — في NotificationTones

**components/PackagesShortcut.tsx**

- زرّ: «{0} كم باقية · تنتهي {1} / باقاتي» — في PackagesAccountCard
- زرّ: «{0} كم في باقتك / باقاتي» — في PackagesHomeTile

**components/PermissionHint.tsx**

- زرّ: «ليس الآن / متابعة» — في PermissionHint
- زرّ: «ليس الآن / متابعة» — في PermissionHint
- زرّ: «متابعة» — في PermissionHint
- زرّ: «ليس الآن» — في PermissionHint

**components/PhonePendingNotice.tsx**

- رابط: «أكّده الآن» — في CalloutT2 ⇐ CONFIRM_PATH
- رابط: «أكّده الآن» — في PhonePendingNotice ⇐ CONFIRM_PATH
- رابط: «أكّده الآن» — في PhonePendingNotice ⇐ CONFIRM_PATH

**components/ProfilePhoto.tsx**

- زرّ: «صورة الملف» — في ProfilePhoto
- خانة: (بلا نصٍّ مكتوب) يختار خياراً — في ProfilePhoto
- خانة: (بلا نصٍّ مكتوب) يختار خياراً — في ProfilePhoto
- زرّ: «اختيار من المعرض / التقاط صورة / تراجع» — في ProfilePhoto
- زرّ: «اختيار من المعرض / التقاط صورة / تراجع» — في ProfilePhoto
- زرّ: «التقاط صورة» — في ProfilePhoto
- زرّ: «اختيار من المعرض» — في ProfilePhoto
- زرّ: «تعديل» — في ProfilePhoto
- زرّ: «نعم، احذفها» — في ProfilePhoto
- زرّ: «تراجع» — في ProfilePhoto
- زرّ: «حذف» — في ProfilePhoto
- زرّ: (بلا نصٍّ مكتوب) يسحب الصورةَ داخل إطار القصّ ليختار الجزءَ الظاهر منها — في ProfilePhoto، قرب «إلغاء»
- خانة: «التكبير» — في ProfilePhoto
- زرّ: «جارٍ الحفظ… / حفظ» — في ProfilePhoto
- زرّ: «إلغاء» — في ProfilePhoto

**components/RateCard.tsx**

- زرّ: «قيّم الآن» — في RateCard
- زرّ: «لاحقاً» — في RateCard
- زرّ: «لا تُظهرها مجدداً» — في RateCard

**components/RiderBubbleSetting.tsx**

- زرّ: «فقاعة الرحلة / فقاعةٌ صغيرةٌ فوق التطبيقات أثناء البحث والرحلة: وقتُ الوصول والمركبة، والاتصالُ والرسائلُ والم» — في RiderBubbleSetting

**components/StaleShellNotice.tsx**

- زرّ: «إغلاق» — في StaleShellNotice

**components/Toasts.tsx**

- زرّ: «إغلاق» — في Toasts

**components/VolumeEmergencySetting.tsx**

- زرّ: «اضغط «خفض الصوت» ثلاث مرّات سريعاً أثناء الرحلة والتطبيق مفتوح. / زرّ الصوت للطوارئ» — في VolumeEmergencySetting
- خانة: «رقم الجهة» — في VolumeEmergencySetting
- زرّ: «فعّل» — في VolumeEmergencySetting

**components/WomenModeNotice.tsx**

- زرّ: «إغلاق» — في WomenModeNotice

**components/account/SignOutEverywhere.tsx**

- زرّ: «إنهاء كل الجلسات» — في SignOutEverywhereRow
- زرّ: «إنهاء كل الجلسات» — في SignOutEverywhereRow
- زرّ: «إلغاء» — في SignOutEverywhereRow

**components/city/CityField.tsx**

- زرّ: «أعد المحاولة» — في CitiesUnavailable
- زرّ: «اختر مدينتك / جارٍ تحميل المدن… / نحدّد مدينتك من موقعك…» — في CityField
- زرّ: «إغلاق» — في CityList
- خانة: «ابحث عن مدينتك» — في CityList
- زرّ: (بلا نصٍّ مكتوب) أيقونة تأكيد — يختار خياراً — في CityList
- خانة: (بلا نصٍّ مكتوب) يختار خياراً — في CitySetting، قرب «المدينة»

**components/home/DestinationSearch.tsx**

- خانة: «ابحث عن عنوان أو معلم» — في DestinationSearchClassic
- زرّ: «قل وجهتك بصوتك / يستمع…» — في DestinationSearchClassic
- زرّ: «حدّدها على الخريطة بالدبوس» — في DestinationSearchClassic
- زرّ: «موقعي الحالي» — في DestinationSearchClassic
- زرّ: «بلا وجهة — تقولها للكابتن في الطريق» — في DestinationSearchClassic
- زرّ: (بلا نصٍّ مكتوب) أيقونة flight_takeoff — يختار خياراً — في DestinationSearchClassic، قرب «المطارات»
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في DestinationSearchClassic، قرب «أماكن محفوظة»
- زرّ: (بلا نصٍّ مكتوب) أيقونة الموعد — يختار خياراً — في DestinationSearchClassic، قرب «وجهات أخيرة»
- زرّ: (بلا نصٍّ مكتوب) أيقونة location_on — يختار خياراً — في DestinationSearchClassic

**components/home/MapCard.tsx**

- زرّ: «توسيع» — في MapCard
- زرّ: «إغلاق الخريطة» — في MapCard

**components/home/PlaceSearchV2.tsx**

- زرّ: «حدّد على الخريطة» — في PlaceSearchV2
- خانة: «ابحث عن المكان لحفظه / ابحث عن مكان أو شارع أو حي» — في PlaceSearchV2
- زرّ: «امسح البحث» — في PlaceSearchV2
- زرّ: «قل وجهتك بصوتك / يستمع…» — في PlaceSearchV2
- زرّ: «إلغاء» — في PlaceSearchV2
- زرّ: «موقعي الحالي» — في PlaceSearchV2
- زرّ: «بلا وجهة — تقولها للكابتن في الطريق» — في PlaceSearchV2
- زرّ: (بلا نصٍّ مكتوب) يختار مكاناً محفوظاً وجهةً — في PlaceSearchV2، قرب «أضف البيت»
- زرّ: (بلا نصٍّ مكتوب) يبدأ حفظَ مكانٍ باسم «البيت» أو «العمل» — في PlaceSearchV2، قرب «أضف البيت»
- زرّ: «احذف من الأخيرة» — في PlaceSearchV2
- زرّ: «أعد المحاولة» — في PlaceSearchV2
- زرّ: «أزل من المحفوظة / احفظ هذا المكان» — في PlaceSearchV2
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في ResultRow

**components/home/PromoBanners.tsx**

- زرّ: (بلا نصٍّ مكتوب) يفتح اللافتةَ — عرضَها أو رابطَها — في PromoBanners
- زرّ: «لافتة {0}» — في PromoBanners
- زرّ: (بلا نصٍّ مكتوب) يسحب لافتاتِ العروض يميناً ويساراً، واللمسةُ الواحدةُ تفتح اللافتة — في PromoBanners
- زرّ: (بلا نصٍّ مكتوب) يفتح اللافتةَ — عرضَها أو رابطَها — في PromoBanners

**components/home/ServiceTiles.tsx**

- زرّ: «جديد / قريباً» — في ServiceTiles

**components/home/StopsEditor.tsx**

- زرّ: «تحريك لأعلى» — في StopsEditor
- زرّ: «تحريك لأسفل» — في StopsEditor
- زرّ: «حذف المحطة» — في StopsEditor

**components/map/PlaceSuggestSheet.tsx**

- زرّ: «تمّ» — في PlaceSuggestSheet
- خانة: «الاسمُ الصحيح بالعربيّة» — في PlaceSuggestSheet
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في PlaceSuggestSheet، قرب «النوع»
- خانة: «ملاحظة (اختياري)» — في PlaceSuggestSheet
- زرّ: «أرسل للمراجعة» — في PlaceSuggestSheet

**components/payment/CardChoice.tsx**

- زرّ: «ادفع الآن / متابعة إلى صفحة الدفع» — في CardChoice
- زرّ: «تراجع» — في CardChoice
- زرّ: «بطاقة / تنتهي» — في CardChoice
- زرّ: «بطاقة جديدة» — في CardChoice
- مفتاح: (بلا نصٍّ مكتوب) يختار حفظَ البطاقة للدفع لاحقاً أو عدمَه — في CardChoice، قرب «احفظ هذه البطاقة للدفع بضغطة لاحقاً»

**components/payment/CliqPanel.tsx**

- رابط: «افتح تطبيق البنك» — في CliqPanel ⇐ charge.deep_link
- زرّ: «نسخ {0}» — في CopyRow

**components/payment/PaymentPicker.tsx**

- زرّ: «إغلاق» — في PaymentPicker
- زرّ: (بلا نصٍّ مكتوب) أيقونة تأكيد — يختار خياراً — في PaymentPicker، قرب «طريقة الدفع»

**components/ride/DestinationChangeT2.tsx**

- زرّ: «تأكيد / جارٍ التأكيد…» — في DestinationChangeT2
- زرّ: «إلغاء» — في DestinationChangeT2
- زرّ: «تعديل الوجهة / نحسب السعر الجديد…» — في DestinationChangeT2

**components/ride/EmergencyT2.tsx**

- زرّ: «طوارئ» — في EmergencyRowT2
- زرّ: «نبّه فريق TAXO الآن / يُرسل…» — في EmergencyRowT2
- رابط: «اتّصل بالطوارئ» — في EmergencyRowT2 ⇐ `tel:${number}`

**components/ride/TripInvoiceButton.tsx**

- زرّ: «تنزيل الفاتورة PDF / جارٍ تجهيز الفاتورة…» — في TripInvoiceButton

**components/t2/AddWidgetCard.tsx**

- زرّ: «أضف ودجت TAXO لشاشتك» — في AddWidgetCard
- زرّ: «أضف» — في AddWidgetCard
- زرّ: «إغلاق» — في AddWidgetCard

**components/t2/BecomeButton.tsx**

- زرّ: (بلا نصٍّ مكتوب) زرُّ التبديل بين التطبيقين — يفتح التطبيقَ الآخر بالحساب نفسِه، أو يبدأ إضافةَ الدور إن لم يكن له — في BecomeDriverButton

**components/t2/PolicyConsentT2.tsx**

- زرّ: (بلا نصٍّ مكتوب) يؤشّر الموافقةَ على وثيقةٍ من وثائق الشروط أو يلغيها — في PolicyConsentT2

**components/t2/TestMarket.tsx**

- زرّ: «حسابُ تجربة — تصل كلَّ سوقٍ ولو كان مغلقاً، ورصيدُه «رصيد تجريبي» لا يغادر المنصّة» — في TestMarketSection

**components/t2/VerifyCode.tsx**

- زرّ: «تعديل الرقم» — في VerifyCode
- نموذج: «إعادة إرسال الرمز / إعادة الإرسال خلال / جارٍ إرسال الرمز…» — في VerifyCode
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الرمز» — في VerifyCode، قرب «إعادة إرسال الرمز»
- زرّ: «إعادة إرسال الرمز» — في VerifyCode
- زرّ: (بلا نصٍّ مكتوب) يعيد إرسالَ رمز التحقّق بقناةٍ بديلة — في VerifyCode، قرب «لحظة…»

**components/ui/ErrorBoundary.tsx**

- زرّ: «أعد المحاولة» — في components/ui/ErrorBoundary.tsx
- زرّ: «العودة للرئيسية» — في components/ui/ErrorBoundary.tsx
- زرّ: «أرسل تقريراً» — في components/ui/ErrorBoundary.tsx
- خانة: «ماذا كنت تفعل حين توقفت الشاشة؟» — في components/ui/ErrorBoundary.tsx
- زرّ: «إرسال / يُرسل…» — في components/ui/ErrorBoundary.tsx

**components/ui/Screen.tsx**

- زرّ: «رجوع» — في Screen

**components/wallet/TopupSheet.tsx**

- زرّ: «الدفع بالبطاقة / ببطاقتك البنكيّة — يُضاف فورَ تأكيد الدفع / مقترحة — ببطاقتك البنكيّة، يُضاف فورَ تأكيد الدفع» — في TopupSheet
- زرّ: «الشحن بالعملات الرقمية / من محفظتك الرقميّة بباقاتٍ ثابتة: {0} — تُضاف فورَ تأكيد الدفع» — في TopupSheet
- خانة: «المبلغ» — في TopupSheet
- زرّ: «أدخل رمز البطاقة — يُضاف فوراً / اختر أحد المبالغ أعلاه للدفع عبر {0} / ادفع بالبطاقة عبر {0} — يُضاف فورَ تأك» — في TopupSheet
- زرّ: «بطاقة / شحن فوري عبر صفحة الدفع الآمنة» — في TopupSheet
- زرّ: «حوّل ثم يُضاف بعد التأكد / كليك» — في TopupSheet

**components/welcome/Welcome.tsx**

- زرّ: «إعادة المحاولة» — في BootWait

**lib/app-tour.tsx**

- زرّ: «تخطٍّ» — في AppTour
- زرّ: «السابق» — في AppTour
- زرّ: «ابدأ / التالي» — في AppTour

**lib/city-gate.tsx**

- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «المدينة» — في CityAsk، قرب «المدينة»
- زرّ: «حفظ / لحظة…» — في CityAsk
- زرّ: «لاحقاً» — في CityAsk

**lib/pay-return.tsx**

- رابط: «افتح تطبيق TAXO» — في PublicPayReturn ⇐ open

**lib/reconsent-gate.tsx**

- زرّ: «إخفاء النص الكامل / اقرأ النص الكامل» — في ReconsentGate
- زرّ: «أوافق» — في ReconsentGate
- زرّ: «لا أوافق — تسجيل الخروج» — في ReconsentGate

**lib/sofizpay-cvv.tsx**

- زرّ: «؟ / أين أجد CVV2؟» — في CheckoutFrameScreen
- زرّ: «لا تظهر صفحة الدفع؟ افتحها كاملةً» — في CheckoutFrameScreen
- زرّ: «3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف. / أين أجد CVV2؟ / فهمت» — في CheckoutFrameScreen
- زرّ: «3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف. / أين أجد CVV2؟ / فهمت» — في CheckoutFrameScreen
- زرّ: «فهمت» — في CheckoutFrameScreen

**lib/update-gate.tsx**

- رابط: «تحديث» — في Blocking ⇐ verdict.download_url ?? "#"
- رابط: «حدّث الآن» — في Notice ⇐ verdict.download_url ?? "#"
- زرّ: «لاحقاً» — في Notice

**screens/Bookings.tsx**

- زرّ: «ألغِ الحجز» — في BookingsScreen
- رابط: «تفاصيل الرحلة» — في BookingsScreen ⇐ `/rides/${booking.ride_id}`

**screens/CardReturn.tsx**

- زرّ: «أعد الاستعلام» — في CardReturnScreen
- زرّ: «متابعة» — في CardReturnScreen

**screens/Cards.tsx**

- زرّ: «اجعلها الافتراضية» — في CardsScreen
- زرّ: «حذف البطاقة» — في CardsScreen

**screens/DeleteAccount.tsx**

- زرّ: (بلا نصٍّ مكتوب) ينتقل إلى الخطوة التالية في حذف الحساب (الرصيد ثمّ التأكيد) — في DeleteAccountScreen
- زرّ: (بلا نصٍّ مكتوب) يفتح الشاشة /wallet/transfer — في DeleteAccountScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «كلمة التأكيد» — في DeleteAccountScreen
- زرّ: (بلا نصٍّ مكتوب) ينتقل إلى الخطوة التالية في حذف الحساب (الرصيد ثمّ التأكيد) — في DeleteAccountScreen
- زرّ: (بلا نصٍّ مكتوب) يحفظ أو يؤكّد — في DeleteAccountScreen
- زرّ: (بلا نصٍّ مكتوب) يرجع إلى الشاشة السابقة — في DeleteAccountScreen

**screens/Home.tsx**

- زرّ: «الازدحام» — في HomeScreen
- زرّ: «أضف مكاناً» — في HomeScreen
- زرّ: «اذهب إلى هنا» — في HomeScreen
- زرّ: «انطلق من هنا» — في HomeScreen
- زرّ: «اقترح تصحيحاً» — في HomeScreen
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في HomeScreen

**screens/Login.tsx**

- زرّ: «أضف ملفّ الراكب إلى حسابي» — في LoginScreen
- نموذج: «أرسل رمز الدخول / أضف ملفّ الراكب إلى حسابي / الدخول بحساب آخر» — في LoginScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رقم الهاتف» — في LoginScreen، قرب «رقم الهاتف»
- زرّ: «أضف ملفّ الراكب إلى حسابي» — في LoginScreen
- زرّ: «الدخول بـ» — في LoginScreen
- زرّ: «الدخول بحساب آخر» — في LoginScreen
- رابط: «أنشئ حساباً» — في LoginScreen ⇐ /register

**screens/Payment.tsx**

- زرّ: «قيّم رحلتك» — في PaymentScreen
- زرّ: «الدفع بالبطاقة» — في PaymentScreen
- زرّ: (بلا نصٍّ مكتوب) يدفع أو يشحن — في PaymentScreen، قرب «الدفع بالبطاقة»
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في PaymentScreen، قرب «الدفع بالبطاقة»
- زرّ: «طريقة أخرى» — في PaymentScreen
- زرّ: «الدفع بالبطاقة / الدفع عبر Dpay / جارٍ…» — في PaymentScreen
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في PaymentScreen، قرب «{0} بقناة {1} بانتظار التأكيد»

**screens/Permissions.tsx**

- زرّ: «تفعيل» — في PermissionsScreen
- زرّ: «تحقّق / تفعيل» — في PermissionsScreen

**screens/Places.tsx**

- زرّ: «أعد المحاولة» — في PlacesScreen
- زرّ: «تعديل» — في PlacesScreen
- زرّ: «احفظ» — في PlacesScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الاسم» — في PlaceForm، قرب «اسم المكان»
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الأيقونة» — في PlaceForm، قرب «أيقونة المكان»
- زرّ: «حفظ» — في PlaceForm
- زرّ: «إلغاء» — في PlaceForm
- زرّ: «حذف» — في ConfirmDelete
- زرّ: «تأكيد» — في ConfirmDelete
- زرّ: «تراجع» — في ConfirmDelete

**screens/Profile.tsx**

- زرّ: «أثبت رقمي الآن» — في ProfileScreen
- خانة: «من يقودني افتراضياً» — في ProfileScreen
- زرّ: «تسجيل الخروج» — في ProfileScreen

**screens/Referrals.tsx**

- زرّ: «انسخ / نُسخ» — في ReferralsScreen
- زرّ: «شارك» — في ReferralsScreen

**screens/Register.tsx**

- نموذج: «أنثى / إقرارٌ ذاتيٌّ بلا وثيقة، لمطابقة تفضيلات الرحلات وحدها، ولا يظهر لأحد. / الاسم الكامل» — في RegisterScreen
- خانة: «الاسم الكامل» — في RegisterScreen
- خانة: «الجنس» — في RegisterScreen
- خانة: «البريد الإلكتروني (اختياري)» — في RegisterScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «تاريخ الميلاد» — في RegisterScreen، قرب «تاريخ الميلاد (اختياري)»
- خانة: «رمز الدعوة (اختياري)» — في RegisterScreen
- مفتاح: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الموافقة على الشروط» — في RegisterScreen، قرب «أنثى»
- زرّ: «تسجيل الدخول» — في RegisterScreen
- نموذج: «ادخل بحسابي / رقم الهاتف / لحظة…» — في RegisterScreen
- زرّ: «ادخل بحسابي» — في RegisterScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رقم الهاتف» — في RegisterScreen، قرب «رقم الهاتف»
- رابط: «ادخل» — في RegisterScreen ⇐ /login

**screens/RestoreAccount.tsx**

- زرّ: (بلا نصٍّ مكتوب) يستعيد الحسابَ المطلوبَ حذفُه — في RestoreAccountScreen
- زرّ: (بلا نصٍّ مكتوب) يخرج من الحساب — في RestoreAccountScreen

**screens/RideDetails.tsx**

- زرّ: «رجوع» — في RideDetailsScreen
- زرّ: «رجوع» — في RideDetailsScreen
- زرّ: «رجوع» — في RideDetailsScreen
- زرّ: «إكمال الدفع» — في RideDetailsScreen
- زرّ: «قيّم هذه الرحلة» — في RideDetailsScreen
- زرّ: «أعد الطلب» — في RideDetailsScreen
- زرّ: «نسيت شيئاً في السيارة» — في RideDetailsScreen
- زرّ: «شكوى على هذه الرحلة» — في RideDetailsScreen

**screens/Settings.tsx**

- زرّ: «إشعارات العروض والكوبونات» — في SettingsScreen
- زرّ: «صوت الإشعارات» — في SettingsScreen
- زرّ: «أصوات التطبيق» — في SettingsScreen
- خانة: «المظهر» — في SettingsScreen
- زرّ: «السِمة الوردية» — في SettingsScreen
- خانة: «اللغة» — في SettingsScreen
- زرّ: «الدخول بـ{0}» — في SettingsScreen
- زرّ: «إرسال تقارير الأعطال» — في SettingsScreen
- زرّ: (بلا نصٍّ مكتوب) يبدّل بين تشغيلٍ وإطفاء — في Toggle

**screens/WalletTopup.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /wallet/pay — في WalletTopupScreen
- رابط: «افتح تطبيق البنك» — في WalletTopupScreen ⇐ cliq.deep_link
- زرّ: «حوّلتُ — تحقّق الآن» — في WalletTopupScreen
- زرّ: «رجوع» — في WalletTopupScreen
- خانة: «المبلغ» — في WalletTopupScreen
- زرّ: «كليك — رمز فوري» — في WalletTopupScreen
- زرّ: «بطاقة» — في WalletTopupScreen
- زرّ: «حوالة يدوية» — في WalletTopupScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رقم الحوالة» — في WalletTopupScreen، قرب «رقم الحوالة كما يظهر في تطبيق بنكك»
- زرّ: «متابعة» — في WalletTopupScreen
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في ChannelOption

**screens/WalletTransfer.tsx**

- زرّ: «تغيير» — في WalletTransferScreen
- خانة: «المبلغ / المبلغ بعملتك» — في WalletTransferScreen
- زرّ: «تأكيد التحويل» — في WalletTransferScreen
- زرّ: «متابعة» — في WalletTransferScreen
- زرّ: «العودة للمحفظة» — في WalletTransferScreen
- زرّ: «أرسل الآن» — في WalletTransferScreen
- زرّ: «رجوع» — في WalletTransferScreen

**screens/t2/AccountT2.tsx**

- زرّ: «بياناتي» — في AccountT2Screen
- زرّ: (بلا نصٍّ مكتوب) صفٌّ في قائمة الحساب — يفتح صفحتَه (الملفّ، المحفظة، الإعدادات…) — في AccountT2Screen
- زرّ: «شارك التطبيق» — في AccountT2Screen
- زرّ: «جولة في التطبيق» — في AccountT2Screen
- زرّ: «تسجيل الخروج» — في AccountT2Screen

**screens/t2/CardRedeemT2.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /wallet/card — في RedeemLink
- زرّ: «إلى المحفظة» — في CardRedeemT2Screen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الرمز» — في CardRedeemT2Screen، قرب «رمز البطاقة»
- زرّ: «اشحن» — في CardRedeemT2Screen
- خانة: (بلا نصٍّ مكتوب) يختار صورةَ رمز QR من الهاتف لقراءة رمز البطاقة — في CardRedeemT2Screen، قرب «امسح رمز QR»

**screens/t2/CommsT2.tsx**

- زرّ: «{0} غير مقروءة / رسالة» — في CommsButtonsT2
- زرّ: «اتصال» — في CommsButtonsT2
- زرّ: «إرسال / إغلاق / اتصال» — في ChatSheetT2
- زرّ: «إرسال / إغلاق / اتصال» — في ChatSheetT2
- زرّ: «إغلاق» — في ChatSheetT2
- زرّ: «اتصال» — في ChatSheetT2
- نموذج: «إرسال / اكتب رسالة… / الرسالة» — في ChatSheetT2
- خانة: «اكتب رسالة… / الرسالة» — في ChatSheetT2
- زرّ: (بلا نصٍّ مكتوب) ضغطةٌ مطوّلةٌ على رسالةٍ في محادثة الرحلة تفتح «بلّغ عن الرسالة» — في Bubble، قرب «· قُرئت»
- زرّ: «أبلغ / أبلغ عن الرسالة / السبب» — في ReportSheetT2
- زرّ: «أبلغ / أبلغ عن الرسالة / السبب» — في ReportSheetT2
- زرّ: «تمّ» — في ReportSheetT2
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «السبب» — في ReportSheetT2، قرب «السبب»
- خانة: «سطرٌ يوضّح ما وقع (اختياريّ) / ملاحظة» — في ReportSheetT2
- زرّ: «أبلغ» — في ReportSheetT2
- زرّ: «تراجع» — في ReportSheetT2
- زرّ: «تصغير» — في CallScreenT2
- زرّ: «إلغاء» — في CallScreenT2
- زرّ: «متابعة» — في CallScreenT2
- زرّ: «رفض» — في CallScreenT2
- زرّ: «ردّ» — في CallScreenT2
- زرّ: «كتم» — في CallScreenT2
- زرّ: «مكبّر الصوت» — في CallScreenT2
- زرّ: «إنهاء» — في CallScreenT2
- زرّ: «رسالة» — في CallScreenT2
- زرّ: «راسِله بدلاً من ذلك» — في CallScreenT2
- زرّ: «أعد المحاولة» — في CallScreenT2
- زرّ: «إغلاق» — في CallScreenT2
- زرّ: «مسجَّلة» — في CallStripT2
- زرّ: «إنهاء» — في CallStripT2

**screens/t2/CommuteT2.tsx**

- زرّ: (بلا نصٍّ مكتوب) يفتح منتقيَ الوقت — في TimeField
- خانة: (بلا نصٍّ مكتوب) يغيّر القيمةَ المكتوبة أو المختارة — في TimeField
- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /account — في CommutePlanT2Screen
- زرّ: «اشتراكاتي» — في CommutePlanT2Screen
- زرّ: «اختر نقطة الانطلاق / من / موقعك على الخريطة» — في CommutePlanT2Screen
- زرّ: «إلى / اختر الوجهة / نقطة على الخريطة» — في CommutePlanT2Screen
- زرّ: (بلا نصٍّ مكتوب) أيقونة تأكيد — يبدّل بين تشغيلٍ وإطفاء — في CommutePlanT2Screen
- خانة: «وقت الذهاب» — في CommutePlanT2Screen
- زرّ: «رحلةُ عودة / من الوجهة إلى نقطة الانطلاق في اليوم نفسِه» — في CommutePlanT2Screen
- خانة: «وقت العودة» — في CommutePlanT2Screen
- خانة: «يبدأ الاشتراك من» — في CommutePlanT2Screen
- زرّ: «اشحن محفظتك» — في CommutePlanT2Screen
- زرّ: «اشترك — من محفظتك / نرسل…» — في CommutePlanT2Screen
- زرّ: «اشترك في مشوارٍ ثابت» — في CommutesT2Screen
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في CommutesT2Screen، قرب «اليوم المعلَّق»
- زرّ: «اختر يوماً / علّق {0}» — في CommutesT2Screen
- زرّ: «تراجع» — في CommutesT2Screen
- زرّ: «نعم، ألغِ الاشتراك / نعم، استبدله» — في CommutesT2Screen
- زرّ: «تراجع» — في CommutesT2Screen
- زرّ: «علّق يوماً» — في CommuteCard
- زرّ: «استبدل الكابتن» — في CommuteCard
- زرّ: «ألغِ الاشتراك» — في CommuteCard

**screens/t2/ConfirmRideT2.tsx**

- زرّ: «خيارات» — في ConfirmRideT2
- زرّ: (بلا نصٍّ مكتوب) يفتح نافذةً أو يُظهر تفصيلاً — في ConfirmRideT2، قرب «خيارات»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «السعر المقترح» — في ConfirmRideT2
- زرّ: (بلا نصٍّ مكتوب) أيقونة فتح — يختار خياراً — في ConfirmRideT2، قرب «عندي كوبون خصم»
- زرّ: «مطبّق» — في ConfirmRideT2
- زرّ: «عندي كوبون خصم» — في ConfirmRideT2
- زرّ: «أزل الكوبون» — في ConfirmRideT2
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رمز الكوبون» — في ConfirmRideT2، قرب «تطبيق»
- زرّ: «تطبيق» — في ConfirmRideT2
- مفتاح: (بلا نصٍّ مكتوب) يشغّل مشاركةَ الرحلة مع راكبٍ آخر بخصم، أو يطفئها — في ConfirmRideT2، قرب «بدل»
- مفتاح: (بلا نصٍّ مكتوب) يوافق على أن تكون شريكةُ الرحلة راكبةً أخرى — في ConfirmRideT2، قرب «راكبةٌ أخرى»
- خانة: «موعد الانطلاق» — في ConfirmRideT2
- زرّ: «حجزٌ مضمون / كابتنٌ يُحجز لك مسبقاً ويؤكّد قبل موعدك بساعة. رسمُ الضمان من محفظتك، يُردّ إن لم نجد كابتناً أو » — في ConfirmRideT2
- زرّ: «ثبّت الحجز» — في ConfirmRideT2
- زرّ: «إلغاء» — في ConfirmRideT2
- زرّ: «حدّد موعداً» — في ConfirmRideT2
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الدفع من الباقة» — في ConfirmRideT2
- زرّ: «أكمل بيانات الطرد / أكمل بيانات الغرض / اطلب {0}» — في ConfirmRideT2
- زرّ: «اضبط الدبّوس / تغيير» — في ConfirmRideT2
- زرّ: «استعملها» — في ConfirmRideT2
- زرّ: «أبقِ دبّوسي» — في ConfirmRideT2
- زرّ: «إلى / إلى · اختياريّة / الوجهة المحددة» — في ConfirmRideT2
- زرّ: «إضافة محطة» — في ConfirmRideT2
- خانة: (بلا نصٍّ مكتوب) يضيف نقاطَ توقّفٍ في الطريق أو يعدّلها أو يحذفها — في ConfirmRideT2، قرب ««أحضر غرضي» غيرُ متاحةٍ في بلدك الآن.»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «عدد الساعات» — في ConfirmRideT2، قرب ««أحضر غرضي» غيرُ متاحةٍ في بلدك الآن.»
- زرّ: «· غير متاح قريباً / · يصل خلال {0} د / كابتنة موثّقة» — في ConfirmRideT2
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «تفضيل الكابتن» — في ConfirmRideT2، قرب «تفضيل الكابتن»
- زرّ: «اقبل أي كابتن» — في ConfirmRideT2
- زرّ: «افتح ما ينتظر تأكيدك» — في ConfirmRideT2
- زرّ: «اشحن الآن» — في ConfirmRideT2
- زرّ: «اشحن مبلغ الرحلة الآن» — في ConfirmRideT2
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في ConfirmRideT2، قرب ««أحضر غرضي» غيرُ متاحةٍ في بلدك الآن.»
- زرّ: «تم» — في ConfirmRideT2

**screens/t2/FeedbackT2.tsx**

- زرّ: «رجوع» — في FeedbackT2Screen
- زرّ: «أرسل ملاحظةً أخرى» — في FeedbackT2Screen
- خانة: «ما الذي حدث؟ ما الذي توقّعتَه؟ / ملاحظتك» — في FeedbackT2Screen
- خانة: (بلا نصٍّ مكتوب) يختار ملفّاً أو يصوّر — في FeedbackT2Screen، قرب «أرفق صورة شاشة (اختياري)»
- زرّ: «أزل الصورة» — في FeedbackT2Screen
- زرّ: «أرفق صورة شاشة (اختياري)» — في FeedbackT2Screen
- زرّ: «أرسل / يُرسل… {0}٪» — في FeedbackT2Screen

**screens/t2/FirstRideT2.tsx**

- زرّ: «إلى أين؟» — في FirstRideTicketT2
- زرّ: «العودة إلى الرئيسية» — في FirstRideBusyT2
- زرّ: «حاول مرة ثانية» — في FirstRideBusyT2
- زرّ: «اطلب الآن وادفع {0} / اطلب الآن وادفع الأجرة» — في FirstRideBusyT2

**screens/t2/ForOtherT2.tsx**

- زرّ: «تعديل الراكب» — في ForOtherOptionT2
- زرّ: «إزالة — الرحلة لي» — في ForOtherOptionT2
- زرّ: «اطلبها لغيرك — يصله الكابتنُ ويتصل به باسمه ورقمه. / لشخص آخر» — في ForOtherOptionT2
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رقم الهاتف» — في PhoneFieldsT2
- زرّ: «تأكيد» — في ForOtherSheetT2
- خانة: «الاسم كما يناديه الكابتن» — في ForOtherSheetT2
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «من يدفع» — في ForOtherSheetT2
- زرّ: «شارك رابط التتبّع» — في ForOtherTrackT2

**screens/t2/GiftPointsT2.tsx**

- زرّ: «رجوع» — في GiftPointsT2
- زرّ: «أعد المحاولة» — في GiftPointsT2
- زرّ: «المتجر / نقاطي / هداياي» — في GiftPointsT2
- زرّ: «سجلّ النقاط» — في Balance
- زرّ: «استبدل» — في ItemState
- زرّ: «نقطة» — في ProductCard
- زرّ: «نقطة» — في CardTile
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «قسم المتجر» — في StoreTab، قرب «أقسام المتجر»
- زرّ: «إغلاق / الصورة مكبّرة» — في Zoom
- زرّ: «إغلاق» — في Zoom
- زرّ: «كبّر الصورة {0}» — في ProductView
- زرّ: «الصورة {0}» — في ProductView
- زرّ: «استبدل بـ{0}» — في ProductView
- زرّ: «تصفّح متجر الهدايا» — في PointsTab
- زرّ: «افتح صفحة الدعوة» — في PointsTab
- زرّ: «تأكيد» — في Confirm
- زرّ: «رجوع» — في Confirm
- زرّ: «أظهر الرمز» — في GiftRow
- زرّ: «اشحن محفظتي الآن» — في GiftRow
- زرّ: «أرسلها هديةً لصديق» — في GiftRow

**screens/t2/HelpT2.tsx**

- زرّ: «رجوع» — في HelpT2Screen
- زرّ: «جولة في التطبيق» — في HelpT2Screen
- زرّ: «أعد المحاولة» — في HelpT2Screen
- رابط: «طلباتي / محادثاتك مع الدعم والمفقودات والشكاوى» — في HelpT2Screen ⇐ /support
- رابط: «تواصل معنا على واتساب / فريقُ الدعم يردّ عليك هناك» — في HelpT2Screen ⇐ whatsapp
- رابط: «راسل فريق الدعم» — في HelpT2Screen ⇐ mail
- زرّ: (بلا نصٍّ مكتوب) أيقونة فتح — يفتح نافذةً أو يُظهر تفصيلاً — في HelpT2Screen

**screens/t2/HomeCarsT2.tsx**

- زرّ: «إلى أين؟ / د / يصل خلال» — في HomeSearchT2
- زرّ: «إلى {0}؟» — في HomeSearchT2
- زرّ: (بلا نصٍّ مكتوب) حبّةُ وجهةٍ مقترحة (البيت، العمل، المطار، آخر وجهة) — تختارها وجهةً للرحلة — في HomeSearchT2، قرب «إلى {0}؟»
- زرّ: «د / مقاعد» — في HomeCategoriesT2

**screens/t2/HomeMapT2.tsx**

- زرّ: «رجوع» — في MapHeaderT2
- زرّ: «حسابي» — في MapHeaderT2
- زرّ: «الإشعارات» — في MapHeaderT2
- زرّ: «الوضع الليلي / الوضع النهاري» — في MapHeaderT2
- زرّ: «موقعي الحالي» — في LocateButtonT2
- زرّ: «ابحث عن الوجهة بالاسم» — في PickingSheetT2
- زرّ: «تأكيد الموقع» — في PickingSheetT2
- زرّ: «إلغاء» — في PickingSheetT2
- زرّ: «ابحث عن وجهتك أو حدّدها بالدبوس» — في WhereToSheetT2
- زرّ: (بلا نصٍّ مكتوب) أيقونة نجمة — يختار خياراً — في WhereToSheetT2
- زرّ: «تغيير / نقطة الانطلاق» — في WhereToSheetT2

**screens/t2/HourlyT2.tsx**

- زرّ: «ساعةٌ أقل» — في HourlySheetT2
- زرّ: «ساعةٌ أكثر» — في HourlySheetT2
- زرّ: (بلا نصٍّ مكتوب) يغيّر القيمةَ المكتوبة أو المختارة — في HourlySheetT2
- زرّ: «ادفع الساعاتِ نقداً بدل المحفظة / ادفعها من المحفظة بدل النقد» — في HourlyTrackT2

**screens/t2/IntercityT2.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /account — في IntercityT2Screen
- زرّ: «حجوزاتي بين المدن» — في IntercityT2Screen
- زرّ: «احجز / اكتملت المقاعد» — في TripCard
- زرّ: «للمقعد، ويعود كاملاً إن ألغيتَ قبل الانطلاق / مقاعد — يُدفع من محفظتك» — في BookSheet
- زرّ: «السيارةُ كاملة — نقداً للكابتن / تسلّمه للكابتن بيدك عند الانطلاق» — في BookSheet
- زرّ: «مقعدٌ أقل» — في BookSheet
- زرّ: «مقعدٌ أكثر» — في BookSheet
- زرّ: «اشحن محفظتك» — في BookSheet
- زرّ: «احجز السيارة — نقداً / نرسل…» — في BookSheet
- زرّ: «حجوزاتي بين المدن» — في BookedNote
- زرّ: «تمّ» — في BookedNote
- زرّ: «الرحلاتُ المفتوحة» — في IntercityBookingsT2Screen
- زرّ: «نعم، ألغِ الحجز» — في IntercityBookingsT2Screen
- زرّ: «تراجع» — في IntercityBookingsT2Screen
- زرّ: «ألغِ الحجز» — في BookingCard

**screens/t2/KitT2.tsx**

- زرّ: «رجوع» — في SubHeadT2

**screens/t2/LegalT2.tsx**

- زرّ: «رجوع» — في LegalT2Screen
- زرّ: «سياسة الخصوصية / شروط الاستخدام» — في LegalT2Screen

**screens/t2/LicensesT2.tsx**

- زرّ: «رجوع» — في LicensesT2Screen
- زرّ: (بلا نصٍّ مكتوب) يفتح رخصةَ مصدر الخريطة خارج التطبيق — في LicensesT2Screen، قرب «بياناتُ الخرائط والبحث»

**screens/t2/LoyaltyT2.tsx**

- زرّ: «رجوع» — في LoyaltyT2
- زرّ: «استبدل» — في LoyaltyT2

**screens/t2/MoneyT2.tsx**

- زرّ: «رجوع» — في HeadT2
- زرّ: «إغلاق» — في SheetModalT2
- خانة: (بلا نصٍّ مكتوب) يغيّر القيمةَ المكتوبة أو المختارة — في AmountCardT2
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في QuickAmountsT2

**screens/t2/NegotiationT2.tsx**

- زرّ: «تفاوض على السعر / يُعرض عرضُك على كابتنٍ واحدٍ في كلِّ مرّة — يقبله، أو يعرض سعراً آخر تقبله أو ترفضه.» — في NegotiateBlockT2
- خانة: (بلا نصٍّ مكتوب) يغيّر القيمةَ المكتوبة أو المختارة — في NegotiateBlockT2، قرب «أقلُّ عرضٍ لهذه الرحلة»
- زرّ: «اقبل» — في NegotiationTrackT2
- زرّ: «ارفض — كابتنٌ آخر بعرضي» — في NegotiationTrackT2
- زرّ: «غيّر عرضك» — في NegotiationTrackT2
- خانة: (بلا نصٍّ مكتوب) يعدّل — في NegotiationTrackT2، قرب «أرسل»
- زرّ: «أرسل» — في NegotiationTrackT2

**screens/t2/NotificationsT2.tsx**

- زرّ: «رجوع» — في NotificationsT2Screen
- زرّ: «قراءة الكل» — في NotificationsT2Screen
- زرّ: «غير مقروء» — في NotificationsT2Screen

**screens/t2/OutcomeT2.tsx**

- زرّ: «الانتقال إلى الدفع» — في OutcomeSheetT2
- زرّ: «لاحقاً» — في OutcomeSheetT2
- زرّ: «أقبل أي كابتن متاح» — في OutcomeSheetT2
- زرّ: «حسناً» — في OutcomeSheetT2
- زرّ: «ارفع عرضك أو اطلب بالسعر العاديّ» — في OutcomeSheetT2
- زرّ: «حسناً» — في OutcomeSheetT2
- زرّ: «حسناً» — في OutcomeSheetT2

**screens/t2/PackageOptionT2.tsx**

- زرّ: «الدفع من باقة الكيلومترات / تخصم {0} كم · يبقى {1} كم» — في PackageOptionT2
- زرّ: «اشحن كيلومتراتٍ إضافيّة» — في PackageOptionT2

**screens/t2/PackagesT2.tsx**

- زرّ: «رجوع» — في PackagesT2
- زرّ: «جدِّد الآن» — في PackagesT2
- زرّ: «غيّر باقتك» — في PackagesT2
- زرّ: «التجديدُ التلقائيّ / مشغَّل: نذكّرك قبل التجديد بيوم، ويُدفع من محفظتك. أطفئه متى شئت. / مطفأ. إن شغّلتَه نذكّ» — في PackagesT2
- زرّ: «اختر باقة {0} كم / جدِّد باقة {0} كم» — في PackagesT2
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في PackagesT2، قرب «اشحن محفظتك برمز البطاقة ثمّ فعّل الباقة»
- زرّ: «اشحن الفرق {0}» — في PackagesT2
- زرّ: «ادفع {0} وفعّل الباقة» — في PackagesT2
- زرّ: «اشحن المحفظة ثمّ فعّل الباقة» — في PackagesT2
- زرّ: «ادفع {0} بكليك» — في PackagesT2
- زرّ: «أدخل رمز بطاقة الشحن» — في PackagesT2
- زرّ: «اطلب رحلة الآن» — في PackagesT2
- زرّ: «إلى باقاتي» — في PackagesT2

**screens/t2/ParcelT2.tsx**

- زرّ: «تعديل بيانات الطرد / تعديل بيانات الغرض» — في ParcelOptionT2
- زرّ: «اقرأ الشروط، واكتب الغرضَ ومن يسلّمه للكابتن. / اقرأ الشروط، واكتب المستلمَ ومن يدفع. / بيانات الطرد» — في ParcelOptionT2
- زرّ: «تأكيد» — في ParcelSheetT2
- زرّ: «قرأتُ الشروط وأوافق عليها» — في ParcelSheetT2
- خانة: «مثلاً: شاحن هاتف على طاولة المدخل» — في ParcelSheetT2
- خانة: «الاسم كما يناديه الكابتن» — في ParcelSheetT2
- خانة: «الحيّ والشارع والبناية / الحيّ والشارع والبناية والطابق» — في ParcelSheetT2
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «من يدفع» — في ParcelSheetT2

**screens/t2/PayDz.tsx**

- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «البريد» — في PaymentEmailNote، قرب «احفظ وتابع الدفع»
- زرّ: «احفظ وتابع الدفع» — في PaymentEmailNote
- زرّ: «نسخ {0}» — في CopyRow
- زرّ: «أعد المحاولة» — في GatewayDownNote
- زرّ: «ادفع بتحويل BaridiMob» — في GatewayDownNote
- زرّ: «الدعم» — في SupportLine

**screens/t2/PayRequestT2.tsx**

- زرّ: «إلى المحفظة» — في PayRequestT2Screen
- زرّ: «أكمل الدفع» — في PayRequestT2Screen
- زرّ: «ألغِها» — في PayRequestT2Screen
- زرّ: «ادفع ثمّ يُضاف بعد المراجعة / بطاقة الذهبية أو CIB على صفحة {0} الآمنة — يُضاف فورَ تأكيده / تحويلٌ من تطبيق B» — في PayRequestT2Screen
- زرّ: «نسخ الرقم» — في PayRequestT2Screen
- خانة: «اختر مبلغ الشحن / المبلغ» — في PayRequestT2Screen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رقم الحوالة» — في PayRequestT2Screen، قرب «رقم التحويل»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «تاريخ التحويل» — في PayRequestT2Screen، قرب «تاريخ التحويل»
- خانة: (بلا نصٍّ مكتوب) يختار ملفّاً أو يصوّر — في PayRequestT2Screen، قرب «الإيصال مرفق»
- زرّ: «ادفع {0} عبر {1}» — في PayRequestT2Screen
- زرّ: «رجوع» — في PayRequestT2Screen
- زرّ: «أرسل للمراجعة / ادفع عبر {0}» — في PayRequestT2Screen
- رابط: (بلا نصٍّ مكتوب) يفتح /account/help — في PayRequestT2Screen، قرب «{0} متوقّفٌ مؤقّتاً — ادفع بإحدى الطرق أدناه.»

**screens/t2/PayReturnT2.tsx**

- زرّ: «حاول مرّةً أخرى» — في PayReturnT2Screen
- زرّ: «تحقّق الآن» — في PayReturnT2Screen
- زرّ: «إلى المحفظة» — في PayReturnT2Screen
- رابط: (بلا نصٍّ مكتوب) يفتح /account/help — في PayReturnT2Screen، قرب «أُضيف»

**screens/t2/PlansT2.tsx**

- زرّ: «رجوع» — في PlansT2
- زرّ: «اشترك من محفظتي / جدّد من محفظتي» — في PlansT2

**screens/t2/PublicTrackT2.tsx**

- رابط: «افتح الموقع في الخرائط» — في PublicTrackScreen ⇐ mapsUrl(position)

**screens/t2/RatingT2.tsx**

- زرّ: «تخطّي» — في RatingT2Screen
- زرّ: «{0} من 5» — في RatingT2Screen
- زرّ: (بلا نصٍّ مكتوب) يبدّل بين تشغيلٍ وإطفاء — في RatingT2Screen
- خانة: «ملاحظة (اختيارية) / ملاحظة (اختيارية) — ما الذي أعجبك أو يمكن تحسينه؟» — في RatingT2Screen
- زرّ: «بدون» — في RatingT2Screen
- زرّ: (بلا نصٍّ مكتوب) يختار مبلغَ البقشيش للكابتن أو يلغيه — في RatingT2Screen، قرب «بدون»
- زرّ: «أرسل» — في RatingT2Screen
- زرّ: «العودة للرئيسية» — في RatingT2Screen
- زرّ: «إرسال التقييم» — في RatingT2Screen

**screens/t2/RiderHomeT2.tsx**

- زرّ: «فتح الخريطة» — في MapCardT2
- زرّ: «إغلاق الخريطة» — في MapCardT2
- زرّ: «إلى أين؟ اطلب رحلة» — في MapCardT2
- زرّ: «تنتظرك» — في CashbackChipT2
- زرّ: «فهمت» — في CashbackChipT2
- زرّ: (بلا نصٍّ مكتوب) يغيّر نقطةَ الانطلاق — في RiderHomeT2، قرب «الإشعارات»
- زرّ: «الوضع الليلي / الوضع النهاري» — في RiderHomeT2
- زرّ: «الإشعارات» — في RiderHomeT2
- زرّ: «حسابي» — في RiderHomeT2
- زرّ: «تحديث / جارٍ تحديد موقعك…» — في RiderHomeT2
- زرّ: (بلا نصٍّ مكتوب) زرُّ بطاقة «الموقع مطفأ» — يفتح طلبَ إذن الموقع أو إعداداتِه — في RiderHomeT2، قرب «اختر على الخريطة»
- زرّ: «اختر على الخريطة» — في RiderHomeT2
- زرّ: «تسوّق — TAXO MARKET / مطاعم ومتاجر قريبة، يوصلها كباتن TAXO.» — في RiderHomeT2
- زرّ: «إلى أين؟ / د / يصل خلال» — في RiderHomeT2
- زرّ: «إلى {0}؟» — في RiderHomeT2
- زرّ: «د / رحلة» — في RiderHomeT2
- زرّ: «طرد» — في RiderHomeT2
- زرّ: «المطار / جديد» — في RiderHomeT2
- زرّ: «مجدولة» — في RiderHomeT2
- زرّ: «نسائية» — في RiderHomeT2
- زرّ: «بالساعة» — في RiderHomeT2
- زرّ: «بالساعة / قريباً» — في RiderHomeT2
- زرّ: «أغراضي» — في RiderHomeT2
- زرّ: «تسوّق — TAXO MARKET / قريباً / مطاعم ومتاجر قريبة، يوصلها كباتن TAXO.» — في RiderHomeT2
- زرّ: «د» — في HomeServicesT2
- زرّ: (بلا نصٍّ مكتوب) بلاطةُ خدمةٍ في الرئيسيّة — تفتح خدمتَها (مطار، طرد، بالساعة، بين المدن…) — في HomeServicesT2، قرب «الخدمات»

**screens/t2/RiderOffersT2.tsx**

- زرّ: «عروضي» — في RiderOffersButton
- زرّ: «نسخ / نُسخ» — في CopyCode
- زرّ: (بلا نصٍّ مكتوب) زرُّ العرض — يفتح الشاشةَ التي يُستعمل فيها (الطلب أو المحفظة أو الدعوة) — في OfferTicket، قرب «الشروط»
- زرّ: «سجّليني» — في WomenInterest
- خانة: «اكتب الرمز / رمز الخصم» — في CodeBox
- زرّ: «احفظ / حُفظ» — في CodeBox
- زرّ: «أعد المحاولة» — في RiderOffersT2

**screens/t2/RidesT2.tsx**

- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في RidesT2Screen، قرب «تصفية الرحلات»
- رابط: «· مضمون / تقديرياً / مجدولة ·» — في RidesT2Screen ⇐ /account/bookings
- رابط: «بانتظار التأكيد / لم تُدفع / نزاع» — في RidesT2Screen ⇐ `/rides/${ride.id}`
- زرّ: «عرض المزيد» — في RidesT2Screen

**screens/t2/ServiceRouteT2.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى / — في ServiceRouteT2
- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى RIDER_SERVICE_TARGETS[service] ?? "/" — في ServiceRouteT2

**screens/t2/ShareFeedbackT2.tsx**

- زرّ: «رجوع» — في ShareFeedbackT2Screen
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في ShareFeedbackT2Screen، قرب «نوع الملاحظة»
- خانة: «احكيلنا شو صار أو شو بتقترح…» — في ShareFeedbackT2Screen
- زرّ: «أرسل / يُرسل…» — في ShareFeedbackT2Screen
- زرّ: «ملاحظاتي» — في ShareFeedbackT2Screen
- زرّ: «رجوع» — في MyFeedbackT2Screen

**screens/t2/SheetT2.tsx**

- زرّ: «صغّر الورقة / وسّع الورقة» — في SheetT2

**screens/t2/SupportT2.tsx**

- زرّ: «رجوع» — في Head
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «النصّ» — في SupportListT2، قرب «أرسل»
- زرّ: «أرسل» — في SupportListT2
- زرّ: «محادثة جديدة مع الدعم» — في SupportListT2
- زرّ: (بلا نصٍّ مكتوب) يفتح الشاشة /support/ — في SupportListT2، قرب «أرسل»
- خانة: «رسالتك» — في SupportThreadT2
- زرّ: «أرسل» — في SupportThreadT2
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في ReportRideT2، قرب «نوع الشكوى»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «النصّ» — في ReportRideT2، قرب «أرسل»
- خانة: (بلا نصٍّ مكتوب) يختار ملفّاً أو يصوّر — في ReportRideT2، قرب «أرفق صورة (اختياري)»
- زرّ: «أرسل» — في ReportRideT2

**screens/t2/TrackingT2.tsx**

- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «السبب» — في TrackingSheetT2، قرب «بلا رسوم إلغاء على أيٍّ من الطرفين. ويُسجَّل بلاغٌ على الحسا»
- زرّ: «نعم، ألغِ الرحلة» — في TrackingSheetT2
- زرّ: «تراجع» — في TrackingSheetT2
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في TrackingSheetT2
- زرّ: (بلا نصٍّ مكتوب) يفتح نافذةً أو يُظهر تفصيلاً — في TrackingSheetT2
- زرّ: «مشاركة الرحلة / نُسخت التفاصيل» — في TrackingSheetT2
- زرّ: «إلغاء الطلب» — في TrackingSheetT2
- زرّ: «شارك رحلتك مع شخص تثق به / نُسخت التفاصيل» — في TrackingSheetT2
- زرّ: «مشاركة» — في TrackingSheetT2
- زرّ: «ليس الآن» — في TrackingSheetT2
- زرّ: «الدفع: / تغيير» — في TrackingSheetT2
- زرّ: «إلغاء الرحلة · قد تُطبَّق رسوم» — في TrackingSheetT2
- زرّ: «الوضع الليلي / الوضع النهاري» — في ThemeButtonT2

**screens/t2/TransferPhoneT2.tsx**

- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رقم الهاتف» — في TransferPhoneT2، قرب «رقم الهاتف»

**screens/t2/TripPrefsT2.tsx**

- زرّ: (بلا نصٍّ مكتوب) يبدّل بين تشغيلٍ وإطفاء — في TripPrefsT2، قرب «· محفوظةٌ لكلِّ رحلة»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الملاحظة» — في TripPrefsT2، قرب «ملاحظةٌ للكابتن (اختياريّة)»

**screens/t2/UnconfirmedT2.tsx**

- زرّ: «أعد المحاولة» — في UnconfirmedT2Screen
- زرّ: «لاحقاً» — في UnconfirmedT2Screen
- خانة: (بلا نصٍّ مكتوب) يفتح تغييرَ طريقة الدفع لهذه الدفعة — في UnconfirmedT2Screen، قرب «ابقَ في الرئيسية»
- زرّ: «ابقَ في الرئيسية / لاحقاً» — في UnconfirmedT2Screen
- زرّ: «ادفع الآن» — في ItemCard
- زرّ: «سلّمتُه» — في ItemCard
- زرّ: «سأدفع الآن» — في ItemCard
- زرّ: «انسخ بيانات التحويل» — في ItemCard
- زرّ: «غيّر طريقة الدفع» — في ItemCard
- زرّ: «غيّر طريقة الدفع» — في ItemCard
- زرّ: (بلا نصٍّ مكتوب) أيقونة سهم — يختار خياراً — في ChangeMethodSheet
- زرّ: «إغلاق» — في CopySheet
- زرّ: (بلا نصٍّ مكتوب) أيقونة error وسهم — يفتح نافذةً أو يُظهر تفصيلاً — في UnconfirmedStripT2
- زرّ: «تأكيدٌ ينتظرك» — في UnconfirmedStripT2

**screens/t2/WalletT2.tsx**

- زرّ: «الشحن بالعملات الرقمية» — في WalletT2Screen
- زرّ: «شحن الرصيد» — في WalletT2Screen
- زرّ: «شحن ببطاقة TAXO» — في WalletT2Screen
- زرّ: «نقاطي» — في WalletT2Screen
- زرّ: «نقاط الهدايا» — في WalletT2Screen
- زرّ: «اشتراكي» — في WalletT2Screen
- زرّ: «باقاتي» — في WalletT2Screen
- زرّ: «تحويل لصديق» — في WalletT2Screen
- زرّ: «الإيصال» — في WalletT2Screen
- زرّ: «أكمل الدفع / يُفتح…» — في WalletT2Screen
- زرّ: «إلغاء» — في WalletT2Screen
- زرّ: «إدارة» — في WalletT2Screen
- زرّ: «شحن المحفظة بالبطاقة» — في WalletT2Screen
- زرّ: «افتراضية / البطاقات / لا بطاقة محفوظة» — في WalletT2Screen
- زرّ: «شحن المحفظة بالبطاقة» — في WalletT2Screen
- زرّ: «كليك» — في WalletT2Screen

**screens/t2/WomenRideT2.tsx**

- زرّ: «متابعة / نرسل طلبك…» — في WomenNoCaptainT2
- زرّ: «إلغاء الطلب» — في WomenNoCaptainT2
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في WomenNoCaptainT2
- زرّ: «اطلبيها بأي كابتن» — في WomenPausedChoiceT2
- زرّ: «ألغي الحجز» — في WomenPausedChoiceT2

**screens/t2/WomenServiceT2.tsx**

- زرّ: «حسناً» — في DeclareGenderSheetT2
- خانة: «نخاطبك بصيغة» — في DeclareGenderSheetT2
- زرّ: «تأكيد / نحفظ…» — في DeclareGenderSheetT2
- زرّ: «ليس الآن» — في DeclareGenderSheetT2
- زرّ: «الخدمة النسائية / الخدمة النسائية — {0} / تُعرض على من أعلنت أنها أنثى» — في WomenServiceCardT2
- زرّ: «سجّلنا اهتمامكِ — نُخبركِ حين تبدأ / طلبُ كابتنة… قريباً / قريباً» — في WomenSoonCardT2
- زرّ: «سجّلي اهتمامي / نحفظ…» — في WomenSoonCardT2
- زرّ: «ليس الآن» — في WomenSoonCardT2
- زرّ: «حسناً» — في WomenSoonCardT2
- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /account — في WomenServiceT2Screen
- زرّ: «إيقاف الخدمة — أقبل أي كابتن / نحفظ…» — في WomenServiceT2Screen
- زرّ: «تفعيل الخدمة النسائية / نحفظ…» — في WomenServiceT2Screen
- زرّ: «إعلان الجنس» — في WomenServiceT2Screen

**taxo2/Auth.tsx**

- زرّ: «رجوع» — في AuthTopV43
- زرّ: «رجوع» — في AuthTop
- زرّ: «الدولة: {0}، +{1} — غيّرها» — في AuthPhone
- زرّ: «إغلاق» — في AuthCountrySheet
- خانة: «ابحث عن دولتك» — في AuthCountrySheet
- زرّ: «قريباً / متوقفة» — في AuthCountrySheet
- نموذج: «أعلمني فور الإطلاق / تعذّر الحفظ — حاول مجدّداً / رقم هاتفك» — في CountryNotifyForm
- خانة: «رقم هاتفك» — في CountryNotifyForm
- زرّ: «إخفاء كلمة المرور / إظهار كلمة المرور» — في AuthSecret
- زرّ: (بلا نصٍّ مكتوب) أيقونة check_circle — يغيّر القيمةَ المكتوبة أو المختارة — في AuthChoice
- زرّ: «قرأتُ ووافقتُ على {0}» — في AuthConsent
- زرّ: (بلا نصٍّ مكتوب) يفتح نافذةً أو يُظهر تفصيلاً — في AuthConsent، قرب «قرأتُ ووافقتُ على {0}»
- زرّ: «رمز التحقق» — في AuthCode
- خانة: «رمز التحقق» — في AuthCode
- زرّ: «حذف» — في AuthKeypad
- زرّ: (بلا نصٍّ مكتوب) يكتب رقماً من لوحة الأرقام — في AuthKeypad
- زرّ: «أضف صورتك الشخصية / غيّر الصورة الشخصية» — في AuthAvatar
- خانة: (بلا نصٍّ مكتوب) يختار خياراً — في AuthAvatar، قرب «أضف صورتك الشخصية»
- زرّ: «اختر التاريخ» — في AuthBirth
- خانة: (بلا نصٍّ مكتوب) يغيّر القيمةَ المكتوبة أو المختارة — في AuthBirth، قرب «اختر التاريخ»
- خانة: «رقم اللوحة — الجزء {0} من {1}» — في AuthPlate
- زرّ: «ابدأ التسجيل» — في AuthWelcome
- زرّ: «لدي حساب بالفعل» — في AuthWelcome

**taxo2/DateField.tsx**

- زرّ: (بلا نصٍّ مكتوب) يفتح منتقيَ التاريخ — في DateField
- خانة: (بلا نصٍّ مكتوب) يغيّر القيمةَ المكتوبة أو المختارة — في DateField

**taxo2/FloatBar.tsx**

- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في FloatBar

**taxo2/ThemePicker.tsx**

- زرّ: (بلا نصٍّ مكتوب) يغيّر القيمةَ المكتوبة أو المختارة — في ThemePicker

**taxo2/W1.tsx**

- زرّ: «تجربة كضيف» — في WelcomeW1
- زرّ: «لديّ حساب — دخول» — في WelcomeW1
- زرّ: (بلا نصٍّ مكتوب) يبدأ إنشاءَ حسابٍ جديد من شاشة الترحيب — في WelcomeW1، قرب «الشروط»
- زرّ: «تسجيل الدخول» — في WelcomeW1
- زرّ: «تجربة كضيف — بلا رقمٍ ولا حساب» — في WelcomeW1
- زرّ: «الشروط» — في WelcomeW1
- زرّ: «سياسة الخصوصية» — في WelcomeW1

### أبوابُ الخادم (188)

طرقُ النداء: api.blob 5 · api.del 7 · api.get 80 · api.patch 6 · api.post 81 · api.put 5 · fetch إلى مزوّدٍ خارجيّ 3 · fetch مباشر 2 · بابُ الضيف في عميل الرفع 1 · رفعُ ملفّ 1 · رفعُ نموذجٍ بملفّات 3 · مقبسٌ مباشر 1 · من Java 3

- `DELETE /account/deletion`
- `DELETE /auth/me/photo`
- `DELETE /me/bookings/{}`
- `DELETE /me/commutes/{}/captain`
- `DELETE /me/devices/{}`
- `DELETE /me/places/{}`
- `DELETE /payments/cards/{}`
- `GET /account/deletion`
- `GET /account/policies/pending`
- `GET /airports`
- `GET /auth/me`
- `GET /auth/me/photo`
- `GET /auth/method`
- `GET /auth/test-markets`
- `GET /calls/{}`
- `GET /catalog/cities`
- `GET /catalog/cities/locate`
- `GET /config`
- `GET /drivers/nearby`
- `GET /feedback/mine`
- `GET /gift-points/history`
- `GET /gift-points/me`
- `GET /gift-points/orders`
- `GET /gift-points/orders/{}/code`
- `GET /gift-points/store`
- `GET /intercity/bookings`
- `GET /intercity/trips`
- `GET /loyalty/me`
- `GET /map-places`
- `GET /map-places/search`
- `GET /map/name-fixes`
- `GET /map/road-reports`
- `GET /map/traffic`
- `GET /me/bookings`
- `GET /me/cashback`
- `GET /me/commutes`
- `GET /me/notification-preferences`
- `GET /me/notifications`
- `GET /me/notifications/unread-count`
- `GET /me/places`
- `GET /me/referrals`
- `GET /payment-requests/me`
- `GET /payment-requests/methods`
- `GET /payment-requests/methods/{}/qr`
- `GET /payments/card/orders/{}`
- `GET /payments/cards`
- `GET /payments/me/unconfirmed`
- `GET /pickup/suggestion`
- `GET /places/reverse`
- `GET /places/search`
- `GET /public/app-version`
- `GET /public/policies/required`
- `GET /public/site`
- `GET /public/track/{}`
- `GET /quick-replies`
- `GET /rating-prompt/me`
- `GET /rider-offers`
- `GET /rider-offers/ride/{}`
- `GET /rider-packages/me`
- `GET /rider-plans`
- `GET /rides/eta`
- `GET /rides/first-ride`
- `GET /rides/me`
- `GET /rides/me/active`
- `GET /rides/me/summary`
- `GET /rides/{}`
- `GET /rides/{}/approach`
- `GET /rides/{}/chat`
- `GET /rides/{}/driver/photo`
- `GET /rides/{}/driver/stats`
- `GET /rides/{}/invoice`
- `GET /rides/{}/negotiation`
- `GET /rides/{}/payments`
- `GET /rides/{}/ratings`
- `GET /rides/{}/route`
- `GET /rides/{}/route-line`
- `GET /rides/{}/start-code`
- `GET /rides/{}/tip`
- `GET /social-links`
- `GET /storefront`
- `GET /storefront/banners/{}/image`
- `GET /support/contacts`
- `GET /support/tickets`
- `GET /support/tickets/{}`
- `GET /trip-preferences/me`
- `GET /wallet/me`
- `GET /wallet/me/topups`
- `GET /wallet/me/topups/cliq/{}`
- `GET /wallet/me/transactions`
- `GET /wallet/transfer/quote`
- `GET /wallet/transfer/recipient`
- `PATCH /auth/me`
- `PATCH /me/places/{}`
- `PATCH /rider-packages/{}/auto-renew`
- `PATCH /rides/{}/hourly-prepay`
- `POST /account/deletion`
- `POST /account/policies/accept`
- `POST /auth/challenge`
- `POST /auth/device-login`
- `POST /auth/device-login/enroll`
- `POST /auth/device-login/forget`
- `POST /auth/enroll`
- `POST /auth/handoff`
- `POST /auth/handoff/exchange`
- `POST /auth/launch-interest`
- `POST /auth/login`
- `POST /auth/login/otp`
- `POST /auth/login/otp/challenge`
- `POST /auth/logout`
- `POST /auth/me/verify-phone`
- `POST /auth/phone-check`
- `POST /auth/refresh`
- `POST /auth/register`
- `POST /auth/sessions/revoke-all`
- `POST /auth/signup-attempts`
- `POST /auth/test-markets/{}`
- `POST /calls/{}/answer`
- `POST /calls/{}/decline`
- `POST /calls/{}/end`
- `POST /calls/{}/recording`
- `POST /calls/{}/recording-notice`
- `POST /calls/{}/signal`
- `POST /emergency`
- `POST /feedback`
- `POST /gift-points/orders/{}/charge`
- `POST /gift-points/redeem`
- `POST /guest/feedback`
- `POST /guest/sessions`
- `POST /intercity/bookings`
- `POST /intercity/bookings/{}/cancel`
- `POST /loyalty/me/redeem`
- `POST /map/suggestions`
- `POST /me/bookings`
- `POST /me/bookings/{}/any-captain`
- `POST /me/commutes`
- `POST /me/commutes/quote`
- `POST /me/commutes/{}/cancel`
- `POST /me/commutes/{}/suspend`
- `POST /me/notifications/read`
- `POST /me/places`
- `POST /payment-requests`
- `POST /payment-requests/checkout`
- `POST /payment-requests/{}/cancel`
- `POST /payment-requests/{}/receipt-link`
- `POST /payment-requests/{}/refresh`
- `POST /payment-requests/{}/resume`
- `POST /payments/card/mock/{}`
- `POST /payments/cards/{}/default`
- `POST /payments/{}/change-method`
- `POST /payments/{}/cliq-reference`
- `POST /payments/{}/declare`
- `POST /places/health`
- `POST /rating-prompt/me/events`
- `POST /rider-offers/women-interest`
- `POST /rider-packages/purchase`
- `POST /rider-plans/{}/subscribe`
- `POST /rides`
- `POST /rides/estimate`
- `POST /rides/promo/validate`
- `POST /rides/{}/calls`
- `POST /rides/{}/cancel`
- `POST /rides/{}/chat`
- `POST /rides/{}/chat/{}/report`
- `POST /rides/{}/counter/accept`
- `POST /rides/{}/counter/reject`
- `POST /rides/{}/destination/quote`
- `POST /rides/{}/destination/{}/confirm`
- `POST /rides/{}/destination/{}/decline`
- `POST /rides/{}/invoice-link`
- `POST /rides/{}/offer`
- `POST /rides/{}/payments`
- `POST /rides/{}/ratings`
- `POST /rides/{}/tip`
- `POST /rides/{}/track-link`
- `POST /support/tickets`
- `POST /support/tickets/{}/messages`
- `POST /taxo-cards/redeem`
- `POST /telemetry/errors`
- `POST /wallet/me/topups`
- `POST /wallet/me/topups/card`
- `POST /wallet/me/topups/cliq`
- `POST /wallet/me/transfers`
- `PUT /account/city`
- `PUT /auth/me/photo`
- `PUT /me/devices`
- `PUT /me/notification-preferences`
- `PUT /trip-preferences/me`
- `WS /rider`

**نداءاتٌ خارج خادمنا**:

- خارجيّ: api.mapbox.com (lib/geocode.ts)

**نداءاتٌ بعنوانٍ يُبنى وقتَ التشغيل** (تُراجَع باليد):


**الأحداثُ المباشرة التي يعاملها (26)**: `call_answered` · `call_ended` · `call_signal` · `chat_message` · `chat_read` · `cliq_confirmation_expired` · `connected` · `driver_approaching` · `driver_arrived` · `driver_assigned` · `driver_connection_lost` · `driver_location` · `driver_reconnected` · `error` · `fare_counter` · `fare_counter_expired` · `incoming_call` · `nearby_drivers` · `no_driver_found` · `ride_cancelled` · `ride_completed` · `ride_destination_changed` · `ride_started` · `stop_wait_exceeded` · `support_update` · `visibility`

**أكوادُ خطأٍ يعاملها باسمها**: `call_not_active` · `call_not_ringing` · `call_recording_refused` · `call_window_closed` · `chat_closed` · `first_ride_unavailable` · `handoff_add_role` · `handoff_blocked_by_active_work` · `insufficient_balance` · `invalid_otp` · `not_found` · `payment_email_required` · `payment_gateway_down` · `phone_has_other_role` · `rate_limited` · `role_can_be_added` · `unconfirmed_payment_blocked` · `women_service_unavailable`

**ما يُحفظ على الجهاز**: `taxo.accepted` · `taxo.access_token` · `taxo.add-role` · `taxo.approaching` · `taxo.arrived` · `taxo.auth.country` · `taxo.biometric.enabled` · `taxo.biometric.refresh` · `taxo.call` · `taxo.card` · `taxo.card_return_ride` · `taxo.chunk-retry` · `taxo.crash_reports` · `taxo.demo` · `taxo.dest.history.` · `taxo.dest.seen.` · `taxo.device.secret` · `taxo.device_id` · `taxo.display.big` · `taxo.display.contrast` · `taxo.driver.access_token` · `taxo.driver.welcome.seen` · `taxo.ended` · `taxo.ended.s1_1` · `taxo.error_queue` · `taxo.general` · `taxo.general.beep` · `taxo.home` · `taxo.invite` · `taxo.invite.referrer-read` · `taxo.lang` · `taxo.map.traffic` · `taxo.outcome.closed` · `taxo.pay.open` · `taxo.pay.return` · `taxo.payment` · `taxo.payment.tone.s1_3` · `taxo.payment_preference` · `taxo.pending` · `taxo.pin` · `taxo.pink` · `taxo.pink.active` · `taxo.pink.notice` · `taxo.pks.home` · `taxo.redeem.code` · `taxo.refresh_token` · `taxo.remembered.login` · `taxo.review.asked` · `taxo.review.rides` · `taxo.ride` · `taxo.ride.live` · `taxo.rider.bubble` · `taxo.session.refresh` · `taxo.shell.build` · `taxo.shell.open_map` · `taxo.snow` · `taxo.sos.contact` · `taxo.sos.volume` · `taxo.sound` · `taxo.sound.notifications` · `taxo.source` · `taxo.splash.build` · `taxo.started` · `taxo.tajora.ly` · `taxo.test.market.auto` · `taxo.theme` · `taxo.tour.v1` · `taxo.update.country` · `taxo.update.play` · `taxo.update.snoozed_until` · `taxo.validation.rules` · `taxo.welcome.seen`

### كلُّ نصٍّ يراه المستخدم (2340) — بالعربيّة، و«بلا فرنسيّة» لما لا ترجمةَ له

> التصنيفُ تقريبيٌّ من موضع النصّ في الشيفرة؛ والقائمةُ نفسُها كاملة.

#### اسمٌ يقرؤه قارئُ الشاشة (114)

- {0} غير مقروءة
- {0} من 5
- أبلغ عن الرسالة
- احذف من الأخيرة — **بلا فرنسيّة**
- احفظ هذا المكان — **بلا فرنسيّة**
- اختاري ما يناسبك
- اختر على الخريطة — **بلا فرنسيّة**
- إخفاء كلمة المرور
- إزالة — الرحلة لي
- أزل من المحفوظة — **بلا فرنسيّة**
- استمع إلى {0}
- إضافة محطة
- أضف صورتك الشخصية
- إظهار كلمة المرور
- إغلاق
- إغلاق الخريطة
- أقسام المتجر
- التكبير
- الخدمات — **بلا فرنسيّة**
- الخدمة النسائية — {0}
- الخريطة غير متاحة
- الخطوة {0} من {1}
- الدفع بالعملات الرقمية — **بلا فرنسيّة**
- الدولة: {0}، +{1} — غيّرها
- الرسالة
- السبب
- الصورة {0}
- الصورة مكبّرة
- العودة إلى الرئيسية
- الفئة
- المحادثة
- المكالمة
- النوع
- الوضع الليلي
- الوضع النهاري
- إلى أين تحوّل
- إلى أين تدفع
- اليوم المعلَّق
- امسح البحث — **بلا فرنسيّة**
- أنجزتَ {0} من {1}
- أيام المشوار
- أيقونة المكان
- أين أجد CVV2؟
- باقتي الحالية
- بريدك الإلكتروني
- تابعنا
- تأكيد الوجهة الجديدة — **بلا فرنسيّة**
- تحريك لأسفل
- تحريك لأعلى
- تصغير
- تصفية الرحلات
- تعديل الراكب
- تعديل الصورة
- تعديل بيانات الطرد
- تعديل بيانات الغرض
- تقييمك {0} من {1} تقييمات
- جارٍ البحث — **بلا فرنسيّة**
- جارٍ التحميل
- جارٍ تحديد موقعك…
- جاهزية التطبيق — **بلا فرنسيّة**
- حذف البطاقة
- حذف المحطة
- دفع الساعات المحجوزة
- دفعةٌ لم تكتمل
- رجوع
- رسالتك
- رسوم الدفع
- رصيدُ نقاطك
- رقم الجهة — **بلا فرنسيّة**
- رقم اللوحة — الجزء {0} من {1}
- رمز الخصم — **بلا فرنسيّة**
- رمز الدفع
- رمز الرحلة {0}
- رمز QR لـ{0}
- زرّ الصوت للطوارئ — **بلا فرنسيّة**
- ساعةٌ أقل
- ساعةٌ أكثر
- سجلُّ الخصومات
- صغّر الورقة — **بلا فرنسيّة**
- صورة الشاشة المرفقة
- صورة الملف
- ظهر البطاقة: الأرقام الثلاثة الأخيرة بجانب شريط التوقيع هي CVV2
- عدد النجوم
- غيّر الصورة الشخصية
- غير مقروء
- فئات المركبات
- فئة الطلب التالي
- فتح الخريطة
- فقاعة الرحلة — **بلا فرنسيّة**
- قبل أن تدفع
- قُطع {0}٪ من الطريق
- كابتنة — قريباً
- كبّر الصورة {0}
- لافتة {0}
- لوحة الأرقام
- ما أعجبك في الرحلة
- ما تحجز
- مقعدٌ أقل
- مقعدٌ أكثر
- مكالمةٌ واردة
- ملاحظة
- ملاحظة (اختيارية)
- ملاحظتك
- ملخّص الطلب
- من يدفع
- موثَّق
- نسخ {0}
- نسخ الرقم
- نغمة الإشعارات
- نقطة التقاط أسهل
- نوع الشكوى
- نوع الملاحظة
- وسّع الورقة — **بلا فرنسيّة**
- وصل دفعُك ويُعالَج

#### تأكيد (1)

- سيتوقف البحث عن كابتن. متأكد؟

#### تنبيهٌ أو نجاح (67)

- {0} — قريباً
- أُرسل {0} — يصل {1} إلى {2} — **بلا فرنسيّة**
- أرسله إلى الراكب ليتابع رحلته.
- أُضيف
- افتح الرحلة لتعاود الاتصال أو تراسل
- افتح المحادثة لقراءتها
- اكتمل دفع هذه الرحلة — شكراً لك.
- الخدمة النسائية للراكبات
- الرحلة غير موجودة
- أُلغي
- أُلغي الحجز — وعاد مالُك كاملاً إلى محفظتك.
- أُلغيت
- أُلغيت الدفعة
- أُلغيت الرحلة
- أُلغيت الرحلة — ولا شيءَ عليك
- تعذّر الحفظ — أعد المحاولة
- تمّ
- تم إثبات رقمك.
- تم الدفع
- تمّ الرد
- تم العثور على كابتن
- تم تحويل {0} إلى {1}
- تم تفعيل الوضع النسائي — يمكنك إطفاؤه من الإعدادات
- تمت العملية — سيظهر الرصيد خلال لحظات.
- حُفظ — **بلا فرنسيّة**
- حُفظت المدينة
- رسالةٌ جديدة من {0}
- سُجّل إقرارُك — بانتظار تأكيد الكابتن، ولا يلزمك شيء.
- سُجّل إقرارُك — يصل فريقَ TAXO مع النزاع.
- سجّلنا طلبك — يظهر الرصيد بعد أن تؤكده الإدارة.
- شُحنت محفظتك بـ{0} {1}
- شكراً — وصلنا تقييمك.
- لا دفعةَ في هذا الرابط — افتح المحفظة وانظر طلباتك
- لا طريقةَ دفعٍ متاحةٌ في بلدك الآن.
- لا كابتن من الذكور قريبٌ الآن — يمكنك المحاولة بعد قليل، أو طلب أي كابتن.
- لا كابتنة قريبة الآن. جرّبي بعد قليل، أو اطلبي أي كابتن.
- لم نجد كابتناً من الذكور
- لم نجد كابتنة متاحة
- مكالمةٌ فائتة من {0}
- نُسخ
- نُسخ الرمز
- نُسخ رابط التتبّع
- نُسخ رابط التطبيق — الصقه في أي محادثة.
- نُسخت التفاصيل
- وصل اقتراحك، شكراً
- وصل التقرير — شكراً لك.
- وصل التنبيه — فريق TAXO يتابع رحلتك الآن.
- وصل الكابتن
- وصل الكابتن إلى مكان غرضك
- وصل بسرعة
- وصل بلاغُك، وسيراجعه فريقُ TAXO.
- وصل غرضك
- وصلت
- وصلت الحوالة — شُحن رصيدك.
- وصلت الكابتنة
- وصلت المكافأة
- وصلتَ إلى الراكب
- وصلت بالسلامة
- وصلتَ بالسلامة
- وصلتِ بالسلامة
- وصلت ملاحظتك — شكراً لك
- وصلت ملاحظتك، شكراً إلك!
- وصلتني رسالتك — هذا ردٌّ تجريبيّ.
- وصلني إلى — **بلا فرنسيّة**
- وصلني الى — **بلا فرنسيّة**
- وصلني على — **بلا فرنسيّة**
- وضعُ التجربة — مالٌ تجريبيٌّ لا يغادر المنصّة، ولا يُؤخذ من بطاقتك شيء.

#### حالةٌ فارغة (31)

- احجز مقعداً في رحلةٍ بين المدن يعلنها كابتنٌ بتصريح.
- احفظ وجهةً من رحلاتك الأخيرة أدناه، فتصير ضغطةً واحدة في المرة القادمة
- اشترك في مشوارك اليوميّ بسعرٍ مجمَّدٍ لشهر.
- تأكّد من الإملاء أو جرّب اسماً أقصر أو جزءاً من الاسم — أو حدّد المكان على الخريطة — **بلا فرنسيّة**
- تحقّق من الاتصال ثمّ أعد المحاولة — أو حدّد المكان على الخريطة — **بلا فرنسيّة**
- جرّب اسماً أقصر، أو اختر من أماكنك المحفوظة
- جرّب اسماً أقصر، أو حدّد الوجهة على الخريطة
- حدّد موعداً من شاشة تأكيد الرحلة.
- ستجد هنا أخبار رحلاتك وشحن رصيدك.
- ستظهر هنا كل حركة على رصيدك.
- لا اتصال بالإنترنت — **بلا فرنسيّة**
- لا اشتراكاتِ بعد
- لا إشعارات بعد
- لا أماكن محفوظة بعد
- لا توجد كابتنة قريبة الآن
- لا حجوزَ بعد
- لا حجوزاتِ بعد
- لا رحلات بعد
- لا رحلاتَ معلَنةً الآن
- لا رحلات مكتملة بعد
- لا رسائلَ بعد — اكتب لـ
- لا شيءَ تدفعه من تطبيقك، ويكتمل دفعُ الرحلة حين يؤكد الكابتن استلامها.
- لا شيء عليك في هذه الرحلة
- لا طلبات بعد.
- لا عمليات بعد
- لا قيودَ في سجلّك بعد
- لا نتائج لهذا البحث
- لا هدايا في متجر بلدك بعد
- لم نجد هذا المكان — **بلا فرنسيّة**
- لم يسجّل أحدٌ برمزك بعد
- يعلن الكباتنُ رحلاتِهم قبل موعدها — عُد لاحقاً.

#### خطأ (229)

- (function(){var A={0},B={1},b=document.getElementById("boot"),I={start:performance.now(),variant:"short",reduced:false,snow:false,build:B,door:[0,0,0],xc:[195,422],s:1}; try{var s=Math.min(innerWidth/390,innerHeight/844);b.style.setProperty("--sp-s",String(s));I.s=s; var r=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches),seen=null; try{seen=localStorage.getItem("taxo.splash.build")}catch(e){} var v=seen===B?"short":"full",sn=null,a,fx=b.querySelector(".sp-fx"),mk=b.querySelector(".sp-mk");I.variant=v;I.reduced=r; try{sn=JSON.parse(localStorage.getItem("taxo.snow")||"null")}catch(e){} var t=new Date(),dy=t.getFullYear()+"-"+("0"+(t.getMonth()+1)).slice(-2)+"-"+("0"+t.getDate()).slice(-2); sn=!r&&!!sn&&sn.enabled===true&&(!sn.starts_on||dy>=sn.starts_on)&&(!sn.ends_on||dy<=sn.ends_on);a=sn&&v==="short"?A.shortSnow:A[v]; if(r){mk.innerHTML=A.still;b.className="sp-rm";I.door=A.rmDoor}else{fx.innerHTML=a.fx;mk.innerHTML=a.mark;I.door=a.door;I.xc=a.xc; if(sn){try{{2}}catch(e){}} if(v==="full"){var fr=false;try{fr=localStorage.getItem("taxo.lang")==="fr"}catch(e){}var k=document.createElement("span");k.className="sp-skip";k.textContent=fr?"Touchez l’écran pour passer":"المس الشاشة للتخطّي";b.appendChild(k); var go=function(){b.removeEventListener("pointerdown",go);b.className+=" sp-skipped";try{b.getAnimations({subtree:true}).forEach(function(x){try{x.finish()}catch(e){}})}catch(e){} I.start=Math.min(I.start,performance.now()-I.door[0]);I.skipped=true;try{window.dispatchEvent(new Event("taxo-splash-skip"))}catch(e){}};b.addEventListener("pointerdown",go)}}}catch(e){} setTimeout(function(){if(window.__taxoUp||!document.getElementById("boot")||b.querySelector(".sp-fail"))return;var fr=false;try{fr=localStorage.getItem("taxo.lang")==="fr"}catch(e){} var w=document.createElement("div"),p=document.createElement("p"),u=document.createElement("button");w.className="sp-fail";w.setAttribute("role","alert"); p.textContent=fr?"L’application n’a pas pu s’ouvrir.":"تعذّر فتحُ التطبيق.";u.type="button";u.textContent=fr?"Réessayer":"إعادة المحاولة"; u.addEventListener("click",function(){location.reload()});w.appendChild(p);w.appendChild(u);b.appendChild(w);b.className+=" sp-failed"},9000); window.__taxoSplash=I})(); — **بلا فرنسيّة**
- [call] تعذّر رفع التسجيل — **بلا فرنسيّة**
- [map-engine] تعذّرت خريطةُ البيانات المفتوحة — الرجوعُ إلى Mapbox: — **بلا فرنسيّة**
- [map-rtl] تعذّر تحميل ملحق العربية لـMapLibre: — **بلا فرنسيّة**
- [map-rtl] تعذّر تحميل ملحق العربية: — **بلا فرنسيّة**
- [sound] تعذّر تحميل {0} — **بلا فرنسيّة**
- {0} تنتهي في {1} إن لم تقم برحلة — رحلةٌ واحدةٌ تحفظها كلَّها
- اتصالك بالإنترنت ضعيف أو غير مستقر — نعيد المحاولة تلقائياً
- إعادة المحاولة
- أعد إرسال الرمز أولاً
- أعد المحاولة
- اكتب بريداً صحيحاً، مثل name@example.com
- اكتب رقم الجهة كاملاً بمفتاح الدولة، مثل +962791234567 — **بلا فرنسيّة**
- الاسم قصير — حرفان على الأقل.
- الإلغاءُ بلا رسم — لم تُطلب رحلةٌ بعد.
- التحقق من رقم هاتفك غير متاح حالياً. حاول بعد قليل.
- الخدمة متوقفة مؤقتاً، نعمل على إصلاحها
- الدخول بالبصمة على الجهاز وحده
- الدخولُ برمز التحقق غير متاح الآن — حاول بعد قليل أو تواصل مع الدعم.
- الدفعُ الإلكترونيُّ متوقّفٌ مؤقّتاً لدى مزوّد الدفع. حاول مجدّداً بعد دقائق.
- الدفع بالبطاقة غير متاح الآن — اختر طريقةً أخرى. — **بلا فرنسيّة**
- الدفع عبر Dpay غير متاح الآن — اختر طريقةً أخرى. — **بلا فرنسيّة**
- الرابط غير صحيح أو انتهى
- الرحلة مستمرة — نحاول استعادة موقعه
- الرقم يجب أن يكون من نفس دولة حسابك
- الشبكةُ ضعيفة…
- الصورة الشخصية · مطلوبة
- أُلغي الاشتراك — وعاد ما لم يُستعمل رصيداً في محفظتك.
- أُلغي الرفع
- أُلغي حجزُ السيارة — ولم تدفع شيئاً.
- الكباتن مشغولون حالياً، حاول بعد قليل
- إن خُصم المبلغ من بطاقتك ولم تظهر الدفعة، تواصل مع الدعم.
- إن لم تتوفر كابتنة نخبرك أولاً، ولا نرسل كابتناً دون موافقتك.
- إن لم يُفتح: افتح التطبيق بنفسك، وستظهر لك النتيجة.
- انتهت الرحلة
- انتهت الرحلة، فلا اتصال الآن.
- انتهت الرحلة، وأُغلقت المحادثة.
- انتهت الصلاحية
- انتهت المكالمة
- انتهت المكالمة · {0}
- انتهت صلاحية السعر — اختر الوجهة مرة أخرى — **بلا فرنسيّة**
- انتهت مهلة الرفع — أعد المحاولة
- انتهى الدخولُ بالبصمة على هذا الجهاز — ادخل برمزٍ يصل رقمك مرّةً، ويعود بعدها.
- انقطع اتصال الكابتن
- بحثنا حولك ولم نجد كابتنةً متاحة. اختاري ما يناسبك:
- بدأتَها ولم تُكملها — أكملها في الصفحة نفسِها أو ألغِها.
- بعض الهواتف توقف التطبيقَ في الخلفية ما لم يُسمح له بالتشغيل التلقائيّ.
- تُبنى بـ: TAXO_CHANNEL=<public|test> node tools/build-channel.mjs <app>
- تحديثٌ مطلوبٌ للمتابعة
- تعذّر إتمام الشحن
- تعذّر إثبات الرقم
- تعذّر إرسال البقشيش
- تعذّر إرسال البلاغ — أعد المحاولة.
- تعذّر إرسال التقييم
- تعذّر إرسال التنبيه — اتّصل بالطوارئ مباشرة
- تعذّر إرسال الجواب
- تعذّر إرسال الطلب
- تعذّر إرسال الطلب — أعد المحاولة
- تعذّر إرسالُ الملاحظة — أعد المحاولة
- تعذّر إرسال رمز التحقق
- تعذّر استعمال البطاقة — أعد المحاولة
- تعذّر الاتصال بالخادم
- تعذّر الاتصال بالخادم — أعد المحاولة
- تعذّر الاتصال، الشبكةُ ضعيفة.
- تعذّر الإرسال — تحقّق من الاتصال وأعد المحاولة.
- تعذّر الإرسال — حاول ثانية
- تعذّر الإرسال — حاولي ثانية
- تعذّر الإرسال، حاول ثانيةً
- تعذّر الاستعلام
- تعذّر الاستعلام عن حال الدفع
- تعذّر الاشتراك — حاول ثانية
- تعذّر الإلغاء
- تعذّر الإلغاء — حاول ثانية
- تعذّر الإلغاء — حاولي ثانية
- تعذّر الانتقال
- تعذّر التأكيد — تحقّق من الاتصال ثم اضغط «تأكيد» مرة أخرى — **بلا فرنسيّة**
- تعذّر التحديد
- تعذّر التحقق من الرمز
- تعذّر التحميل
- تعذّر التسجيل — أعيدي المحاولة
- تعذّر التنفيذ
- تعذّر الحجز — حاول ثانية
- تعذّر الحفظ
- تعذّر الحفظ — تحقّق من الاتصال وأعد المحاولة.
- تعذّر الحفظ — حاول مجدّداً
- تعذّر الدخول — أعد المحاولة
- تعذّر الدخول بالبصمة
- تعذّر الردّ — تحقّق من الاتصال.
- تعذّر السؤال عن الدفعة — أعد المحاولة
- تعذّر العثور على الحساب
- تعذّر إلغاء الرحلة
- تعذّر إلغاء الطلب
- تعذّر الوصول — نعيد المحاولة
- تعذّر إنشاء رابط التتبّع
- تعذّر إنهاء الجلسات — أعد المحاولة
- تعذّر بدء التجربة — تحقّق من الاتصال وأعد المحاولة
- تعذّر بدءُ المكالمة — تحقّق من الاتصال.
- تعذّر تبديل طريقة الدفع
- تعذّر تثبيت الحجز
- تعذّر تثبيتُ السعر
- تعذّر تجديدُ الدخول بالبصمة — **بلا فرنسيّة**
- تعذّر تجهيز الفاتورة — أعد المحاولة — **بلا فرنسيّة**
- تعذّر تحديد موقعك — ابحث عن العنوان أو اختره من أماكنك.
- تعذّر تحميلُ العروض — **بلا فرنسيّة**
- تعذّر تحميل المساعدة
- تعذّر تحميلُ أماكنك المحفوظة — **بلا فرنسيّة**
- تعذّر تحميل قائمة المدن — تحقّق من الاتصال.
- تعذّر تحميلُ ملاحظاتك — أعد المحاولة
- تعذّر تسجيل الإقرار
- تعذّر تسجيل الجهاز للإشعارات — **بلا فرنسيّة**
- تعذّر تعديل التفضيل
- تعذّر تغيير طريقة الدفع
- تعذّر تفعيل الدخول بالبصمة
- تعذّر تفعيل الدخول بالبصمة — أعد المحاولة
- تعذّر تنفيذ الإجراء
- تعذّر تنفيذ التحويل
- تعذّر تنفيذ الدفع
- تعذّر حذف الصورة
- تعذّر حساب التحويل — **بلا فرنسيّة**
- تعذّر حساب السعر
- تعذّر حساب السعر الجديد — حاول مرة أخرى — **بلا فرنسيّة**
- تعذّر حفظ الإعداد
- تعذّر حفظ البريد — أعد المحاولة
- تعذّر حفظ التفضيل
- تعذّر حفظ الصورة
- تعذّر حفظ النغمة — حاول مرّةً أخرى.
- تعذّر حفظ بيان الجهاز في المخزن الآمن — **بلا فرنسيّة**
- تعذّر حفظ رمز التجديد في المخزن الآمن — **بلا فرنسيّة**
- تعذّر حفظ موافقتك — تحقّق من الاتصال وأعد المحاولة.
- تعذّر رفع التسجيل
- تعذّر رفع الملف — أعد المحاولة
- تعذّر سؤالُ الملحق عن البصمة — **بلا فرنسيّة**
- تعذّر فتح الدفع بالبطاقة — أعد المحاولة — **بلا فرنسيّة**
- تعذّر فتح المحادثة — تحقّق من الاتصال.
- تعذّر فتح صفحة الدفع — أعد المحاولة
- تعذّر قراءة اشتراكاتك
- تعذّر قراءة الإحالات
- تعذّر قراءة الإشعارات
- تعذّر قراءة الحجوزات
- تعذّر قراءة الرحلة
- تعذّر قراءة المحفظة
- تعذّر قراءة بطاقاتك
- تعذّر قراءة حال الدفع
- تعذّر قراءة حجوزاتك
- تعذّر قراءة رحلات بين المدن
- تعذّر قراءة رحلاتك
- تعذّر قراءة طرق الدفع
- تعذّر قراءةُ ما ينتظرك — **بلا فرنسيّة**
- تعذّر نسخ الرابط — انسخه من هنا: {0}
- تعذّرت إضافة الملف — أعد المحاولة
- تعذّرت المشاركة — جرّب مرة أخرى.
- تعذّرت قراءة الشروط — أغلق الورقة وأعد المحاولة.
- تعذّرت قراءة الصورة — اختر صورةً أخرى
- تُعرض الخدمة على من أعلنت أنها أنثى — ولم يُعلَن جنسٌ في حسابك.
- تعطّلٌ أصليّ في أندرويد — **بلا فرنسيّة**
- تعطّلٌ أصليّ في أندرويد — {0} — **بلا فرنسيّة**
- تُغلق الرحلةُ حين يضغط الكابتنُ «تم الاستلام». وإن لم تصله الحوالةُ يتواصل معك فريقُ TAXO.
- تُلغى رحلاتُك القادمة، ويعود ما لم يُستعمل رصيداً في محفظتك — لا نقداً.
- توقّف الرفع — انقطع الاتصال. أعد المحاولة
- حاول مرّةً أخرى
- حاول مرة ثانية
- حدث خطأ في هذه الشاشة
- حسابك موقوف
- حلّ موعد الحذف ولم يُنفَّذ
- خدمةُ الكابتنة لم تبدأ بعد — نُخبركِ حين تبدأ. — **بلا فرنسيّة**
- ردٌّ غير متوقَّع من الخادم — أعد المحاولة
- رصيدُ أيامٍ لم تُستعمل
- رصيدُ باقتك لا يكفي هذه الرحلة — **بلا فرنسيّة**
- رصيدك لا يكفي — المتاح
- رمز التحقق غير صحيح أو انتهت صلاحيته
- سجّلتَ ببريدك، والرقمُ محجوزٌ باسمك ولم يُثبَت بعد — فلا طلبَ رحلةٍ ولا محفظةَ حتى تؤكّده.
- سيُرسل التقرير حين تعود الشبكة.
- عنوان الالتقاء خطأ
- في الدخول كلُّ الدول — فحسابُك يدخل ولو لم تُفتح دولتُه للتسجيل بعد.
- في حسابك تفضيلٌ محفوظ بطلب كابتنة، ولا يمكن تنفيذه هنا — فتُرفض كل رحلة. أعِد التفضيل إلى «أي كابتن» لتتمكّني من الطلب، ويبقى بإمكانك تغييره متى عادت الخدمة.
- في محفظتك رصيد لم يُسحب. اسحبه ليكتمل الحذف.
- كابتنٌ يُحجز لك مسبقاً ويؤكّد قبل موعدك بساعة. رسمُ الضمان من محفظتك، يُردّ إن لم نجد كابتناً أو تأخّر.
- لا إذنَ للميكروفون — اسمح به من إعدادات الهاتف ثمّ أعد المحاولة.
- لا دخولَ بالبصمة محفوظاً على هذا الجهاز
- لا مدنَ متاحةً لدولتك الآن — أعد المحاولة بعد قليل.
- لا معرّف عملية في الرابط — افتح شاشة الدفع مجدداً.
- لا يكفي رصيدك
- لا يمكن التراجع بعد الإرسال — راجعِ الاسمَ لا الرقم وحدَه.
- لا يمكن الدفعُ ببطاقةٍ بنكيّة هنا، ولا تطلب الصفحةُ صورةَ هويّة — تحتاج محفظةً رقميّةً فيها رصيد. — **بلا فرنسيّة**
- لا يمكن حذف الحساب الآن
- لا يمكن طلبُ رحلةٍ جديدةٍ حتى يُحسم دفعُ هذه الرحلة
- لا يوجد اتصال بالإنترنت
- لديك عملية دفع أو شحن أو سحب لم تكتمل بعد.
- لديك نزاع مفتوح على دفعة لم يُحسم بعد.
- لم تتمّ الدفعة
- لم تُحفظ التفضيلات — حاول مرّةً أخرى.
- لم تُدفع
- لم تدفع شيئاً بعد — يُلغى حجزُ السيارة وتعود متاحةً لغيرك.
- لم تستبدل هديةً بعد.
- لم تصل الحوالة بعد — أعد المحاولة بعد لحظات.
- لم تكتمل العملية
- لم توافق على هذه الوثيقة من قبل.
- لم نتأكّد من دفعتك بعد. إن خُصم المبلغ فسيُضاف وحدَه حين يصل التأكيد — ويمكنك أن تدفع من جديد الآن.
- لم نتمكن من تحديد موقعك الحالي. تأكد أن زر الموقع (GPS) مفعّل في هاتفك، ثم اضغط تحديث الموقع
- لم نجد كابتناً
- لم نجد كابتناً متاحاً
- لم نطلب رحلتك — خدمةُ الكابتنات متوقّفةٌ الآن
- لم يُجب
- لم يُخصم منك شيء — حاول مرّةً أخرى أو اختر طريقةً أخرى.
- لم يُخصم منك شيء.
- لم يُعلَن جنسٌ في حسابك
- لم يقبل أي كابتن الطلب — حاول مرة أخرى
- لم يُقرأ رمزُ QR — قرّب الكاميرا أو اكتب الرمز
- لم يقع شيءٌ على حسابك أو رحلتك — المشكلة في العرض وحده. أعد المحاولة، وإن تكررت أبلغ الدعم.
- لم يُنفَّذ
- لم يُنفَّذ — كنتَ في رحلةٍ حينها
- ما لم يُستعمل يُنقل للشهر القادم حتى {0} كم إن جدّدت.
- محاولات كثيرة — حاول بعد {0}
- مرفوض
- مفتاحُ الدولة غير متاح الآن — أعد المحاولة بعد قليل. — **بلا فرنسيّة**
- مفتاحُ دولتك غير متاح الآن — أعد المحاولة بعد قليل.
- مفتاحُ هذه الدولة غير متاح الآن — اختر دولةً أخرى أو أعد المحاولة.
- نغماتٌ قصيرة عند قبول الكابتن ووصوله واكتمال الدفع.
- نقاطُك موقوفةٌ مؤقّتاً — تواصل مع الدعم
- هذا الحساب يحتاج تحقّقاً ثنائياً — وهو لحسابات لوحة الإدارة، فادخل من اللوحة.
- هذا غيرُ متاحٍ في وضع التجربة — سجّل حساباً لتجرّبه حقيقيّاً.
- هذه النسخةُ لم تعد مدعومة، ولا يمكن استعمالُ التطبيق قبل تحديثها.
- يعالج الدفعَ {0}، ورسمُه تتحمّله TAXO؛ ورسمُ الشبكة تدفعه محفظتُك عند الإرسال. — **بلا فرنسيّة**
- يمكنك المحاولة بقناة أخرى.
- art.json بلا تحويل العلامة — ثلجُ الحروف لا يعرف مكانها — **بلا فرنسيّة**
- art.json: الحرفُ {0} بلا حركة رسم — ثلجُ الحروف لا يعرف موعده — **بلا فرنسيّة**
- art.json: الـX بلا حركة ارتداد — ثلجُ الحروف لا يرتدّ معه — **بلا فرنسيّة**
- index.html بلا <!--taxo-splash--> — مكانُ الافتتاحيّة — **بلا فرنسيّة**
- VITE_API_BASE_URL غيرُ مضبوط — بُنيت هذه الحزمةُ بلا عنوانِ خلفية. — **بلا فرنسيّة**

#### نصٌّ داخل خانة (19)

- ابحث عن المكان لحفظه — **بلا فرنسيّة**
- ابحث عن دولتك
- ابحث عن عنوان أو معلم
- ابحث عن مدينتك
- ابحث عن مكان أو شارع أو حي — **بلا فرنسيّة**
- احكيلنا شو صار أو شو بتقترح…
- اكتب الرمز — **بلا فرنسيّة**
- اكتب رسالة…
- الاسمُ الصحيح بالعربيّة
- الاسم كما يناديه الكابتن
- الحيّ والشارع والبناية
- الحيّ والشارع والبناية والطابق
- رقم هاتفك
- سطرٌ يوضّح ما وقع (اختياريّ)
- ما الذي حدث؟ ما الذي توقّعتَه؟
- ماذا كنت تفعل حين توقفت الشاشة؟
- مثلاً: شاحن هاتف على طاولة المدخل
- ملاحظة (اختياري)
- ملاحظة (اختيارية) — ما الذي أعجبك أو يمكن تحسينه؟

#### نصٌّ على الشاشة (1876)

- ؀ — **بلا فرنسيّة**
- — الأساسُ وعلاوتُه معاً
- — الرقمُ أعلاه تقديرُ اليوم.
- — بانتظار تأكيد الكابتن.
- — بدل {0}، والطريقةُ الجديدةُ تحلّ محلَّها.
- — تُخصم تلقائياً من أول شحنٍ لمحفظتك.
- — تفصل فيه الإدارة.
- — تلتقي الكابتنَ في
- — وتصل متأخراً قليلاً. والسعرُ لك حتى لو لم يوجد شريك.
- — وفّرتَ
- — ولن يُضاف راكبٌ من غير ذلك.
- — يُطوى النزاعُ بدفعتك الجديدة.
- — يفصل فريقُ TAXO في النزاع.
- ، — **بلا فرنسيّة**
- ، أو السيارةَ كاملةً نقداً للكابتن — وتلتقيه في نقطة التجمّع.
- ، تبدأ
- ، ويعتمده كابتنٌ يعرف طريقك.
- ٫ — **بلا فرنسيّة**
- ؟
- . اشحن محفظتك أو أنقص المبلغ.
- · {0} د — **بلا فرنسيّة**
- · الأنواع: {0} — **بلا فرنسيّة**
- · الجهازُ مؤمَّن: {0} — **بلا فرنسيّة**
- · الساعة
- · السعرُ مجمَّدٌ للشهر كلِّه، لا ذروةَ ولا تغيّرَ في الطريق.
- · الكابتن {0} — **بلا فرنسيّة**
- · المجموع
- · حتى {0} كم — **بلا فرنسيّة**
- · حكومي — **بلا فرنسيّة**
- · خاص — **بلا فرنسيّة**
- · عودة
- · غير متاح قريباً — **بلا فرنسيّة**
- · قُرئت
- · قويّةٌ متاحة: {0} — **بلا فرنسيّة**
- · محفوظةٌ لكلِّ رحلة
- · مضمون — **بلا فرنسيّة**
- · وفّرتَ
- · يبقى {0} ث — **بلا فرنسيّة**
- · يصل خلال {0} د — **بلا فرنسيّة**
- «{0}» مطبَّق — نحو {1}
- «{0}» مطبَّق على مشوارك
- «{0}»: الخصم يُطبَّق عند قبول كابتنٍ مشارك
- «أحضر غرضي» غيرُ متاحةٍ في بلدك الآن.
- «تفاوض» لا يُجمع مع المشاركة ولا الكوبون.
- » لتحجز.
- {0} · {1} مقاعد
- {0} · بلا رسوم
- {0} إلى {1}
- {0} أيام
- {0} بقناة {1} بانتظار التأكيد
- {0} حين يُكمل صديقٌ دعوتَه أوّلَ رحلةٍ ناجحة
- {0} د
- {0} دقائق — **بلا فرنسيّة**
- {0} دقيقة
- {0} دقيقةً — **بلا فرنسيّة**
- {0} دنانير
- {0} رحلات — **بلا فرنسيّة**
- {0} رحلاتٍ لم يكتمل دفعها
- {0} رحلة — **بلا فرنسيّة**
- {0} رحلةً — **بلا فرنسيّة**
- {0} رحلةً لم يكتمل دفعها
- {0} س {1} د
- {0} ساعات
- {0} ساعة
- {0} ساعةً — **بلا فرنسيّة**
- {0} عن كلِّ اشتراكٍ تدفعه
- {0} عن كلِّ باقةٍ تشتريها
- {0} عن كلِّ رحلةٍ مكتملةٍ مدفوعة
- {0} كم
- {0} كم باقية · تنتهي {1}
- {0} كم في باقتك
- {0} للساعة شاملةً {1} كم — وما زاد بالتعرفة العاديّة
- {0} للكيلو
- {0} م
- {0} متوقّفٌ مؤقّتاً — ادفع بإحدى الطرق أدناه.
- {0} مجاناً عند كل محطة، ثم {1}/دقيقة — **بلا فرنسيّة**
- {0} مقاعد
- {0} مقاعد متاحة
- {0} مقعداً متاحاً
- {0} من {1}
- {0} من {1} — بقي {2} للخصم — **بلا فرنسيّة**
- {0} من {1} — مشوارُك القادم بخصم — **بلا فرنسيّة**
- {0} نقاط — **بلا فرنسيّة**
- {0} نقطة — **بلا فرنسيّة**
- {0} نقطةً — **بلا فرنسيّة**
- {0} هديّةُ حسابك الجديد بعد أوّل رحلةٍ مدفوعة
- {0} يعرض
- {0} يوم — **بلا فرنسيّة**
- {0} يوماً
- {0}، {1}
- {0}، {1}: {2} — **بلا فرنسيّة**
- {0}، ثم {1} لكل دقيقة — يظهر عدّادُه أمامك أثناء الوقوف.
- {0}، وعرضك يبقى كما هو.
- {0}{1} الآن
- {0}٪ — **بلا فرنسيّة**
- ٪
- ٠١٢٣٤٥٦٧٨٩ — **بلا فرنسيّة**
- 3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف.
- أ — **بلا فرنسيّة**
- ؤ — **بلا فرنسيّة**
- إ — **بلا فرنسيّة**
- ئ — **بلا فرنسيّة**
- ا — **بلا فرنسيّة**
- آ — **بلا فرنسيّة**
- آثارُ المباني عبر Overture Buildings — برخصة CDLA-Permissive 2.0
- آثارُ المباني في الجزائر عبر Overture Buildings — برخصة CC-BY 4.0. (بياناتُ مبانٍ مفتوحة، لا شيءَ من خرائط Google)
- آخرُ قطعة!
- ابحث عن الوجهة بالاسم
- ابحث عن وجهتك أو حدّدها بالدبوس
- ابدأ
- ابدأ الاستقبال متى شئت
- ابدأ التسجيل
- أبقِ دبّوسي
- ابقَ في الرئيسية
- أبلغ
- أبيض
- اتصال
- اتّصل بالطوارئ
- أثبت رقمي الآن
- أثبت ملكية رقمك لتأمين حسابك — يُطلب مرةً واحدة.
- أثرٌ ذهبيّ — **بلا فرنسيّة**
- أجرة الرحلة
- أجرةُ رحلةٍ بين المدن
- أجرةُ رحلتك من الاشتراك
- اجعلها الافتراضية
- إجمالي الأجرة
- أجهزتك المسجّلة وإشعاراتك
- أحتاج مساعدة — أنا في رحلة TAXO الآن. — **بلا فرنسيّة**
- احتيال
- احجز
- احجز {0} مقاعد
- احجز {0} مقعداً
- احجز السيارة — نقداً
- احجز مقعداً
- احجز مقعداً من محفظتك
- احجز مقعدين
- أحضر غرضي
- احفظ
- احفظ من وجهاتك الأخيرة
- احفظ هذه البطاقة للدفع بضغطة لاحقاً
- احفظ وتابع الدفع
- اختاري دولتك
- اختر «التشغيل التلقائي»
- اختر «السماح أثناء استخدام التطبيق»
- اختر «السماح طوال الوقت»
- اختر «الموقع»
- اختر «الميكروفون»
- اختر «غير مقيّد» أو «بلا قيود»
- اختر أحد المبالغ أعلاه للدفع عبر {0}
- اختر التاريخ
- اختر الدولة — **بلا فرنسيّة**
- اختر الدولةَ التي سجّلت فيها رقمك.
- اختر الفئة
- اختر المبلغ ثم طريقة الشحن.
- اختر الموعد
- اختر الوجهة
- اختر باقة {0} كم
- اختر باقتك
- اختر دولتك
- اختر مبلغ الشحن
- اختر مدينتك
- اختر مكانَ البيت من النتائج — **بلا فرنسيّة**
- اختر مكانَ العمل من النتائج — **بلا فرنسيّة**
- اختر نقطة الانطلاق
- اختر نقطة الانطلاق والوجهة — ونحسب السعر.
- اختر وجهتك، وثبّت نقطة الالتقاط على الخريطة، وأقربُ كابتن يصلك.
- اختر يوماً
- اختر يوماً قادماً — لا تُولَّد رحلتاه،
- اختر يوماً واحداً على الأقل.
- اختيار من المعرض
- اختياريةٌ، ويراها كابتنُ رحلتك بعد قبوله طلبَك وحده — لا قبله، ولا يراها راكبٌ آخر. وتظهر فور رفعها. المس الدائرةَ لتغييرها أو حذفها.
- أخرى
- إخفاء النص الكامل
- إدارة
- ادخل
- ادخل بحسابي
- أدخل رقم المستلم
- أدخل رقم المُسلِّم
- أدخل رقم هاتفك لتسجيل الدخول
- أدخل رقم هاتفك للبدء بالتسجيل
- أدخل رقم RIP أعلاه، وتأكّد أن الاسم الذي يظهر يطابق الاسم أعلاه.
- أدخل رمز البطاقة — يُضاف فوراً
- أدخل رمز بطاقة الشحن
- أدخل معلوماتك الشخصية
- أدخلتَ مرجع الحوالة
- ادعُ صديقاً
- ادعُ صديقك
- ادفع {0} بكليك — **بلا فرنسيّة**
- ادفع {0} عبر {1}
- ادفع {0} وفعّل الباقة
- ادفع الآن
- ادفع الساعاتِ نقداً بدل المحفظة
- ادفع بالبطاقة
- ادفع بالبطاقة عبر {0} — يُضاف فورَ تأكيده
- ادفع بتحويل BaridiMob
- ادفع بكليك
- ادفع ثمّ يُضاف بعد المراجعة
- ادفع عبر {0}
- ادفع كما يناسبك
- ادفع للكابتن نقداً — والكابتنُ يؤكّد الاستلام.
- ادفع مرّةً واركب بالكيلومتر
- ادفع من المحفظة
- ادفعها من المحفظة بدل النقد
- إذا زادت الأجرة عن {0} تدفع الفرق فقط.
- اذهب إلى هنا
- اذهب إلى وكيلٍ أو مكتب TAXO واذكر رقمَ هاتفك وباقة {0} كم؛ يقبض الموظّفُ الثمنَ ويفعّلها فتظهر هنا.
- أرباح رحلة
- أرباحك ومحفظتك
- إربد
- إرجاعُ الباقي إلى المحفظة
- إرجاع باقي باقة — **بلا فرنسيّة**
- إرسال
- إرسال التقييم
- إرسال تقارير الأعطال
- أرسل
- أرسل الآن
- أرسل المبلغَ الذي تطلبه الصفحةُ كاملاً — دفعٌ أقلُّ منه لا يُحتسب تلقائيّاً. — **بلا فرنسيّة**
- أرسل تفاصيل رحلتك — **بلا فرنسيّة**
- أرسل تقريراً
- أرسل رمز الدخول
- أرسل غرضاً مع كابتن — **بلا فرنسيّة**
- أرسل للمراجعة
- أرسل ملاحظة
- أرسل ملاحظةً أخرى
- أرسلنا رمزاً {0} من {1} أرقام إلى — **بلا فرنسيّة**
- أرسلنا رمزاً من {0} أرقام إلى — **بلا فرنسيّة**
- أرسلنا طلبك
- أرسله برسالة نصية
- أرسله في واتساب
- أرسلها هديةً لصديق
- إرشادٌ إلى الراكب ثمّ إلى وجهته، ومحادثةٌ ومكالمةٌ بلا كشف الأرقام.
- ارفض — كابتنٌ آخر بعرضي
- ارفع عرضك أو اطلب بالسعر العاديّ
- أرفق صورة (اختياري)
- أرفق صورة شاشة (اختياري)
- ازدحام
- أزل الصورة
- أزل الكوبون
- إساءة
- استبدالُ هديّة
- استبدل
- استبدل الكابتن
- استبدل الكابتن؟
- استبدل بـ{0}
- استحقّت — المكافأة في الطريق
- استرجاعُ نقاط هديّةٍ أُلغيت
- استرداد
- استعادة الحساب
- استُعملت هذه البطاقة
- استعملها
- استلم الكابتن غرضك
- استُلمت
- اسحب رصيدك خلال المهلة — لا يُحذف حسابٌ فيه رصيد.
- اسم الراكب
- اسم المستلم
- اسم المكان
- اسمك ورقم هاتفك وبريدك وصورتك الشخصية
- اشتراك
- اشتراك «
- اشتراك الكابتن
- اشتراك المشوار
- اشتراك المشوار الثابت
- اشتراكاتي
- اشتراكك الساري — إن وُجد — لا يُسترد.
- اشتراكي
- اشترك — من محفظتك
- اشترك في مشوارٍ ثابت
- اشترك من محفظتي
- اشتركتَ في مشوارك الثابت
- اشحن
- اشحن الآن — **بلا فرنسيّة**
- اشحن الفرق {0}
- اشحن المحفظة ثمّ فعّل الباقة
- اشحن كيلومتراتٍ إضافيّة — **بلا فرنسيّة**
- اشحن مبلغ الرحلة الآن
- اشحن محفظتك
- اشحن محفظتك برمز البطاقة ثمّ فعّل الباقة
- اشحن محفظتي الآن
- إشعارات العروض والكوبونات
- إشعارات غير مقروءة — **بلا فرنسيّة**
- أصوات التطبيق
- اضبط الدبّوس — **بلا فرنسيّة**
- اضغط «ابدأ الاستقبال» فتصلك الطلبات القريبة، و«إيقاف الاستقبال» حين تنهي نوبتك.
- اضغط «خفض الصوت» ثلاث مرّات سريعاً أثناء الرحلة والتطبيق مفتوح. — **بلا فرنسيّة**
- اضغط مرّةً أخرى للخروج
- أضف — **بلا فرنسيّة**
- أضف البيت — **بلا فرنسيّة**
- أضف العمل — **بلا فرنسيّة**
- أضف محطة — **بلا فرنسيّة**
- أضف مكاناً
- أضف ملفّ الراكب إلى حسابي
- أضف ودجت TAXO لشاشتك — **بلا فرنسيّة**
- أضواء — **بلا فرنسيّة**
- إطار — **بلا فرنسيّة**
- اطلب {0}
- اطلب إحضار غرضك
- اطلب الآن وادفع {0}
- اطلب الآن وادفع الأجرة
- اطلب بالساعة
- اطلب تاكسي إلى — **بلا فرنسيّة**
- اطلب تاكسي الى — **بلا فرنسيّة**
- اطلب توصيل الطرد
- اطلب رحلة الآن
- اطلب رحلة إلى — **بلا فرنسيّة**
- اطلب رحلة الى — **بلا فرنسيّة**
- اطلب رحلة إلى البيت
- اطلب رحلتك المجانية
- اطلب رحلتك بلمسة
- اطلب رحلتك من الشاشة الرئيسيّة بلمسة. — **بلا فرنسيّة**
- اطلب لشخصٍ آخر
- اطلب لي رحلة إلى — **بلا فرنسيّة**
- اطلب لي رحلة الى — **بلا فرنسيّة**
- اطلب مشواراً
- اطلب مشوارك، وتابع الكابتن على الخريطة حتى يصل إليك.
- اطلب وادفع {0}
- اطلبها لغيرك — يصله الكابتنُ ويتصل به باسمه ورقمه.
- اطلبي رحلة عادية
- اطلبي كابتنة
- اطلبيها بأي كابتن
- أظهر الرمز
- إعادة إرسال الرمز
- إعادة الإرسال خلال
- إعادةُ كيلومترات رحلةٍ أُلغيت
- اعتُمدت
- أعد الاستعلام
- أعد الطلب
- إعلان الجنس
- أعلمني فور الإطلاق
- أعلى مستوى
- اعمل بسيارتك مع TAXO — برقمك نفسِه، بلا حسابٍ جديد
- اعمل كابتناً مع TAXO: الأجرة أمامك قبل القبول، وأرباحك ومحفظتك في مكانٍ واحد.
- اعملي بسيارتك مع TAXO — برقمك نفسِه، بلا حسابٍ جديد
- أغراضي
- افتح «إعدادات متقدّمة» أو «الظهور فوق التطبيقات»
- افتح «الأذونات»
- افتح «الإشعارات بملء الشاشة»
- افتح «الإشعارات»
- افتح «البطارية»
- افتح «البطارية» أو «إدارة التطبيقات»
- افتح الموقع في الخرائط
- افتح تطبيق البنك
- افتح تطبيق TAXO
- افتح تطبيق TAXO لترى نتيجة دفعتك. لا تدفع مرّةً ثانية قبل أن تراها — ولا يُخصم شيءٌ لم يكتمل.
- افتح صفحة الدعوة
- افتح ما ينتظر تأكيدك
- افتح BaridiMob واختر «تحويل».
- افتراضية
- اقبل
- اقبل أي كابتن
- أقبل أي كابتن متاح
- اقتراح
- اقترح تصحيحاً
- اقتصادي
- أقدم
- اقرأ الشروط، واكتب الغرضَ ومن يسلّمه للكابتن.
- اقرأ الشروط، واكتب المستلمَ ومن يدفع.
- اقرأ النص الكامل
- اقرأ ما تغيّر، ثم اضغط «أوافق» للمتابعة.
- إقرارٌ ذاتيّ أعطيتَه عند التسجيل — لا نطلب وثيقة، ولا يظهر لأي مستخدمٍ آخر. عليه تُبنى مطابقةُ تفضيلات الرحلات، ولتعديله راجع الدعم.
- إقرارٌ ذاتيٌّ بلا وثيقة، لمطابقة تفضيلات الرحلات وحدها، ولا يظهر لأحد.
- إقرارٌ ذاتيٌّ بلا وثيقة، ولا يظهر لأحد.
- أقرب كابتن على بُعد {0} د تقريباً
- أقررتَ بالتسليم
- أقلُّ عرضٍ لهذه الرحلة
- اكتب اسم المستلم
- اكتب اسم المُسلِّم
- اكتب المبلغ كما هو للموافقة: {0}
- اكتب سؤالك أو مشكلتك — يردّ عليك فريقُ الدعم هنا
- اكتب عنوان الاستلام
- اكتب عنوان التسليم
- اكتب ما الغرض
- اكتملت
- اكتملت المقاعد
- أكّد رقم هاتفك
- أكّده الآن
- إكليل — **بلا فرنسيّة**
- إكمال الدفع
- أكمل {0} من {1}
- أكمل الدفع
- أكمل بيانات الطرد
- أكمل بيانات الغرض
- الاثنين
- الأجرة الأساسية
- الأجرة النهائية
- الأجرة قبل القبول
- الأجرة والدفع
- الأحد
- الأذونات
- الأربعاء
- الأردن
- الاردن — **بلا فرنسيّة**
- الازدحام
- الأسئلة الشائعة
- الاستثناء من توفير البطارية
- الاسترداد الأسبوعي
- الاسم
- الاسم الكامل
- الاسم المستعار للكابتن
- الاسمُ على الخريطة الآن:
- الاسم كما في BaridiMob
- الإشارة ضعيفة، اقترب من نافذة أو اخرج قليلاً ثم اضغط تحديث
- الاشتراكُ في وضع التجربة للعرض — لا يُشترى ولا يُخصم شيء.
- الاشتراكات غير متاحة في بلدك حالياً.
- الإشعارات
- الإشعارات والأصوات
- الإعدادات
- الافتراضية
- الافتراضيّة (TAXO بيب بيب)
- الأكثرُ اختياراً
- الإلغاء الآن مجاني
- الأماكن المحفوظة
- الأمان — **بلا فرنسيّة**
- الانتظار عند المحطة {0}/دقيقة — **بلا فرنسيّة**
- الانتقال إلى الدفع
- الانطلاق من النقطة المحددة — **بلا فرنسيّة**
- الانطلاق من موقعك الحالي — **بلا فرنسيّة**
- الانطلاق من موقعك الحالي: {name} — **بلا فرنسيّة**
- الانطلاق من: {name} — **بلا فرنسيّة**
- الإيصال
- الإيصال مرفق
- الباقاتُ غيرُ متاحةٍ في بلدك حالياً.
- الباقاتُ في وضع التجربة للعرض — لا يُشترى ولا يُخصم شيء.
- الباقةُ لا تعمل في هذا الوقت — تُطلب الرحلةُ مدفوعةً كالعادة. — **بلا فرنسيّة**
- الباقةُ للرحلات حتى {0} كم. تُطلب هذه رحلةً عاديّةً مدفوعة · نحو {1} — **بلا فرنسيّة**
- البحث بالعناوين غير متاح الآن — اختر من أماكنك المحفوظة أو وجهاتك الأخيرة.
- البحث بالعناوين غير متاح الآن — حدّد الوجهة على الخريطة.
- البريد الإلكتروني (اختياري)
- البريد المُثبَت
- البطاقات
- البطاقات والمدفوعات
- البنك
- البيت — **بلا فرنسيّة**
- التالي
- التبديل إلى الكابتن
- التبديل إلى الكابتنة
- التجديدُ التلقائيّ
- التحويل إلى {0} غير متاحٍ الآن — **بلا فرنسيّة**
- التحويلُ إلى دولةٍ أخرى بسعر الصرف المعروض قبل التأكيد — **بلا فرنسيّة**
- التشغيل التلقائي
- التشغيل التلقائي — TAXO — **بلا فرنسيّة**
- التفاصيل — **بلا فرنسيّة**
- التقاط صورة
- التنقّل الرئيسيّ — **بلا فرنسيّة**
- التواصلُ هنا وحدَه — بلا أرقام هواتف، وفريقُ الدعم يرى المحادثة.
- التوصيل
- الثلاثاء
- الجزائر
- الجمعة
- الجمعةُ لا تُحسب
- الجميع
- الجنس
- الجنس (اختياري)
- الحجزُ بين المدن في وضع التجربة للعرض — لا مقعدَ يُحجز ولا مال.
- الحجزُ لموعدٍ لا يحمل الرحلةَ بالساعة — تُطلب الآن.
- الحجزُ لموعدٍ لا يحمل رحلةً لشخصٍ آخر بعد — أزِل «لـ:
- الحجزُ لموعدٍ لا يحمل طرداً — يُطلب الطردُ الآن.
- الحدّان اليومي والشهري يضبطهما فريق TAXO
- الحركات
- الحساب
- الخدمة النسائية
- الخدمة النسائية للراكبات.
- الخدمة مفعّلة في حسابك
- الخريطة غير متاحة على iPhone الآن — نعمل على إصلاحها.
- الخريطةُ والبحثُ الاحتياطيّان حين لا تجيب الخريطةُ المفتوحة — **بلا فرنسيّة**
- الخصمُ على المحلّ لا على TAXO. — **بلا فرنسيّة**
- الخصوصية
- الخميس
- الخيار الأوفر
- الدخول السريع
- الدخول السريع غيرُ متاح — {0}: {1}
- الدخول بـ
- الدخول بـ{0}
- الدخول بحساب آخر
- الدخول والخصوصيّة
- الدعم
- الدعوات — **بلا فرنسيّة**
- الدفع
- الدفع بالبطاقة
- الدفع عبر كليك
- الدفع عبر Dpay — **بلا فرنسيّة**
- الدفعُ في نزاعٍ يفصل فيه فريقُ TAXO — إن سلّمتَه فقل ذلك، أو ادفعه الآن.
- الدفع من باقة الكيلومترات — **بلا فرنسيّة**
- الدفع:
- الدفع: مدفوعة من اشتراكك
- الدقيقة الأولى
- الذهاب
- الذهبية / CIB
- الراكب
- الراكب يدفع نقداً عند الوصول
- الراكب:
- الرئيسية
- الرحلات المجدولة
- الرحلاتُ المفتوحة
- الرحلةُ أطولُ من حدِّ الباقة — **بلا فرنسيّة**
- الرحلةُ بالساعة غيرُ متاحةٍ في بلدك الآن.
- الرحلة جارية
- الرحلةُ غيرُ موجودة
- الرحلة والأمان
- الرصيد
- الرصيد لا يغطّي — الباقي بالبطاقة — **بلا فرنسيّة**
- الرصيد لا يغطّي — الباقي كاشاً — **بلا فرنسيّة**
- الرصيد: {0}
- الرقم ناقص — {0} أرقام بعد +{1}.
- السؤال في كل مرة — **بلا فرنسيّة**
- السابق
- الساعات
- الساعات المحجوزة
- الساعات المحجوزة ({0})
- الساعة
- السبت
- السعر التقديري
- السعر الجديد — **بلا فرنسيّة**
- السعر الجديد = ما قطعته حتى الآن + الطريق إلى الوجهة الجديدة. لا يتغيّر شيء حتى تضغط «تأكيد». — **بلا فرنسيّة**
- السعر الحالي — **بلا فرنسيّة**
- السعر المقدّر
- السعر النهائي قد يتغيّر إن اختلف المسار الفعلي كثيراً عن المقدَّر.
- السعر بعد اختيار الوجهة — **بلا فرنسيّة**
- السعر قبل التأكيد
- السعرُ قبل أن تطلب
- السلامة
- السلوك
- السماح بإشعارات ملء الشاشة — **بلا فرنسيّة**
- السماح بالظهور فوق التطبيقات الأخرى — **بلا فرنسيّة**
- السماح طوال الوقت — **بلا فرنسيّة**
- السماح فقط أثناء استخدام التطبيق — **بلا فرنسيّة**
- السِمة الوردية
- السيارة
- السيارةُ كاملة
- السيارةُ كاملة — نقداً للكابتن
- الشحن بالعملات الرقمية — **بلا فرنسيّة**
- الشروط
- الشروط والخصوصية
- الصورة الشخصية · اختياري
- الصورةُ قريباً
- الطرد
- الطرد غيرُ متاحٍ في بلدك الآن.
- الطردُ في العرض محاكاة — لا شيءَ يُنقل.
- الطريق والراكب أمامك
- الظهور فوق التطبيقات
- ألعاب نارية — **بلا فرنسيّة**
- العبدلي
- العربية — **بلا فرنسيّة**
- العقبة
- العمل
- العملية قيد المعالجة
- العودة
- العودة للرئيسية
- العودة للمحفظة
- ألغِ الاشتراك
- ألغِ الاشتراك؟
- ألغِ الحجز
- ألغِ الحجز؟
- إلغاء
- إلغاء الرحلة · قد تُطبَّق رسوم
- إلغاء الطلب
- إلغاءٌ مجّانيّ — **بلا فرنسيّة**
- الغرض:
- ألغِها
- ألغي الحجز
- ألغى الكابتن الرحلة
- ألغيتَ الرحلة
- الفرق فقط — {0}
- الفرق فقط، نقداً للكابتن
- الكابتن
- الكابتن بانتظارك في نقطة الانطلاق
- الكابتن تأخر
- الكابتن على بعد
- الكابتن عندك — إلغاؤك بعد وصول الكابتن يُحتسب عليه رسمُ إلغاءٍ من سعر الساعة.
- الكابتن عندك — قد تُطبَّق رسوم إلغاء.
- الكابتن في الطريق
- الكابتن في الطريق — يصل خلال {0} د — **بلا فرنسيّة**
- الكابتن في الطريق إليك
- الكابتن في طريقه إليك — قد تُطبَّق رسوم إلغاء، وإلغاؤك بعد وصوله يُحتسب عليه رسمُ إلغاءٍ من سعر الساعة.
- الكابتن في طريقه إليك — قد تُطبَّق رسوم إلغاء.
- الكابتن ليس أنثى — عدم تطابق
- الكابتن ليس ذكراً — عدم تطابق
- الكابتن واقفٌ بطلبك
- الكابتن واقفٌ عند المحطة
- الكابتن وصل
- الكابتن وصل إلى نقطة الانطلاق — **بلا فرنسيّة**
- الكابتن يقترب من مكان غرضك
- الكابتن ينتظرك عند نقطة الانطلاق
- الكابتن ينتظرك في نقطة الانطلاق
- الكابتن: {0}
- الكابتنة تنتظرك في نقطة الانطلاق
- الكابتنة على بعد
- الكابتنة في الطريق إليك
- الكل
- اللغة
- اللغة والمدينة
- المبالغُ بخطواتِ {0} في بلدك
- المبلغ
- المبلغ بالضبط ({0})
- المبلغ بعملتك — **بلا فرنسيّة**
- المبلغ بين {0} و{1}.
- المبلغ لا يطابق رصيدك.
- المبلغُ يكون من مضاعفات {0}
- المتبقي على هذه الرحلة
- المتبقّي هذا الشهر
- المتجر — **بلا فرنسيّة**
- المجموع
- المحادثةُ غيرُ متاحةٍ الآن.
- المحفظة
- المحفظة غير مفعّلة في بلدك حالياً — رصيدك محفوظ ويظهر هنا.
- المدة المقدّرة
- المدينة
- المرجع (اكتبه في ملاحظة الحوالة)
- المركبة: {0} {1} — لوحة {2}
- المسار
- المساعدة — **بلا فرنسيّة**
- المساعدة والدعم
- المسافة
- المسافة · {0}
- المسافة الفعلية
- المسافة المقدّرة
- المسافةُ مقرّبةً لنصف كيلو مع فتح العدّاد. وإن طالت الرحلةُ عن المقدَّر يُخصم الفرقُ من باقتك، وما لا يغطّيه رصيدُها تدفعه كالعادة. — **بلا فرنسيّة**
- المستلم يدفع نقداً عند التسليم
- المستوى
- المطار
- المطارات
- المظهر
- المظهر والعرض
- المقاعد
- المكالماتُ غيرُ متاحةٍ في وضع التجربة.
- المكانُ في وسط الخريطة. حرّك الخريطةَ قبل الفتح لتغييره.
- المملكة الأردنية الهاشمية — **بلا فرنسيّة**
- المنزل
- الموظّفُ يقبض ويفعّل الباقةَ لك
- الموقع
- الموقع المحدد
- الموقع في الخلفية
- الموقع في الهاتف مطفأ — **بلا فرنسيّة**
- الميكروفون
- النقاطُ لا تنتهي ما دمت تستعمل TAXO؛ تنتهي بعد {0} شهراً بلا رحلات
- الوجهة
- الوجهة الجديدة — **بلا فرنسيّة**
- الوجهة المحددة
- الوجهة: {0}
- الوصف
- الوقت
- الوقت · {0}
- الوقتُ الباقي
- إلى
- الى — **بلا فرنسيّة**
- إلى · اختياريّة
- إلى {0}؟ — **بلا فرنسيّة**
- إلى المحفظة
- إلى أين الآن؟ — **بلا فرنسيّة**
- إلى أين اليوم؟
- إلى أين يصلك؟
- إلى أين؟
- إلى أين؟ اطلب رحلة
- إلى باقاتي
- إلى رصيدك بعد اعتماده. ستجد حالَه في المحفظة.
- إلى محفظتك.
- إلى:
- إلى: {0}
- إليك
- اليوم
- أماكنُ الخريطة والبحث (Overture Places: CDLA-Permissive 2.0 وApache-2.0 وCC0 بحسب المزوّد)، والمباني (Overture Buildings: ODbL)
- أماكن محفوظة
- أماكن مشهورة قريبة — **بلا فرنسيّة**
- أماكني — **بلا فرنسيّة**
- أمس
- امسح الرمز من تطبيق بنكك بمبلغ
- امسح الرمز من تطبيق بنكك ويُشحن رصيدك آلياً
- امسح رمز QR
- أنا أدفع
- أنا أدفع — {0}
- أنا الآن في رحلة TAXO.
- إناث
- أنت
- أنت في وضع التجربة
- انتظري، نوسّع البحث
- انتهاءُ نقاطٍ بلا رحلات
- انتهى
- انتهى {0} — **بلا فرنسيّة**
- أنثى
- أنجزتَ
- انسخ
- انسخ بيانات التحويل
- انسخ كلَّ سطرٍ ثمّ الصقه في تطبيق بنكك — والمرجعَ في ملاحظة الحوالة.
- أنشئ حساباً
- إنشاء حساب
- انطلق مع
- انطلق من هنا
- انطلقت الرحلة
- انقل رصيدك إلى حساب آخر في TAXO، ثم عد إلى هذه الشاشة.
- إنهاء
- إنهاء كل الجلسات
- اهتزاز فقط
- أو
- أو اطلبها رحلةً عاديّةً مدفوعة · نحو {0} — **بلا فرنسيّة**
- أوافق
- أوافق على ضياع الرصيد
- أول {0}
- أول {0} مجاناً
- أول دقيقتين
- أول رحلة تبدأ من الشاشة الرئيسية.
- أولويّةٌ في المطابقة مع الكباتن. — **بلا فرنسيّة**
- أي كابتن متاح — أسرع استجابة وأوسع نطاق.
- أيام
- أيامُ المشوار
- إيقاف الخدمة — أقبل أي كابتن
- أين غرضك؟
- ٱ — **بلا فرنسيّة**
- باسم
- باقاتي
- باقة — **بلا فرنسيّة**
- باقة {0} كم
- باقتُك جاهزة
- باقتي الحالية · {0} كم
- بالأرقام اللاتينية، ومنازله العشرية الثلاث.
- بالبطاقة
- بالساعة
- بالساعة · {0}
- بالساعة · اقتصادي
- بالمتابعة توافق على
- بالمحفظة
- بانتظار التأكيد
- بانتظار الدفع
- بانتظار تأكيد الكابتن.
- بانتظار شريك
- بانتظار مراجعة الإدارة
- بانتظار من يسلّمه الغرض
- بانتظار موعده
- ببطاقتك البنكيّة — يُضاف فورَ تأكيد الدفع — **بلا فرنسيّة**
- بتوصل للدعم مباشرة وبخصوصيّة
- بدأت الرحلة
- بدل
- بُدِّلت طريقتُها
- بدون
- بدي أروح إلى — **بلا فرنسيّة**
- بدي اروح الى — **بلا فرنسيّة**
- بدي أروح على — **بلا فرنسيّة**
- بدي اروح على — **بلا فرنسيّة**
- بدي رحلة إلى — **بلا فرنسيّة**
- بدي رحلة الى — **بلا فرنسيّة**
- بدي رحلة على — **بلا فرنسيّة**
- برسالة نصية
- برونزيّ
- بصمة الإصبع
- بصمة الوجه
- بطاقاتك وأماكنك المحفوظة
- بطاقاتي
- بطاقة
- بطاقة الذهبية أو CIB على صفحة {0} الآمنة — يُضاف فورَ تأكيده
- بطاقة أو محفظة الهاتف
- بطاقة بنكيّة
- بطاقة جديدة
- بطاقة شحن TAXO
- بطاقة Google داخل التطبيق، بدون ما تطلع منه
- بطاقة TAXO
- بطاقة TAXO — للعرض
- بعد {0} مكتملة — أكملت {1}
- بعد التحويل يؤكّد الكابتنُ الاستلام
- بقشيش للكابتن
- بقشيش وارد
- بقي {0} بخصم — **بلا فرنسيّة**
- بقي {0} فقط
- بقي من خصم هذا الشهر
- بك
- بكليك
- بلا تقدير
- بلا رسوم إلغاء على أيٍّ من الطرفين. ويُسجَّل بلاغٌ على الحساب الآخر، وتكرارُ البلاغات يوسم الحساب للمراجعة.
- بلا رمز
- بلا محطاتٍ تُضاف — تقول وجهاتِك للكابتن في الطريق. وما زاد على الساعات يُدفع في النهاية كأيِّ رحلة.
- بلا موعد انتهاء — **بلا فرنسيّة**
- بلا وجهة — تقولها للكابتن
- بلا وجهة — تقولها للكابتن في الطريق
- بلغتَ سقفَ هذا الشهر ({0}). ما يُسجَّل بعده يبقى منسوباً لك ولا يُدفع حتى الشهر القادم.
- بمضاعفات
- بنرفق معها نسخة التطبيق ونوع الجهاز بس، عشان نفهم المشكلة أسرع — بدون موقعك ولا أي بيانات ثانية.
- بنك
- بوليفارد العبدلي
- بيانات التحويل
- بياناتُ الخرائط والبحث — **بلا فرنسيّة**
- بياناتُ الخريطة والطرق والأماكن — من مساهمي OpenStreetMap، برخصة قاعدة البيانات المفتوحة (ODbL) — **بلا فرنسيّة**
- بيانات الطرد
- بيانات الغرض
- بياناتك الشخصية
- بياناتي
- بين المدن
- ة — **بلا فرنسيّة**
- تابع رحلتك مع TAXO: {0}
- تابع رحلتي مباشرةً: {0}
- تابع كابتنك وشارك رحلتك
- تاج — **بلا فرنسيّة**
- تاريخ التحويل
- تاريخ الميلاد
- تاريخ الميلاد (اختياري)
- تأكيد
- تأكيد الاستبدال
- تأكيدُ الباقة
- تأكيد التحويل
- تأكيد الحذف
- تأكيد الموقع
- تأكيدٌ ينتظرك
- تباين عالٍ — **بلا فرنسيّة**
- تبقى كما هي: تُحوَّل رصيداً لاشتراكك من صفحة الالتزام
- تتبّع الرحلة · TAXO
- تتبّعُ الكابتن حيّاً
- تتوقف طلبات الرحلات فوراً.
- تجاوز الانتظارُ الحدَّ المسموح — العدّادُ ما زال يعمل، وللكابتن أن يُنهي الرحلة عند هذه النقطة.
- تجاوز الانتظار الحدَّ المسموح عند هذه المحطة — يمكن للكابتن إنهاء الرحلة هنا.
- تجربة كضيف
- تجربة كضيف — بلا رقمٍ ولا حساب
- تجميد في الحصّالة — **بلا فرنسيّة**
- تحتاج {0} كم ومعك {1} كم. — **بلا فرنسيّة**
- تحديث
- تحديث الموقع الحالي
- تحديثٌ جديدٌ متاح
- تحرّش
- تحقق
- تحقّق
- تحقّق الآن
- تحوّل ثمنَ الباقة وتُفعَّل بعد مراجعة الدفعة — **بلا فرنسيّة**
- تُحوّل على alias الكابتن ثم تُدخل رقم الحوالة — ويؤكد استلامها في تطبيقه.
- تحويل الرصيد
- تحويل إلى دولة أخرى — **بلا فرنسيّة**
- تحويل رصيد
- تحويل صادر
- تحويل لصديق
- تحويلٌ من تطبيق BaridiMob أو حساب CCP ثمّ ترفع إيصالَه — ليس دفعاً بالبطاقة
- تحويل وارد
- تحويل وارد من دولة أخرى — **بلا فرنسيّة**
- تخرج من حسابك على كلِّ جهازٍ دخلتَ منه — وهذا منها — ولا تصل إشعاراتُ حسابك إلى أيٍّ منها. استعمله إن ضاع هاتفٌ أو حاسوب.
- تخصّ الحملات التسويقية وحدها — إشعارات رحلتك تصلك في أي وقت.
- تخصم {0} كم · يبقى {1} كم — **بلا فرنسيّة**
- تُخصم {0}، ويبقى لك {1}
- تُخصم كاملةً لحظةَ يبدأ الكابتن الرحلة
- تخطٍّ
- تخطّي
- تدفع
- تُدفع الساعاتُ المحجوزة من محفظتك عند البدء
- تدفع الساعاتِ المحجوزة نقداً للكابتن عند البدء
- تدفع أنت
- تدفع أنت بعد الرحلة
- تدفع أنت بعد الرحلة — {0}
- تدفع أنت حين يصلك — {0}.
- تدفع أنت حين يصلك.
- تدفع بعملةٍ رقميّةٍ من محفظتك (مثل USDC) بسعرٍ بالدولار الأمريكي: الدينار الواحد = {0} دولار. — **بلا فرنسيّة**
- تدفع عنك TAXO
- تدفعه مقدّماً من محفظتك
- تراجع
- ترحيلٌ إلى باقتك الجديدة
- ترحيلٌ حتى {0} كم
- ترحيلٌ من باقتك السابقة
- ترى الأجرة قبل أن تطلب، ولا مفاجآت في نهاية الرحلة.
- ترى السيارة على الخريطة لحظةً بلحظة، وتراسل الكابتن أو تتصل به بلا كشف رقمك، وترسل رابط رحلتك لمن تحب.
- ترى ما كسبته رحلةً رحلة، وتسحب من محفظتك، وتختار خطة الاشتراك التي تناسبك.
- تستلمها من مكتب TAXO أو وكيلها — نُجهّزها ونخبرك حين تصبح جاهزةً للاستلام.
- تسجيل الخروج
- تسجيلُ الخروج وحذفُ الحساب في «حسابي».
- تسجيل الدخول
- تسري على كل طلبٍ لا تختارين فيه غيرها، ولكِ تغييرها لرحلةٍ واحدة من شاشة الطلب.
- تسعيرة المناطق الوعرة
- تسعيرة تجريبية
- تسعيرة ليلية — **بلا فرنسيّة**
- تسلّمه للكابتن بيدك عند الانطلاق
- تسلّمها له بيدك قبل الانطلاق
- تسوّق
- تسوّق — TAXO MARKET
- تسوية
- تشحن محفظتك بالمبلغ ثمّ تفعّل الباقة
- تصحيح
- تصفّح متجر الهدايا
- تطبيق
- تطلبه منك الكابتنة قبل أن تركبي
- تظهر هذه النسبةُ مختصرةً على الخريطة نفسِها — المس ⓘ في زاويتها لتراها. — **بلا فرنسيّة**
- تعديل
- تعديل الرقم
- تعديل الوجهة — **بلا فرنسيّة**
- تعديلٌ من الدعم
- تُعرض الخدمة على من أعلنت أنها أنثى. يُعلَن مرّةً، وتغييرُه بعدها عبر الدعم.
- تُعرض على من أعلنت أنها أنثى
- تعويض اعتذار الكابتن
- تعويض إلغاء
- تغيّر رصيد محفظتك بعد موافقتك على ضياعه. استعد الحساب ثم اطلب الحذف من جديد.
- تغيير
- تفاصيل الرحلة
- تفاوض
- تفاوض على السعر
- تُفتح صفحةُ الدفع الآمنة لدى المزوّد ثم تعود إلى هنا.
- تُفتحان على موقع TAXO — النصُّ المنشورُ نفسُه الذي وافقتَ عليه عند التسجيل.
- تفضيل الكابتن
- تفضيلاتُ رحلتي
- تُفعَّل {0} تلقائيّاً حين تُعتمد الدفعة — وما زاد على ثمنها يبقى في محفظتك. — **بلا فرنسيّة**
- تفعيل — **بلا فرنسيّة**
- تفعيل الخدمة النسائية
- تقديراً {0}
- تقديرياً
- تقريب
- تقريرٌ تقنيٌّ بلا رقمك ولا موقعك ولا رصيدك — يساعدنا نعرف أين توقّفت الشاشة. وزرُّ «أرسل تقريراً» يعمل ولو أطفأته.
- تقييمك
- تقييمك يهمّنا
- تكسب {0}٪ زيادة
- تكملة الحدّ الأدنى
- تلتقي الكابتنَ في
- تلقائي
- تم — **بلا فرنسيّة**
- تنبيه
- تنبيه الطلب بملء الشاشة
- تنتظر اختيارك
- تنتظرك
- تنتهي
- تنتهي {0}
- تنزيل الفاتورة PDF — **بلا فرنسيّة**
- تنظر فيه الإدارة، ولا يُطلب منك دفعٌ جديدٌ الآن. يصلك الجوابُ في الإشعارات.
- تواصل معنا على واتساب
- توسيع
- توهّج — **بلا فرنسيّة**
- توهّج المؤسِّس — **بلا فرنسيّة**
- ثبّت الحجز
- ثمن الاشتراك
- ثمنُ الباقة
- جارٍ إرسال الرمز…
- جارٍ إرسال الطلب
- جارٍ الاتصال…
- جارٍ البحث عن كابتن
- جارٍ التأكيد… — **بلا فرنسيّة**
- جارٍ التحميل…
- جارٍ الحفظ…
- جارٍ تجهيز الفاتورة… — **بلا فرنسيّة**
- جارٍ تحميل المدن…
- جارٍ… — **بلا فرنسيّة**
- جامعة
- جاهزةٌ في {0}
- جاهزة للاستلام
- جبل القلعة
- جدِّد الآن
- جدِّد أو غيّر باقتك
- جدِّد باقة {0} كم
- جدّد من محفظتي
- جدولي الرحلة لوقت لاحق
- جديد
- جديد على TAXO؟
- جرّب التبديل بين Wi-Fi وبيانات الهاتف
- جرّب كلَّ شيء — لا رحلةَ حقيقيّة ولا مال.
- جرّب TAXO: اطلب رحلتك، واعرف السعر قبل أن تؤكّد، وتابع كابتنك على الخريطة.
- جزءٌ من الأماكن عبر Overture — برخصة Apache-2.0، © Foursquare Labs, Inc.
- جنسُكِ لا يُعرض لأي كابتن — لا قبل القبول ولا بعده. وخريطةُ السيارات القريبة تعرض موقعاً واتجاهاً وفئةَ مركبةٍ فقط، بلا اسمٍ ولا لوحةٍ ولا أي معرّفٍ يُتابَع بين الجلسات.
- جولة في التطبيق
- حابب نروح الى — **بلا فرنسيّة**
- حادث
- حافزُ المشوار الثابت
- حافز دعوة صديق
- حتى
- حتى {0}
- حُجز لك {0}
- حجزٌ مضمون
- حجزُ مقعدٍ بين المدن
- حُجزت السيارةُ كاملة
- حجوزاتي بين المدن
- حدّث الآن
- حدّثنا شروطَنا
- حدّد على الخريطة — **بلا فرنسيّة**
- حدّد موعداً
- حدّد نقطة الانطلاق — **بلا فرنسيّة**
- حدّدها على الخريطة بالدبوس
- حذف
- حذف الحساب
- حذف حسابي
- حرّك الخريطة حتى يقف الدبوس على
- حرّك الخريطة لقراءة العنوان
- حرّك الصورةَ وكبّرها لتملأ الدائرة
- حسابُ تجربة — تصل كلَّ سوقٍ ولو كان مغلقاً، ورصيدُه «رصيد تجريبي» لا يغادر المنصّة
- حسابك مجدول للحذف
- حسابك نفسُه في TAXO Driver — بلا تسجيل دخول
- حسابه قيد المراجعة
- حسابي
- حسناً
- حفظ
- حكومي — **بلا فرنسيّة**
- حوالة يدوية
- حول التطبيق والتراخيص — **بلا فرنسيّة**
- حوّل المبلغ من تطبيق بنكك عبر كليك
- حوّل المبلغ من تطبيق بنكك عبر كليك — والكابتنُ يؤكّد الاستلام.
- حوّل المبلغ نفسَه، واكتب مرجع TAXO في خانة الملاحظة إن وُجدت.
- حوّل ثم أدخل المرجع — تؤكده الإدارة
- حوّل ثمّ أرفق الإيصال — يُضاف بعد المراجعة
- حوّل ثم يُضاف بعد التأكد
- حوّل عبر كليك
- حوّل على alias الكابتن
- حوّلتُ — تحقّق الآن
- حوّله لمستخدم آخر
- خادم الدولة متوقف حالياً — **بلا فرنسيّة**
- خاص — **بلا فرنسيّة**
- ختم المؤسِّس — **بلا فرنسيّة**
- خدمة الكابتنات غير مفعّلة في بلدك الآن
- خدمةُ بلاطات الخريطة — **بلا فرنسيّة**
- خذني إلى — **بلا فرنسيّة**
- خذني الى — **بلا فرنسيّة**
- خذني على — **بلا فرنسيّة**
- خروج
- خصم
- خُصم
- خصم {0}٪ على كلِّ رحلة
- خصم الاشتراك
- خصم العرض
- خصم الكوبون
- خصم المشاركة
- خصم عرض راكب — **بلا فرنسيّة**
- خصمٌ فوري من رصيدك
- خصم كوبون
- خصم مشاركة
- خصمٌ واحدٌ في المشوار — الأكبرُ يُطبَّق وحدَه. — **بلا فرنسيّة**
- خلال {0} من الطلب
- خلال المهلة
- خيارات — **بلا فرنسيّة**
- د
- دائرة حكومية
- داكن
- داكن دائماً
- دخول
- دعوتَ {0} — شوفهم وحالَهم
- دعوةُ صديق
- دفعُ الساعات المحجوزة
- دفع رحلة
- دُفع للكابتن
- دُفع من المحفظة
- دفعُ هذه الرحلة في نزاعٍ لدى فريق TAXO — يفصل فيه، ولا يلزمك شيء
- دفعات هذه الرحلة
- دُفعت بالبطاقة — اكتمل دفعُ الرحلة.
- دُفعت من محفظتك — اكتمل دفعُ الرحلة.
- دقيقة واحدة — **بلا فرنسيّة**
- دقيقتان — **بلا فرنسيّة**
- دقيقتين — **بلا فرنسيّة**
- دوّامة — **بلا فرنسيّة**
- دولةُ حسابك
- ذكر
- ذكور
- ذهاب
- ذهبيّ
- رادار — **بلا فرنسيّة**
- راسل فريق الدعم
- راسِله بدلاً من ذلك
- راكب
- راكب مميّز — **بلا فرنسيّة**
- راكبة
- راكبةٌ أخرى
- رأيُك أو خللٌ رأيتَه أو فكرةٌ تريدها — اكتبها هنا وتصل فريقَ TAXO مباشرة، ومعها إصدارُ التطبيق ليُعرف ما كنتَ تستعمل.
- رأيك بـ TAXO بفرق معنا وبساعدنا نتحسّن. قيّمنا على Google Play من هون، بثواني وبدون ما تطلع من التطبيق.
- رحلات
- رحلاتٌ بين المدن يعلنها كباتنُ بتصريحٍ بعد فحص مركباتهم.
- رحلات بين نساء فقط.
- رحلاتك المحجوزة — **بلا فرنسيّة**
- رحلاتي
- رحلاتي المجدولة
- رحلة
- رحلة إلى — **بلا فرنسيّة**
- رحلة الى — **بلا فرنسيّة**
- رحلةٌ اليوم تُبقيها مشتعلة
- رحلة بموعد
- رحلةُ عودة
- رحلةٌ كلَّ يومٍ لأسبوع — الجمعةُ لا تُحسب، وفواتُ يومٍ يُعيد العدّ، والمبلغُ ينزل في محفظتك في اليوم الأخير.
- رحلةٌ لم يكتمل دفعها
- رحلة مشتركة
- رحلةٌ مكتملة
- رحلة موفقة
- رحلة نسائية
- رحلة واحدة
- رحلتان
- رحلتان لم يكتمل دفعهما
- رحلتك الأولى
- رحلتك الأولى علينا
- رحلتك إلى المطار — **بلا فرنسيّة**
- رحلتك جارية
- رحلتي على TAXO
- رحلتين — **بلا فرنسيّة**
- ردّ
- ردّ الدعم:
- رُدّ إلى محفظتك
- ردُّ حجزٍ بين المدن
- ردّ رسم الضمان
- رُدّت
- رسالة
- رسم الانتظار حتى الآن
- رسم الانتظار عند المحطات
- رسم التحويل — **بلا فرنسيّة**
- رسمُ الضمان
- رسم الطرد
- رسم إلغاء
- رسمُ إلغاءٍ سابق
- رسم المحطات
- رسم المحطات ({0})
- رسم المطار
- رسم الوقفات أثناء الرحلة
- رسم تحويل بين الدول — **بلا فرنسيّة**
- رسم حجز مضمون
- رسم ضمان للكابتن
- رسوم الإلغاء
- رسوم الدفع بالبطاقة
- رصيد الاشتراك — **بلا فرنسيّة**
- رصيدُ البطاقة للرحلات فقط، ولا يُسحب نقداً. تجد رمزَها في «هداياي».
- رصيدُ المحفظة
- رصيدُ المحفظة الآن
- رصيدٌ للرحلات
- رصيد محفظتك
- رصيد من نقاطك
- رصيدك
- رصيدُك {0}
- رصيدك أقلُّ من أصغر مبلغ — **بلا فرنسيّة**
- رصيدُك أقلُّ من أصغر مبلغٍ يُدفع في بلدك — اشحنها أو اختر طريقةً أخرى عند الدفع.
- رصيدك الآن:
- رصيدك بعده
- رصيدك لا يغطّي الأجرة المقدَّرة — الرحلةُ لغيرك تُدفع كاملةً من المحفظة أو بالبطاقة، بلا باقٍ نقداً.
- رصيدك لا يغطّي الأجرة المقدَّرة — سيُخصم منه ما يغطّيه ثم تدفع الباقي كاشاً للكابتن.
- رصيدك لا يغطّي الساعاتِ المحجوزة — اشحن محفظتك قبل أن يبدأ الكابتن، أو ادفعها نقداً عند البدء.
- رصيدُك يكفي «{0}»
- رفض
- رُفضت
- رقم التحويل
- رقمُ الجوّال في {0} يبدأ بـ{1}
- رقم الحساب
- رقم الحوالة كما يظهر في تطبيق بنكك
- رقم المستلم
- رقم الهاتف
- رقم هاتفه
- رقم RIP
- رقمك غير مُثبَت
- رقمُك مسجّلٌ في التطبيق الآخر. أضِف هذا الملفّ إلى حسابك نفسِه — رقمٌ واحد، ومحفظةٌ منفصلةٌ لكلِّ ملفّ.
- رقمه
- ركبتَ اليوم — نارُك مشتعلة
- رمز البطاقة
- رمز التحقق
- رمز الدعوة (اختياري)
- رمز الدعوة الخاص بك
- رمز الرحلة
- رمز الكوبون
- رمز PIN تستعمله في الصرّاف فقط — ولا تكتبه في صفحة الدفع.
- رمزك واحدٌ، والمكافأةُ بحسب من يسجّل به
- زرّ الموقع (GPS) في الهاتف مطفأ، فلا نعرف نقطة انطلاقك ولو مُنح الإذن. — **بلا فرنسيّة**
- سأدفع الآن
- سأدفع كاشاً
- ساعات الهدوء
- ساعة واحدة
- ساعتان
- ساعتين — **بلا فرنسيّة**
- ساعدنا نتحسّن
- سامر — كابتن تجريبي
- سبب الإلغاء
- ستّةَ عشرَ حرفاً كما تحت الطبقة الفضيّة
- ستُحذف صورتك، ويظهر حرفُ اسمك بدلاً منها.
- ستُطلب منك 3 أرقام من خلف بطاقتك (CVV2)، لا رمز PIN
- ستظهر في بنكك باسم:
- سجلّ النقاط
- سجّل راكباً
- سجّل في تاكسو برمزي {0}
- سجّل كابتناً
- سجلات الرحلات والمعاملات المالية تُحفظ لأسباب قانونية ومحاسبية بعد الحذف، بلا اسمك ولا رقمك.
- سجّلنا اهتمامكِ — نُخبركِ حين تبدأ
- سجّلنا اهتمامكِ. سنُخبركِ أوّلاً.
- سجّلنا رقمك، وسنُعلمك فور الإطلاق.
- سجّلي اهتمامكِ بكابتنة
- سجّلي اهتمامي
- سجّليني
- سحب
- سحب الرصيد
- سداد سلفة
- سعرُ اشتراكك
- سعر الصرف — **بلا فرنسيّة**
- سعرُ المشوار المجمَّد
- سعرٌ ثابتٌ ليلاً ونهاراً — بلا زيادة الليل والذروة
- سعرُ رحلتك ثابتٌ ليلاً ونهاراً — بلا زيادة الليل والذروة. وترى ما يُخصم قبل أن تطلب.
- سعر متفاوض عليه
- سعرُها المجمَّد دُفع مقدّماً مع اشتراكك في المشوار الثابت — لا شيءَ تدفعه هنا ولا للكابتن.
- سفير TAXO
- سقفُ هذا الشهر {0} دعوات — بقي لك {1}.
- سلفة
- سلّم {0} كاشاً للكابتن
- سلّم المبلغ للكابتن
- سلّم المبلغ للكابتن — سيؤكد استلامه في تطبيقه.
- سلّمتُه
- سماح — **بلا فرنسيّة**
- سمعنا «{0}» — اختر وجهتك من النتائج
- سوق
- سوق التجربة
- سيارة إلى وجهتك — **بلا فرنسيّة**
- سيارة أوسع وأحدث
- سيارة بالساعة — **بلا فرنسيّة**
- سيارة نظيفة
- سياسة الخصوصية
- سيبحث النظام عن كابتنٍ رجل فقط، ضمن نطاق {0} كم.
- سيبحث النظام عن كابتنٍ رجل فقط، في نطاقٍ أوسع.
- سيبحث النظام عن كابتنات فقط، ضمن نطاق {0} كم بدل {1} — قد يطول الانتظار.
- سيبحث النظام عن كابتنات فقط، في نطاقٍ أوسع — قد يطول الانتظار.
- سيُحذف حسابك في {0}. وتستطيع التراجع قبل ذلك بتسجيل الدخول.
- سيُحذف حسابك في TAXO نهائياً بعد {0} يوماً من تأكيد الطلب. — **بلا فرنسيّة**
- سيُحذف حسابك نهائياً في {0}. إن غيّرت رأيك فاستعده الآن — يعود كما كان.
- سيُطبَّق على مشوارك القادم ويظهر في تأكيد الطلب. — **بلا فرنسيّة**
- شارع الرينبو
- شارك
- شارك التطبيق
- شارك الرحلة ووفّر
- شارك رابط التتبّع
- شارك رحلتك مع شخص تثق به
- شارك رمزك مع من تدعوه، فيكتبه عند التسجيل. وتُسجَّل الدعوةُ في حسابك من الآن — والمكافأةُ تُعلن هنا متى حُدِّدت.
- شاركنا ملاحظاتك
- شاركي رحلتك مع من تثقين
- شاشة الدفع بانتظارك
- شحن الرصيد
- شحن المحفظة بالبطاقة — **بلا فرنسيّة**
- شحن ببطاقة TAXO
- شحن رصيد
- شُحن رصيدك
- شُحن رصيدُك بقيمة الرحلة — جارٍ دفعُها من المحفظة… — **بلا فرنسيّة**
- شحن فوري عبر صفحة الدفع الآمنة
- شحنٌ فوري عبر صفحة دفع آمنة
- شحنٌ للعرض
- شراءُ الباقة
- شراء باقة كيلومترات — **بلا فرنسيّة**
- شراء بطاقات TAXO للبيع
- شراء زينة مركبة
- شرر — **بلا فرنسيّة**
- شروط الاستخدام
- شروط الطرد
- شفق — **بلا فرنسيّة**
- شكر
- شكرتَ الكابتن ببقشيش
- شكوى على رحلة
- شكوى على هذه الرحلة
- شهرٌ من يوم البدء
- ص
- صار الدفعُ عبر كليك — حوّل ثمّ أدخل مرجع الحوالة.
- صار الدفعُ كاشاً — سلّم المبلغ للكابتن ثمّ أقِرّ بالتسليم.
- صديقٌ للعرض
- صِف ما نسيته — يصل الكابتنَ وفريقَ الدعم، ويردّون عليك هنا بلا أرقام هواتف.
- صفحة البطاقة تنتهي خلال {0} تقريباً — أكمل الدفع هناك، أو ابدأ دفعةً جديدةً بعد انتهائها.
- صفحة البطاقة صالحةٌ نحو {0} دقائق — جهّز بطاقتك وهاتفك (لرمز الرسائل) قبل أن تضغط.
- صفحة الدفع
- صلاحيّةُ {0} تنتهي في {1}
- صوت الإشعارات
- صوّر الإيصال، ثمّ اكتب رقم التحويل وتاريخه أدناه وأرفق الصورة.
- صورة الإيصال
- صورةٌ أو PDF — إجباريّة
- صورتي
- صيانة
- صيدلية
- ضُبط في — **بلا فرنسيّة**
- ضيف
- طابِق الاسمَ قبل أن ترسل — اسمٌ غيرُه يعني أن الحوالةَ لا تذهب إلى كابتن رحلتك.
- طُبِّق الحد الأدنى للأجرة
- طرد
- طردك في الطريق
- طرق الدفع
- طريق مغلق
- طريقة أخرى
- طريقة الدفع
- طريقة الشحن
- طقس — **بلا فرنسيّة**
- طلبُ كابتنة… قريباً
- طلبات الدفع
- طلبات شحن قيد المراجعة
- طلباتي
- طلباتي ومحادثات الدعم
- طُلبت الرحلة
- طلبكِ يحدّد جنس الكابتن. أوافق على أن تشاركني الرحلةَ
- طوارئ
- عاد اتصال الكابتن
- عاد مالُك
- عُدتَ من صفحة الدفع
- عدم السماح — **بلا فرنسيّة**
- عرض المزيد
- عرضك الجديد — يبدأ البحثُ من جديد
- عرضك في التفاوض
- عرضك يبقى كما هو.
- عروضٌ وتخفيضات. إشعارات رحلتك تصلك دائماً.
- عروضي — **بلا فرنسيّة**
- علّق {0}
- علّق يوماً
- علّقتَ:
- علّقنا {0} — وامتدّ اشتراكُك إلى {1}.
- على بريدك الإلكتروني
- على دفعة هذه الرحلة نزاعٌ مفتوح
- على وشك الوصول إلى نقطة الانطلاق — استعدّ.
- عليك رسم إلغاء مستحق — ادفعه أولاً.
- عليك رسم إلغاء مستحق.
- عليك رسومُ إلغاء
- عليك سلفة غير مسدّدة — سدّدها أولاً.
- عليك سلفة غير مسدّدة.
- علينا
- عمّان
- عمليات البحث الأخيرة — **بلا فرنسيّة**
- عمولة
- عند الاستلام منك — بأيِّ طريقة دفع
- عند الدفع بالبطاقة يمكنك اختيار حفظها للمرة القادمة.
- عند الضغطة الثالثة: نُنبّه فريق TAXO فوراً بموقعك وبيانات الرحلة، ونفتح لك رسالةً جاهزةً إلى الجهة التي تختارها فيها رابطُ موقعك المباشر ولوحةُ السيارة — وتضغط أنت «إرسال». رقمُ الجهة يبقى على هاتفك ولا يصلنا. — **بلا فرنسيّة**
- عند قبول كابتنٍ مشارك — **بلا فرنسيّة**
- عندك حسابٌ في دولةٍ أخرى؟ ادخل منه — الدخولُ متاحٌ من كلِّ دولة.
- عندك رمز خصم؟ — **بلا فرنسيّة**
- عندي كوبون خصم
- عنوان الاستلام
- عنوان التسليم
- عيادة
- عيادة / صيدلية
- غداً
- غرامة اعتذار
- غرضٌ نسيته في السيارة
- غرضك في الطريق إليك
- غيّر باقتك
- غير ذلك
- غيّر طريقة الدفع
- غيّر عرضك
- غير متاحة لك
- غير مفعّلة
- غير مقيّد — **بلا فرنسيّة**
- غيّرت رأيي
- فئة المركبة
- فاتح
- فاتح دائماً
- فاشلة
- فتح إذن الموقع
- فتح إعدادات الموقع
- فجر — **بلا فرنسيّة**
- فريق الدعم
- فريقُ الدعم يردّ عليك هناك
- فضّيّ
- فعّالة
- فعّل
- فعّل «السماح بالإشعارات»
- فعّل التطبيق
- فعّل تطبيق TAXO
- فعّل قفل الشاشة وبصمة إصبع في إعدادات جهازك. وبصمة الوجه في أجهزة سامسونج لا تفتح هذه الميزة.
- فعّل TAXO
- فقاعةٌ صغيرةٌ فوق التطبيقات أثناء البحث والرحلة: وقتُ الوصول والمركبة، والاتصالُ والرسائلُ والمشاركة. تحتاج إذنَ «الظهور فوق التطبيقات». — **بلا فرنسيّة**
- فكّ من الحصّالة — **بلا فرنسيّة**
- فككنا الكابتن — ونبحث لك عن كابتنٍ معتمدٍ آخر.
- فندق
- فهمت
- فوق الساعات المحجوزة
- فوق سقف هذا الشهر — لن تُدفع
- في {0} — **بلا فرنسيّة**
- في اشتراكك فلا تخسر رحلةً دفعتها.
- في الرحلة
- في الرحلة — إلى وجهتك — **بلا فرنسيّة**
- في الصفحة التالية اختر «السماح طوال الوقت» — **بلا فرنسيّة**
- في الصفحة التالية شغّل التشغيل التلقائي لـTAXO — **بلا فرنسيّة**
- في الصفحة التالية شغّل المفتاح — **بلا فرنسيّة**
- في الصفحة التالية شغّل المفتاح بجانب TAXO — **بلا فرنسيّة**
- في الطريق إلى
- في الطريق إلى الراكب
- في الطريق إلى الوجهة
- في الطريق إليك
- في الطلب الواحد.
- في النافذة التالية اختر «سماح» — **بلا فرنسيّة**
- في صفحة البطارية اختر «غير مقيّد» — **بلا فرنسيّة**
- في طريقه إلى مكان غرضك
- في محطة توقّف — **بلا فرنسيّة**
- في محفظتك {0} — اسحبه قبل موعد الحذف، فلا يُحذف حسابٌ فيه رصيد.
- في محفظتك {0}. الرصيد لا يُسحب، فاختر قبل الحذف:
- في محفظتك، تدفع به رحلاتك
- في واتساب
- في وضع التجربة لا تُشحن بطاقة — الرصيدُ للعرض ولا يتغيّر.
- في وضع التجربة لا دفعَ حقيقيّ — أيُّ رمزٍ يُقبل للعرض ولا يتغيّر رصيد.
- في وضع التجربة لا دفعَ حقيقيّ — لا Chargily ولا بطاقة.
- في وضع التجربة لا يُشحن ولا يُحوَّل مالٌ حقيقيّ — الرصيدُ للعرض.
- قائم
- قائمة
- قادم — **بلا فرنسيّة**
- قبل أن نتّصل
- قَبِل كابتنٌ رحلتك
- قَبِل كابتنٌ طلبك
- قد يستغرق دقيقتين
- قد يكون السائق كابتناً رجلاً — لن نرسله إلا إن اخترتِ هذا.
- قد ينضم راكبٌ آخر في طريقك، وتدفع
- قراءة الكل
- قرأتُ الشروط وأوافق عليها
- قرأتُ ووافقتُ على {0}
- قريباً
- قريباً في {0} — **بلا فرنسيّة**
- قفل الجهاز
- قل وجهتك بصوتك
- قيادة آمنة
- قيدَ الانتظار {0} — تصبح جاهزةً بعد {1} أيّام من رحلتها
- قيد التجهيز
- قيد التقدّم
- قيد المتابعة
- قيد المراجعة
- قيد المعالجة
- قيد النزاع
- قيّم الآن
- قيّم التطبيق
- قيّم رحلتك
- قيّم هذه الرحلة
- كابتن
- كابتن حولك
- كابتن مؤسِّس #{0} — **بلا فرنسيّة**
- كابتناً حولك
- كابتنان حولك
- كابتنة
- كابتنة لراكبة، في كل رحلة تطلبينها من هذه الخدمة.
- كابتنة لرحلتك — **بلا فرنسيّة**
- كابتنة موثّقة
- كابتنَك
- كابتنُك يقترب
- كابتنُك: {0}
- كاش
- كاش باك للعرض
- كاش للكابتن
- كباتن حولك
- كتم
- كلُّ {0} = — **بلا فرنسيّة**
- كل الكابتنات موثّقات الهوية والوثائق.
- كلُّ رحلةٍ تُخصم بالكيلومتر من باقتك، وترى ما يُخصم قبل أن تطلب.
- كلُّ رحلةٍ تخصم مسافتَها الحقيقيّة مقرّبةً لنصف كيلو + {0} كم فتحُ عدّاد، ولا أقلَّ من {1} كم، وحتى {2} كم للرحلة. ترى الخصمَ قبل أن تطلب.
- كل عرضٍ يحمل الأجرة والمسافة ونقطة الالتقاط، وتقرّر أنت.
- كلَّ يوم
- كليك
- كليك — رمز فوري
- كليك أو بطاقة بنكيّة
- كم
- كم باقية
- كم متبقية
- كما يظهر في الإيصال
- كن سائقاً
- كوني سائقة
- كي لا يوقف الهاتفُ التطبيقَ وأنت متّصل.
- كيف تدفع؟
- كيف تعمل
- كيف تكسب النقاط
- كيف كانت رحلتك مع {0}؟
- كيف كانت رحلتك مع الكابتن؟
- لـ {0}
- لـ:
- لـ: {0} — **بلا فرنسيّة**
- لا أوافق — تسجيل الخروج
- لا بطاقات محفوظة
- لا بطاقة محفوظة
- لا تُجمع مع الرحلة بالساعة.
- لا تُجمع مع الطرد — المستلمُ هو الطرفُ الآخر.
- لا تُجمع مع الطرد.
- لا تُجمع مع رحلةٍ لشخصٍ آخر.
- لا تُجمع مع مشاركة الرحلة — ألغِ المشاركةَ لتطلبها لغيرك.
- لا تستطيع طلب رحلة، ولا تصلك إشعارات.
- لا تظهر صفحة الدفع؟ افتحها كاملةً
- لا تُظهرها مجدداً
- لا تغيير في المضمون سوى تاريخ التحديث.
- لا تكتب رقمك أو رمز التحقق — تُحجب هذه تلقائياً قبل الحفظ.
- لا رحلات مجدولة
- لا رحلات ملغاة
- لا رسمَ على الانتظار عند المحطّات — **بلا فرنسيّة**
- لا رصيد في محفظتك — **بلا فرنسيّة**
- لا رصيد في محفظتك — اشحنها أو اختر طريقةً أخرى عند الدفع.
- لا رصيد في محفظتك — اشحنها قبل الدفع أو ادفع بالبطاقة.
- لا رمزَ لهذه الرحلة
- لا طريقةَ أخرى متاحةٌ في بلدك الآن.
- لا عروض الآن. — **بلا فرنسيّة**
- لا كابتن من الذكور متاحٌ قريباً الآن. يمكنك طلب رحلةٍ جديدة بعد قليل، أو قبول أي كابتن متاح الآن — الاختيار لك.
- لا كابتنة متاحة قريبة الآن. يمكنك طلب رحلةٍ جديدة بعد قليل، أو قبول أي كابتن متاح الآن — الاختيار لكِ.
- لا محفظةَ ولا بطاقةَ مفعّلتان في بلدك
- لا مدينةَ بهذا الاسم
- لا يتغيّر شيء حتى تضغط «تأكيد». — **بلا فرنسيّة**
- لا يُجمع موقعك وأنت غير متّصل. — **بلا فرنسيّة**
- لا يُخصم شيءٌ قبل أن تضغط.
- لا يُخصم شيءٌ من محفظتك — والسيارةُ لك وحدَك، فلا يُحجز فيها مقعدٌ لغيرك.
- لا يظهر شيءٌ على الخريطة قبل موافقة فريق TAXO، ولا يظهر اسمُك.
- لا يلزمك شيء
- لا يومَ قادماً من أيام مشوارك يُعلَّق الآن.
- لاحقاً
- لتسجيل الدخول إلى TAXO
- لتصلك الطلباتُ القريبة ويرى الراكبُ مكانك.
- لتصلك الطلباتُ والرسائلُ والمكالمات.
- لتظهر الفقاعةُ وطلبُ الرحلة وأنت في تطبيقٍ آخر.
- لتظهر المكالمةُ الواردةُ على شاشة القفل.
- لتظهر فقاعةُ رحلتك وأنت في تطبيقٍ آخر — أثناء البحث والرحلة وحدَهما، وحين تختارها من الإعدادات.
- لتعرف متى وصل الكابتن ورسائلَه ومكالماته.
- لتفعيل الدخول بالبصمة
- لحظة…
- لديّ حساب — دخول
- لدي حساب بالفعل
- لديك حساب؟
- لديك رحلةٌ تجريبيّةٌ جارية
- لديك رحلة جارية — أنهِها أولاً.
- لديك رحلة جارية.
- لساعةٍ واحدة
- لساعتين
- لشخص آخر
- لك اليوم — **بلا فرنسيّة**
- لك حسابٌ بهذا الرقم في تطبيق TAXO Driver. ادخل برمزٍ يصل رقمك لتضيف ملفّ الراكب إلى حسابك نفسِه.
- لك حسابٌ في تطبيق TAXO Driver؟ ادخل برقم هاتفك ورمزٍ يصلك، ويُضاف ملفّ الراكب إلى حسابك نفسِه.
- لكلِّ 30 يوماً
- لكلِّ سوقٍ حسابُ تجربةٍ بمحفظته وعملته — والانتقالُ يُسجَّل.
- للرحلة
- للرحلة ·
- للرحلة · دفعتَ
- للسيارة
- للكابتن
- للمقعد ·
- للمقعد، ويعود كاملاً إن ألغيتَ قبل الانطلاق
- للمكالمة مع الراكب داخل التطبيق، ولقول «قبول» أو «رفض» وشاشةُ الطلب ظاهرة إن اخترت ذلك.
- للمكالمة مع الكابتن داخل التطبيق والبحث بالصوت.
- لم يؤكّد الكابتنُ استلامَ المبلغ
- لم يبدأ بعد — **بلا فرنسيّة**
- لم يحسمها المزود بعد. لا نعدّها مدفوعةً ولا ساقطة — أعد الاستعلام بعد لحظات.
- لم يشترِ اشتراكاً بعد
- لم يصل الجواب بعد
- لم يقبل أحدٌ دعوتك بعد
- لم يقبل المشغِّلُ الطلب — أضفها من قائمة الودجات في هاتفك — **بلا فرنسيّة**
- لم يكتمل دفعُ هذه الرحلة — ادفعها بالطريقة التي تناسبك.
- لنخدمك أفضل ونرسل لك العروضَ التي تهمّك في مدينتك — وتغيّرها متى شئت من حسابك.
- لنعرف نقطةَ انطلاقك ونُريك الكباتنَ القريبين.
- لوحة السيارة: {0} — **بلا فرنسيّة**
- ليبقى موقعُك يصل وأنت متّصلٌ والتطبيقُ مغلق — وإلا لا تصلك الطلبات.
- ليبقى TAXO يعمل في الخلفية وأنت متّصل. — **بلا فرنسيّة**
- ليبيا
- ليس الآن
- ليظهر الطلبُ على شاشة القفل كالمكالمة الواردة.
- م
- ما الذي نسيته؟ وأين كان في السيارة؟
- ما الغرض؟
- ما تغيّر منذ النسخة {0} التي وافقتَ عليها:
- ما زاد على الساعات أو كيلومتراتها يُحسب في النهاية بالتعرفة العاديّة. وإلغاؤك بعد وصول الكابتن يُحتسب عليه رسمُ إلغاءٍ من سعر الساعة.
- ما في ملاحظات لسّا.
- ما لا يُستعمل من رحلاتك يعود رصيداً في محفظتك عند نهاية الشهر — لا نقداً. ولك أن تعلّق يوماً فيُرحَّل إلى ما بعد آخر يوم.
- ما يحتاج أن يعرفه.
- ما يُحذف
- ما يُحفظ بعد الحذف
- ماذا حدث؟
- مؤكد
- مؤكدة
- متابعة
- متابعة إلى صفحة الدفع
- متاح
- متاحٌ الآن — **بلا فرنسيّة**
- متجر الهدايا
- متوقفة
- مثال: {0} — **بلا فرنسيّة**
- مجاناً
- مجدولة
- مجدولة ·
- مجموع ما وصلك:
- محادثاتك مع الدعم والمفقودات والشكاوى
- محادثةٌ تجريبيّة — الكابتنُ محاكى ولا يقرؤها أحد.
- محادثة جديدة مع الدعم
- محادثة مع الدعم
- محجوز
- محرّكُ رسم الخريطة — رخصة BSD-3-Clause — **بلا فرنسيّة**
- مُحسَّن — **بلا فرنسيّة**
- محسوم
- محطات في الطريق ·
- محطة
- محطة وقود
- محفظة TAXO
- محفظتك مجمّدة مؤقتاً — راجع الدعم
- محفظتي
- محفوظ
- محفوظة لك
- محلّ
- مخطّطُ بلاطات الخريطة المتّجهة — **بلا فرنسيّة**
- مدار — **بلا فرنسيّة**
- مدرسة
- مدفوعة من اشتراكك
- مدينتك
- مذنّب — **بلا فرنسيّة**
- مرجع الحوالة
- مرجع الحوالة:
- مرجع TAXO
- مرجع TAXO (اكتبه في ملاحظة الحوالة)
- مرحباً بك في TAXO
- مركز تسوّق
- مريح
- مزايا حسابك
- مسافةٌ زائدة
- مسافةٌ زائدة · {0}
- مستخرجاتُ OpenStreetMap للأردن والجزائر وليبيا، تُحدَّث شهريّاً
- مستردّة
- مستشفى
- مستعمل — **بلا فرنسيّة**
- مستعملٌ ومنتهٍ ({0}) — **بلا فرنسيّة**
- مسجد
- مسجَّلة
- مشاركة
- مشاركة الرحلة
- مشغَّل: نذكّرك قبل التجديد بيوم، ويُدفع من محفظتك. أطفئه متى شئت.
- مشكلة
- مشوارٌ ثابت
- مشوارُك اليوميُّ بسعرٍ مجمَّدٍ لشهرٍ كامل —
- مضمون
- مطار الملكة علياء الدولي
- مطاعم ومتاجر قريبة، يوصلها كباتن TAXO.
- مطبّق
- مطعم
- مطفأ. إن شغّلتَه نذكّرك قبل التجديد بيوم، ولا يُسحب شيءٌ بلا موافقتك.
- معرّف كليك — **بلا فرنسيّة**
- معلم
- معنا منذ
- مُغلق
- مغلقة للعموم
- مفتوح
- مفعّل
- مفعّلة
- مقاعد
- مقاعد — يُدفع من محفظتك
- مقترحة — ببطاقتك البنكيّة، يُضاف فورَ تأكيد الدفع — **بلا فرنسيّة**
- مقعدٌ واحد
- مقعدٌ واحدٌ متاح
- مقعداً
- مقعدان
- مقعدان متاحان
- مقهى
- مقيّد — **بلا فرنسيّة**
- مكافأة هدف
- مكالمةٌ واردة — رحلتُك الحالية
- مكان
- مكبّر الصوت
- مكة مول
- مكتملة
- ملاحظاتي
- ملاحظةٌ للكابتن (اختياريّة)
- ملاحظتك بتوصل لفريق الدعم مباشرة، وما حدا غيرهم بشوفها.
- ملغاة
- من
- من {0} إلى {1}
- من اشتراكك
- من البطاقة
- من المحفظة عند البدء
- من الوجهة إلى نقطة الانطلاق في اليوم نفسِه
- من أين تنطلق؟
- من تطبيقك بعد الرحلة
- من سجّل برمزك
- من محفظتك
- من محفظتك الرقميّة (USDC وغيرها) على صفحة {0} — يُضاف فورَ تأكيده — **بلا فرنسيّة**
- من محفظتك الرقميّة بباقاتٍ ثابتة: {0} — تُضاف فورَ تأكيد الدفع — **بلا فرنسيّة**
- من محفظتك لـ
- من محفظتك.
- من يدفع؟
- من يسلّمه للكابتن؟
- من يقودني افتراضياً
- من:
- من: {0} · {1}
- منارة — **بلا فرنسيّة**
- منتهٍ — **بلا فرنسيّة**
- منشور — **بلا فرنسيّة**
- منها عملتُك وأسعارُك وطرقُ دفعك — وتُختار مرّةً واحدة.
- مواصلات
- موجة — **بلا فرنسيّة**
- موعد — **بلا فرنسيّة**
- موعد الانطلاق
- موقع
- موقعك تقريبي، تأكد من نقطة الانطلاق — **بلا فرنسيّة**
- موقعك على الخريطة
- موقعي
- موقعي الحالي
- موقعي مباشرةً: {0} — **بلا فرنسيّة**
- نبحث بين الكابتنات في دائرةٍ أوسع لدقائق أخرى
- نبحث عن كابتن
- نبحث عن كابتنٍ يضمن حجزك
- نبحث عن كابتن…
- نبحث عن كابتنة متاحة. عددهنّ أقل، فقد يطول الانتظار قليلاً — ونوسّع دائرة البحث قبل أن نعتذر.
- نبحث لك عن كابتن قريب
- نبحث لك عن كابتنٍ معتمد
- نبدأ البحث عن كابتنٍ قبل موعدك بعشر دقائق.
- نبدأ البحث عن كابتنة قبل موعدك بعشر دقائق.
- نبض السماء — **بلا فرنسيّة**
- نبّه فريق TAXO الآن
- نبّه من سيسلّمه الغرض.
- نتوسّع قريباً — وتستطيع أن تجرّب التطبيقَ كاملاً الآن كضيف، بلا رقمٍ ولا حساب.
- نتيجة الدفع
- نجمة المؤسِّس — **بلا فرنسيّة**
- نُجهّز الخدمةَ مع أوّل الكابتنات، ونُخبركِ حين تبدأ.
- نُجهّز الخدمةَ مع أوّل الكابتنات. سجّلي اهتمامكِ ونُخبركِ حين تبدأ.
- نحب نروح الى — **بلا فرنسيّة**
- نحب نروح ل — **بلا فرنسيّة**
- نحب نمشي الى — **بلا فرنسيّة**
- نحب نمشي ل — **بلا فرنسيّة**
- نحدّد مدينتك من موقعك…
- نحسب السعر الجديد… — **بلا فرنسيّة**
- نحسب…
- نُحضر غرضك إليك — **بلا فرنسيّة**
- نحفظ اسمَ من يسلّم الغرضَ ورقمَه ووصفَ الغرض لهذا الطلب وحده، ونحذفها بعد ثلاثين يوماً.
- نحفظ اسمه ورقمه لهذه الرحلة وحدها، ونحذفهما بعد ثلاثين يوماً.
- نحفظ بيانات المستلم لهذا التوصيل وحده، ونحذفها بعد ثلاثين يوماً.
- نحفظ…
- نحفظه لمشوارك القادم ويُتحقَّق منه في تأكيد الطلب. — **بلا فرنسيّة**
- نخاطبك بصيغة
- نرسل اسم الكابتن ولوحة المركبة والوجهة — بلا موقعك اللحظي.
- نرسل طلبك…
- نرسل…
- نزاع
- نزاع:
- نسائية
- نسأل المزود عن حال العملية…
- نسأل الوسيطَ عن دفعتك — لحظات.
- نسخ — **بلا فرنسيّة**
- نسيت شيئاً في السيارة
- نص كبير — **بلا فرنسيّة**
- نطابقك مع كابتنة فقط
- نطلب إذنَ الكاميرا أو الصور عند الضغط فقط، ولا نستعمل الصورةَ إلا صورةً لملفّك.
- نطلبها لك خلال دقيقة
- نعرض طلبك على أقرب الكباتن
- نعرض عرضك على كابتنٍ واحدٍ في كلِّ مرّة
- نعم، احذفها
- نعم، استبدله
- نعم، ألغِ الاشتراك
- نعم، ألغِ الحجز
- نعم، ألغِ الرحلة
- نغمة 1
- نغمة 2
- نغمة 3
- نغمة 4
- نغمة 5
- نغمة 6
- نغمة 7
- نغمةُ الإشعارات وحدها — مستقلّةٌ عن بقية الأصوات.
- نفدت
- نفدت لهذا الشهر
- نفكّ {0} عن مشوارك، ويعود مفتوحاً لكابتنٍ معتمدٍ آخر — ورحلاتُك تُعرض على الكباتن حتى يعتمده غيرُه.
- نقاط الالتزام
- نقاط الهدايا
- نقاط الهدايا غير متاحة في بلدك حالياً.
- نقاطُ الولاء المدموجة
- نقاط الولاء غير متاحة في بلدك حالياً.
- نقاطُ فتح الحساب
- نقاطي
- نقداً
- نقداً أو من محفظتك أو بالطرق المتاحة في بلدك، وإيصالٌ لكل رحلة.
- نقداً عند وكيلٍ أو مكتب TAXO
- نقداً للكابتن
- نقداً للكابتن عند الانطلاق.
- نقداً للكابتن عند البدء
- نقرأ الشروط…
- نقرأ العنوان…
- نقرأ حال الدفع…
- نقرأ حال الرحلة…
- نقرأ سعرَ الساعة…
- نقرأ ما ينتظرك…
- نقطة
- نقطة الالتقاط المقترحة
- نقطة الانطلاق
- نقطة الانطلاق المحددة
- نقطة التقاط أسهل: «{name}» على بُعد {m} م
- نقطة على الخريطة
- نقطة واحدة — **بلا فرنسيّة**
- نقطتان — **بلا فرنسيّة**
- نقطتين — **بلا فرنسيّة**
- ننتظر تأكيد الدفع
- نوسّع البحث بين الكابتنات…
- نيازك — **بلا فرنسيّة**
- نيون — **بلا فرنسيّة**
- ه — **بلا فرنسيّة**
- هالة — **بلا فرنسيّة**
- هدايا هذا القسم قريباً
- هداياي
- هديةٌ لك من TAXO: بطاقةٌ بـ{0} {1} — رمزُها {2}. اشحنها من المحفظة ← بطاقة TAXO.
- هذا الأسبوع
- هذا الرقمُ مسجّلٌ لديك في Taxo. ادخل برمزٍ يصل رقمك.
- هذا رقمُك — اطلب الرحلةَ لنفسك
- هذا وضعُ التجربة: الكابتنُ والرحلةُ والرصيدُ للعرض.
- هذه آخرُ نسخةٍ محفوظةٍ من التطبيق، والجديدُ يُجلب في الخلفية.
- هذه آخرُ نسخةٍ محفوظةٍ من التطبيق.
- هذه الصفحة تقرأ أذونات الهاتف من التطبيق المثبَّت بإصداره الأحدث — حدّث التطبيق من المتجر ثم افتحها.
- هذه المركبة التي تتحرّك على خريطتك — ابحث عنها في الشارع.
- هذه المكالمة ستُسجَّل للسلامة والجودة، وتُحفظ مدّةً محدودةً ثمّ تُحذف.
- هو الآن في طريقه إليك
- هوية خدمة التوصيل النسائي. أطفئيها متى شئتِ — الشاشة يراها من حولك.
- ۿ — **بلا فرنسيّة**
- و
- وافق على الشروط أولاً
- والسعر يُحسب عند التنفيذ
- وإن ظهرت «التطبيقات في وضع السكون» فأخرج TAXO منها. — **بلا فرنسيّة**
- وإن كانت سائقةً موثَّقة:
- وتبقى نسخها الاحتياطية حتى تنقضي مدة حفظها.
- وتوافق على ضياع رصيدك {0}.
- وثائقك المرفوعة وملفاتها
- وجهات أخيرة
- وجهة على الخريطة
- وجهتك
- وحتى ذلك اليوم تستطيع التراجع بتسجيل الدخول واختيار «استعادة الحساب».
- ودود
- وديني على — **بلا فرنسيّة**
- ودّيني على — **بلا فرنسيّة**
- وسط المدينة
- وسيُسجَّل خروجك من كل أجهزتك الآن.
- وضع تجريبي
- وفّر {0}٪
- وفّر {0}٪ · حتى {1}
- وفّرت حتى الآن
- وقت الذهاب
- وقت العودة
- وقت ذروة — **بلا فرنسيّة**
- وقتٌ زائد
- وقتٌ زائد ·
- وقتٌ زائد · {0} د
- وقوفٌ عند محطة
- ولا يقلّ عن
- ونبحث لك الآن عن كابتنٍ معتمدٍ
- ويُرحَّل إلى ما بعد آخر يومٍ
- ى — **بلا فرنسيّة**
- ي — **بلا فرنسيّة**
- يا كابتن، رأيك بـ TAXO بفرق معنا وبساعدنا نتحسّن. قيّمنا على Google Play من هون، بثواني وبدون ما تطلع من التطبيق.
- يأخذ الكابتنُ غرضك من حيث تقول ويوصله إليك.
- يبدأ {0} — **بلا فرنسيّة**
- يبدأ الاشتراك من
- يبدأ بـ{0} — مثال: {1} — **بلا فرنسيّة**
- يبدأ من
- يتبع إعداد هاتفك تلقائياً
- يتجدّد كلَّ شهر — **بلا فرنسيّة**
- يتيح لكِ هذا طلب كابتنة عبر الخدمة النسائية، ويمكن تغييره من الحساب.
- يجعل النصوصَ الباهتة والحوافَّ أوضح. — **بلا فرنسيّة**
- يجمع TAXO موقعك وأنت «متّصل» حتى حين يكون التطبيق مغلقاً أو غير مستخدم، لتصلك الطلبات القريبة ويرى الراكب وصولك. — **بلا فرنسيّة**
- يُخصم المبلغ فوراً من رصيدك، وإيصالك في سجل الرحلات.
- يُخصم ثمنُ المقاعد من محفظتك لحظةَ الحجز، ويعود كاملاً إن ألغيتَ قبل الانطلاق أو أُلغيت الرحلة.
- يُخصم من محفظتك — **بلا فرنسيّة**
- يُخصم من محفظتك ويصل الكابتن كاملاً — بلا أي خصم.
- يدفع الراكبُ نقداً للكابتن
- يدفع المستلمُ نقداً
- يدفع المستلمُ نقداً عند التسليم
- يُدفع من محفظتك، والخصمُ آليٌّ عند نهاية كلِّ رحلة، ولا يجتمع مع كوبون.
- يدفع نقداً للكابتن
- يدفعها الراكبُ نقداً للكابتن
- يدفعها المستلمُ نقداً للكابتن
- يراجعه فريقُ المالية ويُضاف
- يراجعه فريقُ TAXO، ويظهر على الخريطة بعد الموافقة.
- يُرسل…
- يُرسل… {0}٪
- يُرفع الإيصال…
- يُرفع المنعُ فورَ أن تُقِرّ بالتسليم أو تدفع أو تبدّل طريقة الدفع.
- يرنّ…
- يرى الكابتنُ الرقمَ أثناء هذا الطلب فقط، ويُخفى عنه بعد انتهائه.
- يرى الكابتنُ الرقمَ أثناء هذه الرحلة فقط، ويُخفى عنه بعد انتهائها.
- يستمع…
- يسري على كل طلبٍ لا تختارين فيه غيره — ولك تغييره لرحلةٍ واحدة من شاشة الطلب.
- يسلّم الأجرةَ للكابتن بيده
- يشمل — **بلا فرنسيّة**
- يشمل تسعيرة المناطق الوعرة
- يشمل رسمَ
- يشمل رسمَ المطار
- يصل {0} اسمُك ورقمُ هاتفك (وبريدُك إن كان في حسابك) فلا تكتبها في صفحته.
- يصل خلال
- يصل خلال {0} د — **بلا فرنسيّة**
- يصله كاملاً
- يُضاف الاشتراكُ فوراً بعد اشتراكك الحاليّ، بلا دفع.
- يُضاف المبلغ بعد أن يراجع فريقُ TAXO وصولَ التحويل — وتجد حالَه في المحفظة.
- يُضاف إلى رصيدك تلقائياً حين يكتمل — لا تدفع مرّةً أخرى لهذا المبلغ.
- يُضاف إلى محفظتك
- يُضاف تلقائياً حين يكتمل — لا تدفع مرّةً أخرى لهذا.
- يُطبَّق تلقائيّاً — **بلا فرنسيّة**
- يُطلب قبل موعده بساعتين على الأقل — اختر موعداً أبعد.
- يطلبه مزوّدُ الدفع بالبطاقة. نطلبه مرّةً ونحفظه في حسابك.
- يُعتمد حسابه ويشتري اشتراكاً ويُكمل {0}
- يُعرض عرضُك على كابتنٍ واحدٍ في كلِّ مرّة — يقبله، أو يعرض سعراً آخر تقبله أو ترفضه.
- يعرف الطريق
- يعرف طريقك — تجده في «اشتراكاتي» حين يعتمده.
- يُعلَن مرّةً، وتغييرُه بعدها عبر الدعم.
- يعود مالُك كاملاً إلى محفظتك، ويعود مقعدُك متاحاً لغيرك.
- يفتح جلستك المحفوظة على هذا الجهاز. ويبقى بعد تسجيل الخروج، ويُمحى بـ«الدخول بحساب آخر».
- يُفتح…
- يقرؤها فريقُ TAXO ويعمل بها. يمكنك إرسالُ غيرها متى شئت.
- يقف الكابتن عند كل محطة، و{0} عند كل واحدة مجاناً
- يقف الكابتن عند كل محطة، والانتظار محسوبٌ من أول دقيقة
- يقف الكابتن عند كل محطة، ولا رسمَ على الانتظار في هذه السوق.
- يكبّر كلَّ نصوص التطبيق ليُقرأ أسهل. — **بلا فرنسيّة**
- يكتمل دفعُ الرحلة حين يؤكد الكابتن استلامها في تطبيقه.
- يكفي رصيدُك — يبقى لك {0} بعد الاستبدال
- يُكمل {0}
- يلتقي الركّابُ عادةً على بُعد {m} م من دبّوسك
- يمكنك تحويله لمستخدم آخر من تطبيق TAXO.
- يمكنك طلب رحلة جديدة الآن.
- يمكنك طلب رمز جديد بعد {0}
- ينتهي {0}
- ينتهي في {0}
- ينقصك
- ينقصك {0}
- ينقصك {0} لتصل إلى «{1}»
- ينقصك {0} هذه السنة لتصير {1}
- يوم واحد — **بلا فرنسيّة**
- يومٌ واحد
- يوماً
- يومان
- يومين — **بلا فرنسيّة**
- alias الكابتن
- TAXO — تطبيق الرحلات
- TAXO سيبدأ قريباً في {0}. سنُعلمك فور الإطلاق.
- TAXO غيرُ متاحٍ في منطقتك بعد
- TAXO Driver — تطبيق الكابتن

#### نصُّ إشعار (3)

- {0} — تفصل فيها الإدارة الآن.
- أجرة الرحلة {0}.
- أُضيف {0} إلى رصيدك.

### نصوصٌ يكتبها الكودُ الأصليّ (166) — إشعاراتٌ وفقاعةٌ وودجات

- % نحو التالي — `TaxoWidgets.java`
- TAXO — `strings.xml`
- ly.tajora.rider — `strings.xml`
- · اهتزاز — `TaxoChannels.java`
- · صوت TAXO — `TaxoChannels.java`
- آخر رحلاتي — `strings.xml`
- آخرُ رحلةٍ و«اطلبها مرة أخرى» — `strings.xml`
- أحمد — `RideNoticeProbe.java`
- أضفه الآن — `TaxoWidgets.java`
- أضفه من أماكني — `TaxoWidgets.java`
- أقرب سائق متاح — `strings.xml`
- أنا عند المدخل — `RiderBubble.java`
- أنا قادم — `RiderBubble.java`
- أُرسل تنبيهُ الطوارئ إلى فريق TAXO — `RiderBubble.java`
- أُرسل: — `RiderBubble.java`
- أُلغي تنبيهُ الطوارئ — `RiderBubble.java`
- إشعارات عامة — `TaxoChannels.java`
- إشعارات — `TaxoChannels.java`
- إلغاء الطلب — `RiderBubbleLogic.java`
- إلغاء — `RiderBubbleLogic.java`
- إلى أين؟ والبيت والعمل وحال رحلتك — `strings.xml`
- إلى أين؟ — اطلب مشوارك بكل سهولة وأمان — `strings.xml`
- إلى — `TaxoWidgets.java`
- اتصال — `RideNotice.java`
- اتصال — `RiderBubbleLogic.java`
- اطلب رحلة إلى عملك — `TaxoWidgets.java`
- اطلب رحلة إلى منزلك — `TaxoWidgets.java`
- اطلب رحلة — `RideWidget.java`
- اطلب رحلة — `TaxoWidgets.java`
- اطلب مشوارك — `strings.xml`
- افتح TAXO — `RiderBubbleLogic.java`
- افتح TAXO — `TaxoWidgets.java`
- افتح التطبيق لتحديثها — `TaxoWidgets.java`
- افتح التطبيق لترى رصيدك — `TaxoWidgets.java`
- افتح التطبيق للرد — `CallAlert.java`
- افتح التطبيق لنعرف أقربَ سائقٍ إليك — `TaxoWidgets.java`
- افتح التطبيق — `RideWidget.java`
- افتح للردّ — `CallAlert.java`
- اقتراب الكابتن — `TaxoChannels.java`
- الإلغاء الآن مجاني — `RiderBubble.java`
- الافتراضيّة — `TaxoChannels.java`
- الدفع والشحن — `TaxoChannels.java`
- السائق في الطريق — `TaxoWidgets.java`
- السائق في الطريق — `strings.xml`
- العرضُ القائمُ الآن — `strings.xml`
- العروض والخصومات — `strings.xml`
- العمل — `TaxoWidgets.java`
- العمل — `strings.xml`
- الكابتن في طريقه إلى نقطة الانطلاق — `RideNoticeProbe.java`
- الكابتن — `RiderBubble.java`
- الكل — `TaxoWidgets.java`
- المستوى: — `TaxoWidgets.java`
- المطار — `TaxoWidgets.java`
- المكالمات الواردة — `TaxoChannels.java`
- المنزل والعمل وكلُّ أماكنك — `strings.xml`
- المنزل — `TaxoWidgets.java`
- المنزل — `strings.xml`
- النقاط غير متاحة الآن — `TaxoWidgets.java`
- الوصول خلال — `TaxoWidgets.java`
- انتظرني دقيقة — `RiderBubble.java`
- انتهاء الرحلة — `TaxoChannels.java`
- انقطع الاتصالُ بخدمة المتجر — `InstallReferrerPlugin.java`
- بدء الرحلة — `TaxoChannels.java`
- تأكيد؟ — `RadialMenu.java`
- تعديل الوجهة — `RiderBubbleLogic.java`
- تعذّر ضبطُ الاختصارات — `LauncherPlugin.java`
- تعذّرت قراءةُ مُحيل التثبيت — `InstallReferrerPlugin.java`
- تعذّرت كتابةُ المخزن الآمن إلى القرص — `SecureFlushPlugin.java`
- تم قبول رحلتك — `RideNoticeProbe.java`
- تويوتا كامري أبيض — `RideNoticeProbe.java`
- حالُ رحلتك أثناءها — `strings.xml`
- حتى — `TaxoWidgets.java`
- حجز مسبق — `strings.xml`
- خدمات التنقّل السريع — `strings.xml`
- خدماتُ TAXO المتاحةُ في بلدك — `strings.xml`
- خدمةُ المتجر لم تُجب — `InAppReviewPlugin.java`
- خدمةُ المتجر لم تُجب — `InstallReferrerPlugin.java`
- خصم خاص — `strings.xml`
- د — `RiderBubble.java`
- دردشة — `RideNotice.java`
- دردشة — `RiderBubbleLogic.java`
- دقائق — `TaxoWidgets.java`
- دقائقُ أقرب سائقٍ إليك — `strings.xml`
- دقائقُ الوصول وسائقُك ولوحتُه أثناء الرحلة — `strings.xml`
- دقيقة — `TaxoWidgets.java`
- رجوع — `RiderBubbleLogic.java`
- رحلةٌ إلى العمل بلمسة — وتؤكّدها في التطبيق — `strings.xml`
- رحلةٌ إلى المنزل بلمسة — وتؤكّدها في التطبيق — `strings.xml`
- رحلتك الآن — `RideNotice.java`
- رحلتك الأخيرة — `TaxoWidgets.java`
- رحلتك القادمة — `TaxoWidgets.java`
- رحلتي الحالية — `strings.xml`
- رحلتُك المحجوزةُ القادمة — `strings.xml`
- ردّ سريع — `RiderBubbleLogic.java`
- رصيدُك وشحنُ الرصيد — `strings.xml`
- رفض — `CallAlert.java`
- زرٌّ واحدٌ يفتح «إلى أين؟» — `strings.xml`
- سجّل الدخول لتطلب رحلتك بلمسة — `TaxoWidgets.java`
- سجّل الدخول — `TaxoWidgets.java`
- طلب سريع — `strings.xml`
- طوارئ بعد 3 ثوانٍ — المس الفقاعة للإلغاء — `RiderBubble.java`
- عرضان متاحان — `TaxoWidgets.java`
- عرضاً متاحاً — `TaxoWidgets.java`
- عرضٌ واحد متاح — `TaxoWidgets.java`
- عروض متاحة — `TaxoWidgets.java`
- عروضُ TAXO القائمة — `strings.xml`
- فقاعة رحلتك — المس للقائمة — `RiderBubble.java`
- في الرحلة مع — `RiderBubble.java`
- في الطريق إلى وجهتك — `TaxoWidgets.java`
- في الطريق إليك — `RiderBubble.java`
- قائمة الفقاعة — `RadialMenu.java`
- قبول الرحلة — `TaxoChannels.java`
- لا حجوزات قادمة — احجز رحلتك في موعدٍ لاحق — `TaxoWidgets.java`
- لا خدمات متاحة الآن — `TaxoWidgets.java`
- لا خدمةَ تعرّفٍ صوتيٍّ في الهاتف — `SpeechInputPlugin.java`
- لا سائق متاحٌ قريباً الآن — `TaxoWidgets.java`
- لا عروض الآن — `TaxoWidgets.java`
- لا عروض الآن — نُعلمك حين يصل عرضٌ جديد — `TaxoWidgets.java`
- لا نشاطَ ظاهر — `InAppReviewPlugin.java`
- محفظتي — `strings.xml`
- مشاركة الرحلة — `RiderBubbleLogic.java`
- مكالمةٌ واردة — `CallAlert.java`
- مكالمةُ الكابتن أثناء الرحلة — ترنّ والتطبيقُ مغلق. — `TaxoChannels.java`
- منك — `TaxoWidgets.java`
- نبحث لك عن سائق… — `TaxoWidgets.java`
- نبحث لك عن كابتن… — `RiderBubble.java`
- نقاطي — `strings.xml`
- نقاطُك وحلقةُ مستواك — `strings.xml`
- هذه المكالمةُ مسجَّلة — `CallAlert.java`
- هذه الودجة غير متاحة الآن — `TaxoWidgets.java`
- وجهاتك المفضلة — `strings.xml`
- وصل السائق — بانتظارك — `TaxoWidgets.java`
- وصل — بانتظارك — `RiderBubble.java`
- وصول الكابتن — `TaxoChannels.java`
- يصل خلال — `RiderBubble.java`

## تطبيق الكابتن (`driver-app`)

الشيفرة: 317 ملفّاً، 62344 سطراً، وCSS 13103 سطراً، والأصليّ 63 ملفّاً و8726 سطراً.

### الشاشات

| المسار | المكوّن | الملفّ |
|---|---|---|
| `/login` | LoginScreen | `screens/Login` |
| `/register` | RegisterScreen | `screens/Register` |
| `/register/documents` | RegisterDocumentsScreen | `screens/RegisterDocuments` |
| `/` | — | — |
| `/subscription` | SubscriptionT2Screen | `screens/t2/SubscriptionT2` |
| `/services` | ServicesT2Screen | `screens/t2/ServicesT2` |
| `/guarantees` | GuaranteesT2Screen | `screens/t2/GuaranteesT2` |
| `/commutes` | CommutesT2Screen | `screens/t2/CommutesT2` |
| `/intercity` | IntercityT2Screen | `screens/t2/IntercityT2` |
| `/services/:service` | ServiceRouteT2 | `screens/t2/ServiceRouteT2` |
| `/subscription/plans` | PlansPreviewT2Screen | `screens/t2/PlansPreviewT2` |
| `/rides` | RidesScreen | `screens/Rides` |
| `/rides/:rideId` | RideDetailsScreen | `screens/RideDetails` |
| `/rides/:rideId/dispute` | DisputeScreen | `screens/Dispute` |
| `/wallet` | WalletT2Screen | `screens/t2/WalletT2` |
| `/gift-points` | GiftPointsT2 | `screens/t2/GiftPointsT2` |
| `/subscription/cliq/:claimId` | CliqSubscriptionScreen | `screens/CliqSubscription` |
| `/wallet/pay/return` | PayReturnT2Screen | `screens/t2/PayReturnT2` |
| `/wallet/pay/frame` | CheckoutFrameScreen | `lib/sofizpay-cvv` |
| `/redeem` | RedeemLink | `screens/t2/CardRedeemT2` |
| `/card-pass` | CardPassT2Screen | `screens/t2/CardPassT2` |
| `/wallet/card` | CardRedeemT2Screen | `screens/t2/CardRedeemT2` |
| `/account/sell-cards` | CaptainCardsT2Screen | `screens/t2/CaptainCardsT2` |
| `/wallet/pay` | PayRequestT2Screen | `screens/t2/PayRequestT2` |
| `/wallet/card-pay` | CardPayT2Screen | `screens/t2/CardPayT2` |
| `/wallet/withdrawals` | WithdrawalsScreen | `screens/Withdrawals` |
| `/wallet/ledger` | LedgerT2Screen | `screens/t2/LedgerT2` |
| `/wallet/earnings` | EarningsScreen | `screens/Earnings` |
| `/account` | AccountScreen | `screens/Account` |
| `/account/founder` | FounderScreen | `screens/t2/FounderT2` |
| `/account/savings` | SavingsScreen | `screens/t2/SavingsT2` |
| `/account/settings` | SettingsT2Screen | `screens/t2/SettingsT2` |
| `/account/settings/women` | WomenModeT2Screen | `screens/t2/WomenModeT2` |
| `/account/vehicle` | VehicleT2Screen | `screens/t2/VehicleT2` |
| `/payments/card/return` | CardReturnScreen | `screens/CardReturn` |
| `/notifications` | NotificationsT2Screen | `screens/t2/NotificationsT2` |
| `/account/cards` | CardsScreen | `screens/Cards` |
| `/account/permissions` | PermissionsScreen | `screens/Permissions` |
| `/account/debt` | DebtScreen | `screens/Debt` |
| `/debt/cliq/:claimId` | DebtCliqScreen | `screens/DebtCliq` |
| `/account/advances` | AdvancesScreen | `screens/Advances` |
| `/account/delete` | DeleteAccountScreen | `screens/DeleteAccount` |
| `/account/garage` | GarageScreen | `screens/Garage` |
| `/account/garage/store` | SkinStoreT2Screen | `screens/t2/SkinStoreT2` |
| `/account/offers` | OffersT2Screen | `screens/t2/OffersT2` |
| `/account/missions` | MissionsT2Screen | `screens/t2/MissionsT2` |
| `/account/referrals` | ReferralsScreen | `screens/Referrals` |
| `/support` | SupportListT2 | `screens/t2/SupportT2` |
| `/support/:ticketId` | SupportThreadT2 | `screens/t2/SupportT2` |
| `/rides/:rideId/report` | ReportRideT2 | `screens/t2/SupportT2` |
| `/account/licenses` | LicensesT2Screen | `screens/t2/LicensesT2` |
| `/account/feedback` | FeedbackRouteT2 | `screens/t2/ShareFeedbackT2` |
| `/account/feedback/mine` | MyFeedbackT2Screen | `screens/t2/ShareFeedbackT2` |
| `/rate` | RateRoute | `screens/RateRoute` |
| `/payments/unconfirmed` | UnconfirmedT2Screen | `screens/t2/UnconfirmedT2` |
| `*` | — | — |

### ألواحٌ ونوافذُ وبوّاباتٌ وبطاقاتٌ ليست مساراً (172)

- `App.tsx`: App
- `components/ActiveRide.tsx`: ActiveRide
- `components/BottomNavT2.tsx`: BottomNavT2
- `components/CliqClaimView.tsx`: CliqClaimView
- `components/CliqTransferSheet.tsx`: CliqTransferSheet
- `components/ConnectionBanner.tsx`: ConnectionBanner
- `components/DemoBanner.tsx`: DemoBanner
- `components/DisplaySettings.tsx`: DisplaySettings
- `components/FollowUs.tsx`: FollowUs
- `components/GiftShortcut.tsx`: GiftShortcut
- `components/LocationHelpNotice.tsx`: LocationHelpNotice
- `components/NotificationTones.tsx`: NotificationTones، ToneSync
- `components/OfferSheet.tsx`: OfferSheet
- `components/PermissionHint.tsx`: PermissionHint، ReadinessBar
- `components/PermissionNotice.tsx`: PermissionNotice
- `components/PhonePendingNotice.tsx`: PhonePendingNotice
- `components/ProfilePhoto.tsx`: ProfilePhoto
- `components/PushNotices.tsx`: PushNotices
- `components/RateCard.tsx`: RateCard، RateCardHost
- `components/StaleShellNotice.tsx`: StaleShellNotice
- `components/TripInvoiceButton.tsx`: TripInvoiceButton
- `components/WelcomeSheet.tsx`: WelcomeSheet
- `components/WithdrawSheet.tsx`: WithdrawSheet
- `components/WomenModeNotice.tsx`: WomenModeNotice
- `components/city/CityField.tsx`: CitiesUnavailable، CityField، CitySetting
- `components/home/CaptainHome.tsx`: CaptainHome
- `components/home/MapCard.tsx`: MapCard
- `components/home/PromoBanners.tsx`: BannerImage، OfferCard، PromoBanners
- `components/home/ServiceTiles.tsx`: ServiceTiles
- `components/map/MapView.tsx`: MapView
- `components/map/RoadReportButton.tsx`: RoadReportButton
- `components/ride/EmergencyT2.tsx`: EmergencyRowT2
- `components/ride/RideComms.tsx`: RideComms
- `components/ride/RiderAvatar.tsx`: RiderAvatar
- `components/skins/BuyConfirmSheet.tsx`: BuyConfirmSheet
- `components/skins/CelebrationSheet.tsx`: CelebrationSheet
- `components/skins/FounderGiftCard.tsx`: FounderGiftCard
- `components/skins/GiftCardSheet.tsx`: GiftCardSheet
- `components/skins/SkinArt.tsx`: SkinArt
- `components/skins/SkinCard.tsx`: SkinCard
- `components/skins/SkinDetailSheet.tsx`: SkinDetailSheet
- `components/skins/SkinMapPreview.tsx`: SkinMapPreview
- `components/t2/AddWidgetCard.tsx`: AddWidgetCard
- `components/t2/BecomeButton.tsx`: BecomeRiderButton
- `components/t2/BubbleSettingsT2.tsx`: BubbleSettingsT2
- `components/t2/CliqAliasCard.tsx`: CliqAliasCard
- `components/t2/DocumentRow.tsx`: DocumentRow
- `components/t2/PolicyConsentT2.tsx`: PolicyConsentT2
- `components/t2/RegisterTop.tsx`: RegisterTop
- `components/t2/TestMarket.tsx`: TestMarketAuto، TestMarketSection
- `components/t2/VerifyCode.tsx`: VerifyCode
- `components/ui/Button.tsx`: Button
- `components/ui/Feedback.tsx`: CenteredMessage، EmptyNote، ErrorNote، Spinner، SuccessNote
- `components/ui/Field.tsx`: Field
- `components/ui/LoadFailed.tsx`: LoadFailed
- `components/ui/Motion.tsx`: RouteTransition، Skeleton، Stagger، StaggerItem
- `components/vehicle/VehiclePickers.tsx`: VehicleMakeField، VehicleModelField، VehicleYearField
- `components/welcome/Welcome.tsx`: Welcome
- `lib/app-tour.tsx`: AppTour
- `lib/brand.tsx`: BrandProvider
- `lib/comms.tsx`: CommsProvider
- `lib/config.tsx`: ConfigProvider
- `lib/driver.tsx`: DriverProvider
- `lib/garage.tsx`: GarageProvider
- `lib/icon-set.tsx`: IconSetSwitch
- `lib/my-photo.tsx`: MyAvatarFace
- `lib/pay-return.tsx`: PayReturnLinks، PublicPayReturn
- `lib/reconsent-gate.tsx`: ReconsentGate
- `lib/ride.tsx`: RideProvider
- `lib/secure-screen.tsx`: SecureScreen
- `lib/session.tsx`: SessionProvider
- `lib/theme.tsx`: ThemeProvider
- `lib/update-gate.tsx`: UpdateGate
- `screens/CityAsk.tsx`: CityAskScreen
- `screens/Collect.tsx`: CollectScreen
- `screens/Home.tsx`: HomeScreen
- `screens/Missions.tsx`: MissionsScreen
- `screens/Pending.tsx`: PendingScreen
- `screens/PermissionsIntro.tsx`: PermissionsIntroScreen
- `screens/RateRider.tsx`: RateRiderScreen
- `screens/RestoreAccount.tsx`: RestoreAccountScreen
- `screens/Settings.tsx`: SettingsScreen
- `screens/SkinStore.tsx`: SkinStoreScreen
- `screens/Subscription.tsx`: ConfirmSubscriptionSheet، SubscriptionScreen
- `screens/Vehicle.tsx`: VehicleForm، VehicleScreen
- `screens/Wallet.tsx`: WalletScreen
- `screens/t2/CollectT2.tsx`: CollectT2Screen
- `screens/t2/CommitmentT2.tsx`: CommitmentCardT2
- `screens/t2/CommsT2.tsx`: CommsButtonsT2، CommsLayerT2
- `screens/t2/DestinationSearchT2.tsx`: DestinationSearchT2
- `screens/t2/EarningsDays.tsx`: EarningsDays
- `screens/t2/FeedbackT2.tsx`: FeedbackT2Screen
- `screens/t2/ForOtherT2.tsx`: PassengerRowT2، PayerNoteT2
- `screens/t2/GoalsT2.tsx`: GoalsT2
- `screens/t2/HomeT2.tsx`: HomeT2Screen
- `screens/t2/HourlyT2.tsx`: HourlyCashCardT2، HourlyMeterT2، HourlyPlanT2
- `screens/t2/LaunchT2.tsx`: LaunchCampaignT2
- `screens/t2/OfferDiscountsT2.tsx`: OfferDiscountsT2
- `screens/t2/OfferT2.tsx`: OfferT2
- `screens/t2/ParcelT2.tsx`: RecipientRowT2، RefuseParcelButtonT2، RefuseParcelSheetT2
- `screens/t2/ParcelsT2.tsx`: ParcelsT2Screen
- `screens/t2/PayDz.tsx`: BaridiMobDetails، GatewayDownNote، PaymentEmailNote، SupportLine
- `screens/t2/PendingT2.tsx`: PendingT2Screen
- `screens/t2/QualityT2.tsx`: QualityT2
- `screens/t2/RidePrefsT2.tsx`: RidePrefsT2
- `screens/t2/RideT2.tsx`: RideT2
- `screens/t2/SubscriptionCardT2.tsx`: SubscriptionCardT2
- `screens/t2/WeeklyDigestT2.tsx`: WeeklyDigestT2
- `screens/t2/WomenRideT2.tsx`: WomenModeChipT2، WomenOfferChipT2
- `screens/t2/YourCarT2.tsx`: YourCarT2
- `taxo2/Auth.tsx`: AuthAvatar، AuthBirth، AuthBlock، AuthChoice، AuthCode، AuthConditions، AuthConsent، AuthCountrySheet، AuthError، AuthInput، AuthKeypad، AuthOr، AuthPage، AuthPhone، AuthPlate، AuthSecret، AuthTitle، AuthTop، AuthTopV43، AuthWelcome، AuthWomenNote
- `taxo2/Celebrate.tsx`: Celebrate
- `taxo2/DateField.tsx`: DateField
- `taxo2/Edges.tsx`: ScreenEdges
- `taxo2/Flag.tsx`: Flag
- `taxo2/FloatBar.tsx`: FloatBar
- `taxo2/Fx.tsx`: FxSwatch
- `taxo2/Icon.tsx`: Icon
- `taxo2/Switch.tsx`: Switch
- `taxo2/ThemePicker.tsx`: ThemePicker
- `taxo2/W1.tsx`: WelcomeW1
- `taxo2/Wordmark.tsx`: Wordmark

### المزايا الأصليّة

**الأذونات**: ACCESS_BACKGROUND_LOCATION · ACCESS_COARSE_LOCATION · ACCESS_FINE_LOCATION · FOREGROUND_SERVICE · FOREGROUND_SERVICE_LOCATION · INTERNET · MANAGE_OWN_CALLS · MODIFY_AUDIO_SETTINGS · POST_NOTIFICATIONS · RECEIVE_BOOT_COMPLETED · RECORD_AUDIO · REQUEST_IGNORE_BATTERY_OPTIMIZATIONS · SYSTEM_ALERT_WINDOW · USE_FULL_SCREEN_INTENT · VIBRATE

**الروابطُ العميقة**: `taxo-driver://handoff` · `taxo-driver://pay` · `taxo-rider://handoff`

**الودجات**: tw_info_busy · tw_info_goal · tw_info_ride · tw_info_status · tw_info_subscription · widget_driver_info · widget_earnings_info

**قنواتُ الإشعار**: taxo.call · taxo.call.v2 · taxo.ended · taxo.general · taxo.general.beep · taxo.offer.labels · taxo.offer.presence · taxo.offer.session · taxo.offer.v2 · taxo.offer.v3 · taxo.offer.v3.quiet · taxo.online · taxo.payment · taxo.tone

| المكوّن | النوع | ما يسمعه |
|---|---|---|
| .OfferActivity | activity | — |
| .MainActivity | activity | MAIN، VIEW |
| .OnlineService | service | — |
| androidx.core.content.FileProvider | provider | — |
| .CallMessagingService | service | MESSAGING_EVENT |
| .CallDeclineReceiver | receiver | — |
| .OnlineTileService | service | QS_TILE |
| .EarningsWidget | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .DriverWidget | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .BubbleAlerts | receiver | BREAK_ALERT |
| .BootReceiver | receiver | BOOT_COMPLETED، MY_PACKAGE_REPLACED |
| .TaxoConnectionService | service | ConnectionService |
| .TaxoWidgets$Status | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Goal | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Subscription | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Busy | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .TaxoWidgets$Ride | receiver | APPWIDGET_UPDATE، LAUNCHER_CHANGED |
| .HmsPushService | service | MESSAGING_EVENT |
| .OfferProbe | receiver | SHOW_OFFER |

| الإضافة | النكهة | الوظائف |
|---|---|---|
| AppUpdate | gms | source، start |
| InAppReview | gms | request |
| SmsConsent | gms | listen، stop |
| AppUpdate | huawei | source، start |
| PushNotifications | huawei | register، unregister |
| HmsPush | huawei | getToken |
| InAppReview | huawei | request |
| SmsConsent | huawei | listen، stop |
| CallBridge | main | available، end، reportIncoming، setActive، startOutgoing |
| InstallReferrer | main | get |
| Launcher | main | consume، pinSupported، pinWidget، setPrefs، setShortcuts |
| MediaSave | main | save، share |
| NativeCrash | main | take |
| OfferAlert | main | hide، openAppSettings، requestFullScreenIntent، requestOverlay، ring، setLabels، setSession، setSilentRing، setTone، show، status، stopRing، testTone |
| OnlineService | main | degraded، signals، start، stop |
| Permissions | main | open، request، status |
| ScreenSecure | main | keepOn، set |
| SecureFlush | main | flush |
| SystemBars | main | setLight |
| TextZoom | main | set |

**إضافاتٌ جاهزة**: @aparajita/capacitor-biometric-auth · @aparajita/capacitor-secure-storage · @capacitor/android · @capacitor/app · @capacitor/app-launcher · @capacitor/core · @capacitor/geolocation · @capacitor/ios · @capacitor/push-notifications · @capacitor/share

### الأزرارُ والخاناتُ والمفاتيحُ والروابط (732)


**App.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى / — في Anonymous
- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /login — في Guarded
- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /register/documents — في DriverHome
- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى / — في App

**components/ActiveRide.tsx**

- زرّ: (بلا نصٍّ مكتوب) يفتح الملاحةَ إلى النقطة في تطبيق خرائطٍ خارجيّ — في ActiveRide، قرب «إلغاء الرحلة»
- زرّ: «استئناف / نقطة توقف» — في ActiveRide
- زرّ: (بلا نصٍّ مكتوب) يسجّل الوصول — في ActiveRide، قرب «إلغاء الرحلة»
- زرّ: (بلا نصٍّ مكتوب) زرُّ المرحلة التالية للرحلة — «وصلت» ثمّ «بدء» ثمّ «إنهاء»، أو «متابعة» بعد توقّف — في ActiveRide، قرب «إلغاء الرحلة»
- زرّ: «إلغاء الرحلة» — في ActiveRide
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «السبب» — في ActiveRide، قرب «تأكيد الإلغاء»
- زرّ: «تأكيد الإلغاء» — في ActiveRide
- زرّ: «تراجع» — في ActiveRide

**components/CliqClaimView.tsx**

- زرّ: «انسخ / انسخ حساب كليك / نُسخ» — في CliqClaimView
- زرّ: «انسخ المرجع / نُسخ» — في CliqClaimView
- زرّ: «تمّ الدفع» — في CliqClaimView

**components/CliqTransferSheet.tsx**

- زرّ: «لم تصلني» — في CliqTransferSheet
- زرّ: «وصلتني» — في CliqTransferSheet
- زرّ: «لاحقاً — تبقى في تفاصيل الرحلة» — في CliqTransferSheet

**components/DemoBanner.tsx**

- زرّ: «خروج» — في DemoBanner

**components/DisplaySettings.tsx**

- زرّ: (بلا نصٍّ مكتوب) يبدّل بين تشغيلٍ وإطفاء — في Row
- زرّ: «نص كبير» — في DisplaySettings
- زرّ: «تباين عالٍ» — في DisplaySettings

**components/FollowUs.tsx**

- زرّ: (بلا نصٍّ مكتوب) يفتح رابطاً خارج التطبيق — في FollowUs، قرب «تابعنا»

**components/GiftShortcut.tsx**

- زرّ: «نقاط الهدايا» — في GiftShortcut

**components/LocationHelpNotice.tsx**

- زرّ: «جارٍ تحديد موقعك…» — في LocationHelpNotice
- زرّ: (بلا نصٍّ مكتوب) يفتح إعداداتِ الموقع في الهاتف أو يطلب إذنَه — في LocationHelpNotice، قرب «جارٍ تحديد موقعك…»

**components/NotificationTones.tsx**

- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في NotificationTones، قرب «استمع إلى {0}»
- زرّ: «استمع إلى {0}» — في NotificationTones

**components/OfferSheet.tsx**

- زرّ: «قبول» — في OfferSheet
- زرّ: «رفض» — في OfferSheet

**components/PermissionHint.tsx**

- زرّ: «ليس الآن / متابعة» — في PermissionHint
- زرّ: «ليس الآن / متابعة» — في PermissionHint
- زرّ: «متابعة» — في PermissionHint
- زرّ: «ليس الآن» — في PermissionHint

**components/PermissionNotice.tsx**

- زرّ: «افتح الإعداد» — في NoticeRow

**components/PhonePendingNotice.tsx**

- رابط: «أكّده الآن» — في PhonePendingNotice ⇐ CONFIRM_PATH
- رابط: «أكّده الآن» — في PhonePendingNotice ⇐ CONFIRM_PATH

**components/ProfilePhoto.tsx**

- زرّ: «صورة الملف» — في ProfilePhoto
- خانة: (بلا نصٍّ مكتوب) يختار خياراً — في ProfilePhoto
- خانة: (بلا نصٍّ مكتوب) يختار خياراً — في ProfilePhoto
- زرّ: «اختيار من المعرض / التقاط صورة / تراجع» — في ProfilePhoto
- زرّ: «اختيار من المعرض / التقاط صورة / تراجع» — في ProfilePhoto
- زرّ: «التقاط صورة» — في ProfilePhoto
- زرّ: «اختيار من المعرض» — في ProfilePhoto
- زرّ: «تعديل» — في ProfilePhoto
- زرّ: «نعم، احذفها» — في ProfilePhoto
- زرّ: «تراجع» — في ProfilePhoto
- زرّ: «حذف» — في ProfilePhoto
- زرّ: (بلا نصٍّ مكتوب) يسحب الصورةَ داخل إطار القصّ ليختار الجزءَ الظاهر منها — في ProfilePhoto، قرب «إلغاء»
- خانة: «التكبير» — في ProfilePhoto
- زرّ: «جارٍ الحفظ… / حفظ» — في ProfilePhoto
- زرّ: «إلغاء» — في ProfilePhoto

**components/PushNotices.tsx**

- زرّ: «إغلاق» — في PushNotices

**components/RateCard.tsx**

- زرّ: «إغلاق» — في RateCard
- زرّ: «قيّم الآن» — في RateCard
- زرّ: «لاحقاً» — في RateCard
- زرّ: «لا تُظهرها مجدداً» — في RateCard

**components/StaleShellNotice.tsx**

- زرّ: «إغلاق» — في StaleShellNotice

**components/TripInvoiceButton.tsx**

- زرّ: (بلا نصٍّ مكتوب) ينزّل ملفّاً — في TripInvoiceButton
- زرّ: (بلا نصٍّ مكتوب) أيقونة receipt_long — ينزّل ملفّاً — في TripInvoiceButton

**components/WelcomeSheet.tsx**

- زرّ: (بلا نصٍّ مكتوب) يغلق أو يلغي — في WelcomeSheet، قرب «{0} بـ{1} {2}»

**components/WithdrawSheet.tsx**

- زرّ: «، ورصيدك / أو اكتب مبلغاً / إرسال الطلب» — في WithdrawSheet
- زرّ: «، ورصيدك / أو اكتب مبلغاً / إرسال الطلب» — في WithdrawSheet
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «المبلغ» — في WithdrawSheet، قرب «، ورصيدك»
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في WithdrawSheet، قرب «طريقة السحب»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رقم الحساب» — في WithdrawSheet، قرب «اسم صاحب الحساب»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «اسم صاحب الحساب» — في WithdrawSheet، قرب «اسم صاحب الحساب»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «اسم كليك» — في WithdrawSheet، قرب «اسم كليك المستعار»
- زرّ: «إرسال الطلب» — في WithdrawSheet
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في Quick

**components/WomenModeNotice.tsx**

- زرّ: «إغلاق» — في WomenModeNotice

**components/city/CityField.tsx**

- زرّ: «أعد المحاولة» — في CitiesUnavailable
- زرّ: «اختر مدينتك / جارٍ تحميل المدن… / نحدّد مدينتك من موقعك…» — في CityField
- زرّ: «إغلاق» — في CityList
- خانة: «ابحث عن مدينتك» — في CityList
- زرّ: (بلا نصٍّ مكتوب) أيقونة تأكيد — يختار خياراً — في CityList
- خانة: (بلا نصٍّ مكتوب) يختار خياراً — في CitySetting، قرب «المدينة»

**components/home/CaptainHome.tsx**

- زرّ: «غير متصل / متصل» — في CaptainHome
- زرّ: «الإشعارات» — في CaptainHome
- زرّ: «تبديل المظهر» — في CaptainHome
- زرّ: (بلا نصٍّ مكتوب) يبدّل بين تشغيلٍ وإطفاء — في CaptainHome، قرب «غير متصل»
- زرّ: «جدّد» — في CaptainHome
- زرّ: (بلا نصٍّ مكتوب) يفتح الشاشة /account/vehicle — في CaptainHome، قرب «{0}٪»

**components/home/MapCard.tsx**

- زرّ: «توسيع» — في MapCard
- زرّ: «إغلاق الخريطة» — في MapCard

**components/home/PromoBanners.tsx**

- زرّ: (بلا نصٍّ مكتوب) يفتح اللافتةَ — عرضَها أو رابطَها — في PromoBanners
- زرّ: «لافتة {0}» — في PromoBanners
- زرّ: (بلا نصٍّ مكتوب) يسحب لافتاتِ العروض يميناً ويساراً، واللمسةُ الواحدةُ تفتح اللافتة — في PromoBanners
- زرّ: (بلا نصٍّ مكتوب) يفتح اللافتةَ — عرضَها أو رابطَها — في PromoBanners

**components/home/ServiceTiles.tsx**

- زرّ: «جديد / قريباً» — في ServiceTiles

**components/map/MapView.tsx**

- زرّ: (بلا نصٍّ مكتوب) يبدّل وضعَ الخريطة بالتتابع (تتبّعُ السيّارة، الشمالُ للأعلى، حرّ) — في MapViewEngine، قرب «دقيقة»
- زرّ: (بلا نصٍّ مكتوب) يبدّل وضعَ الخريطة بالتتابع (تتبّعُ السيّارة، الشمالُ للأعلى، حرّ) — في MapViewEngine، قرب «دقيقة»

**components/map/RoadReportButton.tsx**

- زرّ: (بلا نصٍّ مكتوب) يرسل بلاغَ طريقٍ من نوعه (حادث، زحام، إغلاق…) — في RoadReportButton
- زرّ: «بلّغ عن الطريق» — في RoadReportButton

**components/ride/EmergencyT2.tsx**

- زرّ: «طوارئ» — في EmergencyRowT2
- زرّ: «نبّه فريق TAXO الآن / يُرسل…» — في EmergencyRowT2
- رابط: «اتّصل بالطوارئ» — في EmergencyRowT2 ⇐ `tel:${number}`

**components/ride/RiderAvatar.tsx**

- زرّ: «صورة الراكب» — في RiderAvatar
- زرّ: «إغلاق / بلّغ عن هذه الصورة / تأكيد البلاغ» — في RiderPhotoSheet
- زرّ: «إغلاق / بلّغ عن هذه الصورة / تأكيد البلاغ» — في RiderPhotoSheet
- زرّ: «تأكيد البلاغ» — في RiderPhotoSheet
- زرّ: «تراجع» — في RiderPhotoSheet
- زرّ: «بلّغ عن هذه الصورة» — في RiderPhotoSheet
- زرّ: «إغلاق» — في RiderPhotoSheet

**components/skins/BuyConfirmSheet.tsx**

- زرّ: «السعر / تأكيد شراء / تراجع» — في BuyConfirmSheet
- زرّ: «السعر / تأكيد شراء / تراجع» — في BuyConfirmSheet
- زرّ: «خصم من المحفظة» — في BuyConfirmSheet
- زرّ: «تراجع» — في BuyConfirmSheet

**components/skins/CelebrationSheet.tsx**

- زرّ: «فعّلها الآن» — في CelebrationSheet
- زرّ: «افتح مركباتي» — في CelebrationSheet

**components/skins/FounderGiftCard.tsx**

- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في FounderGiftCard، قرب «اختر اللون»
- زرّ: «رائع» — في FounderGiftCard
- زرّ: «مركباتي» — في FounderGiftCard
- زرّ: «استلم سيّارتك» — في FounderGiftCard
- زرّ: «لاحقاً» — في FounderGiftCard

**components/skins/GiftCardSheet.tsx**

- زرّ: «ركّبه الآن» — في GiftCardSheet
- زرّ: «استلم» — في GiftCardSheet

**components/skins/SkinCard.tsx**

- زرّ: «اقتنوها / في كراجك / قريباً للبيع» — في SkinCard

**components/skins/SkinDetailSheet.tsx**

- زرّ: «إغلاق / المتبقّي / المستوى المطلوب» — في SkinDetailSheet
- زرّ: «إغلاق / المتبقّي / المستوى المطلوب» — في SkinDetailSheet
- زرّ: «فعّلها / مفعَّلة الآن» — في SkinDetailSheet
- زرّ: «شراء بـ» — في SkinDetailSheet
- زرّ: «إغلاق» — في SkinDetailSheet

**components/t2/AddWidgetCard.tsx**

- زرّ: «أضف ودجت TAXO لشاشتك» — في AddWidgetCard
- زرّ: «أضف» — في AddWidgetCard
- زرّ: «إغلاق» — في AddWidgetCard

**components/t2/BecomeButton.tsx**

- زرّ: (بلا نصٍّ مكتوب) زرُّ التبديل بين التطبيقين — يفتح التطبيقَ الآخر بالحساب نفسِه، أو يبدأ إضافةَ الدور إن لم يكن له — في BecomeRiderButton

**components/t2/BubbleSettingsT2.tsx**

- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في Choice
- زرّ: (بلا نصٍّ مكتوب) يبدّل بين تشغيلٍ وإطفاء — في Switch
- زرّ: «التصاق بالحافة» — في BubbleSettingsT2
- خانة: «هدف اليوم» — في BubbleSettingsT2
- زرّ: «قبول ورفض بالصوت» — في BubbleSettingsT2

**components/t2/CliqAliasCard.tsx**

- زرّ: «أضف» — في CliqAliasCard
- زرّ: «ليس الآن» — في CliqAliasCard

**components/t2/DocumentRow.tsx**

- زرّ: «{0}٪ / أعد الرفع / قيد المراجعة» — في DocumentRow

**components/t2/PolicyConsentT2.tsx**

- زرّ: (بلا نصٍّ مكتوب) يؤشّر الموافقةَ على وثيقةٍ من وثائق الشروط أو يلغيها — في PolicyConsentT2

**components/t2/RegisterTop.tsx**

- زرّ: «رجوع» — في RegisterTop

**components/t2/TestMarket.tsx**

- زرّ: «حسابُ تجربة — تصل كلَّ سوقٍ ولو كان مغلقاً، ورصيدُه «رصيد تجريبي» لا يغادر المنصّة» — في TestMarketSection

**components/t2/VerifyCode.tsx**

- زرّ: «تعديل الرقم» — في VerifyCode
- نموذج: «إعادة إرسال الرمز / إعادة الإرسال خلال / جارٍ إرسال الرمز…» — في VerifyCode
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الرمز» — في VerifyCode، قرب «إعادة إرسال الرمز»
- زرّ: «إعادة إرسال الرمز» — في VerifyCode
- زرّ: (بلا نصٍّ مكتوب) يعيد إرسالَ رمز التحقّق بقناةٍ بديلة — في VerifyCode، قرب «لحظة…»

**components/ui/ErrorBoundary.tsx**

- زرّ: «أعد المحاولة» — في components/ui/ErrorBoundary.tsx
- زرّ: «العودة للرئيسية» — في components/ui/ErrorBoundary.tsx
- زرّ: «أرسل تقريراً» — في components/ui/ErrorBoundary.tsx
- خانة: «ماذا كنت تفعل حين توقفت الشاشة؟» — في components/ui/ErrorBoundary.tsx
- زرّ: «إرسال / يُرسل…» — في components/ui/ErrorBoundary.tsx

**components/ui/LoadFailed.tsx**

- زرّ: «أعد المحاولة» — في LoadFailed

**components/vehicle/VehiclePickers.tsx**

- زرّ: (بلا نصٍّ مكتوب) أيقونة فتح — يفتح نافذةً أو يُظهر تفصيلاً — في PickerButton
- زرّ: «إغلاق» — في Sheet
- خانة: (بلا نصٍّ مكتوب) يبحث بما يُكتب — في Sheet، قرب «إغلاق»
- زرّ: (بلا نصٍّ مكتوب) أيقونة تأكيد — يختار خياراً — في Row
- زرّ: «استعمل «{name}»» — في WriteIt
- زرّ: (بلا نصٍّ مكتوب) ينتقل إلى موضعٍ في القائمة — في VehicleMakeField، قرب «الفهرس»
- زرّ: (بلا نصٍّ مكتوب) يختار سنةَ الصنع ويغلق القائمة — في VehicleYearField، قرب «سنة الصنع»

**components/welcome/Welcome.tsx**

- زرّ: «إعادة المحاولة» — في BootWait

**lib/app-tour.tsx**

- زرّ: «تخطٍّ» — في AppTour
- زرّ: «السابق» — في AppTour
- زرّ: «ابدأ / التالي» — في AppTour

**lib/pay-return.tsx**

- رابط: «افتح تطبيق TAXO» — في PublicPayReturn ⇐ open

**lib/reconsent-gate.tsx**

- زرّ: «إخفاء النص الكامل / اقرأ النص الكامل» — في ReconsentGate
- زرّ: «أوافق» — في ReconsentGate
- زرّ: «لا أوافق — تسجيل الخروج» — في ReconsentGate

**lib/sofizpay-cvv.tsx**

- زرّ: «؟ / أين أجد CVV2؟» — في CheckoutFrameScreen
- زرّ: «لا تظهر صفحة الدفع؟ افتحها كاملةً» — في CheckoutFrameScreen
- زرّ: «3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف. / أين أجد CVV2؟ / فهمت» — في CheckoutFrameScreen
- زرّ: «3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف. / أين أجد CVV2؟ / فهمت» — في CheckoutFrameScreen
- زرّ: «فهمت» — في CheckoutFrameScreen

**lib/update-gate.tsx**

- رابط: «تحديث» — في Blocking ⇐ verdict.download_url ?? "#"
- رابط: «حدّث الآن» — في Notice ⇐ verdict.download_url ?? "#"
- زرّ: «لاحقاً» — في Notice

**screens/Account.tsx**

- زرّ: «سنة {0} / كابتن مؤسِّس» — في AccountScreen
- زرّ: «البطاقة والشهادة وملصق السيارة / بطاقة المؤسِّس» — في AccountScreen
- زرّ: «الاشتراك» — في AccountScreen
- زرّ: «المهامُّ والمكافآت» — في AccountScreen
- زرّ: «مهامّي ومستواي» — في AccountScreen
- زرّ: «ادعُ واربح» — في AccountScreen
- زرّ: «المركبة والمستندات» — في AccountScreen
- زرّ: «مركباتي» — في AccountScreen
- زرّ: «البطاقات المحفوظة» — في AccountScreen
- زرّ: «المستحقّات» — في AccountScreen
- زرّ: «حصّالتي» — في AccountScreen
- زرّ: «بيع بطاقات TAXO» — في AccountScreen
- زرّ: «السلفة» — في AccountScreen
- زرّ: «الإعدادات» — في AccountScreen
- زرّ: «أذونات الجهاز» — في AccountScreen
- زرّ: «سياسة الخصوصية / شروط الاستخدام» — في AccountScreen
- زرّ: «حول التطبيق والتراخيص» — في AccountScreen
- زرّ: «طلباتي» — في AccountScreen
- زرّ: «تواصل معنا على واتساب» — في AccountScreen
- زرّ: «أرسل ملاحظة» — في AccountScreen
- زرّ: «قيّم التطبيق» — في AccountScreen
- زرّ: «شاركنا ملاحظاتك» — في AccountScreen
- زرّ: «حذف الحساب» — في AccountScreen
- زرّ: «تسجيل الخروج» — في AccountScreen
- زرّ: «إنهاء كل الجلسات» — في SignOutEverywhereRow
- زرّ: «إنهاء كل الجلسات / تخرج من حسابك على كلِّ جهازٍ دخلتَ منه — وهذا منها — ولا تصل إشعاراتُ حسابك ولا طلباتُ الرح» — في SignOutEverywhereRow
- زرّ: «إنهاء كل الجلسات / تخرج من حسابك على كلِّ جهازٍ دخلتَ منه — وهذا منها — ولا تصل إشعاراتُ حسابك ولا طلباتُ الرح» — في SignOutEverywhereRow
- زرّ: «إنهاء كل الجلسات» — في SignOutEverywhereRow
- زرّ: «رجوع» — في SignOutEverywhereRow
- زرّ: (بلا نصٍّ مكتوب) صفٌّ في قائمة حساب الكابتن — يفتح صفحتَه — في Row

**screens/Advances.tsx**

- زرّ: «رجوع» — في AdvancesScreen
- زرّ: «سدّد الباقي من المحفظة» — في AdvancesScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «المبلغ» — في AdvancesScreen، قرب «المبلغ»
- زرّ: «اطلب السلفة» — في AdvancesScreen
- زرّ: «، ويبقى لك منها {0} {1} على الأقل. / أوافق — اطلب السلفة / المبلغ» — في AdvancesScreen
- زرّ: «، ويبقى لك منها {0} {1} على الأقل. / أوافق — اطلب السلفة / المبلغ» — في AdvancesScreen
- زرّ: «أوافق — اطلب السلفة» — في AdvancesScreen
- زرّ: «رجوع» — في AdvancesScreen

**screens/CardReturn.tsx**

- زرّ: «إلى الاشتراك» — في CardReturnScreen
- زرّ: «أعد الاستعلام» — في CardReturnScreen

**screens/Cards.tsx**

- زرّ: «رجوع» — في CardsScreen
- زرّ: «اجعلها افتراضية» — في CardsScreen
- زرّ: «حذف / حذف البطاقة •••• {0}» — في CardsScreen

**screens/CityAsk.tsx**

- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «المدينة» — في CityAskScreen، قرب «المدينة»
- زرّ: «حفظ / لحظة…» — في CityAskScreen
- زرّ: «لاحقاً» — في CityAskScreen

**screens/CliqSubscription.tsx**

- زرّ: «رجوع» — في CliqSubscriptionScreen

**screens/Collect.tsx**

- زرّ: «إنهاء / استلمت المبلغ كاش / وصلتني الحوالة» — في CollectScreen

**screens/Debt.tsx**

- زرّ: «الدفع بالعملات الرقمية» — في DebtScreen
- زرّ: «رجوع» — في DebtScreen
- زرّ: «سدّد كلَّه» — في DebtScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «المبلغ» — في DebtScreen، قرب «أقلُّ دفعٍ بالبطاقة {0} {1} — للمبالغ الأصغر ادفع بكليك.»
- زرّ: «الدفع بالبطاقة المصرفية» — في DebtScreen
- زرّ: «جارٍ… / سدّد الآن / سدّد بكليك» — في DebtScreen
- زرّ: «الدفع بالبطاقة المصرفية» — في DebtScreen
- زرّ: «افتح التفاصيل» — في DebtScreen

**screens/DebtCliq.tsx**

- زرّ: «رجوع» — في DebtCliqScreen

**screens/DeleteAccount.tsx**

- زرّ: «رجوع» — في DeleteAccountScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «كلمة التأكيد» — في DeleteAccountScreen
- زرّ: (بلا نصٍّ مكتوب) ينتقل إلى الخطوة التالية في حذف الحساب (الرصيد ثمّ التأكيد) — في DeleteAccountScreen
- زرّ: (بلا نصٍّ مكتوب) ينتقل إلى الخطوة التالية في حذف الحساب (الرصيد ثمّ التأكيد) — في DeleteAccountScreen
- زرّ: (بلا نصٍّ مكتوب) يحفظ أو يؤكّد — في DeleteAccountScreen
- زرّ: (بلا نصٍّ مكتوب) يرجع إلى الشاشة السابقة — في DeleteAccountScreen

**screens/Dispute.tsx**

- زرّ: «رجوع» — في DisputeScreen
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «السبب» — في DisputeScreen، قرب «سبب النزاع»
- خانة: «أضف تفصيلاً يساعد الإدارة…» — في DisputeScreen
- زرّ: «إرسال النزاع» — في DisputeScreen

**screens/Earnings.tsx**

- زرّ: «رجوع» — في EarningsScreen
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في EarningsScreen، قرب «الفترة»

**screens/Garage.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /account — في GarageScreen
- زرّ: «رجوع» — في GarageScreen
- زرّ: «متجر المركبات / مركباتٌ مميزةٌ ونادرةٌ وأسطورية» — في GarageScreen
- زرّ: «اشترك / بلا اشتراكٍ ساري لا تصلك طلبات ولا يراك أحد. اشترك لتستقبل الطلبات. / مركبتك لا تظهر على الخريطة» — في GarageScreen
- زرّ: «إصدارٌ سابق / في كراجك / مفعّلة» — في GarageScreen

**screens/Home.tsx**

- زرّ: «أستقبل ركاباً: / تغيير» — في HomeScreen

**screens/Login.tsx**

- زرّ: «رجوع» — في LoginScreen
- زرّ: «أضف ملفّ الكابتن إلى حسابي» — في LoginScreen
- نموذج: «أرسل رمز الدخول / أضف ملفّ الكابتن إلى حسابي / الدخول بحساب آخر» — في LoginScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رقم الهاتف» — في LoginScreen، قرب «رقم الهاتف»
- زرّ: «أضف ملفّ الكابتن إلى حسابي» — في LoginScreen
- زرّ: «الدخول بـ{0} / لحظة…» — في LoginScreen
- زرّ: «الدخول بحساب آخر» — في LoginScreen
- زرّ: «سجّل بياناتك، ثم مركبتك ووثائقك. / كابتن جديد؟» — في LoginScreen

**screens/Missions.tsx**

- زرّ: «رجوع» — في MissionsScreen

**screens/Pending.tsx**

- زرّ: «أعد رفع المستندات / أكمِل ما ينقص» — في PendingScreen
- زرّ: «تسجيل الخروج» — في PendingScreen

**screens/Permissions.tsx**

- زرّ: «رجوع» — في PermissionsScreen
- زرّ: «تفعيل» — في PermissionsScreen
- زرّ: «تفعيل» — في PermissionsScreen
- زرّ: «افتح صفحة التشغيل التلقائي» — في PermissionsScreen
- خانة: «نوع الهاتف» — في PermissionsScreen

**screens/PermissionsIntro.tsx**

- زرّ: «فتح الإعدادات» — في PermissionsIntroScreen
- زرّ: «لاحقاً / ليس الآن» — في PermissionsIntroScreen

**screens/RateRider.tsx**

- زرّ: «{0} نجوم» — في RateRiderScreen
- زرّ: «إرسال» — في RateRiderScreen
- زرّ: «تخطي» — في RateRiderScreen

**screens/Referrals.tsx**

- زرّ: «رجوع» — في ReferralsScreen
- زرّ: «شارك الرابط» — في ReferralsScreen
- زرّ: «انسخ / نُسخ» — في ReferralsScreen
- زرّ: «نزّل PDF» — في ReferralsScreen
- زرّ: «نزّل صورة» — في ReferralsScreen

**screens/Register.tsx**

- نموذج: «اختر تاريخ ميلادك. / اختر مدينتك من القائمة. / الاسم الكامل» — في RegisterScreen
- خانة: «الاسم الكامل» — في RegisterScreen
- خانة: «البريد الإلكتروني (اختياري)» — في RegisterScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «تاريخ الميلاد» — في RegisterScreen، قرب «اختر تاريخ ميلادك.»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «المدينة» — في RegisterScreen، قرب «اختر مدينتك من القائمة.»
- خانة: «رمز الدعوة (اختياري)» — في RegisterScreen
- مفتاح: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الموافقة على الشروط» — في RegisterScreen، قرب «اختر تاريخ ميلادك.»
- زرّ: «تسجيل الدخول» — في RegisterScreen
- نموذج: «ادخل بحسابي / رقم الهاتف / لحظة…» — في RegisterScreen
- زرّ: «ادخل بحسابي» — في RegisterScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رقم الهاتف» — في RegisterScreen، قرب «رقم الهاتف»
- رابط: «ادخل» — في RegisterScreen ⇐ /login

**screens/RegisterDocuments.tsx**

- زرّ: «أعد رفع «» — في RegisterDocumentsScreen
- زرّ: «إلغاء» — في RegisterDocumentsScreen
- خانة: «تنتهي في — {0}» — في RegisterDocumentsScreen
- خانة: (بلا نصٍّ مكتوب) يختار صورةَ الوثيقة أو يصوّرها لرفعها — في RegisterDocumentsScreen، قرب «أعد رفع «»
- نموذج: «التالي / الصانع / الطراز» — في RegisterDocumentsScreen
- خانة: (بلا نصٍّ مكتوب) يختار شركةَ صنع السيّارة، ويمسح الطرازَ إن تغيّرت الشركة — في RegisterDocumentsScreen، قرب «الصانع»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الطراز» — في RegisterDocumentsScreen، قرب «الطراز»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «سنة الصنع» — في RegisterDocumentsScreen، قرب «سنة الصنع»
- خانة: «مثال: أبيض» — في RegisterDocumentsScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رقم اللوحة» — في RegisterDocumentsScreen، قرب «رقم اللوحة»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «اسم كليك» — في RegisterDocumentsScreen، قرب «حساب CliQ للسحب»
- زرّ: «إرسال للمراجعة / لحظة…» — في RegisterDocumentsScreen

**screens/RestoreAccount.tsx**

- زرّ: (بلا نصٍّ مكتوب) أيقونة south_west — يفتح الشاشة /wallet — في RestoreAccountScreen
- زرّ: (بلا نصٍّ مكتوب) يستعيد الحسابَ المطلوبَ حذفُه — في RestoreAccountScreen
- زرّ: (بلا نصٍّ مكتوب) يخرج من الحساب — في RestoreAccountScreen

**screens/RideDetails.tsx**

- زرّ: «رجوع» — في RideDetailsScreen
- زرّ: «رجوع» — في RideDetailsScreen
- زرّ: «شكوى على هذه الرحلة» — في RideDetailsScreen
- زرّ: «استلمت المبلغ كاش» — في RideDetailsScreen
- زرّ: «لم تصلني» — في RideDetailsScreen
- زرّ: «وصلتني» — في RideDetailsScreen

**screens/Rides.tsx**

- زرّ: «رجوع» — في RidesScreen
- زرّ: «عرض المزيد» — في RidesScreen
- زرّ: «استلمتَ المبلغ كاش؟ أكّد استلامه / الوجهة / بانتظار تأكيدك» — في RideCard

**screens/Settings.tsx**

- زرّ: «رجوع» — في SettingsScreen
- زرّ: «الدخول بـ{0}» — في SettingsScreen
- زرّ: «أصوات التطبيق» — في SettingsScreen
- زرّ: «أصوات الرحلة والإشعارات» — في SettingsScreen
- زرّ: «نغمة الطلب الوارد» — في SettingsScreen
- زرّ: «إرسال تقارير الأعطال» — في SettingsScreen
- زرّ: «إشعارات العروض والحملات / إطفاؤها لا يمنع إشعارات الطلبات والرحلات إطلاقاً» — في SettingsScreen
- زرّ: «المظهر / ليلي / نهاري» — في SettingsScreen
- زرّ: «السِمة الوردية / هوية خدمة التوصيل النسائي. أطفئيها متى شئتِ — الشاشة يراها من حولك.» — في SettingsScreen
- زرّ: (بلا نصٍّ مكتوب) يحفظ تفضيلَ الركّاب الذين يستقبل الكابتنُ طلباتِهم — في SettingsScreen، قرب «الجميع»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «اسم كليك» — في SettingsScreen، قرب «اسم كليك المستعار»
- زرّ: «حفظ» — في SettingsScreen
- زرّ: (بلا نصٍّ مكتوب) يبدّل بين تشغيلٍ وإطفاء — في SoundToggle

**screens/SkinStore.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /account — في SkinStoreScreen
- زرّ: «رجوع» — في SkinStoreScreen

**screens/Subscription.tsx**

- زرّ: «رجوع» — في SubscriptionScreen
- زرّ: «التجديد التلقائي / يُخصم ثمنُ خطتك من محفظتك قبل الانتهاء بيوم. لا يقع بلا رصيدٍ كافٍ، ونُخبرك إن تعذّر.» — في SubscriptionScreen
- زرّ: «» من قبل / استفدتَ من « / خطتك الحالية» — في SubscriptionScreen
- زرّ: «الدفع بالعملات الرقمية» — في ConfirmSubscriptionSheet
- زرّ: «اشحن الفرق {0} {1} / الدفع بالبطاقة المصرفية / الدفع بالبطاقة غير متاح بعد — لم يُفعَّل عقد المزوّد.» — في ConfirmSubscriptionSheet
- زرّ: «اشحن الفرق {0} {1} / الدفع بالبطاقة المصرفية / الدفع بالبطاقة غير متاح بعد — لم يُفعَّل عقد المزوّد.» — في ConfirmSubscriptionSheet
- زرّ: «اشحن الفرق {0} {1}» — في ConfirmSubscriptionSheet
- زرّ: «الدفع بالبطاقة المصرفية» — في ConfirmSubscriptionSheet
- زرّ: «من رصيد الاشتراك ({0})» — في ConfirmSubscriptionSheet
- زرّ: «خصم من المحفظة» — في ConfirmSubscriptionSheet
- زرّ: «الدفع بالبطاقة المصرفية» — في ConfirmSubscriptionSheet
- زرّ: «الدفع ببطاقة» — في ConfirmSubscriptionSheet
- زرّ: «الدفع بتحويلٍ أو نقداً» — في ConfirmSubscriptionSheet
- زرّ: «الدفع بكليك» — في ConfirmSubscriptionSheet
- زرّ: «تراجع» — في ConfirmSubscriptionSheet

**screens/Vehicle.tsx**

- زرّ: «رجوع» — في VehicleScreen
- زرّ: «تعديل بيانات المركبة» — في VehicleScreen
- خانة: (بلا نصٍّ مكتوب) يختار خياراً — في DocumentRow، قرب «ارفع صورة»
- زرّ: «ارفع صورة / استبدال الملف» — في DocumentRow
- خانة: (بلا نصٍّ مكتوب) يكتب خانةً من بيانات المركبة (اللوحة أو اللون) — في VehicleForm
- خانة: (بلا نصٍّ مكتوب) يختار شركةَ صنع السيّارة، ويمسح الطرازَ إن تغيّرت — في VehicleForm، قرب «الصنع»
- خانة: (بلا نصٍّ مكتوب) يختار طرازَ السيّارة — في VehicleForm، قرب «الطراز»
- خانة: (بلا نصٍّ مكتوب) يختار سنةَ الصنع — في VehicleForm، قرب «سنة الصنع»
- زرّ: «حفظ» — في VehicleForm
- زرّ: «إلغاء» — في VehicleForm

**screens/Wallet.tsx**

- زرّ: «أرباحي» — في WalletScreen
- زرّ: «طلبات السحب» — في WalletScreen
- زرّ: «طلب سحب» — في WalletScreen
- زرّ: «عرض المزيد» — في WalletScreen

**screens/Withdrawals.tsx**

- زرّ: «رجوع» — في WithdrawalsScreen
- زرّ: «عرض المزيد» — في WithdrawalsScreen

**screens/t2/CaptainCardsT2.tsx**

- زرّ: «رجوع» — في CaptainCardsT2Screen
- زرّ: «تم» — في CaptainCardsT2Screen
- زرّ: «تدفع {0} {1}» — في CaptainCardsT2Screen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «العدد» — في CaptainCardsT2Screen، قرب «اشترِ البطاقات»
- زرّ: «اشترِ البطاقات / جارٍ…» — في CaptainCardsT2Screen
- زرّ: «افتح للبيع» — في CaptainCardsT2Screen

**screens/t2/CardPassT2.tsx**

- زرّ: «رجوع» — في CardPassT2Screen
- زرّ: «دخول» — في CardPassT2Screen
- زرّ: (بلا نصٍّ مكتوب) يختار باقةَ الاشتراك التي تُدفع ببطاقة TAXO — في CardPassT2Screen
- زرّ: «اختر الباقة / تابع إلى صفحة البطاقة / جارٍ…» — في CardPassT2Screen

**screens/t2/CardPayT2.tsx**

- زرّ: «رجوع» — في CardPayT2Screen
- زرّ: «تابع إلى صفحة البطاقة / تابع إلى صفحة الدفع / جارٍ…» — في CardPayT2Screen
- زرّ: «تراجع» — في CardPayT2Screen
- زرّ: «الشروط والسياسات» — في CardPayT2Screen

**screens/t2/CardRedeemT2.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /wallet/card — في RedeemLink
- زرّ: «رجوع» — في CardRedeemT2Screen
- زرّ: «إلى المحفظة» — في CardRedeemT2Screen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الرمز» — في CardRedeemT2Screen، قرب «أُضيف»
- زرّ: «اشحن / يُشحن…» — في CardRedeemT2Screen
- خانة: (بلا نصٍّ مكتوب) يختار صورةَ رمز QR من الهاتف لقراءة رمز البطاقة — في CardRedeemT2Screen، قرب «امسح رمز QR»

**screens/t2/CollectT2.tsx**

- زرّ: «{0} نجوم» — في CollectT2Screen
- خانة: «ملاحظة للدعم (اختياري)» — في CollectT2Screen
- زرّ: «أرسل البلاغ للدعم» — في CollectT2Screen
- زرّ: «لم أستلم المبلغ» — في CollectT2Screen
- زرّ: «إرسال التقييم / إنهاء / تم الاستلام» — في CollectT2Screen

**screens/t2/CommitmentT2.tsx**

- زرّ: «حوّل {0} إلى رصيد اشتراك» — في CommitmentCardT2
- زرّ: «إخفاء القواعد / القواعد» — في CommitmentCardT2

**screens/t2/CommsT2.tsx**

- زرّ: «{0} غير مقروءة / رسالة» — في CommsButtonsT2
- زرّ: «اتصال» — في CommsButtonsT2
- زرّ: «إرسال / إغلاق / اتصال» — في ChatSheetT2
- زرّ: «إرسال / إغلاق / اتصال» — في ChatSheetT2
- زرّ: «إغلاق» — في ChatSheetT2
- زرّ: «اتصال» — في ChatSheetT2
- نموذج: «إرسال / اكتب رسالة… / الرسالة» — في ChatSheetT2
- خانة: «اكتب رسالة… / الرسالة» — في ChatSheetT2
- زرّ: (بلا نصٍّ مكتوب) ضغطةٌ مطوّلةٌ على رسالةٍ في محادثة الرحلة تفتح «بلّغ عن الرسالة» — في Bubble، قرب «· قُرئت»
- زرّ: «أبلغ / أبلغ عن الرسالة / السبب» — في ReportSheetT2
- زرّ: «أبلغ / أبلغ عن الرسالة / السبب» — في ReportSheetT2
- زرّ: «تمّ» — في ReportSheetT2
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «السبب» — في ReportSheetT2، قرب «السبب»
- خانة: «سطرٌ يوضّح ما وقع (اختياريّ) / ملاحظة» — في ReportSheetT2
- زرّ: «أبلغ» — في ReportSheetT2
- زرّ: «تراجع» — في ReportSheetT2
- زرّ: «تصغير» — في CallScreenT2
- زرّ: «إلغاء» — في CallScreenT2
- زرّ: «متابعة» — في CallScreenT2
- زرّ: «رفض» — في CallScreenT2
- زرّ: «ردّ» — في CallScreenT2
- زرّ: «كتم» — في CallScreenT2
- زرّ: «مكبّر الصوت» — في CallScreenT2
- زرّ: «إنهاء» — في CallScreenT2
- زرّ: «رسالة» — في CallScreenT2
- زرّ: «راسِله بدلاً من ذلك» — في CallScreenT2
- زرّ: «أعد المحاولة» — في CallScreenT2
- زرّ: «إغلاق» — في CallScreenT2
- زرّ: «مسجَّلة» — في CallStripT2
- زرّ: «إنهاء» — في CallStripT2

**screens/t2/CommutesT2.tsx**

- زرّ: «رجوع» — في CommutesT2Screen
- زرّ: «اعتذر عن المشوار / نرسل…» — في CommutesT2Screen
- زرّ: «اعتمد المشوار / نرسل…» — في CommutesT2Screen

**screens/t2/DestinationSearchT2.tsx**

- زرّ: «إغلاق» — في DestinationSearchT2
- خانة: «ابحث عن وجهتك» — في DestinationSearchT2
- زرّ: «امسح البحث» — في DestinationSearchT2
- زرّ: «احذف من الأخيرة» — في DestinationSearchT2
- زرّ: «أعد المحاولة» — في DestinationSearchT2
- زرّ: «حدّد على الخريطة» — في DestinationSearchT2
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في ResultRow

**screens/t2/FeedbackT2.tsx**

- زرّ: «رجوع» — في FeedbackT2Screen
- زرّ: «أرسل ملاحظةً أخرى» — في FeedbackT2Screen
- خانة: «ما الذي حدث؟ ما الذي توقّعتَه؟ / ملاحظتك» — في FeedbackT2Screen
- خانة: (بلا نصٍّ مكتوب) يختار ملفّاً أو يصوّر — في FeedbackT2Screen، قرب «أرفق صورة شاشة (اختياري)»
- زرّ: «أزل الصورة» — في FeedbackT2Screen
- زرّ: «أرفق صورة شاشة (اختياري)» — في FeedbackT2Screen
- زرّ: «أرسل / يُرسل… {0}٪» — في FeedbackT2Screen

**screens/t2/ForOtherT2.tsx**

- رابط: «اتصل بالراكب» — في PassengerRowT2 ⇐ `tel:${ride.passenger_phone}`

**screens/t2/FounderT2.tsx**

- زرّ: «رجوع» — في FounderBack
- زرّ: (بلا نصٍّ مكتوب) ينتقل إلى موضعٍ في القائمة — في FounderScreen، قرب «جارٍ التحميل»
- زرّ: «حفظ» — في FounderScreen
- زرّ: «مشاركة» — في FounderScreen
- زرّ: «اظهر في جدار المؤسّسين» — في FounderScreen

**screens/t2/GiftPointsT2.tsx**

- زرّ: «رجوع» — في GiftPointsT2
- زرّ: «أعد المحاولة» — في GiftPointsT2
- زرّ: «المتجر / نقاطي / هداياي» — في GiftPointsT2
- زرّ: «سجلّ النقاط» — في Balance
- زرّ: «استبدل» — في ItemState
- زرّ: «نقطة» — في ProductCard
- زرّ: «نقطة» — في CardTile
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «قسم المتجر» — في StoreTab، قرب «أقسام المتجر»
- زرّ: «إغلاق / الصورة مكبّرة» — في Zoom
- زرّ: «إغلاق» — في Zoom
- زرّ: «كبّر الصورة {0}» — في ProductView
- زرّ: «الصورة {0}» — في ProductView
- زرّ: «استبدل بـ{0}» — في ProductView
- زرّ: «تصفّح متجر الهدايا» — في PointsTab
- زرّ: «افتح ادعُ واربح» — في PointsTab
- زرّ: «تأكيد» — في Confirm
- زرّ: «رجوع» — في Confirm
- زرّ: «أظهر الرمز» — في GiftRow
- زرّ: «اشحن محفظتي الآن» — في GiftRow
- زرّ: «أرسلها هديةً لصديق» — في GiftRow

**screens/t2/GuaranteesT2.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى / — في GuaranteesT2Screen
- زرّ: «رجوع» — في GuaranteesT2Screen
- زرّ: «اقبل الحجز / نرسل…» — في GuaranteesT2Screen
- زرّ: «أكّد: في الطريق / نرسل…» — في Upcoming
- زرّ: «اعتذر» — في Upcoming

**screens/t2/HomeT2.tsx**

- زرّ: «الوضع الليلي / الوضع النهاري» — في HomeT2Screen
- زرّ: «الإشعارات» — في HomeT2Screen
- زرّ: «أستقبل ركاباً: / تغيير» — في HomeT2Screen
- زرّ: «إغلاق الخريطة / توسيع» — في HomeT2Screen
- زرّ: «طبقة الزحام» — في HomeT2Screen
- زرّ: «خريطة الطلب» — في HomeT2Screen
- زرّ: «ابحث عن وجهتك» — في HomeT2Screen
- زرّ: (بلا نصٍّ مكتوب) يبدّل بين تشغيلٍ وإطفاء — في HomeT2Screen، قرب «إغلاق الخريطة»
- زرّ: «جدّد» — في HomeT2Screen
- زرّ: (بلا نصٍّ مكتوب) أيقونة سهم — يفتح الشاشة /account/vehicle — في HomeT2Screen، قرب «جدّد»
- زرّ: «افتح في الملاحة» — في TapCard
- زرّ: «اجعلها وجهتي» — في TapCard
- زرّ: «إغلاق» — في TapCard
- زرّ: «{0}{1}، {2} / ، {0}» — في GoPill
- زرّ: (بلا نصٍّ مكتوب) أيقونة event_repeat وسهم — يفتح نافذةً أو يُظهر تفصيلاً — في CommuteEntryRow
- زرّ: «بين المدن» — في IntercityEntryRow
- زرّ: «إلغاء وجهتي» — في DestinationRow
- زرّ: (بلا نصٍّ مكتوب) أيقونة سهم — يفتح نافذةً أو يُظهر تفصيلاً — في GuaranteeEntryRow
- زرّ: «كل الخدمات» — في Services

**screens/t2/HourlyT2.tsx**

- زرّ: «استلمتُ» — في HourlyCashCardT2

**screens/t2/IntercityT2.tsx**

- زرّ: «رجوع» — في IntercityT2Screen
- زرّ: «{0}: أقل» — في Stepper
- زرّ: «{0}: أكثر» — في Stepper
- زرّ: «إلى / للسيارة / للمقعد ·» — في PostForm
- خانة: «موعد الانطلاق» — في PostForm
- خانة: «المقاعد» — في PostForm
- خانة: «أقلُّ عددٍ أنطلق به» — في PostForm
- زرّ: «أعلن الرحلة / نرسل…» — في PostForm
- زرّ: «نعم، ألغِها» — في TripCard
- زرّ: «تراجع» — في TripCard
- زرّ: «انطلقتُ / نرسل…» — في TripCard
- زرّ: «ألغِ الرحلة» — في TripCard
- زرّ: «نرسل… / وصلتُ — أنهِ الرحلة» — في TripCard
- رابط: «اتصل بـ{0}» — في TripCard ⇐ `tel:${person.phone}`

**screens/t2/LaunchT2.tsx**

- زرّ: «إغلاق» — في LaunchCampaignT2
- زرّ: «قرأتُ وأوافق» — في LaunchCampaignT2

**screens/t2/LedgerT2.tsx**

- زرّ: «رجوع» — في LedgerT2Screen
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «جهة الحركات» — في LedgerT2Screen، قرب «الحركات»
- زرّ: «عرض المزيد» — في LedgerT2Screen

**screens/t2/LicensesT2.tsx**

- زرّ: «رجوع» — في LicensesT2Screen
- زرّ: (بلا نصٍّ مكتوب) يفتح رخصةَ مصدر الخريطة خارج التطبيق — في LicensesT2Screen، قرب «بياناتُ الخرائط والبحث»

**screens/t2/NotificationsT2.tsx**

- زرّ: «رجوع» — في NotificationsT2Screen
- زرّ: «قراءة الكل» — في NotificationsT2Screen
- زرّ: «غير مقروء» — في NotificationsT2Screen
- زرّ: «عرض المزيد» — في NotificationsT2Screen

**screens/t2/OfferT2.tsx**

- خانة: «عرضك في التفاوض» — في OfferT2
- زرّ: «أرسل عرضي» — في OfferT2
- زرّ: «اسحب عرضي / رفض» — في OfferT2
- زرّ: «عرض آخر» — في OfferT2
- زرّ: «قبول / قبول بسعره» — في OfferT2

**screens/t2/OffersT2.tsx**

- زرّ: «رجوع» — في OffersT2Screen
- زرّ: «أوافق على الظهور في لك اليوم» — في OffersT2Screen

**screens/t2/ParcelT2.tsx**

- رابط: «اتصل بالمستلم / اتصل بمن يسلّمك الغرض» — في RecipientRowT2 ⇐ `tel:${ride.recipient_phone}`
- زرّ: «ارفض الطرد / ارفض الغرض» — في RefuseParcelButtonT2
- زرّ: «نعم، ارفض الطرد / نعم، ارفض الغرض» — في RefuseParcelSheetT2
- زرّ: «تراجع» — في RefuseParcelSheetT2

**screens/t2/ParcelsT2.tsx**

- زرّ: «رجوع» — في ParcelsT2Screen
- زرّ: «أحضر غرضي · / طرد» — في ParcelsT2Screen

**screens/t2/PayDz.tsx**

- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «البريد» — في PaymentEmailNote، قرب «احفظ وتابع الدفع»
- زرّ: «احفظ وتابع الدفع» — في PaymentEmailNote
- زرّ: «نسخ {0}» — في CopyRow
- زرّ: «أعد المحاولة» — في GatewayDownNote
- زرّ: «ادفع بتحويل BaridiMob» — في GatewayDownNote
- زرّ: «الدعم» — في SupportLine

**screens/t2/PayRequestT2.tsx**

- زرّ: «رجوع» — في PayRequestT2Screen
- زرّ: «إلى المحفظة» — في PayRequestT2Screen
- زرّ: «أكمل الدفع / يُفتح…» — في PayRequestT2Screen
- زرّ: «ألغِها» — في PayRequestT2Screen
- زرّ: «لديك بطاقة TAXO؟ أدخل رمزها» — في PayRequestT2Screen
- زرّ: «ادفع ثمّ يُضاف بعد المراجعة / بطاقة الذهبية أو CIB على صفحة {0} الآمنة — يُضاف فورَ تأكيده / بطاقة الذهبية أو » — في PayRequestT2Screen
- زرّ: «نسخ الرقم» — في PayRequestT2Screen
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «المبلغ» — في PayRequestT2Screen، قرب «اختر مبلغ الشحن»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «المبلغ» — في PayRequestT2Screen، قرب «المبلغ (»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «رقم الحوالة» — في PayRequestT2Screen، قرب «الإيصال مرفق»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «تاريخ التحويل» — في PayRequestT2Screen، قرب «الإيصال مرفق»
- خانة: (بلا نصٍّ مكتوب) يختار ملفّاً أو يصوّر — في PayRequestT2Screen، قرب «الإيصال مرفق»
- زرّ: «ادفع {0} عبر {1}» — في PayRequestT2Screen
- زرّ: «رجوع» — في PayRequestT2Screen
- زرّ: «أرسل للمراجعة / ادفع عبر {0} / يُرسل…» — في PayRequestT2Screen
- رابط: (بلا نصٍّ مكتوب) يفتح /account/feedback — في PayRequestT2Screen

**screens/t2/PayReturnT2.tsx**

- زرّ: «رجوع» — في PayReturnT2Screen
- زرّ: «تحقّق الآن / يُسأل…» — في PayReturnT2Screen
- زرّ: «جارٍ… / لم أدفع — ألغِ هذه الدفعة» — في PayReturnT2Screen
- زرّ: «حاول مرّةً أخرى» — في PayReturnT2Screen
- زرّ: «إلى اشتراكي / إلى المحفظة» — في PayReturnT2Screen
- رابط: (بلا نصٍّ مكتوب) يفتح /account/feedback — في PayReturnT2Screen، قرب «أُضيف {0} {1} إلى محفظتك.»

**screens/t2/PendingT2.tsx**

- زرّ: «عرض الباقات» — في PendingT2Screen
- زرّ: «أعد رفع «{0}»» — في PendingT2Screen
- زرّ: «أعد رفع المستندات / أكمِل ما ينقص» — في PendingT2Screen
- زرّ: «تسجيل الخروج» — في PendingT2Screen

**screens/t2/PlansPreviewT2.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /subscription — في PlansPreviewT2Screen
- زرّ: «رجوع» — في PlansPreviewT2Screen
- زرّ: «أعد المحاولة» — في PlansPreviewT2Screen

**screens/t2/RideT2.tsx**

- زرّ: «فتح في الملاحة» — في RideT2
- زرّ: «فتح في الملاحة» — في RideT2
- زرّ: «استئناف / نقطة توقف» — في RideT2
- زرّ: «آخر رحلة ✓ — سأخرج من الاستقبال بعدها / هذه آخر رحلة» — في RideT2
- زرّ: (بلا نصٍّ مكتوب) يسجّل الوصول — في RideT2، قرب «آخر رحلة ✓ — سأخرج من الاستقبال بعدها»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الرمز» — في RideT2، قرب «آخر رحلة ✓ — سأخرج من الاستقبال بعدها»
- زرّ: (بلا نصٍّ مكتوب) زرُّ المرحلة التالية للرحلة — «وصلت» ثمّ «بدء» ثمّ «إنهاء»، أو «متابعة» بعد توقّف — في RideT2، قرب «آخر رحلة ✓ — سأخرج من الاستقبال بعدها»
- زرّ: «إلغاء الرحلة» — في RideT2
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «السبب» — في RideT2، قرب «تأكيد الإلغاء»
- زرّ: «تأكيد الإلغاء» — في RideT2
- زرّ: «تراجع» — في RideT2
- خانة: «رمز الرحلة» — في RideCodeT2
- زرّ: (بلا نصٍّ مكتوب) يطوي لوحَ الرحلة إلى الأسفل لتُرى الخريطة — في SwipeToFinish

**screens/t2/SavingsT2.tsx**

- زرّ: «رجوع» — في SavingsScreen
- زرّ: «رجوع» — في SavingsScreen
- زرّ: «جمّد» — في SavingsScreen
- زرّ: «ليس الآن» — في SavingsScreen
- زرّ: «بطاقة الأسبوع» — في SavingsScreen
- زرّ: «جمّد» — في SavingsScreen
- زرّ: «فكّ» — في SavingsScreen
- زرّ: «حالة واتساب» — في SavingsScreen
- زرّ: «أرشفة الهدف» — في SavingsScreen
- زرّ: «هدف جديد» — في SavingsScreen
- زرّ: «تمّ» — في SavingsScreen
- زرّ: «أضف تذكيراً: زيت · فحص · ترخيص» — في SavingsScreen
- مفتاح: (بلا نصٍّ مكتوب) يشغّل أو يطفئ «اقترح عليّ التجميد بعد كلِّ رحلة» — في SavingsScreen، قرب «اقترح عليّ التجميد بعد الرحلات»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «المبلغ» — في SavingsScreen، قرب «أضف الهدف»
- زرّ: «جمّد الآن / فكّ الآن» — في SavingsScreen
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الاسم» — في SavingsScreen، قرب «أضف الهدف»
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «الأيقونة» — في SavingsScreen، قرب «أيقونة»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «المبلغ المستهدف» — في SavingsScreen، قرب «أضف الهدف»
- زرّ: «أضف الهدف» — في SavingsScreen
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في SavingsScreen، قرب «النوع»
- خانة: «الموعد» — في SavingsScreen
- زرّ: «احفظ التذكير» — في SavingsScreen
- زرّ: «إلغاء» — في SavingsScreen
- زرّ: «شارك في حالة واتساب» — في SavingsScreen
- زرّ: «إغلاق» — في SavingsScreen
- زرّ: «احفظ الصورة بلقطة شاشة، ثم شاركها في حالة واتساب. / الصورة» — في SavingsScreen

**screens/t2/ServiceRouteT2.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى DRIVER_SERVICE_TARGETS[service] ?? "/services" — في ServiceRouteT2

**screens/t2/ServicesT2.tsx**

- زرّ: «{0} — وثائق تحتاج انتباهك» — في ServiceGrid
- زرّ: (بلا نصٍّ مكتوب) بلاطةُ خدمةٍ لم تُفتح بعد — تُظهر «قريباً» — في ServiceGrid
- زرّ: «رجوع» — في ServicesT2Screen

**screens/t2/SettingsT2.tsx**

- زرّ: «رنين الطلب حتى في الوضع الصامت» — في SilentRingRows
- زرّ: «جرّب النغمة» — في SilentRingRows
- زرّ: «استقبل طلبات {0} أيضاً» — في ServesLowerRows
- زرّ: (بلا نصٍّ مكتوب) يبدّل بين تشغيلٍ وإطفاء — في Toggle
- زرّ: «رجوع» — في SettingsT2Screen
- زرّ: «قبول تلقائي للطلبات القريبة» — في SettingsT2Screen
- زرّ: «طلبات المطار» — في SettingsT2Screen
- زرّ: (بلا نصٍّ مكتوب) يحفظ تفضيلَ الركّاب الذين يستقبل الكابتنُ طلباتِهم — في SettingsT2Screen، قرب «الجميع»
- زرّ: «نغمة الطلب الوارد» — في SettingsT2Screen
- زرّ: «انطق الطلب» — في SettingsT2Screen
- زرّ: «تطبيق الملاحة» — في SettingsT2Screen
- زرّ: «كما اليوم — يسألك الهاتف» — في SettingsT2Screen
- زرّ: «صوت الإرشاد» — في SettingsT2Screen
- زرّ: «أصوات التطبيق» — في SettingsT2Screen
- زرّ: «أصوات الرحلة والإشعارات» — في SettingsT2Screen
- زرّ: «إشعارات العروض والحملات» — في SettingsT2Screen
- خانة: «المظهر» — في SettingsT2Screen
- زرّ: «السِمة الوردية» — في SettingsT2Screen
- زرّ: «اللغة» — في SettingsT2Screen
- خانة: «اسم كليك المستعار» — في SettingsT2Screen
- زرّ: «حفظ» — في SettingsT2Screen
- زرّ: «الدخول بـ{0}» — في SettingsT2Screen
- زرّ: «جولة في التطبيق» — في SettingsT2Screen
- زرّ: «شارك التطبيق» — في SettingsT2Screen
- زرّ: «إرسال تقارير الأعطال» — في SettingsT2Screen

**screens/t2/ShareFeedbackT2.tsx**

- زرّ: «رجوع» — في ShareFeedbackT2Screen
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في ShareFeedbackT2Screen، قرب «نوع الملاحظة»
- خانة: «احكيلنا شو صار أو شو بتقترح…» — في ShareFeedbackT2Screen
- زرّ: «أرسل / يُرسل…» — في ShareFeedbackT2Screen
- زرّ: «ملاحظاتي» — في ShareFeedbackT2Screen
- زرّ: «رجوع» — في MyFeedbackT2Screen

**screens/t2/SkinStoreT2.tsx**

- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /account — في SkinStoreT2Screen
- زرّ: «رجوع» — في SkinStoreT2Screen
- زرّ: «التأثيرات / المركبات / قريباً» — في SkinStoreT2Screen
- زرّ: «تفاصيل {0} / هكذا يراك الراكب» — في SkinStoreT2Screen
- زرّ: «الكل / مملوكة» — في SkinStoreT2Screen
- زرّ: «ركّبه الآن» — في SkinStoreT2Screen
- زرّ: «فعّلها الآن» — في SkinStoreT2Screen
- زرّ: «تصفّح المتجر» — في SkinStoreT2Screen
- زرّ: «تفعيل» — في SkinStoreT2Screen
- زرّ: «قريباً للبيع / مركَّب / مفعّلة» — في SkinStoreT2Screen
- زرّ: «شراء» — في SkinStoreT2Screen
- زرّ: «انزعه / ركّبه» — في SkinStoreT2Screen
- زرّ: «شراء» — في SkinStoreT2Screen
- زرّ: «تفعيل» — في SkinStoreT2Screen
- زرّ: «مركباتي» — في SkinStoreT2Screen
- زرّ: «شحن المحفظة» — في SkinStoreT2Screen

**screens/t2/SubscriptionCardT2.tsx**

- زرّ: «اشتراكك دائم · سفير TAXO / اشتراكك ساري / اعرف الخطط» — في SubscriptionCardT2
- زرّ: «اشتراك TAXO / اشتغل وتعرف تكلفتك من أوّل الشهر / اعرف الخطط» — في SubscriptionCardT2

**screens/t2/SubscriptionT2.tsx**

- زرّ: «رجوع» — في SubscriptionT2Screen
- زرّ: «اشترك في {0} / جدِّد {0}» — في SubscriptionT2Screen
- زرّ: «التجديد التلقائي / يُخصم ثمنُ خطتك من محفظتك قبل الانتهاء بيوم. لا يقع بلا رصيدٍ كافٍ، ونُخبرك إن تعذّر.» — في SubscriptionT2Screen

**screens/t2/SupportT2.tsx**

- زرّ: «رجوع» — في Head
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «النصّ» — في SupportListT2، قرب «أرسل»
- زرّ: «أرسل» — في SupportListT2
- زرّ: «محادثة جديدة مع الدعم» — في SupportListT2
- زرّ: (بلا نصٍّ مكتوب) يفتح الشاشة /support/ — في SupportListT2، قرب «أرسل»
- خانة: «رسالتك» — في SupportThreadT2
- زرّ: «أرسل» — في SupportThreadT2
- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في ReportRideT2، قرب «نوع الشكوى»
- خانة: (بلا نصٍّ مكتوب) يكتب أو يغيّر «النصّ» — في ReportRideT2، قرب «أرسل»
- خانة: (بلا نصٍّ مكتوب) يختار ملفّاً أو يصوّر — في ReportRideT2، قرب «أرفق صورة (اختياري)»
- زرّ: «أرسل» — في ReportRideT2

**screens/t2/UnconfirmedT2.tsx**

- زرّ: «أعد المحاولة» — في UnconfirmedT2Screen
- زرّ: «ابقَ في الرئيسية / لاحقاً» — في UnconfirmedT2Screen
- نموذج: «لم تصلني — ما الذي وقع؟ / لم يدفع — ما الذي وقع؟» — في UnconfirmedT2Screen
- نموذج: «لم أستلم هذا المبلغ» — في UnconfirmedT2Screen
- زرّ: «لم أستلم هذا المبلغ» — في ItemCard
- زرّ: «لم تصلني / لم يدفع» — في ItemCard
- زرّ: «استلمت المبلغ / وصلتني» — في ItemCard
- زرّ: «أضف تفصيلاً يساعد الإدارة… / اكتب سببَ اعتراضك… / السبب» — في ReasonSheet
- زرّ: «أضف تفصيلاً يساعد الإدارة… / اكتب سببَ اعتراضك… / السبب» — في ReasonSheet
- زرّ: (بلا نصٍّ مكتوب) يكتب أو يغيّر «السبب» — في ReasonSheet، قرب «السبب»
- خانة: «أضف تفصيلاً يساعد الإدارة… / اكتب سببَ اعتراضك…» — في ReasonSheet
- زرّ: (بلا نصٍّ مكتوب) يحفظ أو يؤكّد — في ReasonSheet، قرب «أضف تفصيلاً يساعد الإدارة…»
- زرّ: «تراجع» — في ReasonSheet
- زرّ: «افتح ما ينتظر تأكيدك» — في UnconfirmedHomeNoteT2
- زرّ: «لك أن تعترض على كلٍّ قبل مهلته / لك أن تعترض قبل / مبالغ عُدّت مستلَمة» — في UnconfirmedHomeNoteT2
- زرّ: «تأكيدٌ ينتظرك» — في UnconfirmedHomeNoteT2

**screens/t2/VehicleT2.tsx**

- زرّ: «رجوع» — في VehicleT2Screen
- زرّ: «تعديل بيانات المركبة» — في VehicleT2Screen
- خانة: (بلا نصٍّ مكتوب) يختار خياراً — في DocRow، قرب «ارفع»
- زرّ: «ارفع / ارفع الوثيقة / ارفع صورة» — في DocRow

**screens/t2/WalletT2.tsx**

- زرّ: «تفاصيل الأرباح» — في WalletT2Screen
- زرّ: «سحب» — في WalletT2Screen
- زرّ: «شحن» — في WalletT2Screen
- زرّ: «سداد المستحقات» — في WalletT2Screen
- زرّ: «الإيصال» — في WalletT2Screen
- زرّ: «أكمل الدفع / يُفتح…» — في WalletT2Screen
- زرّ: «إلغاء» — في WalletT2Screen
- زرّ: «كل الحركات» — في WalletT2Screen
- زرّ: «شحن ببطاقة TAXO» — في WalletT2Screen
- زرّ: «طلبات السحب» — في WalletT2Screen
- زرّ: «سجل الرحلات» — في WalletT2Screen
- زرّ: «نقاط الهدايا» — في WalletT2Screen

**screens/t2/WomenModeT2.tsx**

- زرّ: «الخدمة النسائية / تستقبلين:» — في WomenModeRowT2
- رابط: (بلا نصٍّ مكتوب) تحويلٌ تلقائيٌّ إلى /account/settings — في WomenModeT2Screen
- زرّ: «رجوع» — في WomenModeT2Screen
- زرّ: (بلا نصٍّ مكتوب) يبدّل بين تشغيلٍ وإطفاء — في WomenModeT2Screen

**screens/t2/WomenRideT2.tsx**

- زرّ: «وضع نسائي / وضع نسائي — الخدمة النسائية» — في WomenModeChipT2

**screens/t2/YourCarT2.tsx**

- زرّ: «اختر سيارةً من متجر المركبات لتظهر هنا وعلى خريطة راكبك / اشتراكك ساري / اشتراكك ساري — يتبقّى {0}» — في YourCarT2
- زرّ: «أشكالٌ جديدة لمركبتك / متجر المركبات» — في YourCarT2

**taxo2/Auth.tsx**

- زرّ: «رجوع» — في AuthTopV43
- زرّ: «رجوع» — في AuthTop
- زرّ: «الدولة: {0}، +{1} — غيّرها» — في AuthPhone
- زرّ: «إغلاق» — في AuthCountrySheet
- خانة: «ابحث عن دولتك» — في AuthCountrySheet
- زرّ: «قريباً / متوقفة» — في AuthCountrySheet
- نموذج: «أعلمني فور الإطلاق / تعذّر الحفظ — حاول مجدّداً / رقم هاتفك» — في CountryNotifyForm
- خانة: «رقم هاتفك» — في CountryNotifyForm
- زرّ: «إخفاء كلمة المرور / إظهار كلمة المرور» — في AuthSecret
- زرّ: (بلا نصٍّ مكتوب) أيقونة check_circle — يغيّر القيمةَ المكتوبة أو المختارة — في AuthChoice
- زرّ: «قرأتُ ووافقتُ على {0}» — في AuthConsent
- زرّ: (بلا نصٍّ مكتوب) يفتح نافذةً أو يُظهر تفصيلاً — في AuthConsent، قرب «قرأتُ ووافقتُ على {0}»
- زرّ: «رمز التحقق» — في AuthCode
- خانة: «رمز التحقق» — في AuthCode
- زرّ: «حذف» — في AuthKeypad
- زرّ: (بلا نصٍّ مكتوب) يكتب رقماً من لوحة الأرقام — في AuthKeypad
- زرّ: «أضف صورتك الشخصية / غيّر الصورة الشخصية» — في AuthAvatar
- خانة: (بلا نصٍّ مكتوب) يختار خياراً — في AuthAvatar، قرب «أضف صورتك الشخصية»
- زرّ: «اختر التاريخ» — في AuthBirth
- خانة: (بلا نصٍّ مكتوب) يغيّر القيمةَ المكتوبة أو المختارة — في AuthBirth، قرب «اختر التاريخ»
- خانة: «رقم اللوحة — الجزء {0} من {1}» — في AuthPlate
- زرّ: «ابدأ التسجيل» — في AuthWelcome
- زرّ: «لدي حساب بالفعل» — في AuthWelcome

**taxo2/DateField.tsx**

- زرّ: (بلا نصٍّ مكتوب) يفتح منتقيَ التاريخ — في DateField
- خانة: (بلا نصٍّ مكتوب) يغيّر القيمةَ المكتوبة أو المختارة — في DateField

**taxo2/FloatBar.tsx**

- زرّ: (بلا نصٍّ مكتوب) يختار خياراً — في FloatBar

**taxo2/ThemePicker.tsx**

- زرّ: (بلا نصٍّ مكتوب) يغيّر القيمةَ المكتوبة أو المختارة — في ThemePicker

**taxo2/W1.tsx**

- زرّ: «تجربة كضيف» — في WelcomeW1
- زرّ: «لديّ حساب — دخول» — في WelcomeW1
- زرّ: (بلا نصٍّ مكتوب) يبدأ إنشاءَ حسابٍ جديد من شاشة الترحيب — في WelcomeW1، قرب «الشروط»
- زرّ: «تسجيل الدخول» — في WelcomeW1
- زرّ: «تجربة كضيف — بلا رقمٍ ولا حساب» — في WelcomeW1
- زرّ: «الشروط» — في WelcomeW1
- زرّ: «سياسة الخصوصية» — في WelcomeW1

### أبوابُ الخادم (237)

طرقُ النداء: api.blob 6 · api.del 7 · api.get 98 · api.patch 4 · api.post 102 · api.put 12 · fetch إلى مزوّدٍ خارجيّ 1 · fetch مباشر 2 · بابُ الضيف في عميل الرفع 1 · رفعُ ملفّ 1 · رفعُ نموذجٍ بملفّات 3 · مقبسٌ مباشر 1 · من Java 12 · من Java بعنوانٍ من TypeScript 1

- `DELETE /account/deletion`
- `DELETE /drivers/me/break`
- `DELETE /drivers/me/destination`
- `DELETE /drivers/me/photo`
- `DELETE /me/devices/{}`
- `DELETE /payments/cards/{}`
- `DELETE /vehicle-skins/active`
- `DELETE /vehicle-skins/active-effect`
- `GET /account/deletion`
- `GET /account/policies/pending`
- `GET /auth/me`
- `GET /auth/method`
- `GET /auth/test-markets`
- `GET /calls/{}`
- `GET /catalog/cities`
- `GET /catalog/cities/locate`
- `GET /catalog/vehicles`
- `GET /config`
- `GET /drivers/me`
- `GET /drivers/me/advances`
- `GET /drivers/me/busy-area`
- `GET /drivers/me/commitment`
- `GET /drivers/me/commute-offers`
- `GET /drivers/me/commutes`
- `GET /drivers/me/debt`
- `GET /drivers/me/debt/cliq`
- `GET /drivers/me/demand`
- `GET /drivers/me/destination`
- `GET /drivers/me/documents`
- `GET /drivers/me/earnings`
- `GET /drivers/me/earnings/weekly`
- `GET /drivers/me/founder`
- `GET /drivers/me/founder/signature`
- `GET /drivers/me/goals`
- `GET /drivers/me/guarantee-offers`
- `GET /drivers/me/guarantees`
- `GET /drivers/me/heatmap`
- `GET /drivers/me/intercity/routes`
- `GET /drivers/me/intercity/trips`
- `GET /drivers/me/invite`
- `GET /drivers/me/invite/sticker.pdf`
- `GET /drivers/me/launch-campaign`
- `GET /drivers/me/nearby`
- `GET /drivers/me/offer-discounts`
- `GET /drivers/me/offers`
- `GET /drivers/me/payments/unconfirmed`
- `GET /drivers/me/photo`
- `GET /drivers/me/progress`
- `GET /drivers/me/quality`
- `GET /drivers/me/rides/{}/guarantee-cost`
- `GET /drivers/me/savings`
- `GET /drivers/me/serves-lower`
- `GET /feedback/mine`
- `GET /gift-points/history`
- `GET /gift-points/me`
- `GET /gift-points/orders`
- `GET /gift-points/orders/{}/code`
- `GET /gift-points/store`
- `GET /map-places`
- `GET /map/name-fixes`
- `GET /map/road-reports`
- `GET /map/traffic`
- `GET /me/notification-preferences`
- `GET /me/notifications`
- `GET /me/notifications/unread-count`
- `GET /me/referrals`
- `GET /payment-requests/me`
- `GET /payment-requests/methods`
- `GET /payment-requests/methods/{}/qr`
- `GET /payments/card/orders/{}`
- `GET /payments/cards`
- `GET /places/search`
- `GET /public/app-version`
- `GET /public/founders/seats`
- `GET /public/founders/wall`
- `GET /public/policies/required`
- `GET /quick-replies`
- `GET /rating-prompt/me`
- `GET /rides/me`
- `GET /rides/me/active`
- `GET /rides/{}`
- `GET /rides/{}/approach`
- `GET /rides/{}/chat`
- `GET /rides/{}/invoice`
- `GET /rides/{}/offer-route`
- `GET /rides/{}/payments`
- `GET /rides/{}/ratings`
- `GET /rides/{}/rider/photo`
- `GET /rides/{}/route`
- `GET /rides/{}/route-line`
- `GET /social-links`
- `GET /storefront`
- `GET /storefront/banners/{}/image`
- `GET /subscriptions/cliq`
- `GET /subscriptions/me`
- `GET /subscriptions/me/history`
- `GET /subscriptions/plans`
- `GET /support/contacts`
- `GET /support/tickets`
- `GET /support/tickets/{}`
- `GET /taxo-cards/captain`
- `GET /taxo-cards/captain/cards`
- `GET /taxo-cards/captain/cards/{}/code`
- `GET /vehicle-skins/founder-car`
- `GET /vehicle-skins/garage`
- `GET /vehicle-skins/gifts`
- `GET /vehicle-skins/store`
- `GET /wallet/me/driver`
- `GET /wallet/me/driver/days`
- `GET /wallet/me/transactions`
- `GET /wallet/me/withdrawals`
- `PATCH /auth/me`
- `PATCH /drivers/me`
- `PATCH /drivers/me/vehicles/{}`
- `POST /account/deletion`
- `POST /account/policies/accept`
- `POST /auth/challenge`
- `POST /auth/device-login`
- `POST /auth/device-login/enroll`
- `POST /auth/device-login/forget`
- `POST /auth/enroll`
- `POST /auth/handoff`
- `POST /auth/handoff/exchange`
- `POST /auth/launch-interest`
- `POST /auth/login`
- `POST /auth/login/otp`
- `POST /auth/login/otp/challenge`
- `POST /auth/logout`
- `POST /auth/phone-check`
- `POST /auth/refresh`
- `POST /auth/register`
- `POST /auth/sessions/revoke-all`
- `POST /auth/signup-attempts`
- `POST /auth/test-markets/{}`
- `POST /calls/{}/answer`
- `POST /calls/{}/decline`
- `POST /calls/{}/end`
- `POST /calls/{}/recording`
- `POST /calls/{}/recording-notice`
- `POST /calls/{}/signal`
- `POST /drivers/me/advances`
- `POST /drivers/me/advances/repay`
- `POST /drivers/me/break`
- `POST /drivers/me/commitment/convert`
- `POST /drivers/me/commutes/{}/approve`
- `POST /drivers/me/commutes/{}/release`
- `POST /drivers/me/debt/cliq`
- `POST /drivers/me/guarantees/{}/accept`
- `POST /drivers/me/guarantees/{}/confirm`
- `POST /drivers/me/guarantees/{}/withdraw`
- `POST /drivers/me/intercity/trips`
- `POST /drivers/me/intercity/trips/{}/cancel`
- `POST /drivers/me/intercity/trips/{}/complete`
- `POST /drivers/me/intercity/trips/{}/depart`
- `POST /drivers/me/launch-campaign/ack`
- `POST /drivers/me/location`
- `POST /drivers/me/locations`
- `POST /drivers/me/offline`
- `POST /drivers/me/online`
- `POST /drivers/me/presence-token`
- `POST /drivers/me/savings/goals`
- `POST /drivers/me/savings/goals/{}/archive`
- `POST /drivers/me/savings/goals/{}/freeze`
- `POST /drivers/me/savings/goals/{}/release`
- `POST /drivers/me/savings/reminders`
- `POST /drivers/me/savings/reminders/{}/done`
- `POST /drivers/me/savings/suggestion/seen`
- `POST /drivers/me/vehicles`
- `POST /emergency`
- `POST /feedback`
- `POST /gift-points/orders/{}/charge`
- `POST /gift-points/redeem`
- `POST /guest/feedback`
- `POST /guest/sessions`
- `POST /map/road-reports`
- `POST /me/notifications/read`
- `POST /payment-requests`
- `POST /payment-requests/checkout`
- `POST /payment-requests/{}/cancel`
- `POST /payment-requests/{}/receipt-link`
- `POST /payment-requests/{}/refresh`
- `POST /payment-requests/{}/resume`
- `POST /payments/cards/{}/default`
- `POST /payments/cliq/{}/declare`
- `POST /payments/{}/confirm`
- `POST /payments/{}/dispute`
- `POST /payments/{}/object`
- `POST /places/health`
- `POST /rating-prompt/me/events`
- `POST /rides/{}/accept`
- `POST /rides/{}/arrive`
- `POST /rides/{}/calls`
- `POST /rides/{}/cancel`
- `POST /rides/{}/chat`
- `POST /rides/{}/chat/{}/report`
- `POST /rides/{}/complete`
- `POST /rides/{}/counter`
- `POST /rides/{}/decline`
- `POST /rides/{}/invoice-link`
- `POST /rides/{}/parcel-refuse`
- `POST /rides/{}/pause`
- `POST /rides/{}/ratings`
- `POST /rides/{}/reroute`
- `POST /rides/{}/resume`
- `POST /rides/{}/rider/photo/report`
- `POST /rides/{}/start`
- `POST /rides/{}/stops/{}/arrive`
- `POST /rides/{}/stops/{}/resume`
- `POST /road-reports`
- `POST /subscriptions`
- `POST /subscriptions/card`
- `POST /subscriptions/cliq`
- `POST /subscriptions/credit`
- `POST /support/tickets`
- `POST /support/tickets/{}/messages`
- `POST /taxo-cards/captain/purchase`
- `POST /taxo-cards/captain/quote`
- `POST /taxo-cards/redeem`
- `POST /telemetry/errors`
- `POST /vehicle-skins/founder-car/claim`
- `POST /vehicle-skins/gifts/{}/claim`
- `POST /vehicle-skins/{}/buy`
- `POST /vehicle-skins/{}/seen`
- `POST /wallet/me/withdrawals`
- `PUT /drivers/me/city`
- `PUT /drivers/me/destination`
- `PUT /drivers/me/device-signals`
- `PUT /drivers/me/documents/{}`
- `PUT /drivers/me/founder/wall`
- `PUT /drivers/me/offers/spotlight`
- `PUT /drivers/me/permissions`
- `PUT /drivers/me/savings/suggestion`
- `PUT /drivers/me/serves-lower`
- `PUT /me/devices`
- `PUT /me/notification-preferences`
- `PUT /vehicle-skins/active`
- `WS /driver`

**نداءاتٌ خارج خادمنا**:

- خارجيّ: api.mapbox.com (lib/geocode.ts)

**نداءاتٌ بعنوانٍ يُبنى وقتَ التشغيل** (تُراجَع باليد):

- POST ‹عنوانٌ يسلّمه التطبيق› (driver-app/android/app/src/main/java/ly/tajora/driver/OnlineService.java)

**الأحداثُ المباشرة التي يعاملها (30)**: `call_answered` · `call_ended` · `call_signal` · `chat_message` · `chat_read` · `cliq_confirmation_expired` · `cliq_transfer_submitted` · `connected` · `document_approved` · `document_rejected` · `driver_arrived` · `driver_assigned` · `error` · `goal_update` · `incoming_call` · `location_request` · `no_driver_found` · `offer_expired` · `points_ack` · `quality_warning` · `ride_cancelled` · `ride_completed` · `ride_destination_changed` · `ride_offer` · `ride_started` · `subscription_expired` · `subscription_expiring` · `support_update` · `visibility` · `weekly_digest`

**أكوادُ خطأٍ يعاملها باسمها**: `already_rated` · `call_not_active` · `call_not_ringing` · `call_recording_refused` · `call_window_closed` · `chat_closed` · `guarantee_banned` · `guarantee_taken` · `handoff_add_role` · `handoff_blocked_by_active_work` · `insufficient_balance` · `invalid_otp` · `not_found` · `payment_email_required` · `payment_gateway_down` · `phone_has_other_role` · `rate_limited` · `role_can_be_added` · `start_code_locked` · `start_code_mismatch`

**ما يُحفظ على الجهاز**: `taxo.access_token` · `taxo.add-role` · `taxo.auth.country` · `taxo.bubble.settings` · `taxo.call` · `taxo.chunk-retry` · `taxo.cliq_card_snooze_until` · `taxo.crash_reports` · `taxo.demo` · `taxo.device.signals` · `taxo.display.big` · `taxo.display.contrast` · `taxo.driver.access_token` · `taxo.driver.auto_accept` · `taxo.driver.biometric.enabled` · `taxo.driver.biometric.refresh` · `taxo.driver.device.secret` · `taxo.driver.device_id` · `taxo.driver.nav_app` · `taxo.driver.online-intent` · `taxo.driver.overlay.asked` · `taxo.driver.permission.refusals` · `taxo.driver.permission.walk.done` · `taxo.driver.pink` · `taxo.driver.pink.active` · `taxo.driver.pink.notice` · `taxo.driver.refresh_token` · `taxo.driver.remembered.login` · `taxo.driver.session.refresh` · `taxo.driver.sound` · `taxo.driver.sound.guidance` · `taxo.driver.sound.notifications` · `taxo.driver.sound.offer` · `taxo.driver.theme` · `taxo.driver.traffic` · `taxo.driver.welcome.seen` · `taxo.ended` · `taxo.ended.s1_1` · `taxo.error_queue` · `taxo.founder` · `taxo.general` · `taxo.general.beep` · `taxo.lang` · `taxo.offer.speech` · `taxo.offer.v2` · `taxo.offer.v3` · `taxo.pay.open` · `taxo.pay.return` · `taxo.payment` · `taxo.payment.tone.s1_3` · `taxo.permissions.reported` · `taxo.pin` · `taxo.redeem.code` · `taxo.review.asked` · `taxo.review.rides` · `taxo.service-usage.v1` · `taxo.shell.build` · `taxo.shell.open_map` · `taxo.snow` · `taxo.source` · `taxo.source.referrer-read` · `taxo.splash.build` · `taxo.tajora.ly` · `taxo.test.market.auto` · `taxo.tour.v1` · `taxo.update.country` · `taxo.update.play` · `taxo.update.snoozed_until` · `taxo.validation.rules` · `taxo.welcome.seen`

### كلُّ نصٍّ يراه المستخدم (2694) — بالعربيّة، و«بلا فرنسيّة» لما لا ترجمةَ له

> التصنيفُ تقريبيٌّ من موضع النصّ في الشيفرة؛ والقائمةُ نفسُها كاملة.

#### اسمٌ يقرؤه قارئُ الشاشة (109)

- {0} — وثائق تحتاج انتباهك
- {0} غير مقروءة
- {0} نجوم
- {0}: أقل
- {0}: أكثر
- {0}{1}، {2}
- ابحث عن وجهتك — **بلا فرنسيّة**
- أبلغ عن الرسالة
- اتصل بـ{0}
- اتصل بالراكب
- اتصل بالمستلم
- اتصل بمن يسلّمك الغرض
- احذف من الأخيرة — **بلا فرنسيّة**
- إخفاء كلمة المرور
- أرشفة الهدف — **بلا فرنسيّة**
- ارفع
- استمع إلى {0}
- أضف صورتك الشخصية
- أضف عنوان كليك
- إظهار كلمة المرور
- إغلاق
- إغلاق الخريطة
- أقسام المتجر
- الإشعارات
- الباقة
- التجديد التلقائي
- التكبير
- الحصّالة — **بلا فرنسيّة**
- الخطوة {0} من {1}
- الدولة: {0}، +{1} — غيّرها
- الرسالة
- الرصيد الكلي
- الركّاب
- السبب
- الصورة — **بلا فرنسيّة**
- الصورة {0}
- الصورة مكبّرة
- إلغاء وجهتي
- الفترة
- الفهرس
- المحادثة
- المكالمة
- النوع — **بلا فرنسيّة**
- الوضع الليلي
- الوضع النهاري
- إلى أين تحوّل
- إلى أين تدفع
- امسح البحث — **بلا فرنسيّة**
- انسخ المرجع
- انسخ حساب كليك
- أوافق على الظهور في لك اليوم
- أيقونة — **بلا فرنسيّة**
- أين أجد CVV2؟
- بريدك الإلكتروني
- بلّغ عن الطريق
- تابعنا
- تبديل المظهر
- تصغير
- تعديل الصورة
- تفاصيل {0}
- تقييمك {0}
- جارٍ البحث — **بلا فرنسيّة**
- جارٍ التحميل
- جاهزية التطبيق — **بلا فرنسيّة**
- جدار المؤسّسين
- حذف البطاقة •••• {0}
- حقّقت هدفك — **بلا فرنسيّة**
- خريطة الطلب
- دفعةٌ لم تكتمل
- رابطك وكودك
- رجوع
- رسالتك
- رسوم الدفع
- رصيدُ نقاطك
- رفع {0}
- رقم اللوحة — الجزء {0} من {1}
- رمز الرحلة
- رمز كليك
- رمز QR لـ{0}
- رمز QR للبطاقة
- سبب النزاع
- صافي كلِّ يوم
- صورة الراكب
- صورة الشاشة المرفقة
- صورة الملف
- طبقة الزحام
- طريقة السحب
- طلب رحلة جديد
- ظهر البطاقة: الأرقام الثلاثة الأخيرة بجانب شريط التوقيع هي CVV2
- عرضك في التفاوض
- غيّر الصورة الشخصية
- غير مقروء
- قبل أن تدفع
- كابتن مؤسِّس #{0}
- كبّر الصورة {0}
- كود QR لرابطك
- لافتة {0}
- لوحة الأرقام
- معتمد — **بلا فرنسيّة**
- مكالمةٌ واردة
- ملاحظتك
- نسخ {0}
- نسخ الرقم
- نغمة الإشعارات
- نوع الشكوى
- نوع الملاحظة
- نوع الهاتف — **بلا فرنسيّة**
- وصل دفعُك ويُعالَج
- وضع نسائي — الخدمة النسائية

#### تأكيد (3)

- أقلُّ دفعٍ بالبطاقة {0} {1}. — **بلا فرنسيّة**
- لتظهر لك بطاقة الطلب فوق أي شاشة وأنت تقود، يحتاج التطبيق إذن «الرسم فوق التطبيقات». بدونه سيصلك إشعار يملأ الشاشة بدلاً منها. أتفتح موضع المنح الآن؟
- هل أنت في الطريق؟

#### تنبيهٌ أو نجاح (67)

- {0} — قريباً
- أُرسل اعتراضُك — يفصل فيه فريقُ TAXO.
- أُرسل النزاع — يفصل فيه فريقُ TAXO.
- أُرسل طلب السحب — بانتظار الموافقة
- اشتريتَ {0} بطاقة — خُصم {1} {2}، ورصيدُك الآن {3} {2}.
- أُضيف
- أُضيف {0} {1} إلى محفظتك.
- أُضيف إلى محفظتك
- افتح الرحلة لتعاود الاتصال أو تراسل
- افتح المحادثة لقراءتها
- أُلغيت
- أُلغيت الدفعة
- أُلغيت الرحلة — وعاد إلى كلِّ راكبٍ مالُه كاملاً.
- أُلغيت العملية
- بلّغتَ عن هذا من قبل
- تعذّر الإرسال
- تعذّر الحفظ — أعد المحاولة
- تعذّر الحفظ — حاول مرّةً أخرى
- تعذّر تنزيل الملصق
- تمّ
- تم الاستلام
- تم التجديد — اشتراكك ساري ✓
- تم التجديد من رصيد الاشتراك ✓ — **بلا فرنسيّة**
- تم الدفع
- تمّ الدفع
- تم الدفع وتفعيل اشتراكك
- تمّ الرد
- تم تفعيل الوضع النسائي — يمكنك إطفاؤه من الإعدادات
- حُفظ ✓
- حُفظ الملصق في {0}
- حُفظ في {0}
- حُفظت المدينة
- رسالةٌ جديدة من {0}
- رُفع المستند — بانتظار المراجعة
- رُفع المستند — وحسابك عاد «قيد المراجعة» حتى تُراجَع الوثيقة
- ركّبتَ «{0}» على سيارتك — يراه راكبك بعد قبول الرحلة — **بلا فرنسيّة**
- شُحنت محفظتك بـ{0} {1}
- شكراً — البلاغُ ظاهرٌ الآن على الخريطة
- شكراً — يظهر حين يؤكّده كابتنٌ آخر
- شكراً لأنّك من أوائل كباتن TAXO. رقمُك لا يتكرّر، ويراه الراكبُ على سيّارتك بعد قبول الرحلة.
- صارت «{0}» في كراجك — رصيدك {1} {2}
- صارت «{0}» مركبتَك على الخريطة
- مكالمةٌ فائتة من {0}
- نزعتَ التأثير — وما زال في كراجك — **بلا فرنسيّة**
- نُزّل الملصق
- نُزّل الملفّ
- نُسخ
- نُسخ الرمز
- نُسخ رابط التطبيق — الصقه في أي محادثة.
- وصل التقرير — شكراً لك.
- وصل التنبيه — فريق TAXO يتابع رحلتك الآن.
- وصل الكابتن
- وصل بلاغُك، وسيراجعه فريقُ TAXO.
- وصلت
- وصلتُ — أنهِ الرحلة
- وصلتُ المحطة {0}
- وصلت المكافأة
- وصلت المكافأة {0} إلى محفظتك
- وصلتَ إلى الراكب
- وصلتُ إلى الراكب
- وصلتُ إلى مكان الغرض
- وصلت ملاحظتك — شكراً لك
- وصلت ملاحظتك، شكراً إلك!
- وصلتك الحوالة؟ أكّد أو اعترض
- وصلتني
- وصلتني الحوالة
- وصلتني حوالة أقل من الأجرة

#### حالةٌ فارغة (26)

- أرباحُ رحلاتك وعمولاتها واشتراكاتك تظهر هنا سطراً سطراً.
- اشترك لتبدأ استقبال الطلبات.
- في الهدف {0} — اتركه فارغاً لفكّه كلّه — **بلا فرنسيّة**
- لا استرداد بعد الشراء. وإن أُخفيت المركبة من المتجر لاحقاً فهي تبقى في كراجك، ولا يُستردّ ثمنها.
- لا اشتراك
- لا اشتراك بعد
- لا إشعارات
- لا أهداف بعد — أضف هدفك الأول: إطارات، صيانة، أو أي شيء تحلم به. — **بلا فرنسيّة**
- لا أيّامَ بعد
- لا تلغِ بعد القبول إلا لضرورة — الإلغاءُ يؤخّر الراكبَ ويُحسب عليك.
- لا تملك تأثيراً آخر بعد
- لا تملك مركبةً أخرى بعد
- لا حركات بعد
- لا رحلات بعد
- لا رسائلَ بعد — اكتب لـ
- لا شيء يمنع وصول الطلبات إليك من جهة الأذونات.
- لا طلبات بعد.
- لا قيودَ في سجلّك بعد
- لا مركبات معروضةً الآن
- لا مركبة في كراجك بعد
- لا مساراتٍ مفعّلةً في سوقك بعد — يضيفها TAXO بين المدن بسعري المقعد والسيارة.
- لا مهامَّ هذا الشهر بعد.
- لا هدايا في متجر بلدك بعد
- لا يوجد متاح للسحب الآن.
- ما يخص رحلاتك واشتراكك ومستنداتك يصلك هنا، ويبقى بعد أن يمر.
- يُضاف إلى المتجر من وقتٍ لآخر — عُد لاحقاً.

#### خطأ (251)

- (function(){var A={0},B={1},b=document.getElementById("boot"),I={start:performance.now(),variant:"short",reduced:false,snow:false,build:B,door:[0,0,0],xc:[195,422],s:1}; try{var s=Math.min(innerWidth/390,innerHeight/844);b.style.setProperty("--sp-s",String(s));I.s=s; var r=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches),seen=null; try{seen=localStorage.getItem("taxo.splash.build")}catch(e){} var v=seen===B?"short":"full",sn=null,a,fx=b.querySelector(".sp-fx"),mk=b.querySelector(".sp-mk");I.variant=v;I.reduced=r; try{sn=JSON.parse(localStorage.getItem("taxo.snow")||"null")}catch(e){} var t=new Date(),dy=t.getFullYear()+"-"+("0"+(t.getMonth()+1)).slice(-2)+"-"+("0"+t.getDate()).slice(-2); sn=!r&&!!sn&&sn.enabled===true&&(!sn.starts_on||dy>=sn.starts_on)&&(!sn.ends_on||dy<=sn.ends_on);a=sn&&v==="short"?A.shortSnow:A[v]; if(r){mk.innerHTML=A.still;b.className="sp-rm";I.door=A.rmDoor}else{fx.innerHTML=a.fx;mk.innerHTML=a.mark;I.door=a.door;I.xc=a.xc; if(sn){try{{2}}catch(e){}} if(v==="full"){var fr=false;try{fr=localStorage.getItem("taxo.lang")==="fr"}catch(e){}var k=document.createElement("span");k.className="sp-skip";k.textContent=fr?"Touchez l’écran pour passer":"المس الشاشة للتخطّي";b.appendChild(k); var go=function(){b.removeEventListener("pointerdown",go);b.className+=" sp-skipped";try{b.getAnimations({subtree:true}).forEach(function(x){try{x.finish()}catch(e){}})}catch(e){} I.start=Math.min(I.start,performance.now()-I.door[0]);I.skipped=true;try{window.dispatchEvent(new Event("taxo-splash-skip"))}catch(e){}};b.addEventListener("pointerdown",go)}}}catch(e){} setTimeout(function(){if(window.__taxoUp||!document.getElementById("boot")||b.querySelector(".sp-fail"))return;var fr=false;try{fr=localStorage.getItem("taxo.lang")==="fr"}catch(e){} var w=document.createElement("div"),p=document.createElement("p"),u=document.createElement("button");w.className="sp-fail";w.setAttribute("role","alert"); p.textContent=fr?"L’application n’a pas pu s’ouvrir.":"تعذّر فتحُ التطبيق.";u.type="button";u.textContent=fr?"Réessayer":"إعادة المحاولة"; u.addEventListener("click",function(){location.reload()});w.appendChild(p);w.appendChild(u);b.appendChild(w);b.className+=" sp-failed"},9000); window.__taxoSplash=I})(); — **بلا فرنسيّة**
- [call] تعذّر رفع التسجيل — **بلا فرنسيّة**
- [map-engine] تعذّرت خريطةُ البيانات المفتوحة — الرجوعُ إلى Mapbox: — **بلا فرنسيّة**
- [map-rtl] تعذّر تحميل ملحق العربية لـMapLibre: — **بلا فرنسيّة**
- [map-rtl] تعذّر تحميل ملحق العربية: — **بلا فرنسيّة**
- [sound] تعذّر تحميل {0} — **بلا فرنسيّة**
- {0} تنتهي في {1} إن لم تقم برحلة — رحلةٌ واحدةٌ تحفظها كلَّها
- {0} مستند لم يُرفع بعد
- {0} مستند مرفوض — يحتاج رفعاً جديداً
- اتصالك بالإنترنت ضعيف أو غير مستقر — نعيد المحاولة تلقائياً
- استقبال الطلبات موقوف
- إعادة المحاولة
- أعد إرسال الرمز أولاً
- أعد المحاولة
- افتح نزاعاً إن لم تصلك حوالة الرحلة. تفصله الإدارة: مدفوعة أو غير مدفوعة.
- اكتب بريداً صحيحاً، مثل name@example.com
- الاسم قصير — حرفان على الأقل.
- التحقق من رقم هاتفك غير متاح حالياً. حاول بعد قليل.
- الخدمة متوقفة مؤقتاً، نعمل على إصلاحها
- الخريطة غير متاحة الآن — حاول بعد قليل
- الدخول بالبصمة على الجهاز وحده
- الدخولُ برمز التحقق غير متاح الآن — حاول بعد قليل أو تواصل مع الدعم.
- الدفعُ الإلكترونيُّ متوقّفٌ مؤقّتاً لدى مزوّد الدفع. حاول مجدّداً بعد دقائق.
- الدفع بالبطاقة المصرفية غير متاح الآن — ادفع بكليك أو حاول لاحقاً. — **بلا فرنسيّة**
- الدفع بالبطاقة غير متاح الآن — حاول لاحقاً.
- الدفع بالبطاقة غير متاح بعد — لم يُفعَّل عقد المزوّد.
- الدفع بالعملات الرقمية غير متاح الآن — ادفع بكليك أو حاول لاحقاً. — **بلا فرنسيّة**
- الشبكةُ ضعيفة…
- الصورة الشخصية · مطلوبة
- أُلغي الرفع
- المبلغ المطلوب
- المستوى المطلوب
- إن خُصم المبلغ من بطاقتك ولم تظهر الدفعة، تواصل مع الدعم.
- إن لم تؤكّد أو ترفض حتى
- إن لم تستلمه فاعترض قبل
- إن لم يُفتح: افتح التطبيق بنفسك، وستظهر لك النتيجة.
- انتهت
- انتهت الرحلة، فلا اتصال الآن.
- انتهت الرحلة، وأُغلقت المحادثة.
- انتهت المكالمة
- انتهت المكالمة · {0}
- انتهت صلاحية {0} {1} — لن تصلك طلبات حتى ترفع وثيقةً ساريةً ويعتمدها المشرف.
- انتهت مهلة الرفع — أعد المحاولة
- انتهت نافذةُ اليوم — **بلا فرنسيّة**
- انتهى الدخولُ بالبصمة على هذا الجهاز — ادخل برمزٍ يصل رقمك مرّةً، ويعود بعدها.
- انقطعت مدّتُك — **بلا فرنسيّة**
- أُوقفت الطلبات ولا يمكنك شراء اشتراكٍ يوميّ حتى تسدّد. ورحلتُك الجارية إن وُجدت تكمل.
- بانتظار الشبكة — سيُرسل حين تعود — **بلا فرنسيّة**
- بدأتَها ولم تُكملها — أكملها في الصفحة نفسِها أو ألغِها.
- بعض الهواتف توقف التطبيقَ في الخلفية ما لم يُسمح له بالتشغيل التلقائيّ.
- تُبنى بـ: TAXO_CHANNEL=<public|test> node tools/build-channel.mjs <app>
- تحديثٌ مطلوبٌ للمتابعة
- تحقّق من الاتصال ثمّ أعد المحاولة — أو حدّد المكان على الخريطة — **بلا فرنسيّة**
- تعذّر {0} لخدمة الاستقبال — **بلا فرنسيّة**
- تعذّر إتمام الشراء
- تعذّر إرسال البلاغ
- تعذّر إرسال البلاغ — أعد المحاولة.
- تعذّر إرسال التقييم
- تعذّر إرسال التنبيه — اتّصل بالطوارئ مباشرة
- تعذّر إرسال الطلب
- تعذّر إرسال الطلب — أعد المحاولة
- تعذّر إرسالُ الملاحظة — أعد المحاولة
- تعذّر إرسال رمز التحقق
- تعذّر استعمال البطاقة — أعد المحاولة
- تعذّر الاتصال بالخادم
- تعذّر الاتصال بالخادم — أعد المحاولة
- تعذّر الاتصال بالخادم — تحقّق من شبكتك ثم أعد المحاولة
- تعذّر الاتصال، الشبكةُ ضعيفة.
- تعذّر الإرسال — تحقّق من الاتصال وأعد المحاولة.
- تعذّر الإرسال — حاول ثانية
- تعذّر الاستعلام عن حال الدفع
- تعذّر الاستلام — حاول مرّةً أخرى — **بلا فرنسيّة**
- تعذّر الاستلام الآن — حاول بعد قليل.
- تعذّر الإعلان — حاول ثانية
- تعذّر الإلغاء — أعد المحاولة
- تعذّر الانتقال
- تعذّر التحميل
- تعذّر التحميل — أعد المحاولة
- تعذّر التحويل — **بلا فرنسيّة**
- تعذّر التعليم
- تعذّر التفعيل
- تعذّر التفعيل — حاول مرّةً أخرى
- تعذّر التنفيذ
- تعذّر الحفظ
- تعذّر الحفظ — حاول مجدّداً
- تعذّر الدخول بالبصمة
- تعذّر الردّ — تحقّق من الاتصال.
- تعذّر الرفع
- تعذّر السؤال عن الدفعة — أعد المحاولة
- تعذّر الشراء — أعد المحاولة
- تعذّر الضغط — رُفعت كما هي ({0})
- تعذّر إلغاء الطلب
- تعذّر النسخ — حدّد المرجع بإصبعك وانسخه
- تعذّر إنهاء الجلسات — أعد المحاولة
- تعذّر بدء الاستقبال
- تعذّر بدء التجربة — تحقّق من الاتصال وأعد المحاولة
- تعذّر بدءُ المكالمة — تحقّق من الاتصال.
- تعذّر بدءُ خدمة الاستقبال — **بلا فرنسيّة**
- تعذّر تأكيد الدفعة
- تعذّر تجديدُ الدخول بالبصمة — **بلا فرنسيّة**
- تعذّر تجهيز الفاتورة — أعد المحاولة — **بلا فرنسيّة**
- تعذّر تحميل قائمة المدن — تحقّق من الاتصال.
- تعذّر تحميلُ ملاحظاتك — أعد المحاولة
- تعذّر تحميلُ ملفّك — تحقّق من الاتّصال وأعد المحاولة — **بلا فرنسيّة**
- تعذّر تسجيل الجهاز للإشعارات — **بلا فرنسيّة**
- تعذّر تسجيل الدخول — أعد المحاولة
- تعذّر تسجيل الدفع
- تعذّر تفعيل الدخول بالبصمة
- تعذّر تفعيل الدخول بالبصمة — أعد المحاولة
- تعذّر تفعيل المركبة
- تعذّر تنفيذ الإجراء
- تعذّر تنفيذ الطلب
- تعذّر حذف الصورة
- تعذّر حفظ الاختيار
- تعذّر حفظ البريد — أعد المحاولة
- تعذّر حفظ التفضيل
- تعذّر حفظ الصورة
- تعذّر حفظ النغمة — حاول مرّةً أخرى.
- تعذّر حفظ بيان الجهاز في المخزن الآمن — **بلا فرنسيّة**
- تعذّر حفظ رمز التجديد في المخزن الآمن — **بلا فرنسيّة**
- تعذّر حفظ موافقتك — تحقّق من الاتصال وأعد المحاولة.
- تعذّر رفع التسجيل
- تعذّر رفع الملف
- تعذّر رفع الملف — أعد المحاولة
- تعذّر سؤالُ الملحق عن البصمة — **بلا فرنسيّة**
- تعذّر فتح البطاقة
- تعذّر فتح المتجر
- تعذّر فتح المحادثة — تحقّق من الاتصال.
- تعذّر فتح المطالبة
- تعذّر فتح النزاع
- تعذّر فتح صفحة الدفع
- تعذّر فتح صفحة الدفع — أعد المحاولة
- تعذّر فتح صفحة الدفع — جرّب مرة أخرى أو ادفع من محفظتك.
- تعذّر قراءة الأرباح
- تعذّر قراءة الاشتراك
- تعذّر قراءة الإشعارات
- تعذّر قراءة الباقات
- تعذّر قراءة البطاقات
- تعذّر قراءة الحجوز المضمونة
- تعذّر قراءة الحركات
- تعذّر قراءة الخدمات
- تعذّر قراءة الدعوات
- تعذّر قراءة الدفعة
- تعذّر قراءة الرحلة
- تعذّر قراءة السجل
- تعذّر قراءة الطلبات
- تعذّر قراءة العروض
- تعذّر قراءة المحفظة
- تعذّر قراءة المستندات
- تعذّر قراءة المشاوير الثابتة
- تعذّر قراءة المهام
- تعذّر قراءة رحلات بين المدن
- تعذّر قراءة رحلاتك
- تعذّر قراءة طرق الدفع
- تعذّر قراءةُ ما ينتظر تأكيدك — **بلا فرنسيّة**
- تعذّرت إضافة الملف — أعد المحاولة
- تعذّرت القراءة
- تعذّرت المشاركة — جرّب مرة أخرى.
- تعذّرت قراءة الصورة — اختر صورةً أخرى
- تعذّرت قراءة حال الأذونات من النظام. لا يعني ذلك أنّها ممنوحة ولا أنّها ممنوعة — أعد فتح الشاشة، وإن تكرّر فافتح إعدادات التطبيق.
- تعطّلٌ أصليّ في أندرويد — **بلا فرنسيّة**
- تعطّلٌ أصليّ في أندرويد — {0} — **بلا فرنسيّة**
- تواصل مع الإدارة لسداده — لم يُضبط حساب كليك لسوقك بعد. — **بلا فرنسيّة**
- توقّف الرفع — انقطع الاتصال. أعد المحاولة
- حاول مرّةً أخرى
- حدث خطأ في هذه الشاشة
- حسابك موقوف
- حسابك موقوف — راجع الدعم
- حلّ موعد الحذف ولم يُنفَّذ
- ردٌّ غير متوقَّع من الخادم — أعد المحاولة
- رصيدُ أيامٍ لم تُستعمل
- رصيدك لا يكفي
- رمز التحقق غير صحيح أو انتهت صلاحيته
- سجّلتَ ببريدك، والرقمُ محجوزٌ باسمك ولم يُثبَت بعد — فلا محفظةَ حتى تؤكّده، ولا اعتمادَ لوثائقك.
- سيُرسل التقرير حين تعود الشبكة.
- صفحة البطاقة متوقّفة الآن — حاول بعد قليل أو ادفع بكليك. — **بلا فرنسيّة**
- صفحة البطاقة متوقّفة الآن — حاول بعد قليل.
- صورتُك الشخصيّةُ مطلوبةٌ للعمل فلا تُحذف — يمكنك تغييرُها.
- طلبك مرفوض — راجع الدعم
- عليه تستلم تحويلات السحب — تأكد من مطابقته لبنكك.
- في الدخول كلُّ الدول — فحسابُك يدخل ولو لم تُفتح دولتُه للتسجيل بعد.
- في محفظتك رصيد لم يُسحب. اسحبه ليكتمل الحذف.
- قبل التثبيت لا تصلك الطلبات التي تحدّد جنساً — لا كطلباتٍ مرفوضة، بل لا تُعرض أصلاً.
- قل «قبول» أو «رفض» وطلبُ الرحلة ظاهر — يستمع الهاتفُ أثناء العرض وحدَه، ونغمةٌ قصيرةٌ حين يفهم. — **بلا فرنسيّة**
- قم برفع المستندات المطلوبة لإكمال عملية التحقق
- لا اتصال بالإنترنت — **بلا فرنسيّة**
- لا إذنَ للميكروفون — اسمح به من إعدادات الهاتف ثمّ أعد المحاولة.
- لا دخولَ بالبصمة محفوظاً على هذا الجهاز
- لا مدنَ متاحةً لدولتك الآن — أعد المحاولة بعد قليل.
- لا معرّف عملية في الرابط — افتح شاشة الاشتراك مجدداً.
- لا يمكن الدفعُ ببطاقةٍ بنكيّة هنا، ولا تطلب الصفحةُ صورةَ هويّة — تحتاج محفظةً رقميّةً فيها رصيد. — **بلا فرنسيّة**
- لا يمكن السحب الآن: السحبُ يبدأ من رصيد
- لا يمكن حذف الحساب الآن
- لا يمكنك استقبال الطلبات قبل تحديد موقعك — فالطلباتُ تصلك بحسب مكانك.
- لا يوجد اتصال بالإنترنت
- لديك عملية دفع أو شحن أو سحب لم تكتمل بعد.
- لديك نزاع مفتوح على دفعة لم يُحسم بعد.
- لك {0} لم تنتهِ — ركّابُها ينتظرونك
- لم تبدأ
- لم تُبع بعد
- لم تتمّ الدفعة
- لم تجد شركتك؟ اكتبها
- لم تجد طرازك؟ اكتبه
- لم تُدفع
- لم تستبدل هديةً بعد.
- لم تُسجّل مركبة بعد
- لم تصلني
- لم تصلني — ما الذي وقع؟
- لم تصلني الحوالة إطلاقاً
- لم تُعتمد صورتك الجديدة: {0}
- لم تعلن رحلةً بعد. أعلنها أعلاه — وتظهر للركّاب في سوقك حتى موعدها.
- لم تُمنح شاراتٍ بعد.
- لم تنقل طرداً بعد.
- لم توافق على هذه الوثيقة من قبل.
- لم نتأكّد من دفعتك بعد. إن خُصم المبلغ فسيُضاف وحدَه حين يصل التأكيد — ويمكنك أن تدفع من جديد الآن.
- لم نتمكن من تحديد موقعك الحالي. تأكد أن زر الموقع (GPS) مفعّل في هاتفك، ثم اضغط تحديث الموقع
- لم نجد هذا المكان — **بلا فرنسيّة**
- لم يُجب
- لم يُحسم بعد
- لم يُخصم من بطاقتك شيء.
- لم يُخصم من بطاقتك شيء. جرّب مرة أخرى أو ادفع من محفظتك.
- لم يُخصم منك شيء — حاول مرّةً أخرى أو اختر طريقةً أخرى.
- لم يُخصم منك شيء ولم يتغيّر اشتراكك.
- لم يُخصم منك شيء.
- لم يُرفع
- لم يُرفع رمز الاستجابة بعد — حوّل إلى الحساب أدناه يدويّاً من تطبيق بنكك.
- لم يُسجَّل الدفع بعد
- لم يُضبط حساب كليك لسوقك بعد — تواصل مع الإدارة.
- لم يُقبل الطلب
- لم يُقبل طلبك
- لم يُقرأ رمزُ QR — قرّب الكاميرا أو اكتب الرمز
- لم يقع شيءٌ على حسابك أو رحلتك — المشكلة في العرض وحده. أعد المحاولة، وإن تكررت أبلغ الدعم.
- محاولات كثيرة — حاول بعد {0}
- مرفوض
- مرفوضة
- مطلوب
- مفتاحُ هذه الدولة غير متاح الآن — اختر دولةً أخرى أو أعد المحاولة.
- نغمة قصيرة قبل كل منعطف بنحو 150 م، وأنت تقود على خريطة TAXO.
- نقاطُك موقوفةٌ مؤقّتاً — تواصل مع الدعم
- هذا الحساب يحتاج تحقّقاً ثنائياً — وهو لحسابات لوحة الإدارة، فادخل من اللوحة.
- هذا غيرُ متاحٍ في وضع التجربة — سجّل حساباً لتجرّبه حقيقيّاً.
- هذه النسخةُ لم تعد مدعومة، ولا يمكن استعمالُ التطبيق قبل تحديثها.
- وإعدادات المصنّع لا يقرؤها التطبيق ولا يعرف حالها: «التشغيل التلقائيّ» و«توفير الطاقة الخاص» في هواتف سامسونغ وشاومي وهواوي تُوقف الخدمة بلا أن يظهر لنا شيء. فإن انقطع عملك ولا شيء هنا أحمر، فابحث عنها في إعدادات هاتفك.
- يُحتسب اليومُ ولو لم تصلك رحلة. — **بلا فرنسيّة**
- يُخصم ثمنُ خطتك من محفظتك قبل الانتهاء بيوم. لا يقع بلا رصيدٍ كافٍ، ونُخبرك إن تعذّر.
- يعالج الدفعَ {0}، ورسمُه تتحمّله TAXO؛ ورسمُ الشبكة تدفعه محفظتُك عند الإرسال. — **بلا فرنسيّة**
- art.json بلا تحويل العلامة — ثلجُ الحروف لا يعرف مكانها — **بلا فرنسيّة**
- art.json: الحرفُ {0} بلا حركة رسم — ثلجُ الحروف لا يعرف موعده — **بلا فرنسيّة**
- art.json: الـX بلا حركة ارتداد — ثلجُ الحروف لا يرتدّ معه — **بلا فرنسيّة**
- index.html بلا <!--taxo-splash--> — مكانُ الافتتاحيّة — **بلا فرنسيّة**
- VITE_API_BASE_URL غيرُ مضبوط — بُنيت هذه الحزمةُ بلا عنوانِ خلفية. — **بلا فرنسيّة**

#### نصٌّ داخل خانة (16)

- ابحث عن دولتك
- ابحث عن مدينتك
- احكيلنا شو صار أو شو بتقترح…
- اختر الشركة
- اختر الشركة أوّلاً
- اختر الطراز
- اختر سنة الصنع
- أضف تفصيلاً يساعد الإدارة…
- اكتب رسالة…
- اكتب سببَ اعتراضك…
- رقم هاتفك
- سطرٌ يوضّح ما وقع (اختياريّ)
- ما الذي حدث؟ ما الذي توقّعتَه؟
- ماذا كنت تفعل حين توقفت الشاشة؟
- مثال: أبيض
- ملاحظة للدعم (اختياري)

#### نصٌّ على الشاشة (2217)

- ؀ — **بلا فرنسيّة**
- — أجرةُ رحلاتٍ دُفعت من المحفظة. تراها في رصيدك الآن، وتُسحب بعد {0} أيّام من كلِّ رحلة.
- — استلمتَه نقداً مع الأجرة، ويُحوَّل من محفظتك حالما يكفي رصيدُها. اشحن المحفظة ليصله.
- — الأساسُ وعلاوتُه معاً
- — امنح ما ينقص أدناه ثم عد.
- — إن تجاوزه توقّف استقبال الطلبات حتى تسدّده كاملاً. — **بلا فرنسيّة**
- — تعويضُ رحلاتٍ أُلغيت بعد قبولك، تصلك حين يسدّدها أصحابُها.
- — حتى {0} — **بلا فرنسيّة**
- — لا عمولة على رحلاتك الآن.
- — من أصل
- — و«سدّد كلَّه» مقرَّبٌ للأعلى، والفرقُ يعود إلى محفظتك قيداً صريحاً عند التأكيد. — **بلا فرنسيّة**
- — ومنها {0} محتجَزةٌ لا تُسحب — **بلا فرنسيّة**
- — ونسبتُك
- — يتبقّى {0} — **بلا فرنسيّة**
- ، — **بلا فرنسيّة**
- ، {0}
- ، فلا تستلم من الراكب شيئاً.
- ، ورصيدك
- ، ويبقى لك منها {0} {1} على الأقل.
- ٫ — **بلا فرنسيّة**
- : يُؤخذ منك رسمُ الضمان للراكب ويُسجَّل إنذار.
- ؟ — **بلا فرنسيّة**
- · {0} د — **بلا فرنسيّة**
- · استفدتَ من «{0}» من قبل — **بلا فرنسيّة**
- · الأنواع: {0} — **بلا فرنسيّة**
- · الجهازُ مؤمَّن: {0} — **بلا فرنسيّة**
- · المستوى {0} — **بلا فرنسيّة**
- · حتى {0} كم — **بلا فرنسيّة**
- · حكومي — **بلا فرنسيّة**
- · خاص — **بلا فرنسيّة**
- · عودة
- · قُرئت
- · قويّةٌ متاحة: {0} — **بلا فرنسيّة**
- · وأقلُّ ما تنطلق به
- «اعتذر» بلا أثرٍ عليك قبل التأكيد.
- «ألغِ الرحلة» قبل المهلة بلا أثر، ويُردّ للركّاب كاملاً.
- » من قبل
- {0} — حتى {1}
- {0} · {1} اقتنوها
- {0} أسبوع متتالي 🔥 — **بلا فرنسيّة**
- {0} اقتنوها
- {0} إلكترونياً · {1} {2}
- {0} إلى {1}
- {0} أيام
- {0} بـ{1} {2}
- {0} حجزاً
- {0} حجوز
- {0} حين يُكمل صديقٌ دعوتَه أوّلَ رحلةٍ ناجحة
- {0} د · — **بلا فرنسيّة**
- {0} دقائق — **بلا فرنسيّة**
- {0} دقيقة
- {0} دقيقةً — **بلا فرنسيّة**
- {0} رحلات
- {0} رحلة
- {0} رحلةً — **بلا فرنسيّة**
- {0} ساعات
- {0} ساعة
- {0} ساعةً — **بلا فرنسيّة**
- {0} عن كلِّ اشتراكٍ تدفعه
- {0} عن كلِّ باقةٍ تشتريها
- {0} عن كلِّ رحلةٍ مكتملةٍ مدفوعة
- {0} في سوقك — مدفوعةٌ مقدّماً لشهر
- {0} في فئة مركبتك — ورسمُ الضمان لك كاملاً
- {0} ك.ب
- {0} كم
- {0} كم · {1} د
- {0} م — **بلا فرنسيّة**
- {0} م.ب
- {0} متوقّفٌ مؤقّتاً — ادفع بإحدى الطرق أدناه.
- {0} مجاناً
- {0} محطات وسيطة
- {0} مستند قيد المراجعة
- {0} مشاوير
- {0} مشواراً
- {0} مقاعد
- {0} مقعداً
- {0} من {1}
- {0} نقاط — **بلا فرنسيّة**
- {0} نقطة — **بلا فرنسيّة**
- {0} نقطةً — **بلا فرنسيّة**
- {0} هديّةُ حسابك الجديد بعد أوّل رحلةٍ مدفوعة
- {0} ينتظرون تأكيدك
- {0} يوم — **بلا فرنسيّة**
- {0} يوماً — **بلا فرنسيّة**
- {0}، {1}: {2} — **بلا فرنسيّة**
- {0}: خصم {1} {2} تتحمّله — **بلا فرنسيّة**
- {0}: خصم {1} {2} تتحمّله — صافيك تقريباً {3} {2} — **بلا فرنسيّة**
- {0}: خصم {1} {2} على الراكب — لا يُنقص أجرتك — **بلا فرنسيّة**
- {0}{1} كم متبقية
- {0}٪
- ٪
- ٪ على ما تقبضه.
- ٪ من كل رحلةٍ يدخل مالُها محفظتَك
- + ضمان
- <svg xmlns="http://www.w3.org/2000/svg" width="{0}" height="{1}" viewBox="0 0 300 280"> <polygon points="{2}" fill="{3}"/><circle cx="150" cy="141" r="92" fill="#0E0F12"/> <circle cx="150" cy="141" r="80" fill="none" stroke="{4}" stroke-width="3"/> <g transform="translate(150 118)"><rect x="-26" y="-6.5" width="52" height="13" rx="6.5" fill="#E4E5E8" transform="rotate(-50)"/> <rect x="-26" y="-6.5" width="52" height="13" rx="6.5" fill="{5}" transform="rotate(50)"/></g> <text x="150" y="170" text-anchor="middle" font-family="Reem Kufi, sans-serif" font-weight="700" font-size="24" fill="#F4F5F7">مؤسِّس</text> <text x="150" y="192" text-anchor="middle" font-family="Inter, sans-serif" font-weight="600" font-size="10" letter-spacing="2" fill="{6}">{7} · {8}</text></svg> — **بلا فرنسيّة**
- 0٪ حالياً
- ٠١٢٣٤٥٦٧٨٩ — **بلا فرنسيّة**
- 24 ساعة من لحظة الشراء
- 3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف.
- 30 يوماً
- 30 يوماً · الأوفر للمتفرغ
- 7 أيام
- 7 أيام · الأوفر للدوام الجزئي
- أ — **بلا فرنسيّة**
- ؤ — **بلا فرنسيّة**
- إ — **بلا فرنسيّة**
- ئ — **بلا فرنسيّة**
- ا — **بلا فرنسيّة**
- آ — **بلا فرنسيّة**
- آثارُ المباني عبر Overture Buildings — برخصة CDLA-Permissive 2.0
- آثارُ المباني في الجزائر عبر Overture Buildings — برخصة CC-BY 4.0. (بياناتُ مبانٍ مفتوحة، لا شيءَ من خرائط Google)
- آخر 30 يوماً. الدرجةُ الأعلى تقدّمك قليلاً في ترتيب الطلبات بين القريبين، والأقربُ يبقى الأوّل.
- آخر الحركات
- آخر رحلة ✓ — سأخرج من الاستقبال بعدها — **بلا فرنسيّة**
- آخرُ قطعة!
- ابحث عن الشركة
- ابحث عن الطراز
- ابحث في الإعدادات عن «التشغيل التلقائي» أو «إدارة الخلفية» وفعّلهما لـTAXO كابتن. — **بلا فرنسيّة**
- ابدأ
- ابدأ الاستقبال
- ابدأ الاستقبال — يتطلب اشتراكاً سارياً
- ابدأ الاستقبال متى شئت
- ابدأ التسجيل
- أبريل — **بلا فرنسيّة**
- أبقِ بريدك في صفحة الدفع كما هو — به يُفعَّل اشتراكك
- ابقَ في الرئيسية
- أبلغ
- إبيزا
- أبيض
- أتراج
- اتصال
- اتصل الآن
- اتّصل بالطوارئ
- اتّصل لتبدأ مدّةَ اليوم — **بلا فرنسيّة**
- اتفاقُك مع TAXO
- اتّفق مع الراكب على الدفع بوضوحٍ قبل نهاية الرحلة — الاعتراضاتُ تُحسب عليك.
- أثرٌ ذهبيّ — **بلا فرنسيّة**
- أثرٌ ذهبيٌّ خلفها على خريطة راكبك
- اجتزتَ الفحص
- أجرةٌ تقديراً
- أجرة رحلة — دفع إلكتروني
- أجرةُ رحلةٍ بين المدن
- أجرةٌ للعرض
- اجعلها افتراضية
- اجعلها وجهتي
- أجهزتك المسجّلة وإشعاراتك
- احتيال
- أحسنت! جمّد {0} من هذه الرحلة لهدفك؟ — **بلا فرنسيّة**
- أحضر غرضي
- أحضر غرضي · — **بلا فرنسيّة**
- احفظ التذكير — **بلا فرنسيّة**
- احفظ الصورة بلقطة شاشة، ثم شاركها في حالة واتساب. — **بلا فرنسيّة**
- احفظ وتابع الدفع
- أحمر
- اختاري دولتك
- اختر «التشغيل التلقائي»
- اختر «السماح أثناء استخدام التطبيق»
- اختر «السماح طوال الوقت»
- اختر «الموقع»
- اختر «الميكروفون»
- اختر «غير مقيّد» أو «بلا قيود»
- اختر الباقة
- اختر التاريخ
- اختر الدولةَ التي سجّلت فيها رقمك.
- اختر اللون
- اختر الموعد
- اختر تاريخ ميلادك.
- اختر خطّتك
- اختر دولتك
- اختر سيارةً من متجر المركبات لتظهر هنا وعلى خريطة راكبك
- اختر مبلغ الشحن
- اختر مدينتك
- اختر مدينتك من القائمة.
- اختر وجهتك، وثبّت نقطة الالتقاط على الخريطة، وأقربُ كابتن يصلك.
- اختيار النظام
- اختيار من المعرض
- اختياري
- اختياريّة — لمن يعمل بتاكسي مرخَّص
- أخرى
- أخضر
- إخفاء القواعد — **بلا فرنسيّة**
- إخفاء النص الكامل
- ادخل
- ادخل بحسابي
- أدخل بيانات مركبتك
- أدخل رقم هاتفك لتسجيل الدخول
- أدخل رقم هاتفك للبدء بالتسجيل
- أدخل رقم RIP أعلاه، وتأكّد أن الاسم الذي يظهر يطابق الاسم أعلاه.
- أدخل معلوماتك الشخصية
- ادعُ زبائنك وخذ نقاطاً عن أوّل مشوار لكلّ واحد
- ادعُ واربح
- ادفع {0} عبر {1}
- ادفع بتحويل BaridiMob
- ادفع ثمّ يُضاف بعد المراجعة
- ادفع عبر {0}
- ادفع كما يناسبك
- أذونات الجهاز
- أرباح الرحلات
- أرباحُك في التطبيق
- أرباحك ومحفظتك
- أرباحي
- إرجاع باقي باقة — **بلا فرنسيّة**
- إرسال
- إرسال التقييم
- إرسال الطلب
- إرسال النزاع
- إرسال تقارير الأعطال
- إرسال للمراجعة
- أرسل
- أرسل الاعتراض
- أرسل البلاغ للدعم
- أرسل المبلغَ الذي تطلبه الصفحةُ كاملاً — دفعٌ أقلُّ منه لا يُحتسب تلقائيّاً. — **بلا فرنسيّة**
- أرسل تقريراً
- أرسل رمز الدخول
- أرسل عرضي
- أرسل للمراجعة
- أرسل ملاحظة
- أرسل ملاحظةً أخرى
- أرسلنا بلاغك لفريق TAXO وسيتواصل معك. وإن وصلك المبلغ بعدُ فاضغط «تم الاستلام».
- أرسلنا رمزاً {0} من {1} أرقام إلى — **بلا فرنسيّة**
- أرسلنا رمزاً من {0} أرقام إلى — **بلا فرنسيّة**
- أرسلنا طلبك
- أرسله برسالة نصية
- أرسله في واتساب
- أرسلها هديةً لصديق
- إرشادٌ إلى الراكب ثمّ إلى وجهته، ومحادثةٌ ومكالمةٌ بلا كشف الأرقام.
- ارفض الطرد
- ارفض الغرض
- ارفع الوثيقة
- ارفع تقييمك إلى {0}
- ارفع صورة
- أرفق صورة (اختياري)
- أرفق صورة شاشة (اختياري)
- أريزو
- ازدحام
- أزرق
- أزل الصورة
- إساءة
- أسبوع متتالي — **بلا فرنسيّة**
- استئناف
- استئناف الرحلة
- استبدال الملف
- استبدالُ هديّة
- استبدل
- استبدل بـ{0}
- استبدلها من «المركبة والمستندات» قبل انتهائها.
- استثناء من توفير الطاقة
- استحقّت — المكافأة في الطريق
- استراحاتُك {0} من {1} — بقي {2} — **بلا فرنسيّة**
- استراحةٌ الآن {0} من {1} — **بلا فرنسيّة**
- استرجاع
- استرجاعُ نقاط هديّةٍ أُلغيت
- استُرجع المبلغ
- استعادة الحساب
- استعمل «{name}»
- استُعملت هذه البطاقة
- استفدتَ من «
- استفدتَ من «{0}» من قبل
- استقبال الطلبات
- أستقبل ركاباً:
- استقبل طلبات {0} أيضاً
- استقبلي راكبات فقط.
- استلم
- استلم سيّارتك
- استلم من المستلم
- استلمتُ
- استُلمت
- استلمتُ الغرض — ابدأ
- استلمت المبلغ
- استلمت المبلغ كاش
- استلمتَ المبلغ كاش؟ أكّد استلامه
- استلمنا طلبك
- اسحب رصيدك خلال المهلة — لا يُحذف حسابٌ فيه رصيد.
- اسحب عرضي
- اسحب لإنهاء الرحلة
- أسطورية
- إسكيب
- اسم المستلم — **بلا فرنسيّة**
- اسم الهدف — **بلا فرنسيّة**
- اسم صاحب الحساب
- اسم كليك المستعار
- اسمح بالإشعارات
- اسمح بالموقع
- اسمك ورقم هاتفك وبريدك وصورتك الشخصية
- أسود
- اشترِ البطاقات
- اشترِ بطاقاتٍ بخصمٍ وبِعها للركّاب نقداً
- اشتراك
- اشتراك «
- اشتراك {0} — **بلا فرنسيّة**
- اشتراكٌ أسبوعيٌّ أو شهريٌّ سابق
- اشتراك الكابتن
- اشتراك المشوار
- اشتراك المشوار الثابت
- اشتراك TAXO
- اشتراكات سابقة
- اشتراكك
- اشتراكك الساري — إن وُجد — لا يُسترد.
- اشتراكك دائم · سفير TAXO
- اشتراكُك دائمٌ لا ينتهي — لا تجديدَ ولا دفع.
- اشتراكك ساري
- اشتراكك ساري — يتبقّى {0}
- اشتراكك ساري — ينتهي خلال أقل من يوم
- اشتراكك ساري{0}
- اشتراكك فعّال حتى {0}
- اشتراكي الحالي
- اشترك
- اشترك الآن
- اشترك في {0}
- اشتغل وتعرف تكلفتك من أوّل الشهر
- اشحن
- اشحن الفرق {0} {1}
- اشحن محفظتي الآن
- إشعار يملأ الشاشة
- إشعارات العروض والحملات
- إشعارات غير مقروءة — **بلا فرنسيّة**
- أشكالٌ جديدة لمركبتك — **بلا فرنسيّة**
- إصدارٌ سابق
- أصفر
- أصوات التطبيق
- أصوات الرحلة والإشعارات
- اضغط «ابدأ الاستقبال» فتصلك الطلبات القريبة، و«إيقاف الاستقبال» حين تنهي نوبتك.
- اضغط «ابدأ الاستقبال» وستصلك طلباتٌ محاكاة — لا راكبَ حقيقيّ ولا مال.
- اضغط مرّةً أخرى للخروج
- أضف
- أضف الهدف — **بلا فرنسيّة**
- أضف تذكيراً: زيت · فحص · ترخيص — **بلا فرنسيّة**
- أضف ملفّ الكابتن إلى حسابي
- أضف ودجت TAXO لشاشتك — **بلا فرنسيّة**
- أضواء — **بلا فرنسيّة**
- إطار — **بلا فرنسيّة**
- اطبعه A5 والزقه على الشبّاك — فيه كودك واسمك.
- إطفاؤها لا يمنع إشعارات الطلبات والرحلات إطلاقاً
- اطلب السلفة
- اطلب رحلتك بلمسة
- اطلب سحباً من المحفظة، وتتبّع حاله هنا حتى يصلك المال.
- اطلب مشاويرك من Taxo — برقمك نفسِه، بلا حسابٍ جديد
- اطلب مشوارك من وين ما كنت — **بلا فرنسيّة**
- اطلبي مشاويرك من Taxo — برقمك نفسِه، بلا حسابٍ جديد
- اطلبي من الراكبة رمز الرحلة
- أظهر الرمز
- اظهر في جدار المؤسّسين
- إعادة إرسال الرمز
- أعادت الإدارة المبلغ إلى بطاقتك.
- إعادة الإرسال خلال
- اعتذر
- اعتذر عن المشوار
- اعتذرتَ عن الحجز قبل تأكيده — عاد لغيرك، بلا أثرٍ عليك.
- اعتذرتَ عن المشوار — عاد مفتوحاً لكابتنٍ معتمدٍ آخر.
- اعتمد المشوار
- اعتُمد طلبُك، والصرفُ متوقّفٌ مؤقّتاً — يبقى طلبُك في مكانه ويصلك حين يُستأنف. ولا شيءَ نقص من رصيدك.
- اعتُمد في {0} · من أوائل الكباتن الذين بُنيت عليهم TAXO — **بلا فرنسيّة**
- اعتُمدت
- اعتمدتَ المشوار — تصلك رحلاتُه قبل موعدها حين تكون متصلاً ومتاحاً.
- اعتُمدت وثائقُك
- اعتنِ بنظافة السيارة والتحيّة والقيادة الهادئة — التقييمُ يأتي منها.
- أعد الاستعلام
- أعد الرفع
- أعد رفع «
- أعد رفع «{0}»
- أعد رفع المستندات
- اعرض موقعي
- اعرف الخطط
- أعلمني فور الإطلاق
- أعلن الرحلة
- أعلن رحلة
- أعلن رحلتك بين مدينتين — بتصريحٍ بعد فحص مركبتك
- أعلنتَ رحلتك — تظهر للركّاب في سوقك حتى موعدها.
- اعمل كابتناً مع TAXO: الأجرة أمامك قبل القبول، وأرباحك ومحفظتك في مكانٍ واحد.
- أغسطس — **بلا فرنسيّة**
- أفالون
- افتح «إعدادات متقدّمة» أو «الظهور فوق التطبيقات»
- افتح «الأذونات»
- افتح «الإشعارات بملء الشاشة»
- افتح «الإشعارات»
- افتح «البطارية»
- افتح «البطارية» أو «إدارة التطبيقات»
- افتح ادعُ واربح
- افتح الإعداد
- افتح الإعدادات
- افتح الإعدادات واختر «السماح طوال الوقت»
- افتح التطبيقات الأخيرة واسحب TAXO كابتن إلى الأسفل ليُقفل. — **بلا فرنسيّة**
- افتح التطبيقات الأخيرة واضغط على قائمة TAXO كابتن واختر «قفل». — **بلا فرنسيّة**
- افتح التطبيقات الأخيرة، واضغط مطوّلاً على TAXO كابتن واختر رمز القفل ليبقى مفتوحاً. — **بلا فرنسيّة**
- افتح التفاصيل
- افتح الدفعَ من صفحة الاشتراك أو من «المستحقّات عليك». — **بلا فرنسيّة**
- افتح تطبيق TAXO
- افتح تطبيق TAXO لترى نتيجة دفعتك. لا تدفع مرّةً ثانية قبل أن تراها — ولا يُخصم شيءٌ لم يكتمل.
- افتح صفحة التشغيل التلقائي
- افتح في الملاحة
- افتح للبيع
- افتح ما ينتظر تأكيدك
- افتح مركباتي
- افتح BaridiMob واختر «تحويل».
- افتراضية
- أفضل يوم
- أفيو
- اقبل الحجز
- اقبل ما يصلك من طلباتٍ أكثر — كلُّ عرضٍ يمرّ بلا ردٍّ يُحسب.
- اقتراح
- اقترح عليّ التجميد بعد الرحلات — **بلا فرنسيّة**
- اقتصادي
- اقتطاع سداد سلفة
- اقتنوها
- أقدم
- أُقِرّ بالتسليم
- اقرأ النص الكامل
- اقرأ ما تغيّر، ثم اضغط «أوافق» للمتابعة.
- أقل بكثير من السوق
- أقلُّ دفعٍ بالبطاقة {0} {1} — للمبالغ الأصغر ادفع بكليك.
- أقلُّ عددٍ أنطلق به
- أقل من 1 كم فقط — والتطبيقُ مفتوح
- أقلّ من ساعة
- اكتب اسم مكانٍ أو شارعٍ أو حيّ — وتصلك الطلباتُ في طريقك إليه — **بلا فرنسيّة**
- اكتب الاسمَ في البحث أعلاه ثمّ اختره.
- اكتب المبلغ كما هو للموافقة: {0}
- اكتب سؤالك أو مشكلتك — يردّ عليك فريقُ الدعم هنا
- اكتب هذا المرجع في خانة الملاحظة عند التحويل
- اكتملت
- اكتملت الرحلة
- أكتوبر — **بلا فرنسيّة**
- أكثر ساعاتك رحلات
- أكّد الآن، وإلا عاد الحجزُ لغيرك بعد دقائق — بلا أثرٍ عليك.
- أكّد رقم هاتفك
- أكّد: في الطريق
- أكّدتَ استلام المبلغ — اكتمل دفعُ الرحلة.
- أكّدتَ وصول الحوالة — اكتمل دفعُ الرحلة.
- أكّده الآن
- إكس تريل
- أكسنت
- إكليل — **بلا فرنسيّة**
- أكمل {0} أيضاً
- أكمل {0} من {1}
- أكمل الدفع
- أكمل الوثائق الناقصة ليتفعّل الإرسال.
- أكمِل ما ينقص
- أكمِل مهامَّ الشهر فترتفع مستواك، ويقرّبك المستوى من الطلبات القريبة — **بلا فرنسيّة**
- أكورد
- ال — **بلا فرنسيّة**
- ال{0}
- الاتجاه إلى المحطة
- الاتجاه إلى الوجهة
- الاتجاه إلى نقطة الالتقاء
- الاتّصالُ بيدك
- الاثنين
- الأجرة النهائية
- الأجرةُ تُحسب عند التنفيذ
- الأجرة قبل القبول
- الأجرة والدفع
- الأحد
- الأرباح
- الأربعاء
- الأردن
- الأسبوع
- الأسبوع سبعة أيام كاملة تنتهي بأمس. «ما كسبته فعلاً» كلُّ ما حصّلته ناقصاً العمولة والاقتطاعات.
- الاستثناء من توفير البطارية
- الاستراحةُ الواحدة {0} على الأكثر، ومجموعُها {1}، ولا تُؤخذ دفعةً واحدة.
- الاسترداد الأسبوعي
- الاستقبال متوقف
- الاسم الكامل
- الاسم كما في BaridiMob
- الإشارة ضعيفة، اقترب من نافذة أو اخرج قليلاً ثم اضغط تحديث
- الاشتراك
- الاشتراكُ في وضع التجربة للعرض — لا يُشترى ولا يُخصم شيء.
- الإشعارات · المظهر · اسم كليك المستعار
- الإشعارات والأصوات
- الإعدادات
- الإعدادات ← إدارة التطبيقات ← TAXO كابتن ← استخدام البطارية ← فعّل «السماح بالنشاط في الخلفية» و«السماح بالتشغيل التلقائي». — **بلا فرنسيّة**
- الإعدادات ← البطارية ← المزيد من الإعدادات ← تحسين استهلاك البطارية ← TAXO كابتن ← «لا تحسّن». — **بلا فرنسيّة**
- الإعدادات ← البطارية ← تشغيل التطبيقات ← TAXO كابتن ← أطفئ «الإدارة التلقائية». — **بلا فرنسيّة**
- الإعدادات ← التطبيقات ← إدارة التطبيقات ← TAXO كابتن ← توفير البطارية ← اختر «بلا قيود». — **بلا فرنسيّة**
- الإعدادات ← التطبيقات ← TAXO كابتن ← البطارية ← اختر «غير مقيّد» أو «بلا قيود». — **بلا فرنسيّة**
- الإعدادات ← التطبيقات ← TAXO كابتن ← البطارية ← اختر «غير مقيّد». — **بلا فرنسيّة**
- الإعدادات ← العناية بالجهاز ← البطارية ← حدود استخدام الخلفية ← أطفئ «وضع التطبيقات غير المستخدمة في وضع السكون». — **بلا فرنسيّة**
- الافتراضيّة (TAXO بيب بيب)
- الأكثر استخداماً
- الأكثر شيوعاً
- الالتزام بعد القبول
- الإيصال
- الإيصال مرفق
- الباقات
- البريد الإلكتروني (اختياري)
- البطاقات المحفوظة
- البطاقات والمدفوعات
- البطاقة
- البطاقة المصرفية — **بلا فرنسيّة**
- البطاقة والشهادة وملصق السيارة
- البنك
- التأثيرُ زينةٌ حول سيارتك على خريطة راكبك بعد القبول — لا يغيّر أجرتك ولا أولويتَك في الطلبات. — **بلا فرنسيّة**
- التأثيرات — **بلا فرنسيّة**
- التأثيرات — قريباً — **بلا فرنسيّة**
- التالي
- التبديل إلى الراكب
- التبديل إلى الراكبة
- التحصيل يدويّ: يراجع مشرفٌ وصولَ المبلغ ثم يؤكّده، ولا يُخصم شيءٌ تلقائياً. ولا تعِد التحويل — يكفي واحد، وتجد حال طلبك هنا.
- التحقق من الرقم مرة واحدة عند التسجيل.
- التحويل عبر كليك إلى
- التشغيل التلقائي
- التشغيل التلقائي — TAXO — **بلا فرنسيّة**
- التصاق بالحافة — **بلا فرنسيّة**
- التفاصيل — **بلا فرنسيّة**
- التقاط صورة
- التنقّل الرئيسيّ — **بلا فرنسيّة**
- التواصلُ هنا وحدَه — بلا أرقام هواتف، وفريقُ الدعم يرى المحادثة.
- التيما
- الثلاثاء
- الجانب الأيسر
- الجانب الأيسر كاملاً
- الجانب الأيمن
- الجانب الأيمن كاملاً
- الجزائر
- الجمعة
- الجميع
- الجنس
- الحالية
- الحجم — **بلا فرنسيّة**
- الحجوز المضمونة
- الحرّ للتجميد — **بلا فرنسيّة**
- الحرّ للتجميد {0} — **بلا فرنسيّة**
- الحركات
- الحساب
- الحساب والدخول
- الحصّالة غير مفعّلة في دولتك الآن — ما جمّدتَه سابقاً تفكّه متى شئت. — **بلا فرنسيّة**
- الخدمة النسائية
- الخريطة تتبعك
- الخريطة تدور مع اتجاهك
- الخريطة غير متاحة على iPhone الآن — نعمل على إصلاحها.
- الخريطةُ والبحثُ الاحتياطيّان حين لا تجيب الخريطةُ المفتوحة — **بلا فرنسيّة**
- الخطط المتاحة
- الخلف كاملاً واللوحة ظاهرة
- الخميس
- الدخول السريع
- الدخول السريع غيرُ متاح — {0}: {1}
- الدخول بـ{0}
- الدخول بحساب آخر
- الدعم
- الدفع بالبطاقة المصرفية — **بلا فرنسيّة**
- الدفع بالعملات الرقمية — **بلا فرنسيّة**
- الدفع ببطاقة
- الدفع بتحويلٍ أو نقداً
- الدفع بكليك
- الدفع: {0}
- الدوّار السابع
- الذهبية / CIB
- الذهبية أو CIB عبر {0} — يُفعَّل اشتراكُك فورَ تأكيده.
- الراكب
- الراكبُ إلكترونياً، ومنها تسحب إلى حسابك.
- الراكب غير موجود
- الراكب ليس أنثى — عدم تطابق
- الراكب:
- الراكبات فقط
- الرئيسية
- الرجال فقط
- الرحلات المكتملة
- الرحلة جارية
- الرحلةُ غيرُ موجودة
- الرسم فوق التطبيقات
- الرصيد
- الرصيد المتاح
- الرقم التسلسلي — **بلا فرنسيّة**
- الرقم ناقص — {0} أرقام بعد +{1}.
- السؤال في كل مرة — **بلا فرنسيّة**
- السابق
- السابقة
- السبت
- السحب يبدأ من رصيد {0}.
- السداد الجزئيّ مقبول ويُنقص المبلغ، لكن الاستقبال لا يعود إلا عند بلوغه صفراً.
- السعر
- السعر المقدّر
- السعر النهائي
- السعر قبل التأكيد
- السلامة
- السلف غير متاحة
- السلفة
- السلوك
- السماح بإشعارات ملء الشاشة — **بلا فرنسيّة**
- السماح بالظهور فوق التطبيقات الأخرى — **بلا فرنسيّة**
- السماح طوال الوقت — **بلا فرنسيّة**
- السماح فقط أثناء استخدام التطبيق — **بلا فرنسيّة**
- السِمة الوردية
- السيارة
- الشراء هنا من رصيد محفظتك. والكاش وكليك تسجّلهما الإدارة بعد قبض المال — ليست من التطبيق.
- الشراء هنا من محفظتك أو ببطاقتك. والكاش تسجّله الإدارة بعد قبضه — ليس من التطبيق. — **بلا فرنسيّة**
- الشراء هنا من محفظتك أو ببطاقتك. والكاش وكليك تسجّلهما الإدارة بعد قبض المال — ليست من التطبيق.
- الشراء هنا من محفظتك، أو بالبطاقة عبر {0} ويُفعَّل فورَ تأكيده، أو بتحويلٍ أو نقداً ويُفعَّل بعد اعتماد فريق المالية.
- الشراء هنا من محفظتك، أو بالبطاقة عبر {0} ويُفعَّل فورَ تأكيده.
- الشراء هنا من محفظتك، أو بتحويلٍ أو نقداً بطرق سوقك — ويُفعَّل بعد أن يعتمد فريقُ المالية دفعتَك.
- الشركة
- الشروط
- الشروط والسياسات
- الشفافيّة — **بلا فرنسيّة**
- الشميساني
- الشهادة
- الشهادة PDF (A4) — **بلا فرنسيّة**
- الشهادة PNG — **بلا فرنسيّة**
- الشهر
- الصانع
- الصنع
- الصورة الشخصية
- الصورة الشخصية · اختياري
- الصورةُ قريباً
- الطراز
- الطرود
- الطريق والراكب أمامك
- الطلب المعلّق يحجز مبلغه من الرصيد المتاح، وقيد السحب يُكتب عند الدفع فقط.
- الطلب مرتفع حولك الآن
- الطلبات
- الظهور فوق التطبيقات
- ألعاب نارية — **بلا فرنسيّة**
- العدد
- العربية — **بلا فرنسيّة**
- العمولة
- العمولة تجاوزت أرباح المحفظة في هذه الفترة — عمولةُ الرحلات النقدية تُخصم من رصيدك ولو لم يمرّ مالُها به.
- العودة للرئيسية
- ألغِ الرحلة
- ألغِ الرحلة؟
- إلغاء
- إلغاء الرحلة
- ألغاها الراكب
- الغرض:
- ألغِها
- ألغيتَها
- الفئة
- الفحص الدوري — **بلا فرنسيّة**
- الفقاعة — **بلا فرنسيّة**
- القادمة
- القواعد — **بلا فرنسيّة**
- الكابتن
- الكابتن في الطريق إليك
- الكابتن وصل
- الكاش والكليك يصلانك مباشرة
- الكاش يصلك مباشرة
- الكل
- الكيلومترات المشمولة:
- اللغة
- اللغة والمدينة
- اللوحة وحدها، واضحةَ الأرقام
- اللون
- المؤسِّس
- المال وصل قبل إنهائك الرحلة — قيدُ أرباحك في المحفظة تلقائي.
- المبالغُ بخطواتِ {0} {1} في بلدك
- المبلغ
- المبلغ (
- المبلغ المجمّد في محفظتك، وتقدر تفكّه بأي وقت — **بلا فرنسيّة**
- المبلغ المستهدف — **بلا فرنسيّة**
- المبلغ بين {0} و{1}.
- المبلغ لا يطابق رصيدك.
- المبلغُ يكون من مضاعفات {0} {1}
- المبلغ: {0} {1} · {2}
- المتبقّي
- المتبقي {0}
- المتبقّي هذا الشهر
- المتجر — **بلا فرنسيّة**
- المتجر والكراج
- المجمّد في حصّالتك — **بلا فرنسيّة**
- المحادثةُ غيرُ متاحةٍ الآن.
- المحجوز لك، ويعود عند إغلاق حسابك.
- المحصَّل − العمولة
- المحطة التالية
- المحفظة
- المدّة المقدّرة
- المدينة
- المرآب — **بلا فرنسيّة**
- المرجع الذي أدخله الراكب
- المرجع الذي أدخله الراكب لا يطابق أي حوالة وصلتني
- المركبات
- المركبة
- المركبةُ زينةٌ على الخريطة — لا تغيّر أجرتك ولا فئةَ سيارتك ولا أولويتَك في الطلبات.
- المركبة من الأمام
- المركبة من الخلف
- المركبة والمستندات
- المركبة والوثائق
- المزيد
- المسار
- المسار الفعلي مسجَّلٌ مع الرحلة، وتراه الإدارة حين تفصل في النزاع.
- المساعدة — **بلا فرنسيّة**
- المساعدة والخصوصيّة
- المسافة الفعلية
- المسافة المقدّرة
- المستحقّات
- المستحقّات عليك
- المستلم
- المستندات
- المستوى
- المستوى {0}
- المستوى والمهام
- المظهر
- المظهر والعرض
- المفتاحُ الأعلى — إطفاؤه يُسكت كلَّ شيءٍ عدا نغمة الطلب.
- المفعَّلةُ وحدَها تظهر على الخريطة — اضغط أيَّ مركبةٍ لتفعيلها.
- المقاعد
- المقاعد الأمامية والخلفية
- المكافأة {0} — تُضاف إلى محفظتك حين تبلغ الهدف
- المكالماتُ غيرُ متاحةٍ في وضع التجربة.
- الملاحة
- المهامُّ والمكافآت
- الموعد — **بلا فرنسيّة**
- الموقع
- الموقع في الخلفية
- الموقع في الهاتف مطفأ — **بلا فرنسيّة**
- الميكروفون
- إلنترا
- النساء فقط
- النقاطُ تتحوّل إلى «رصيد اشتراك» يدفع اشتراك TAXO وحدَه — لا يُسحب ولا يُحوَّل ولا يُصرف نقداً. — **بلا فرنسيّة**
- النقاطُ لا تنتهي ما دمت تستعمل TAXO؛ تنتهي بعد {0} شهراً بلا رحلات
- الهوية الشخصية
- الواجهة كاملةً واللوحة ظاهرة
- الوثائق
- الوجهاتُ يقولها الراكب
- الوجهة
- الوصف
- الوقتُ الباقي
- إلى
- إلى اشتراكي
- إلى الاشتراك
- إلى المحفظة
- إلى نقطة الالتقاء
- اليوم
- اليوم {0}
- اليومُ يُحتسب إن عملت {0} متّصلةً بين {1} و{2}.
- إم جي
- أماكنُ الخريطة والبحث (Overture Places: CDLA-Permissive 2.0 وApache-2.0 وCC0 بحسب المزوّد)، والمباني (Overture Buildings: ODbL)
- إمجراند
- أمس
- أمس {0}
- امسح الكود ونزّل TAXO، — **بلا فرنسيّة**
- امسح رمز QR
- إن لم يبلغه المحجوزُ قبل المهلة أُلغيت الرحلةُ وحدَها، وعاد إلى كلِّ راكبٍ مالُه كاملاً — بلا أثرٍ عليك.
- أنا كابتن مؤسِّس #{0} في TAXO
- أنت
- أنت خارج التوزيع حتى التجديد.
- أنت سفيرُ المؤسّسين هذا الأسبوع — جئتَ بأكثر كباتن اعتُمدوا.
- أنت في وضع التجربة
- انتظارٌ
- انتهاءُ نقاطٍ بلا رحلات
- انتهى
- انتهى اشتراكك
- انتهى في {0}
- انتهى هذا الطلب
- أنثى
- أنجزتَ مهامَّ الشهر كلَّها —
- أندرُ ما في المتجر — ويراها راكبُك بعد قبول الرحلة.
- انزعه — **بلا فرنسيّة**
- انسخ
- انسخ المرجع أوّلاً — ثم أخبرنا أنك حوّلت.
- إنشاء حساب كابتن — الخطوة {0} من {1}: {2}
- انضمّ كابتناً
- انطق الطلب — **بلا فرنسيّة**
- انطلق مع
- انطلقت
- انطلقتُ
- انطلقتَ — أرقامُ ركّابك تحت أسمائهم.
- انقضت المهلة
- انقل رصيدك إلى حساب آخر في TAXO، ثم عد إلى هذه الشاشة.
- إنهاء
- إنهاء الرحلة
- إنهاء كل الجلسات
- أنهيتَ الرحلة — أجرتُها في كشف محفظتك.
- اهتزاز فقط
- أهدافك ومالك المجمّد — تفكّه بأي وقت — **بلا فرنسيّة**
- أهدافي
- أهلاً بك كابتناً في TAXO
- أو
- أو اكتب كودي وأنت بتسجّل: — **بلا فرنسيّة**
- أو اكتب مبلغاً
- أوائلُ كباتن TAXO المعتمَدين يحملون رقماً دائماً وشارةً خاصّة — يُعطى الرقمُ لحظةَ اعتماد الحساب.
- أوافق
- أوافق — اطلب السلفة
- أوافق أن أُعرض في «لك اليوم» إن اختِرت
- أوافق على ضياع الرصيد
- أوبتيما
- أوبو / ريلمي / ون بلس — **بلا فرنسيّة**
- أوتلاندر
- أودي
- أوكتافيا
- أول اشتراكٍ يهديك واحدة، والمتجر فيه غيرها.
- أيّامٌ مجّانيّةٌ من عروض TAXO
- إيقاف الاستقبال
- ٱ — **بلا فرنسيّة**
- بأجرة {0} كما سُعّرت للراكب، وتظهر الفئةُ والأجرة على بطاقة الطلب قبل القبول.
- باجيرو
- باسات
- باسم
- باقٍ {0}
- باقٍ {0} و{1}
- باقات الاشتراك
- باقة
- باقي {0} — **بلا فرنسيّة**
- باقي {0} مقعد مؤسِّس
- بالأرقام اللاتينية، ومنازله العشرية الثلاث.
- بالساعة
- بالمتابعة توافق على
- بالينو
- بانتظار إشارة الموقع
- بانتظار إشارة الموقع…
- بانتظار التأكيد
- بانتظار الدفع
- بانتظار الراكب
- بانتظار الطلبات
- بانتظار الطلبات…
- بانتظار تأكيدك
- بانتظار كابتن
- بانتظار من يسلّمك الغرض
- بايك
- ببطاقتك البنكيّة — تُخصم مستحقّاتُك فورَ اكتمال الدفع، بلا مراجعة. — **بلا فرنسيّة**
- ببطاقتك البنكيّة — يُفعَّل اشتراكُك فورَ اكتمال الدفع. — **بلا فرنسيّة**
- بتوصل للدعم مباشرة وبخصوصيّة
- بتوقيت {0}. — **بلا فرنسيّة**
- بدء الرحلة
- بدءُ الرحلة والوصولُ والإنهاءُ والتحصيلُ ودخولُ المال والإشعارات — دون نغمة الطلب.
- بُدِّلت طريقتُها
- برادو
- برتقالي
- برسالة نصية
- برونزيّة — **بلا فرنسيّة**
- بريدي موب
- بريوس
- بصمة الإصبع
- بصمة الوجه
- بطاقاتُ الدفع التي حفظتَها
- بطاقات المؤسِّس
- بطاقاتك وأماكنك المحفوظة
- بطاقاتي غيرُ المبيعة
- بطاقة
- بطاقة الأسبوع — **بلا فرنسيّة**
- بطاقة الحالة 1080×1920 — **بلا فرنسيّة**
- بطاقة الذهبية أو CIB على صفحة {0} الآمنة — يُضاف فورَ تأكيده
- بطاقة الذهبية أو CIB على صفحة {0} الآمنة — يُفعَّل فورَ تأكيده
- بطاقة المؤسِّس
- بطاقة الملفّ — **بلا فرنسيّة**
- بطاقة المنشور 1080×1350 — **بلا فرنسيّة**
- بطاقة Google داخل التطبيق، بدون ما تطلع منه
- بطاقة TAXO
- بعد
- بعد أوّل مشوار مدفوع له، {1} كم أو أكثر، من جوّال غير جوّالك، وبحدّ {0} بالشهر.
- بغيره لا تصلك طلبات: التوزيع يبحث عن أقرب كابتن إلى نقطة الانطلاق.
- بغيره يتوقف بثّ موقعك حين تغلق التطبيق، فتخرج من التوزيع وأنت تعمل.
- بغيره يوقف النظام خدمة الموقع بعد دقائق من إطفاء الشاشة — فتبدو متصلاً وأنت غائب.
- بغيرها لا تصلك بطاقة الطلب وأنت خارج التطبيق.
- بقشيش
- بقشيش — كاملاً بلا عمولة
- بقشيش مدفوع
- بقي {0} فقط
- بقي لك اليوم {0} بطاقة · رصيدُ محفظتك {1} {2}
- بلا اشتراكٍ ساري لا تصلك طلبات ولا يراك أحد. اشترك لتستقبل الطلبات.
- بلا تأثير
- بلا رسومٍ ولا تكاليفَ أخرى
- بلا رمز
- بلا عمولة على الرحلة حالياً
- بلا هذا المرجع لا يُعرف أنّ الحوالة منك — فيتأخّر تأكيدها.
- بلّغ عن هذه الصورة
- بلغتَ سقفَ هذا الشهر ({0}). ما يُسجَّل بعده يبقى منسوباً لك ولا يُدفع حتى الشهر القادم.
- بنرفق معها نسخة التطبيق ونوع الجهاز بس، عشان نفهم المشكلة أسرع — بدون موقعك ولا أي بيانات ثانية.
- بنك
- بنّي
- به تظهر بطاقة الطلب فوق أي شاشة وأنت تقود. وبدونه يظهر إشعار يملأ الشاشة بدلاً منها.
- بولو
- بوليفارد العبدلي
- بي إم دبليو
- بياناتُ الخرائط والبحث — **بلا فرنسيّة**
- بياناتُ الخريطة والطرق والأماكن — من مساهمي OpenStreetMap، برخصة قاعدة البيانات المفتوحة (ODbL) — **بلا فرنسيّة**
- بيانات المركبة
- بياناتك الشخصية
- بيج
- بيجو
- بيع بطاقات TAXO
- بيعُ بطاقات TAXO غيرُ مفتوحٍ في بلدك الآن.
- بيكانتو
- بين المدن
- ة — **بلا فرنسيّة**
- تابع إلى صفحة البطاقة — **بلا فرنسيّة**
- تابع إلى صفحة الدفع — **بلا فرنسيّة**
- تابع كابتنك وشارك رحلتك
- تأثيراتٌ تركّبها على سيارتك ويراها راكبك بعد قبول الرحلة. تصل إلى بلدك قريباً. — **بلا فرنسيّة**
- تاج — **بلا فرنسيّة**
- تأخذ TAXO نسبةً من أجرة الرحلة، تجدها «عمولة TAXO» في محفظتك بقيمتها — **بلا فرنسيّة**
- تاريخ التحويل
- تاريخ الميلاد
- تاريخ الميلاد (اختياري)
- تأكّد من الإملاء أو جرّب اسماً أقصر — أو حدّد المكان على الخريطة — **بلا فرنسيّة**
- تأكّد من وصولها إلى حسابك قبل أن تؤكد — تأكيدُك هو ما يُثبّت الدفعة، والمال يبقى معك ولا يمر بمحفظتك.
- تأكيد
- تأكيد الاستبدال
- تأكيد الإلغاء
- تأكيد البلاغ
- تأكيد الحذف
- تأكيد شراء
- تأكيد طلب السلفة
- تأكيدٌ ينتظرك
- تباين عالٍ — **بلا فرنسيّة**
- تبقى كما هي: تُحوَّل رصيداً لاشتراكك من صفحة الالتزام
- تتوقّف الطلباتُ الجديدةُ عند {0}، أو حين يمضي على أقدمها {1} — وتعود فورَ أن تؤكّد أو تعترض.
- تتوقف طلبات الرحلات فوراً.
- تجاوز الانتظارُ السقف — يمكنك إنهاء الرحلة عند هذه المحطة بدل الاستئناف.
- تجاوز الانتظارُ حدَّه — لك أن تستأنف أو تُنهي، والقرارُ قرارك.
- تجديد الترخيص — **بلا فرنسيّة**
- تجربة
- تجربة كضيف
- تجربة كضيف — بلا رقمٍ ولا حساب
- تجميد في الحصّالة — **بلا فرنسيّة**
- تحتاج مستوىً أعلى
- تُحتسب من هاتفٍ حقيقيّ داخل منطقة الخدمة، بلا محاكٍ ولا موقعٍ وهميّ، ولحسابٍ واحدٍ في الجهاز. — **بلا فرنسيّة**
- تحديث
- تحديث الموقع الحالي
- تحديثٌ جديدٌ متاح
- تحرّش
- تُحفظ البطاقة حين تدفع بها وتختار حفظها — لا من هذه الشاشة.
- تحقق
- تحقّق
- تحقّق 🏆 — **بلا فرنسيّة**
- تحقّق الآن
- تحقّق من الشهادة — **بلا فرنسيّة**
- تحقّق منه
- تحقّق يومُك — تُضاف النقاطُ بعد منتصف الليل — **بلا فرنسيّة**
- تحمل
- تحويل الرصيد
- تحويل إلى دولة أخرى — **بلا فرنسيّة**
- تحويل صادر
- تحويلٌ من تطبيق BaridiMob أو حساب CCP ثمّ ترفع إيصالَه — ليس دفعاً بالبطاقة
- تحويل وارد
- تحويل وارد من دولة أخرى — **بلا فرنسيّة**
- تخرج من حسابك على كلِّ جهازٍ دخلتَ منه — وهذا منها — ولا تصل إشعاراتُ حسابك ولا طلباتُ الرحلات إلى أيٍّ منها. استعمله إن ضاع هاتفٌ أو حاسوب.
- تخص الحملات التسويقية وحدها — بطاقة الطلب تصلك في أي وقت.
- تُخصم {0}، ويبقى لك {1}
- تُخصم بطاقتك بالدولار الأمريكي: الدينار الواحد = {0} دولار. — **بلا فرنسيّة**
- تُخصم مستحقّاتُك فورَ اكتمال الدفع، ويعود استقبالُ الطلبات حين تبلغ صفراً. — **بلا فرنسيّة**
- تُخصم من محفظتك · تملكها دائماً
- تخطٍّ
- تخطي
- تدفع
- تدفع {0} {1}
- تُدفع الساعاتُ المحجوزة من محفظة الراكب عند البدء
- تدفع بعملةٍ رقميّةٍ من محفظتك (مثل USDC) بسعرٍ بالدولار الأمريكي: الدينار الواحد = {0} دولار. — **بلا فرنسيّة**
- تذكير جديد — **بلا فرنسيّة**
- تذكيرات السيارة — **بلا فرنسيّة**
- تراجع
- تراجع الإدارة مستنداتك عادةً خلال 24 ساعة.
- ترفض الطرد عند الاستلام؟
- ترفض الغرض عند الاستلام؟
- ترى الأجرة قبل أن تطلب، ولا مفاجآت في نهاية الرحلة.
- ترى السيارة على الخريطة لحظةً بلحظة، وتراسل الكابتن أو تتصل به بلا كشف رقمك، وترسل رابط رحلتك لمن تحب.
- ترى ما كسبته رحلةً رحلة، وتسحب من محفظتك، وتختار خطة الاشتراك التي تناسبك.
- تستقبل الطلباتِ طوال المدّة · رحلاتٌ بلا حدّ
- تستقبلين:
- تستلم الساعاتِ المحجوزة نقداً عند البدء
- تستلم المبلغ نقداً من مكتب TAXO بعد موافقة الإدارة — احمل بطاقة هويّتك.
- تستلمها من مكتب TAXO أو وكيلها — نُجهّزها ونخبرك حين تصبح جاهزةً للاستلام.
- تسجيل الخروج
- تسجيلُ الخروج وحذفُ الحساب في «حسابي».
- تسجيل الدخول
- تسوية
- تُشحن محفظتُك بالمبلغ عند الاعتماد ثمّ يُشترى الاشتراكُ منها.
- تشهد TAXO بأنّ — **بلا فرنسيّة**
- تصحيح
- تصفّح المتجر
- تصفّح متجر الهدايا
- تصلك الرحلة فقط إذا قبِل تفضيلُ الراكب جنسَك، وقبِل تفضيلُك جنسَه — الاتجاهان معاً. فراكبٌ اختار «الجميع» لن تصله رحلتُك إن كان تفضيلُك «النساء فقط».
- تصلك الطرودُ عرضاً كأيِّ رحلةٍ وعليها شارةُ «طرد». بعد القبول ترى اسمَ المستلم وعنوانَه وتتصل به، وتسلّمه الطردَ في الوجهة. وإن وجدتَ عند الاستلام ما لا تقبل نقلَه فارفض الطردَ من شاشة الرحلة — بلا مالٍ على أحد.
- تصلك الطلباتُ القريبة منك، وتتّصل أو تتوقّف متى شئت، وأرباحُك أمامك في التطبيق.
- تصلك الطلبات بعد اعتماد حسابك.
- تصلك الطلبات في اتّجاهها وحدها
- تصلك الطلبات في اتّجاهها وحدها حتى {0}
- تصلك رحلاتٌ من المطار وإليه، ومعها رسمُ المطار لك كاملاً. مطفأةٌ حتى تُشعلها.
- تصير نزاعاً
- تُضاف إلى اشتراكك بعد {0}
- تطبيق الرحلات في الأردن — **بلا فرنسيّة**
- تطبيق الرحلات في الجزائر — **بلا فرنسيّة**
- تطبيق الرحلات في ليبيا — **بلا فرنسيّة**
- تطبيق الملاحة
- تظهر أسماءُ ركّابك قبل الانطلاق بساعة، وأرقامُهم حين تنطلق.
- تظهر لراكبك بعد قبول الرحلة
- تظهر لراكبك بعد قبول الرحلة — لا على الخريطة قبلها.
- تظهر لكلِّ راكبٍ حولك على الخريطة، وفي رحلتك.
- تظهر للراكب
- تظهر هذه النسبةُ مختصرةً على الخريطة نفسِها — المس ⓘ في زاويتها لتراها. — **بلا فرنسيّة**
- تُعالج البطاقةَ شركةُ {0}، ورسمُها تتحمّله TAXO: تُخصم بطاقتك مستحقَّك وحدَه. واسمُها ما يظهر في كشف حسابك.
- تُعالج البطاقةَ شركةُ {0}، ورسمُها على الدافع: {1}. واسمُها ما يظهر في كشف حسابك. — **بلا فرنسيّة**
- تعديل
- تعديل الرقم
- تعديل بيانات المركبة
- تعمل حتى لو أطفأت الأصوات العامة — إطفاؤها من هنا وحده، وقد تفوتك طلبات.
- تعود الفقاعةُ إلى أقرب حافّةٍ حين تتركها. ولإخفائها اسحبها إلى ✕ أسفل الشاشة. — **بلا فرنسيّة**
- تعويض إلغاء
- تعويض حجز مضمون
- تغيّر رصيد محفظتك بعد موافقتك على ضياعه. استعد الحساب ثم اطلب الحذف من جديد.
- تغيير
- تغيير الزيت — **بلا فرنسيّة**
- تفاصيل الأرباح
- تُفتح صفحة الدفع: البطاقة الذهبية أو CIB أوّلاً، ثم تحويل BaridiMob. يُخصم المبلغ من مستحقّاتك فور تأكيد الدفع، ويعود استقبال الطلبات حين تبلغ صفراً.
- تُفتح مطالبة بكليك، تحوّل المبلغ إلى الحساب المكتوب فيها، ثم يراجعها مشرف خلال
- تفصل فيه الإدارة: مدفوعة أو غير مدفوعة.
- تفصيل السعر
- تفضيلاتُ الراكب
- تفعيل
- تفعيل الحساب
- تقبض الآن من الراكب
- تقبضه بيدك
- تقبل رحلةً مجدولةً قبل موعدها، وتؤكّد قبله بساعة.
- تُقتطع تلقائياً من أرباح رحلاتك، ومهلتُها {0}.
- تقديرياً
- تقريب
- تقريرٌ تقنيٌّ بلا رقمك ولا موقعك ولا رصيدك — يقول أين توقّفت الشاشة. وزرُّ «أرسل تقريراً» يعمل ولو أطفأته.
- تقييم الركّاب
- تقييمك للراكب
- تقييمك هذا الأسبوع
- تقييمك يهمّنا
- تُلغى الرحلةُ بلا مالٍ على أحد.
- تلقائي
- تم
- تملكها
- تنبيه
- تنبيه الطلب الوارد
- تنبيه الطلب بملء الشاشة
- تنتهي خلال {0} · {1}
- تنتهي في
- تنتهي في — {0}
- تنتهي في {0}
- تنزيل الفاتورة PDF — **بلا فرنسيّة**
- تواصل معنا على واتساب
- توسان
- توسيع
- توليدو
- تُوهب ولا تُباع — وتظهر لكلِّ من حولك على الخريطة.
- توهّج — **بلا فرنسيّة**
- توهّج المؤسِّس — **بلا فرنسيّة**
- توهّجُ المؤسِّس ورقمُك على خريطة راكبك
- توهّجٌ بنفسجيٌّ حولها على خريطة راكبك
- تويوتا
- تيجو
- تيريوس
- ث
- ثم
- ثم أكّد من الزرّ أدناه.
- ثم فعّل الثلاثة: «التشغيل التلقائي» و«التشغيل الثانوي» و«التشغيل في الخلفية». — **بلا فرنسيّة**
- ثمن الاشتراك
- ج
- جارٍ إرسال الرمز…
- جارٍ الآن
- جارٍ الاتصال…
- جارٍ التحميل…
- جارٍ الحفظ…
- جارٍ تأكيد الدفع…
- جارٍ تجهيز الفاتورة… — **بلا فرنسيّة**
- جارٍ تحديد موقعك…
- جارٍ تحميل المدن…
- جارٍ قراءة العنوان…
- جارٍ…
- جارية
- جامعة
- جاهزةٌ في {0}
- جاهزة للاستلام
- جبل القلعة
- جبل اللويبدة
- جدِّد
- جدّد
- جدِّد {0}
- جدّد الآن لتبقى في التوزيع.
- جدِّد أو غيّر خطّتك
- جديد
- جرانتا
- جرّب التبديل بين Wi-Fi وبيانات الهاتف
- جرّب النغمة
- جرّب TAXO: اطلب رحلتك، واعرف السعر قبل أن تؤكّد، وتابع كابتنك على الخريطة.
- جزءٌ من الأماكن عبر Overture — برخصة Apache-2.0، © Foursquare Labs, Inc.
- جمّد — **بلا فرنسيّة**
- جمّد الآن — **بلا فرنسيّة**
- جمّد في «{0}» — **بلا فرنسيّة**
- جولة في التطبيق
- جولف
- جيتا
- جيلي
- ح
- حادث
- حافزُ المشوار الثابت
- حال الطلب
- حالة واتساب — **بلا فرنسيّة**
- حالتك واشتراكك على الشاشة الرئيسيّة بلمسة. — **بلا فرنسيّة**
- حتى
- حتى الآن
- حتى الراكب
- حتى لا تصير «غير متّصل» والتطبيق في الخلفية — خطوات البطارية لهاتفك: — **بلا فرنسيّة**
- حتى مكان الغرض
- حجزُ مقعدٍ بين المدن
- حجزٌ واحد
- حجزان
- حجزُك المضمون قريب — أكّده الآن، وإلا عاد لغيرك
- حجوزُك المضمونة القادمة
- حدّث الآن
- حدّثنا شروطَنا
- حدّد على الخريطة — **بلا فرنسيّة**
- حذف
- حذف الحساب
- حذف حسابي
- حرّك الصورةَ وكبّرها لتملأ الدائرة
- حركة المحفظة:
- حسابُ تجربة — تصل كلَّ سوقٍ ولو كان مغلقاً، ورصيدُه «رصيد تجريبي» لا يغادر المنصّة
- حساب معتمد
- حسابٌ معتمد
- حساب CCP
- حساب CliQ للسحب
- حسابك مجدول للحذف
- حسابك مُعتمد — وهذا ما يعنيك قبل أول رحلة.
- حسابك مُلغى
- حسابك نفسُه في تطبيق Taxo — بلا تسجيل دخول
- حسابك ووثائقك معتمدة
- حسابه قيد المراجعة
- حسابي
- حصّالتي — **بلا فرنسيّة**
- حصّالتي هذا الأسبوع — **بلا فرنسيّة**
- حصّالتي هذا الأسبوع في TAXO — **بلا فرنسيّة**
- حصّل من الراكب {0}
- حفظ
- حقّقت هدفي مع TAXO 🏆 — **بلا فرنسيّة**
- حقّقت هدفي! — **بلا فرنسيّة**
- حكومي — **بلا فرنسيّة**
- حلقةٌ حول الفقاعة تمتلئ بصافي اليوم — للعرض وحدَه. — **بلا فرنسيّة**
- حلقتان تنبضان حولها على خريطة راكبك
- حمّل TAXO Driver — **بلا فرنسيّة**
- حوالةٌ بمرجع
- حوالة بنكية
- حوالة كليك بانتظار تأكيدك
- حوّل {0} إلى رصيد اشتراك
- حول التطبيق والتراخيص — **بلا فرنسيّة**
- حوّل المبلغ بكليك إلى
- حوّل المبلغ نفسَه، واكتب مرجع TAXO في خانة الملاحظة إن وُجدت.
- حوّل إلى حساب كليك
- حوّل ثمّ أرفق الإيصال — يُضاف بعد المراجعة
- حوّله لمستخدم آخر
- حين تتمّ الرحلةُ معك في وقتها.
- حين تختارين «الراكبات فقط» لا تصلك إلا طلبات الراكبات.
- حين تضغط «استقبال»، يبثّ TAXO موقعك إلى خادمنا والشاشة مطفأة — ليُعرض — **بلا فرنسيّة**
- خ
- خادم الدولة متوقف حالياً — **بلا فرنسيّة**
- خارج
- خارج موسمها
- خاص — **بلا فرنسيّة**
- ختم المؤسِّس — **بلا فرنسيّة**
- خدماتك
- خدمةُ بلاطات الخريطة — **بلا فرنسيّة**
- خذ قيمتَها نقداً قبل أن تُريه الرمز.
- خرائط قوقل
- خروج
- خصم عرض راكب — **بلا فرنسيّة**
- خصم مشاركة
- خصم من المحفظة
- خصوم عروض الركّاب هذا الشهر — **بلا فرنسيّة**
- خطتك الحالية
- خلال المهلة
- خلال فترة الخدمة المجانية تتحمّل خصومات عروض الركاب كشريك TAXO للإطلاق. — **بلا فرنسيّة**
- خلوّ من اعتراضات الدفع
- د
- دائرة حكومية
- دائم
- دائم · سفير TAXO
- داخل
- داستر
- داكن
- داكن دائماً
- داكنٌ من السادسة مساءً إلى السادسة صباحاً
- دايهاتسو
- دخول
- درجتي
- دعوتَ {0} — شوفهم وحالَهم
- دعوةُ صديق
- دُفع {0} {1} ({2}) وقُيّد في محفظتك. والباقي {3}.
- دُفع {0} {1} وبدأ اشتراكك.
- دفعٌ آمن — بياناتُ بطاقتك لا تصل إلى TAXO — **بلا فرنسيّة**
- دفعٌ آمن من محفظتك الرقميّة — لا تصل مفاتيحُها إلى TAXO — **بلا فرنسيّة**
- دفع أقلَّ من الأجرة
- دفع الاشتراك
- دفع الراكب {0} {1} من محفظته، وقُيّدت في محفظتك. والباقي {2}.
- دفع إلكتروني
- دفع رحلة
- دقائق.
- دقيقة
- دقيقة واحدة — **بلا فرنسيّة**
- دقيقتان — **بلا فرنسيّة**
- دقيقتين — **بلا فرنسيّة**
- دوّامة — **بلا فرنسيّة**
- دولةُ حسابك
- ديسمبر — **بلا فرنسيّة**
- ذكر
- ذهاب
- ذهبي
- ذهبية
- ذهبيّة — **بلا فرنسيّة**
- ر
- رائع
- رابطك وملصق سيارتك ومن دعوتَهم
- راجع أسباب رفض مستنداتك أدناه، ثم أعد رفعها.
- راجع الإدارة
- رادار — **بلا فرنسيّة**
- راسِله بدلاً من ذلك
- راف 4
- راكب
- راكبٌ تجريبيّ
- راكب هذه الرحلة
- راكبٌ ينتظر تأكيدك
- راكب TAXO
- راكباً
- راكبان ينتظران تأكيدك
- رأيُك أو خللٌ رأيتَه — يصل فريقَ TAXO مباشرة
- رأيُك أو خللٌ رأيتَه أو فكرةٌ تريدها — اكتبها هنا وتصل فريقَ TAXO مباشرة، ومعها إصدارُ التطبيق ليُعرف ما كنتَ تستعمل.
- رحلات
- رحلات الأسبوع السابق
- رحلات اليوم
- رحلات اليوم: {0}
- رحلاتٌ مكتملة
- رحلاتٌ مكتملةٌ أكثر ترفع درجتك — اتّصل في ساعات الذروة.
- رحلاتُك
- رحلاتي
- رحلة
- رحلة مشتركة — راكبان
- رحلةٌ مضمونةٌ أكّدتَها — إلغاؤها يأخذ من محفظتك حتى
- رحلةٌ مكتملة
- رحلة نسائية ·
- رحلة واحدة
- رحلتان
- رحلتُك بين مدينتين — تعلنها بمقاعدها وأقلِّ عددٍ تنطلق به، فيحجز الركّابُ مقاعدَ من محافظهم أو السيارةَ كاملةً نقداً لك.
- رحلتين — **بلا فرنسيّة**
- رخصة التاكسي
- رخصة القيادة
- رخصة المركبة
- رخصة المركبة والتأمين
- رخصةٌ أو تأمينٌ ينتهي يوقف استقبالك حتى تُراجَع الوثيقةُ الجديدة. — **بلا فرنسيّة**
- ردّ
- ردّ الدعم:
- ردُّ حجزٍ بين المدن
- ردّ رسم الضمان
- رُدّت
- رسالة
- رسم الانتظار عند المحطات
- رسم إلغاء
- رسم المحطات ({0})
- رسم الوقفات أثناء الرحلة
- رسم تحويل بين الدول — **بلا فرنسيّة**
- رسم حجز مضمون
- رسم ضمان محفوظ
- رسوم الدفع بالبطاقة
- رصيد الاشتراك — **بلا فرنسيّة**
- رصيدُ البطاقة للرحلات فقط، ولا يُسحب نقداً. تجد رمزَها في «هداياي».
- رصيدُ المحفظة
- رصيدُ أيّامك المجّانيّة
- رصيدٌ للرحلات
- رصيد محفظتك
- رصيد من نقاطك
- رصيدك
- رصيدك الآن
- رصيدك الآن:
- رصيدك كلُّه محجوز — التفصيل أدناه.
- رصيدُك يكفي «{0}»
- رفض
- رُفضت
- رفضتَ هذا الإذن مرّتين، فلا يعرض النظام نافذته مرّةً أخرى. امنحه من إعدادات التطبيق متى شئت.
- رفع الوثائق
- رفعُ مستندٍ من جديد يستبدل القديم ويعيده «قيد المراجعة». وإن كان حسابك معتمداً فسيعود قيد المراجعة حتى تُقبل الوثيقة الجديدة.
- رُفعت {0}
- رُفعت كما هي ({0}) — لا حاجة للضغط
- رقم التحويل
- رقم الحساب
- رقم الحساب المصرفيّ أو IBAN
- رقمُ الحساب ثمّ المفتاح (خانتان) كما في دفتر الصكوك البريديّة.
- رقم اللوحة
- رقم الهاتف
- رقم CCP ومفتاحه
- رقم RIB
- رقم RIP
- رقمُك مسجّلٌ في التطبيق الآخر. أضِف هذا الملفّ إلى حسابك نفسِه — رقمٌ واحد، ومحفظةٌ منفصلةٌ لكلِّ ملفّ.
- ركّاب
- ركّابٌ ينتظرون تأكيدك
- ركبت معي؟ — **بلا فرنسيّة**
- ركبت TAXO 2 — **بلا فرنسيّة**
- ركّبه — **بلا فرنسيّة**
- ركّبه الآن — **بلا فرنسيّة**
- رمادي
- رمز البطاقة
- رمز التحقق
- رمز الدعوة (اختياري)
- رمزٌ لمرّةٍ واحدة — وتبقى داخلاً حتى تخرج بنفسك.
- رمز PIN تستعمله في الصرّاف فقط — ولا تكتبه في صفحة الدفع.
- رنين الطلب حتى في الوضع الصامت
- رينو
- ريو
- زرّ الموقع (GPS) في الهاتف مطفأ، فلا يُعرف مكانك ولو مُنح الإذن. — **بلا فرنسيّة**
- س
- ساري
- ساري · باقٍ {0}
- سارية
- سارية حتى {0}
- ساعات
- ساعات الاتصال
- ساعات الهدوء
- ساعات الهدوء للعروض
- ساعة
- ساعة واحدة
- ساعتان
- ساعتين
- ساعدنا نتحسّن
- سامسونغ — **بلا فرنسيّة**
- سبب الإلغاء
- سبتمبر — **بلا فرنسيّة**
- سبورتاج
- ستّةَ عشرَ حرفاً كما تحت الطبقة الفضيّة
- ستُحجب صورةُ هذا الراكب فوراً عن الجميع، ويُعرض البلاغُ على مشرفٍ يفصل فيه. ولا يُلغى البلاغُ بعد إرساله.
- ستُحذف صورتك، ويظهر حرفُ اسمك بدلاً منها.
- ستُسأل عن الرمز البريدي لمدينتك، واختر «شخص خاص»
- ستُطلب منك 3 أرقام من خلف بطاقتك (CVV2)، لا رمز PIN
- ستظهر هنا كل رحلةٍ أنهيتَها، بأجرتها وتفصيلها.
- سجّل
- سجّل الدخول بحساب الكابتن، ثمّ افتح هذا الرابط من جديد.
- سجل الرحلات
- سجلّ النقاط
- سجّل بياناتك، ثم مركبتك ووثائقك.
- سجّل في TAXO برمزي {0}
- سجّل كابتناً
- سجلات الرحلات والمعاملات المالية تُحفظ لأسباب قانونية ومحاسبية بعد الحذف، بلا اسمك ولا رقمك.
- سجّلنا دفعك. ستتم المراجعة خلال
- سجّلنا رقمك، وسنُعلمك فور الإطلاق.
- سجّلوا بكودك
- سحب
- سحب الرصيد
- سداد المستحقات
- سداد المستحقّات
- سدادُ سلفة
- سدّد الآن
- سدّد الباقي من المحفظة
- سدّد بكليك
- سدّد كلَّه
- سدّده من «سدّد الآن» بالبطاقة الذهبية أو CIB، أو بتحويل BaridiMob.
- سعر متفاوض عليه
- سعرُها المجمَّد دُفع من اشتراك الراكب وقُيّد في محفظتك — لا نقدَ ولا قناة.
- سعرُها المجمَّد يُدفع من اشتراك الراكب ويُقيَّد في محفظتك — ستظهر الدفعةُ هنا وفي سجل رحلاتك.
- سفير TAXO
- سقفُ ما يُسمح أن يتراكم عليك:
- سقفُ هذا الشهر {0} إحالات — بقي لك {1}.
- سقفُك الحالي
- سكودا
- سلفة
- سلفةٌ تجاوزت مهلتها
- سلفةٌ تُقتطع من أرباح رحلاتك
- سلفتُك القائمة
- سُلِّم
- سلّمتُ الغرض — إنهاء
- سلوك غير لائق
- سماح — **بلا فرنسيّة**
- سنة {0} — **بلا فرنسيّة**
- سنة الصنع
- سنتافي
- سنترا
- سوبيرب
- سورينتو
- سوزوكي
- سوق التجربة
- سوناتا
- سويفت
- سيات
- سيارةُ هويّتك
- سيارة TAXO
- سيارة TAXO بلون مركبتك
- سيارتك
- سيّارتُك الآن على الطريق
- سيارتك الأصليّة
- سيّارتُك المرقّمة وصلت
- سيارتك كما هي
- سياسة الخصوصية
- سيتم خصم القيمة من البطاقة بما يعادلها بالدولار
- سيُحذف حسابك في {0}. وتستطيع التراجع قبل ذلك بتسجيل الدخول.
- سيُحذف حسابك في TAXO نهائياً بعد {0} يوماً من تأكيد الطلب. — **بلا فرنسيّة**
- سيُحذف حسابك نهائياً في {0}. إن غيّرت رأيك فاستعده الآن — يعود كما كان.
- سيراتو
- سيريون
- سيفيك
- سيليريو
- شاراتي
- شارتي — **بلا فرنسيّة**
- شارع الرينبو
- شارك
- شارك التطبيق
- شارك الرابط
- شارك رابطك، أو خلّي زبونك يمسح الكود من ملصق سيارتك.
- شارك في حالة واتساب — **بلا فرنسيّة**
- شاركنا ملاحظاتك
- شاومي / ريدمي / بوكو — **بلا فرنسيّة**
- شحن
- شحن الرصيد
- شحن المحفظة
- شحن ببطاقة TAXO
- شحن رصيد
- شُحن رصيدك
- شحنها راكب
- شراء
- شراء بـ
- شراء باقة كيلومترات — **بلا فرنسيّة**
- شراء بطاقات TAXO للبيع
- شراء مركبة
- شرر — **بلا فرنسيّة**
- شرطُ السداد
- شروط الاستخدام
- شروطُ السلفة
- شريك TAXO للإطلاق — **بلا فرنسيّة**
- شفق — **بلا فرنسيّة**
- شكر
- شكوى على رحلة
- شكوى على هذه الرحلة
- شهادةُ كابتنٍ مؤسِّس — **بلا فرنسيّة**
- شهرياً
- شيري
- شيفروليه
- ص
- صاحب الغرض
- صارت الدفعة نزاعاً تفصل فيه الإدارة.
- صافي
- صافي ({0})
- صافي اليوم
- صافي ما دخل محفظتك
- صافيك تقريباً {0} {1} بعد عمولة {2}٪ — **بلا فرنسيّة**
- صُغِّرت قبل الرفع: {0} ← {1}
- صغيرة — **بلا فرنسيّة**
- صِف ما نسيته — يصل الكابتنَ وفريقَ الدعم، ويردّون عليك هنا بلا أرقام هواتف.
- صفحة البطاقة تنتهي خلال {0} تقريباً — أكمل الدفع هناك، أو ابدأ دفعةً جديدةً بعد انتهائها.
- صفحة البطاقة صالحةٌ نحو {0} دقائق — جهّز بطاقتك وهاتفك (لرمز الرسائل) قبل أن تضغط.
- صفحة الدفع
- صني
- صوت الإرشاد
- صوّر الإيصال، ثمّ اكتب رقم التحويل وتاريخه أدناه وأرفق الصورة.
- صورة الإيصال
- صورة المركبة
- صورة أو PDF
- صورةٌ أو PDF — إجباريّة
- صورتك الجديدة قيد المراجعة — يرى الركّابُ صورتك المعتمَدة حتى تُعتمد.
- صيانة
- صيدلية
- طرابلس
- طرد
- طريق مغلق
- طريقة الدفع
- طريقك يبدأ هنا.
- طلبُ الرحلة يرنّ دائماً وأنت متّصل بنغمة «TAXO بيب بيب» — والنغمةُ التي تختارها لبقيّة الإشعارات.
- طلب جديد ·
- طلب سحب
- طلب نسائي
- طلبات السحب
- طلبات المطار
- طلبات سحب قائمة تحجز من رصيدك — تفصيلُها في «طلبات السحب».
- طلباتي
- طلباتي ومحادثات الدعم
- طلبك قيد المراجعة
- طوارئ
- عادية
- عُدّ مبلغُ رحلة
- عُدتَ من صفحة الدفع
- عددُ من اقتنوها
- عدم السماح — **بلا فرنسيّة**
- عرض آخر
- عرض الباقات
- عرض الراكب في التفاوض — المقدَّر
- عرض الشتاء
- عرض المزيد
- عرضٌ لك · وفّر {0}٪
- عرضك في التفاوض — بانتظار جواب الراكب على
- عروضٌ تنتظرك
- عشرون خانة كما في تطبيق بريدي موب.
- عشرون خانة كما في كشف حسابك البنكيّ.
- على بريدك الإلكتروني
- على بعد {0} كم
- على كلِّ رحلة. وتُجمَّد نسبتُك لحظةَ شرائك الاشتراك، فلا تتغيّر عليك ما دام سارياً.
- عليك
- عليك أقرب طلب، وليرى راكبك سيارتك على الخريطة حتى نهاية الرحلة. — **بلا فرنسيّة**
- عليك رسم إلغاء مستحق — ادفعه أولاً.
- عليك رسم إلغاء مستحق.
- عليك سلفة غير مسدّدة — سدّدها أولاً.
- عليك سلفة غير مسدّدة.
- عمّان
- عمليات البحث الأخيرة — **بلا فرنسيّة**
- عمولة
- عمولة {0}% فقط على كلِّ رحلة طوال اشتراكك
- عمولة {0}% فقط على كلِّ رحلة طوال الشهر
- عمولة المنصة
- عمولةُ رحلةٍ بين المدن قُبضت نقداً
- عمولة رحلة قبضتَ أجرتها نقداً
- عمولة TAXO
- عمولة TAXO هذا الشهر:
- عن الأسبوع الماضي
- عن الشهر الماضي
- عن أمس حتى هذه الساعة
- عند نقطة الالتقاط منذ {0}
- عندك حسابٌ في دولةٍ أخرى؟ ادخل منه — الدخولُ متاحٌ من كلِّ دولة.
- عيادة
- غداً
- غرامة اعتذار عن حجز مضمون
- غرضٌ نسيته في السيارة
- غير ذلك
- غير متاحة لك
- غير متصل
- غير متصلة
- غير مثبَّت
- غير مقيّد — **بلا فرنسيّة**
- غُيّرت بياناتٌ في رخصة المركبة، فعاد حسابُك «قيد المراجعة» حتى يعتمدها المشرف — ولا تصلك طلباتٌ حتى ذلك.
- فابيا
- فئةُ مركبتك مؤقّتة — تعمل كما هي حتى يؤكّدها فريقُ TAXO عند مراجعة مركبتك.
- فئةُ مركبتك يحدّدها فريقُ TAXO عند مراجعتها، من طرازها وسنة صنعها وصورها.
- فئةُ مركبتك يحدّدها فريقُ TAXO من طرازها وسنة صنعها وصورها.
- فاتح
- فاتح دائماً
- فاشلة
- فبراير — **بلا فرنسيّة**
- فتح إذن الموقع
- فتح إعدادات الموقع
- فتح الإعدادات
- فتح في الملاحة
- فتح نزاع
- فترتك المجّانيّة
- فترتك المجّانية حتى {0}
- فجر — **بلا فرنسيّة**
- فحص المركبة
- فريق الدعم
- فريقُ الدعم يردّ عليك هناك
- فُصل النزاع
- فصلت الإدارة: المبلغ لم يصلك
- فصلت الإدارة: المبلغ وصلك
- فضّي
- فضّيّة — **بلا فرنسيّة**
- فعّل «السماح بالإشعارات»
- فُعّل اشتراكك
- فُعّل اشتراكك — تجد تفاصيله في شاشة الاشتراك.
- فعّل التطبيق
- فعّل تطبيق TAXO
- فعّل قفل الشاشة وبصمة إصبع في إعدادات جهازك. وبصمة الوجه في أجهزة سامسونج لا تفتح هذه الميزة.
- فعّل TAXO
- فعّلناها لك. يراها راكبُك على الخريطة بعد قبول الرحلة، وتبدّلها متى شئت من «مركباتي».
- فعّلها
- فعّلها الآن
- فكّ — **بلا فرنسيّة**
- فكّ الآن — **بلا فرنسيّة**
- فكّ من «{0}» — **بلا فرنسيّة**
- فكّ من الحصّالة — **بلا فرنسيّة**
- فندق
- فهمت
- فورد
- فوق سقف هذا الشهر — لن تُدفع
- فوكاس
- فولكس فاجن
- في {0} — **بلا فرنسيّة**
- في الرحلة
- في الرحلة — إلى الوجهة — **بلا فرنسيّة**
- في الصفحة التالية اختر «السماح طوال الوقت» — **بلا فرنسيّة**
- في الصفحة التالية شغّل التشغيل التلقائي لـTAXO — **بلا فرنسيّة**
- في الصفحة التالية شغّل المفتاح — **بلا فرنسيّة**
- في الصفحة التالية شغّل المفتاح بجانب TAXO — **بلا فرنسيّة**
- في الطريق إلى الراكب
- في الطريق إلى صاحب الغرض
- في الطريق إلى مكان الغرض
- في النافذة التالية اختر «سماح» — **بلا فرنسيّة**
- في صفحة البطارية اختر «غير مقيّد» — **بلا فرنسيّة**
- في كراجك
- في كراجك — ركّبه متى شئت — **بلا فرنسيّة**
- في كراجك — فعّلها متى شئت
- في محطة توقّف — **بلا فرنسيّة**
- في محفظتك {0} — اسحبه قبل موعد الحذف، فلا يُحذف حسابٌ فيه رصيد.
- في محفظتك {0}. الرصيد لا يُسحب، فاختر قبل الحذف:
- في نزاع
- في واتساب
- في وضع التجربة لا دفعَ حقيقيّ — لا Chargily ولا بطاقة.
- في وضع التجربة لا يُسحب ولا يُحوَّل مالٌ حقيقيّ — الرصيدُ للعرض.
- فيت
- فيتارا
- فيتو
- فيوجن
- قبضتَه نقداً
- قبل المهلة بلا أثرٍ عليك، ويُردّ لكلِّ راكبٍ مالُه كاملاً.
- قبل أن تصير نزاعاً
- قبل أن نتّصل
- قبلتَ الحجز — تجده في «القادمة»، ونسألك قبل موعده: هل أنت في الطريق؟
- قبول
- قبول الطلبات
- قبول بسعره
- قبول تلقائي للطلبات القريبة
- قبول ورفض بالصوت — **بلا فرنسيّة**
- قد يطلب الشريكُ أوّلَ مرّةٍ صورةَ هويّتك وصورةً شخصيّة للتحقّق. — **بلا فرنسيّة**
- قراءة الكل
- قرأتُ وأوافق — **بلا فرنسيّة**
- قرأتُ ووافقتُ على {0}
- قريباً
- قريباً في {0} — **بلا فرنسيّة**
- قريباً للبيع
- قشقاي
- قفل الجهاز
- قناة «طلبات الرحلات»
- قناة الطلبات وحدها قد تكون مطفأة والإشعارات مفتوحة — فيصمت الطلب بلا سبب ظاهر.
- قيدَ الانتظار {0} — تصبح جاهزةً بعد {1} أيّام من رحلتها
- قيد التجهيز
- قيد التحويل — يصبح متاحاً في {0}
- قيد التحويل:
- قيد المتابعة
- قيد المراجعة
- قيد المراجعة — لا تصلك طلبات بعد
- قيد المعالجة
- قُيّد في محفظتك
- قيّم الآن
- قيّم التطبيق
- قيّم الراكب
- قيمتُها {0} {2} · يُخصم من محفظتك {1} {2}
- كابتن
- كابتن جديد؟
- كابتن ضيف
- كابتن مؤسِّس
- كابتن مؤسس TAXO 2026 # — **بلا فرنسيّة**
- كابتنك — **بلا فرنسيّة**
- كابتيفا
- كاش
- كاشٌ قبضتَه من الركّاب مباشرةً — لا يدخل رصيد محفظتك، ويظهر هنا لأنه من دخلك. — **بلا فرنسيّة**
- كاش من المكتب
- كاش وكليك قبضتَهما من الركّاب مباشرةً — لا تدخل رصيد محفظتك، وتظهر هنا لأنها من دخلك.
- كامري
- كبيرة — **بلا فرنسيّة**
- كتم
- كروز
- كل الحركات
- كل الخدمات
- كلُّ الطُّرز
- كل المتاح
- كل المستندات مقبولة
- كل رحلة تقرّبني من هدفي — **بلا فرنسيّة**
- كل عرضٍ يحمل الأجرة والمسافة ونقطة الالتقاط، وتقرّر أنت.
- كل ما يلزم ممنوح
- كلَّ يوم
- كليك
- كليو
- كم
- كم تريد أن تسدّد الآن؟
- كما اليوم — يسألك الهاتف
- كما في كشف حسابك البنكيّ، بالأرقام والحروف اللاتينيّة.
- كما هو مكتوب في الحساب — الحوالةُ إلى غير صاحبه تُردّ.
- كما يراها الراكب على الخريطة
- كما يظهر في الإيصال
- كمّل أوّل مشوار
- كمّل أوّل مشوار · +{0}
- كمّلوا أوّل مشوار
- كميّةٌ محدودة — ويراها راكبُك بعد قبول الرحلة.
- كن راكباً
- كودك لدعوة الركّاب والكباتن
- كورولا
- كولراي
- كوني راكبة
- كي لا يوقف الهاتفُ التطبيقَ وأنت متّصل.
- كيا
- كيف تدعو
- كيف تعمل المطابقة
- كيف تكسب النقاط
- كيف يصلك
- لا أثرَ لمستواك على ترتيب الطلبات في سوقك حالياً.
- لا اشتراك — اشترك للبدء
- لا اشتراك ساري
- لا اشتراك ساري — اشترك لتستقبل الطلبات
- لا أوافق — تسجيل الخروج
- لا باقات معروضة في سوقك الآن.
- لا بطاقات محفوظة
- لا تبدأ الرحلة قبل أن يطابق الرمز.
- لا تجديد تلقائي — جدّد قبل انتهائه.
- لا تستطيع طلب رحلة، ولا تصلك إشعارات.
- لا تستلم شيئاً
- لا تصلك إلا طلبات الراكبات.
- لا تصلك طلبات الآن
- لا تصلك طلباتٌ جديدةٌ حتى تؤكّد ما سبق — أكّد أو اعترض، وتعود الطلباتُ فوراً
- لا تظهر صفحة الدفع؟ افتحها كاملةً
- لا تُظهرها مجدداً
- لا تُغلق التطبيق بسحبه من التطبيقات الأخيرة وأنت متّصل. — **بلا فرنسيّة**
- لا تغيير في المضمون سوى تاريخ التحديث.
- لا تكتب رقمك أو رمز التحقق — تُحجب هذه تلقائياً قبل الحفظ.
- لا تملك من هذه الفئة
- لا دفعةَ في هذا الرابط — افتح المحفظة وانظر طلباتك
- لا دفعة كليك بانتظار تأكيدك على هذه الرحلة. النزاع متاح على دفعات كليك وحدها.
- لا رحلات
- لا رحلاتِ لك.
- لا سلفةَ قائمة
- لا شركةَ بهذا الاسم
- لا طرازَ بهذا الاسم
- لا طريقةَ دفعٍ متاحةٌ في بلدك الآن.
- لا طلبَ مرتفعاً في مدينتك الآن
- لا طلبات سحب
- لا عروضَ الآن.
- لا عروضَ الآن. تظهر هنا الحجوزُ المضمونةُ في فئة مركبتك قبل موعدها بيومٍ تقريباً.
- لا مدينةَ بهذا الاسم
- لا مركبة مسجّلة على حسابك. راجع الدعم لتسجيلها.
- لا مستحقّات عليك.
- لا مشاويرَ تنتظر الآن. تظهر هنا اشتراكاتُ الركّاب في سوقك حين لا يعتمدها أحد.
- لا مشاويرَ معتمدةً لك.
- لا نحتفظ برقم بطاقتك ولا برمزها السري — رمزٌ من المزوّد فقط. وتُحفظ البطاقة حين تدفع بها وتختار حفظها.
- لا نزاعَ مفتوح
- لا يُجمع موقعك وأنت غير متّصل. — **بلا فرنسيّة**
- لا يصلك إلا الركّاب الرجال.
- لا يُعتمد الكابتن قبل مراجعة الإدارة للمستندات.
- لا يُعدَّل من التطبيق. للتصحيح راسل الدعم.
- لا يُعكس شيءٌ الآن — يصل اعتراضُك فريقَ TAXO ويفصل فيه، والمبلغُ كما هو حتى الحكم.
- لاحقاً
- لاحقاً — تبقى في تفاصيل الرحلة
- لادا
- لانسر
- لتسجيل الدخول إلى TAXO Driver
- لتصلك الطلباتُ القريبة ويرى الراكبُ مكانك.
- لتصلك الطلباتُ والرسائلُ والمكالمات.
- لتظهر الفقاعةُ وطلبُ الرحلة وأنت في تطبيقٍ آخر.
- لتظهر المكالمةُ الواردةُ على شاشة القفل.
- لتظهر فقاعةُ رحلتك وأنت في تطبيقٍ آخر — أثناء البحث والرحلة وحدَهما، وحين تختارها من الإعدادات.
- لتعرف متى وصل الكابتن ورسائلَه ومكالماته.
- لتفعيل الدخول بالبصمة
- لحظة…
- لديّ حساب — دخول
- لدي حساب بالفعل
- لديك
- لديك بطاقة TAXO؟ أدخل رمزها
- لديك حساب؟
- لديك رحلة جارية — أنهِها أولاً.
- لديك رحلة جارية.
- لشخص آخر
- لك {0} — تصلك رحلاتُها قبل موعدها
- لك {0} — نسألك قبل الموعد بساعة
- لك اليوم — **بلا فرنسيّة**
- لك أن تعترض على كلٍّ قبل مهلته
- لك أن تعترض قبل
- لك حسابٌ بهذا الرقم في تطبيق Taxo. ادخل برمزٍ يصل رقمك لتضيف ملفّ الكابتن إلى حسابك نفسِه.
- لك حسابٌ في تطبيق Taxo؟ ادخل برقم هاتفك ورمزٍ يصلك، ويُضاف ملفّ الكابتن إلى حسابك نفسِه.
- لك كاملاً
- لكابتنٍ آخر
- لكلِّ سوقٍ حسابُ تجربةٍ بمحفظته وعملته — والانتقالُ يُسجَّل.
- للراكب، ويُنقص تقييمَك ويُسجَّل عليك إنذار. وبلوغُ
- للرحلة ·
- للسيارة
- للمستوى التالي:
- للمقعد ·
- للمكالمة مع الراكب داخل التطبيق، ولقول «قبول» أو «رفض» وشاشةُ الطلب ظاهرة إن اخترت ذلك.
- للمكالمة مع الكابتن داخل التطبيق والبحث بالصوت.
- لم أدفع — ألغِ هذه الدفعة
- لم أستلم المبلغ
- لم أستلم هذا المبلغ
- لم يتحقّق — **بلا فرنسيّة**
- لم يتم الدفع
- لم يختر الراكب طريقة الدفع بعد — ستظهر الدفعة هنا وفي سجل رحلاتك.
- لم يدفع
- لم يدفع — ما الذي وقع؟
- لم يدفع إطلاقاً
- لم يسجّل أحدٌ بكودك بعد.
- لم يشترِ اشتراكاً بعد
- لم يصل الجواب بعد
- لم يصل جواب المزود بعد. لا تدفع مرة أخرى — أعد الاستعلام بعد لحظات.
- لم يقبل المشغِّلُ الطلب — أضفها من قائمة الودجات في هاتفك — **بلا فرنسيّة**
- لمّا يسجّل بكودك، بتنحسب الدعوة إلك هون.
- لمّا يسجّل ويكمّل أوّل مشوار مدفوع، بتاخذ {0}.
- لمدّة {0} من الاستلام — ثمّ تعود سيارتُك كما كانت — **بلا فرنسيّة**
- لمدّة أسبوع من الاستلام — ثمّ تعود سيارتُك كما كانت — **بلا فرنسيّة**
- لمدّة شهر من الاستلام — ثمّ تعود سيارتُك كما كانت — **بلا فرنسيّة**
- لن تُحتسب عليكِ رسوم إلغاء. ويُسجَّل بلاغٌ على حساب الراكب، وتكرارُ البلاغات يوسم الحساب للمراجعة.
- لن تستقبل طلبات قبل الاعتماد وقبل شراء اشتراك ساري. سيصلك إشعار عند اعتماد الحساب.
- لن تصلك طلبات قبل الاعتماد وتفعيل اشتراك.
- لنخدمك أفضل ونرسل لك العروضَ التي تهمّك — لا تحدّد أين تعمل، وتغيّرها متى شئت من حسابك.
- لنعرف نقطةَ انطلاقك ونُريك الكباتنَ القريبين.
- لوجان
- لوحة المركبة
- ليبقى موقعُك يصل وأنت متّصلٌ والتطبيقُ مغلق — وإلا لا تصلك الطلبات.
- ليبقى TAXO يعمل في الخلفية وأنت متّصل. — **بلا فرنسيّة**
- ليبيا
- ليدفع لك الركّابُ بكليك مباشرةً إلى حسابك البنكيّ — يظهر لهم «ادفع بكليك» حين يكون لك عنوان.
- ليس الآن
- ليظهر الطلبُ على شاشة القفل كالمكالمة الواردة.
- ليلي
- ليون
- م
- ما الذي نسيته؟ وأين كان في السيارة؟
- ما الذي وقع؟
- ما الطلبات التي تصلك؟
- ما تغيّر منذ النسخة {0} التي وافقتَ عليها:
- ما تقبضه بيدك لا يمرّ بمحفظتنا — فلا تنتظره فيها. والمحفظةُ لِما يدفعه — **بلا فرنسيّة**
- ما تقتنيه من التأثيرات يظهر هنا، وتركّبه على سيارتك متى شئت.
- ما تقتنيه من المركبات يظهر هنا، وتفعّلها من هنا متى شئت.
- ما زاد على الساعات يُحسب على الراكب بالتعرفة العاديّة عند الإنهاء.
- ما عليك من عمولة رحلات قبضتَ أجرتها نقداً
- ما في ملاحظات لسّا.
- ما كسبته فعلاً
- ما نجمعه ولماذا — وموقعك في الخلفية
- ما نقلتَه
- ما يحتاج أن يعرفه.
- ما يُحذف
- ما يُحفظ بعد الحذف
- ما يمنع وصول الطلبات إليك، وما يُضعفه
- ماذا حدث؟
- مارس — **بلا فرنسيّة**
- مازدا
- مازدا 3
- مازدا 6
- مؤسِّس — **بلا فرنسيّة**
- ماسيّ
- مؤكَّد — اشتراكك فُعِّل
- مؤكَّد — نقص من مستحقّاتك
- مؤكدة
- مالك TAXO — **بلا فرنسيّة**
- ماليبو
- مايكرا
- مايو — **بلا فرنسيّة**
- مبالغ عُدّت مستلَمة
- مبتدئ
- مبروك! حقّقت هدفك — **بلا فرنسيّة**
- مبروك! سيارتك الجديدة وصلت
- مبلغٌ عُدّ مستلَماً
- مبلغٌ مستوفى لكابتنٍ آخر:
- مبلغاً عُدّت مستلَمة
- مبلغان عُدّا مستلَمَين
- متابعة
- متاح للسحب
- متبقٍّ {0}
- متجر المركبات
- متجر الهدايا
- متراً — والأقربُ إليك يبقى الأوّلَ دائماً.
- متصل
- متصل — {0}
- متصل — تستقبل الطلبات
- متصلة — بانتظار إشارة الموقع
- متصلة — طلبات الراكبات فقط
- متصلة — نفتح الطلب…
- متوسّطُ التقييم
- متوسّطة — **بلا فرنسيّة**
- متوقفة
- مجاناً
- مجموع ما عليك
- مجموع ما وصلك:
- مجموعة 2026 — سياراتٌ نادرة وممتازة وذهبية بتأثيراتها — **بلا فرنسيّة**
- محادثاتك مع الدعم والمفقودات والشكاوى
- محادثةٌ تجريبيّة — الراكبُ محاكى ولا يقرؤها أحد.
- محادثة جديدة مع الدعم
- محادثة مع الدعم
- محجوز
- محجوزٌ
- محجوز لطلب سحب معلّق:
- محجوزة —
- محرّكُ رسم الخريطة — رخصة BSD-3-Clause — **بلا فرنسيّة**
- مُحسَّن — **بلا فرنسيّة**
- محسوم
- مُحصَّل مباشرة
- محطة
- محطة {0}
- محطة وسيطة واحدة
- محطة وقود
- محفظة
- محفظتك مجمّدة — راجع الدعم. الرصيد محفوظ ولا يُسحب حتى ترفع الإدارة التجميد.
- محلّ
- مخطّطُ بلاطات الخريطة المتّجهة — **بلا فرنسيّة**
- مدار — **بلا فرنسيّة**
- مدّتُك جارية — **بلا فرنسيّة**
- مدرسة
- مدفوع
- مدفوعة من اشتراك الراكب —
- مدفوعة من اشتراك الراكب — لا تستلم شيئاً
- مدفوعة من صاحب الطلب —
- مدينتك
- مذنّب — **بلا فرنسيّة**
- مراجعة الوثائق
- مرجع التحويل
- مرجع الحوالة كما أدخله الراكب
- مرجع TAXO
- مرحباً بك يا كابتن
- مرسل الطرد
- مرسيدس
- مركَّب — **بلا فرنسيّة**
- مركَّبٌ على سيارتك — **بلا فرنسيّة**
- مركباتٌ مميزةٌ ونادرةٌ وأسطورية
- مركباتي
- مركبتك المسجّلة
- مركبتك على الخريطة والمتجر
- مركبتك لا تظهر على الخريطة
- مركبتك واحدةٌ لحسابك كلِّه — تظهر مهما كانت السيارة التي تقودها اليوم. وأنواعُها:
- مركز تسوّق
- مريح
- مستحسن
- مستحقاتٌ معلّقة:
- مستخرجاتُ OpenStreetMap للأردن والجزائر وليبيا، تُحدَّث شهريّاً
- مستردّة
- مستشفى
- مستلَماً بعد إقرارٍ بتسليمه بلا اعتراض
- مستواك
- مستواك الحالي
- مسجد
- مسجَّلة
- مشاركة
- مشاويرُ تنتظر كابتناً
- مشاويرُ ثابتة
- مشاويرُ ثابتةٌ تنتظر كابتناً
- مشاويرُك
- مشاويرُك الثابتة
- مشتركة — قد ينضم راكب ثانٍ
- مشكلة
- مشوارٌ ثابت — مدفوعة مقدّماً
- مشوارٌ واحد
- مشوارٌ يوميٌّ دفعه راكبُه مقدّماً لشهر. اعتمده فتصلك رحلاتُه قبل غيرك حين تكون متصلاً ومتاحاً —
- مشواران
- مطار
- مطار الملكة علياء الدولي
- مطالبة بانتظار التأكيد
- مطعم
- معتمدة
- معرّف كليك — **بلا فرنسيّة**
- معروضةٌ دائماً — وتظهر لكلِّ من حولك على الخريطة.
- معلّق
- معلَّقات
- معلَّقةً
- معلَّقةٍ واحدة
- معلَّقتين
- معلم
- مُغلق
- مغلقة للعموم
- مفتوح
- مفتوحة
- مفعَّلة
- مفعّلة
- مفعّلة — هكذا يراك الراكب
- مفعَّلة الآن
- مقارنةً بالأسبوع السابق
- مقبول
- مقبولة
- مقعدٌ واحد
- مقعدان
- مقهى
- مقيّد — **بلا فرنسيّة**
- مكافأة إحالة
- مكافأة هدف
- مكالمةٌ واردة — رحلتُك الحالية
- مكان
- مكبّر الصوت
- مكة مول
- مكتملة
- ملاحظاتي
- ملاحظة
- ملاحظتك بتوصل لفريق الدعم مباشرة، وما حدا غيرهم بشوفها.
- ملخّص الأسبوع الماضي
- ملصق 30×10 سم — PDF للطباعة — **بلا فرنسيّة**
- ملصق 50×17 سم — PDF للطباعة — **بلا فرنسيّة**
- ملصق السيارة
- ملصق سيارتك
- ملصق PNG — **بلا فرنسيّة**
- ملغاة
- مُلغاة
- ممّ نشأت
- ممتازة
- مملوكة
- مملوكة · فعّلها
- ممنوح
- مميزة
- من
- من إدارة TAXO — **بلا فرنسيّة**
- من أُقلّ
- من الاعتذارات خلال
- من البطاقة
- من الداخل
- من دعوتَهم
- من رصيد الاشتراك ({0}) — **بلا فرنسيّة**
- من عمولة رحلات قبضتَ أجرتها نقداً.
- من محفظة الراكب
- من محفظتك الرقميّة (USDC وغيرها) — تُخصم مستحقّاتُك فورَ اكتمال الدفع، بلا مراجعة. — **بلا فرنسيّة**
- من محفظتك الرقميّة (USDC وغيرها) — يُفعَّل اشتراكُك فورَ اكتمال الدفع. — **بلا فرنسيّة**
- منارة — **بلا فرنسيّة**
- منتهٍ
- منتهٍ — جدّد للعودة للتوزيع
- منذ {0}
- منشور — **بلا فرنسيّة**
- منك. والأقربُ إليك يبقى أولاً دائماً. تجدها في «حسابي ← المهام».
- منها عملتُك وأسعارُك وطرقُ دفعك — وتُختار مرّةً واحدة.
- مهامُّ الشهر وشاراتي
- مهامُّ هذا الشهر
- مهامٌّ ومستوياتٌ تقرّبك من الطلبات
- مهامّي
- مهامّي ومستواي
- مهلة {0}
- مواصلات
- موافَق عليه
- موثّق من الهوية بواسطة الإدارة · {0}
- موجة — **بلا فرنسيّة**
- موعد الانطلاق
- ميتسوبيشي
- ميجان
- ن
- نادرة
- نبحث عن كابتن
- نبض السماء — **بلا فرنسيّة**
- نبّه فريق TAXO الآن
- نتوسّع قريباً — وتستطيع أن تجرّب التطبيقَ كاملاً الآن كضيف، بلا رقمٍ ولا حساب.
- نتيجة الدفع
- نجمة المؤسِّس — **بلا فرنسيّة**
- نحدّد مدينتك من موقعك…
- نحدد موعدك بعد اعتماد الوثائق
- نحدّد موقعك…
- نراجع وثائقك عادةً خلال 24 ساعة، ونرسل لك إشعاراً فور الاعتماد.
- نرسل…
- نزاع
- نزاعك مفتوح وبانتظار فصل الإدارة. سيصلك إشعار بالنتيجة.
- نزّل التطبيق — كودي بينكتب لحاله — **بلا فرنسيّة**
- نزّل صورة
- نزل وغادر دون أن يدفع
- نزّل PDF
- نزّل TAXO وسجّل بكودي {0} — مشوارك الجاي معي: {1}
- نسائية
- نسأل الوسيطَ عن دفعتك — لحظات.
- نسبةُ بيانات الخرائط ورخصُها — **بلا فرنسيّة**
- نسبتُك تُجمَّد ما دام اشتراكك سارياً
- نسيت شيئاً في السيارة
- نص كبير — **بلا فرنسيّة**
- نطلب إذنَ الكاميرا أو الصور عند الضغط فقط، ولا نستعمل الصورةَ إلا صورةً لملفّك.
- نعم، احذفها
- نعم، ارفض الطرد
- نعم، ارفض الغرض
- نعم، ألغِها
- نغمة + اهتزاز
- نغمة 1
- نغمة 2
- نغمة 3
- نغمة 4
- نغمة 5
- نغمة 6
- نغمة 7
- نغمة الطلب الوارد
- نفتح الطلب…
- نفدت
- نفدت الكمية
- نفدت لهذا الشهر
- نقاط الالتزام
- نقاط الهدايا
- نقاط الهدايا غير متاحة في بلدك حالياً.
- نقاطُ الولاء المدموجة
- نقاطُ فتح الحساب
- نقاطك من الدعوات
- نقاطي
- نقداً — الساعاتُ المحجوزة
- نقداً أو من محفظتك أو بالطرق المتاحة في بلدك، وإيصالٌ لكل رحلة.
- نقطة
- نقطة الالتقاء
- نقطة الانطلاق
- نقطة توقف
- نقطة على الخريطة
- نقطة عن كل زبون
- نقطة واحدة — **بلا فرنسيّة**
- نقطتان — **بلا فرنسيّة**
- نقطتين — **بلا فرنسيّة**
- نلتَ من هذا العرض: {0}
- ننتظر تأكيد الدفع
- نهاري
- نوفمبر — **بلا فرنسيّة**
- نيازك — **بلا فرنسيّة**
- نيسان
- نيفا
- نيون — **بلا فرنسيّة**
- ه — **بلا فرنسيّة**
- هالة — **بلا فرنسيّة**
- هايلكس
- هدايا هذا القسم قريباً
- هداياي
- هدف اليوم — **بلا فرنسيّة**
- هدف جديد — **بلا فرنسيّة**
- هديّةُ المؤسِّسين
- هديّة أول اشتراك
- هديّةٌ حتى {0} — **بلا فرنسيّة**
- هديّةٌ دائمة — تبقى لك — **بلا فرنسيّة**
- هديةٌ لك من TAXO: بطاقةٌ بـ{0} {1} — رمزُها {2}. اشحنها من المحفظة ← بطاقة TAXO.
- هديّة من TAXO — **بلا فرنسيّة**
- هديّة من TAXO · {0} من {1} — **بلا فرنسيّة**
- هذا الأسبوع
- هذا الرقمُ مسجّلٌ لديك في تطبيق الكابتن. ادخل برمزٍ يصل رقمك.
- هذا المبلغ بقي معك ولم يمر بمحفظتك.
- هذا المبلغ لا يُدفع بالبطاقة الآن — ادفع بكليك أو من محفظتك.
- هذا المبلغ يبقى معك ولا يمر بمحفظتك. وتأكيدك هو ما يُثبّته — إن لم يصلك فافتح نزاعاً من تفاصيل الرحلة.
- هذا وضعُ التجربة: الطلباتُ والأرباحُ للعرض.
- هذه آخر رحلة — **بلا فرنسيّة**
- هذه آخرُ نسخةٍ محفوظةٍ من التطبيق، والجديدُ يُجلب في الخلفية.
- هذه آخرُ نسخةٍ محفوظةٍ من التطبيق.
- هذه الخدمة غير متاحة في بلدك حالياً
- هذه الخدمة غير مفعّلة في سوقك حالياً.
- هذه الشاشة تقرأ أذونات الهاتف، وأنت تفتح التطبيق من المتصفّح — فلا شيء هنا يُقرأ. افتحها من تطبيق الكابتن المثبَّت.
- هذه المكالمة ستُسجَّل للسلامة والجودة، وتُحفظ مدّةً محدودةً ثمّ تُحذف.
- هذه بياناتٌ في رخصة المركبة — حفظُها يعيد حسابك «قيد المراجعة» حتى يعتمدها المشرف، ولا تصلك طلباتٌ حتى ذلك.
- هذه سلفةٌ تُسترجَع من دخلك، لا رصيدٌ يُمنح.
- هكذا يراك الراكب
- هكذا يراك راكبك على الخريطة
- هو الطريق البديل حين لا تُمنح النافذة العائمة. وأندرويد الحديث ينزعه تلقائياً عن غير تطبيقات المكالمات، فيُمنح باليد.
- هو الكابتنُ المؤسِّسُ رقم — **بلا فرنسيّة**
- هواتف أخرى — **بلا فرنسيّة**
- هواوي / هونر — **بلا فرنسيّة**
- هوندا
- هوية خدمة التوصيل النسائي. أطفئيها متى شئتِ — الشاشة يراها من حولك.
- هويتك موثّقة
- هيونداي
- ۿ — **بلا فرنسيّة**
- و
- وأجرتُها تُقيَّد في محفظتك من اشتراكه
- واضحة — **بلا فرنسيّة**
- والعمولة تُخصم من رصيد محفظتك، لا من هذا المبلغ. — **بلا فرنسيّة**
- والمهلةُ {0}. — **بلا فرنسيّة**
- وإن ظهرت «التطبيقات في وضع السكون» فأخرج TAXO منها. — **بلا فرنسيّة**
- وإن كانت سائقةً موثَّقة:
- وأنت متّصل يرنّ الطلبُ ولو كان الهاتفُ صامتاً أو على الاهتزاز. أطفئه ليتبع الطلبُ وضعَ هاتفك.
- وبعد التأكيد يصير اعتذارُك إلغاءً للرحلة
- وتبقى نسخها الاحتياطية حتى تنقضي مدة حفظها.
- وتتحرك مع اتجاهك — **بلا فرنسيّة**
- وتجدها دائماً في «مركباتي».
- وتدور مع اتجاه سيرك. — **بلا فرنسيّة**
- وتُعرض ثابتةً بلا دوران. — **بلا فرنسيّة**
- وتلتقيهم في نقطة التجمّع.
- وتوافق على ضياع رصيدك {0}.
- وثائقك المرفوعة وملفاتها
- وثائقك تبقى محدَّثة
- وجّه كاميرا جوّالك عالكود — **بلا فرنسيّة**
- وجهتي: {0}
- وجهُك واضحاً — يراها الراكب قبل الرحلة
- وحتى ذلك اليوم تستطيع التراجع بتسجيل الدخول واختيار «استعادة الحساب».
- وخلّي مشوارك الجاي معي — **بلا فرنسيّة**
- ورسمُ الضمان لك كاملاً
- وسيُسجَّل خروجك من كل أجهزتك الآن.
- وضعُ التجربة — مالٌ تجريبيٌّ لا يغادر المنصّة، ولا يُؤخذ من بطاقتك شيء.
- وضع تجريبي
- وضع نسائي
- وفّرتَ
- وفّرتها من رحلاتي مع TAXO — **بلا فرنسيّة**
- وفي الصفحة نفسها: فعّل «التشغيل التلقائي». — **بلا فرنسيّة**
- وفي القائمة نفسها: «التطبيقات التي لا تدخل وضع السكون أبداً» ← أضف TAXO كابتن. — **بلا فرنسيّة**
- وقتٌ زائد ·
- وقد يضيف بنكُك رسمَ تحويل العملة، فيختلف ما في كشف حسابك قليلاً.
- وقفة
- وقوفٌ عند محطة
- ولدعوة الكباتن
- ولدعوة الكباتن مكافأة
- ويتوقّف فور ضغطك «إيقاف الاستقبال».
- ويعود العمل فور وصول السداد كاملاً.
- ى — **بلا فرنسيّة**
- ي — **بلا فرنسيّة**
- يا كابتن، رأيك بـ TAXO بفرق معنا وبساعدنا نتحسّن. قيّمنا على Google Play من هون، بثواني وبدون ما تطلع من التطبيق.
- يارس
- يبدأ احتسابُ اليوم من {0} — **بلا فرنسيّة**
- يبدأ بعد انتهاء اشتراكك الحالي، فلا يضيع منه شيء.
- يبقى لك معظمُ أجرة الرحلة
- يبقى معك ولا يمرّ بمحفظتك، وتأكيدُك هو ما يُثبّته. وما زاد يُحصَّل عند الإنهاء.
- يُتاح الشراءُ بعد اعتماد طلبك
- يتبقّى {0}
- يتمّ الخصمُ بواسطة Digistore24.com — **بلا فرنسيّة**
- يثبّته المشرف من هويتك — وقبله لا تصلك طلبات من طلبت كابتنة.
- يجعل النصوصَ الباهتة والحوافَّ أوضح. — **بلا فرنسيّة**
- يُجمَّد ممّا يبقى بعد ما عليك — والمستحقُّ يبقى كما هو. — **بلا فرنسيّة**
- يجمع TAXO موقعك وأنت «متّصل» حتى حين يكون التطبيق مغلقاً أو غير مستخدم، لتصلك الطلبات القريبة ويرى الراكب وصولك. — **بلا فرنسيّة**
- يُحذف نهائياً بعد 30 يوماً — واسحب رصيدك خلالها
- يحوّل الشريكُ المبلغَ إلى أصلٍ رقميٍّ يصل حسابَ TAXO. — **بلا فرنسيّة**
- يُخصم المبلغ من رصيد محفظتك فوراً، وتصير المركبة في كراجك.
- يُخصم المبلغ من رصيد محفظتك فوراً، ويبدأ الاشتراك من انتهاء تغطيتك الحالية إن كانت سارية.
- يدفع الراكبُ نقداً عند الوصول
- يدفع المستلمُ نقداً عند التسليم
- يدفعها صاحبُ الطلب من تطبيقه — لا تستلم شيئاً.
- يراجعه فريقُ المالية ويُضاف {0} {1} إلى رصيدك بعد اعتماده.
- يراجعه فريقُ المالية، وعند اعتماده تُشحن محفظتُك ويُفعَّل {0} منها.
- يراه راكبك بعد قبول الرحلة — **بلا فرنسيّة**
- يُرسل…
- يُرسل… {0}٪
- يُرفع الإيصال…
- يرنّ…
- يُسأل الراكبُ فوراً: «هل سلّمتَ المبلغ؟»، ويفصل فريقُ TAXO إن اختلفتما — ولا يُحسب عليك شيءٌ حتى الحكم.
- يُسأل…
- يسري على كل الطلبات حتى تغيّره. وتضييقُه يقلّل ما يصلك منها.
- يسلّمك
- يُشحن…
- يصل {0} اسمُك ورقمُ هاتفك (وبريدُك إن كان في حسابك) فلا تكتبها في صفحته.
- يصلك بالطريقة التي تختارها بعد موافقة الإدارة، ويُخصم من رصيدك عند الدفع لا عند الطلب.
- يصلك عبر كليك بعد موافقة الإدارة، ويُخصم من رصيدك عند الدفع لا عند الطلب.
- يصلك كل راكبٍ يقبل تفضيلُه كابتنة.
- يُضاف الاشتراكُ فوراً بعد اشتراكك الحاليّ، بلا دفع.
- يُضاف المبلغ بعد أن يراجع فريقُ TAXO وصولَ التحويل — وتجد حالَه في المحفظة.
- يُضاف إلى محفظتك
- يُضاف تلقائياً حين يكتمل — لا تدفع مرّةً أخرى لهذا الغرض.
- يُضاف تلقائياً حين يكتمل — لا تدفع مرّةً أخرى لهذا.
- يطلبه مزوّدُ الدفع بالبطاقة. نطلبه مرّةً ونحفظه في حسابك.
- يُعتمد حسابه ويشتري اشتراكاً ويُكمل {0}
- يُفتح التأكيدُ قبل الموعد بساعة — نسألك حينها: هل أنت في الطريق؟
- يفتح جلستك المحفوظة على هذا الجهاز. ويبقى بعد تسجيل الخروج، ويُمحى بـ«الدخول بحساب آخر».
- يُفتح…
- يُفعَّل اشتراكُك فورَ اكتمال الدفع، ولا يُخصم شيءٌ إن لم يكتمل.
- يُفعَّل اشتراكُك فورَ اكتمال الدفع. وإن لم يكتمل لا يُخصم شيءٌ من محفظتك. — **بلا فرنسيّة**
- يُفعَّل اشتراكُك فورَ أن يؤكّد {0} الدفع.
- يُقتطع
- يقرأ الهاتفُ الطلبَ بالعربيّة بعد الرنّة: الأجرة والمسافة ومكان الالتقاط. — **بلا فرنسيّة**
- يقرؤها فريقُ TAXO ويعمل بها. يمكنك إرسالُ غيرها متى شئت.
- يقرّبك من الطلبات القريبة
- يكبر بعد كلِّ سلفةٍ تسدّدها في مهلتها. وما فوقه يحتاج موافقة الإدارة.
- يكبّر كلَّ نصوص التطبيق ليُقرأ أسهل. — **بلا فرنسيّة**
- يكفي رصيدُك — يبقى لك {0} بعد الاستبدال
- يلزمك {0} أخرى.
- يمسح الراكبُ الرمزَ بكاميرا هاتفه أو يكتبه في «شحن ببطاقة TAXO» في محفظته.
- يمكنك أن تبدأ مدّةً جديدة الآن — **بلا فرنسيّة**
- يمكنك تحويله لمستخدم آخر من تطبيق TAXO.
- يمكنك تغيير ذلك من الإعدادات
- يمكنك طلب رمز جديد بعد {0}
- يناير — **بلا فرنسيّة**
- ينتهي {0} {1} · {2}
- ينتهي اشتراكك قريباً
- ينتهي خلال أقل من ساعة
- ينتهي خلال أقل من يوم
- ينتهي في {0}
- ينتهي قريباً
- ينقص ما يقوّي وصولَ الطلب
- ينقصك
- ينقصك {0}
- ينقصك {0} لتصل إلى «{1}»
- يوليو — **بلا فرنسيّة**
- يوم
- يوم واحد — **بلا فرنسيّة**
- يوماً يحجبك عن الحجوزات المضمونة.
- يومان
- يومين
- يونيو — **بلا فرنسيّة**
- TAXO — تطبيق الرحلات
- TAXO سيبدأ قريباً في {0}. سنُعلمك فور الإطلاق.
- TAXO غيرُ متاحٍ في منطقتك بعد
- TAXO يحتاج موقعك طوال الوقت
- TAXO Driver — تطبيق الكابتن
- TAXO X1 — يومي
- TAXO X30 — شهري
- TAXO X7 — أسبوعي

#### نصُّ إشعار (5)

- {0} — تفصل فيها الإدارة الآن.
- {0} — مرجع الحوالة {1}
- أجرة الرحلة {0}.
- أُضيف {0} إلى رصيدك. — **بلا فرنسيّة**
- تغطيتك حتى {0}.

### نصوصٌ يكتبها الكودُ الأصليّ (213) — إشعاراتٌ وفقاعةٌ وودجات

- %dد — `BubbleLogic.java`
- %dس %dد — `BubbleLogic.java`
- %s · %.1f كم تقريباً — `BubbleLogic.java`
- TAXO Driver — `strings.xml`
- ly.tajora.driver — `strings.xml`
- «TAXO بيب بيب» — تسكت حيث يسكت الهاتف وتهتزّ. — `OfferAlert.java`
- «TAXO بيب بيب» — تصيح ولو كان الهاتفُ صامتاً. — `OfferAlert.java`
- · اهتزاز — `TaxoChannels.java`
- · صوت TAXO — `TaxoChannels.java`
- آخر رحلة — `BubbleLogic.java`
- أرباح اليوم — `TaxoWidgets.java`
- أرباحُ اليوم تظهر بعد فتح التطبيق — `TaxoWidgets.java`
- أقرب منطقة مزدحمة — `strings.xml`
- أنا في الطريق — `DriverBubbleMenu.java`
- أنهِ الاستراحة — `BubbleLogic.java`
- أوقف الاستقبال — `BubbleLogic.java`
- أوقف الاستقبال — `TaxoWidgets.java`
- أيام باقية — `TaxoWidgets.java`
- أيام — `DriverBubbleMenu.java`
- أين الطلبُ الآن، و«اذهب إليها» — `strings.xml`
- أُرسل تنبيهُ الطوارئ إلى فريق TAXO — `DriverBubbleMenu.java`
- أُرسل: — `DriverBubbleMenu.java`
- أُعيد تشغيلُ هاتفك وأنت متّصل — `BootReceiver.java`
- أُلغي تنبيهُ الطوارئ — `StatusBubble.java`
- إشعارات عامة — `TaxoChannels.java`
- اتصال — `BubbleLogic.java`
- اتّصل الآن — `TaxoWidgets.java`
- اتّصل لترى أين الطلبُ الآن — `TaxoWidgets.java`
- اتّصل — `EarningsWidget.java`
- اذهب إليها — `BubbleLogic.java`
- اذهب إليها — `TaxoWidgets.java`
- ارفض — `BubbleLogic.java`
- ازدحام — `BubbleLogic.java`
- استراحة — `DriverBubbleMenu.java`
- استراحة — باقٍ — `DriverBubbleMenu.java`
- اسحب الفقاعة هنا لإخفائها — `StatusBubble.java`
- اسحبها لأي مكان — `OfferBubble.java`
- اشتراكك فعّال — `TaxoWidgets.java`
- اشتراكك ينتهي قريباً — `TaxoWidgets.java`
- اشتراكي — `strings.xml`
- اضغط لفتح التطبيق — `OnlineService.java`
- اضغط للعودة إلى الرحلة — `OnlineService.java`
- افتح TAXO — `BubbleLogic.java`
- افتح TAXO — `TaxoWidgets.java`
- افتح التطبيق لإعادة الاستقبال — `OnlineService.java`
- افتح التطبيق للرد — `CallAlert.java`
- افتح التطبيق — `EarningsWidget.java`
- افتح الرحلة — `TaxoWidgets.java`
- افتح الطلب — `OfferAlert.java`
- افتح للردّ — `CallAlert.java`
- افتح — `EarningsWidget.java`
- افصل — `EarningsWidget.java`
- اقبل وافتح التطبيق — `OfferBubble.java`
- اقبل وافتح التطبيق — `OfferSheetWindow.java`
- اقبل — `BubbleLogic.java`
- اقبل — `OfferActivity.java`
- اقتصادي — `OfferProbe.java`
- الأكثر طلباً: — `DriverBubbleMenu.java`
- الأيّامُ الباقيةُ من اشتراكك — `strings.xml`
- الاشتراك: باقٍ — `DriverBubbleMenu.java`
- الافتراضيّة — `TaxoChannels.java`
- الدوار السابع، عمّان — `OfferProbe.java`
- الراكب — `DriverBubbleMenu.java`
- الرفض يعيدك إلى ما كنت فيه فوراً. — `OfferSheetWindow.java`
- العودة بعد إعادة التشغيل — `BootReceiver.java`
- الفقاعة معطّلة الآن — لا تظهران معاً. — `OfferActivity.java`
- الفقاعة موسّعة — `OfferBubble.java`
- القبول يفتح التطبيق مباشرة دون فتح القفل يدوياً. — `OfferActivity.java`
- المدفوعات — `TaxoChannels.java`
- المس لتعود متّصلاً وتصلك الطلبات — `BootReceiver.java`
- المكالمات الواردة — `TaxoChannels.java`
- الملاحة — `BubbleLogic.java`
- الهدف: — `DriverBubbleMenu.java`
- اليوم %s %s · %s رحلات · %s — `DriverBubbleMenu.java`
- انتهاء الرحلة — `TaxoChannels.java`
- انتهت الاستراحة — `BubbleAlerts.java`
- انتهى اشتراكك — `BubbleAlerts.java`
- انقطع الاتصال — `OnlineService.java`
- انقطع الاتصالُ بخدمة المتجر — `InstallReferrerPlugin.java`
- بانتظار طلبٍ جديد — `TaxoWidgets.java`
- بديل: إشعار ملء الشاشة — `OfferActivity.java`
- بطاقةُ طلبٍ جديد بنغمتك — تصيح ولو كان الهاتفُ صامتاً. — `OfferAlert.java`
- بطاقةُ طلبٍ جديد — تصيح ولو كان الهاتفُ صامتاً. — `OfferAlert.java`
- بلاغ طريق — `BubbleLogic.java`
- تأكيد؟ — `RadialMenu.java`
- تجاهل — `OfferActivity.java`
- تجاهل — `OfferSheetWindow.java`
- تصغير — `OfferBubble.java`
- تعذّر الآن — افتح التطبيق — `DriverBubbleMenu.java`
- تعذّر الحفظ — `MediaSavePlugin.java`
- تعذّر ضبطُ الاختصارات — `LauncherPlugin.java`
- تعذّرت المشاركة — `MediaSavePlugin.java`
- تعذّرت قراءةُ مُحيل التثبيت — `InstallReferrerPlugin.java`
- تعذّرت كتابةُ المخزن الآمن إلى القرص — `SecureFlushPlugin.java`
- تنتهي استراحتك بعد دقيقة — `BubbleAlerts.java`
- توقّف 15 — `BubbleLogic.java`
- توقّف 30 — `BubbleLogic.java`
- ث — `OfferAlert.java`
- ثمّ تعود إلى العروض وحدَك — `BubbleAlerts.java`
- جدّد الاشتراك — `TaxoWidgets.java`
- جدّده من التطبيق لتبقى الطلباتُ تصلك — `BubbleAlerts.java`
- حادث — `BubbleLogic.java`
- حالة الاستقبال — `OnlineService.java`
- حالك وأرباح اليوم وأقرب منطقة مزدحمة — `strings.xml`
- حالي وأرباح اليوم — `strings.xml`
- حالُ رحلتك أثناءها — `strings.xml`
- حالُك وأرباحُ يومك هنا بعد الدخول — `TaxoWidgets.java`
- حدّد هدفَك اليوميَّ من إعدادات الفقاعة — `TaxoWidgets.java`
- حلقةُ هدفك اليوميّ من أرباحك — `strings.xml`
- خدمةُ المتجر لم تُجب — `InAppReviewPlugin.java`
- خدمةُ المتجر لم تُجب — `InstallReferrerPlugin.java`
- د.أ — `OfferProbe.java`
- د.أ — `OfferSpeech.java`
- د.ج — `OfferSpeech.java`
- د.ل — `OfferSpeech.java`
- دج — `OfferSpeech.java`
- دردشة — `BubbleLogic.java`
- دقيقة — لا عروضَ حتى تنتهي — `DriverBubbleMenu.java`
- دقيقتين — `DriverBubbleMenu.java`
- دينار جزائري — `OfferSpeech.java`
- دينار ليبي — `OfferSpeech.java`
- دينار — `OfferSpeech.java`
- رجوع — `BubbleLogic.java`
- رحلات — `TaxoWidgets.java`
- رحلة — `TaxoWidgets.java`
- رحلتي الحالية — `strings.xml`
- ردّ سريع — `BubbleLogic.java`
- رفض — `BubbleLogic.java`
- رفض — `CallAlert.java`
- رفض — `OfferBubble.java`
- سجّل الدخول — `TaxoWidgets.java`
- سُجّل وصولك — `DriverBubbleMenu.java`
- شكراً — وصل البلاغ — `DriverBubbleMenu.java`
- صيانة — `BubbleLogic.java`
- طريق مغلق — `BubbleLogic.java`
- طلب رحلة جديد — `OfferActivity.java`
- طلب رحلة جديد — `OfferAlert.java`
- طلب رحلة جديد — `OfferSheetWindow.java`
- طلبات الرحلات · تتبع الوضع الصامت — `OfferAlert.java`
- طلبات الرحلات · — `OfferAlert.java`
- طلبات الرحلات — `OfferAlert.java`
- طلبٌ جديد. — `OfferSpeech.java`
- طوارئ بعد 3 ثوانٍ — المس الفقاعة للإلغاء — `StatusBubble.java`
- عدتَ إلى العروض — `DriverBubbleMenu.java`
- عدتَ إلى العروض — ستصلك الطلباتُ الآن — `BubbleAlerts.java`
- غير متصل — المس لفتح التطبيق — `StatusBubble.java`
- غير متّصل — `EarningsWidget.java`
- غير متّصل — `OnlineTileService.java`
- غير متّصل — `TaxoWidgets.java`
- في الرحلة إلى الوجهة — `TaxoWidgets.java`
- في الرحلة — `DriverBubbleMenu.java`
- في الطريق إلى الراكب — `TaxoWidgets.java`
- في الطريق إليه — `DriverBubbleMenu.java`
- قائمة الفقاعة — `RadialMenu.java`
- قبلت — `BubbleLogic.java`
- قبول — `BubbleLogic.java`
- كم — `OfferAlert.java`
- لا تطبيقَ خرائط في الهاتف — `DriverBubbleMenu.java`
- لا رحلة الآن — `TaxoWidgets.java`
- لا ملفّ — `MediaSavePlugin.java`
- لا منطقةَ مزدحمة قريبة الآن — `DriverBubbleMenu.java`
- لا منطقةَ مزدحمة قريبة الآن — `TaxoWidgets.java`
- لا موقعَ حديثٌ للبلاغ — جرّب بعد لحظة — `DriverBubbleMenu.java`
- لا نشاطَ ظاهر — `InAppReviewPlugin.java`
- متصل — المس للقائمة — `StatusBubble.java`
- متصل — تستقبل الطلبات — `OnlineService.java`
- متصل — منطقة طلب عالٍ — المس للقائمة — `StatusBubble.java`
- متّصل — `EarningsWidget.java`
- متّصل — `OnlineTileService.java`
- متّصل — `TaxoWidgets.java`
- متّصلٌ أو غيرُ متّصلٍ مع أرباح اليوم — `strings.xml`
- مجمّع رغدان، وسط البلد — `OfferProbe.java`
- مكالمةٌ واردة — `CallAlert.java`
- مكالمةُ الراكب أثناء الرحلة — ترنّ والتطبيقُ مغلق. — `TaxoChannels.java`
- من هدفك — `TaxoWidgets.java`
- من — `DriverBubbleMenu.java`
- من — `OfferSpeech.java`
- منطقة مزدحمة — `BubbleLogic.java`
- موافق — `BubbleLogic.java`
- نغمة + اهتزاز — `OfferUi.java`
- هدفي اليومي — `strings.xml`
- هذه المكالمةُ مسجَّلة — `CallAlert.java`
- هذه الودجة غير متاحة الآن — `TaxoWidgets.java`
- وصلت — `BubbleLogic.java`
- وصلت — `DriverBubbleMenu.java`
- وصلتَ — بانتظار الراكب — `TaxoWidgets.java`
- وصلتَ — بانتظاره — `DriverBubbleMenu.java`
- يظهر ما دمتَ تستقبل الطلبات — `OnlineService.java`
- يظهر هنا ما بقي من اشتراكك — `TaxoWidgets.java`
- ينتهي اشتراكك غداً — `BubbleAlerts.java`
- يوم باقٍ — `TaxoWidgets.java`
- يوم — `DriverBubbleMenu.java`
- يوماً باقياً — `TaxoWidgets.java`
- ١٫٢ كم — `OfferProbe.java`
- ٢٫٧٥ — `OfferProbe.java`
- 🎉 بلغتَ هدفَ اليوم — `DriverBubbleMenu.java`

## نصوصٌ يرسلها الخادمُ جاهزةً (1036) — أخطاءٌ وإشعاراتٌ ورسائل، بالعربيّة والفرنسيّة

| العربيّة | الفرنسيّة |
|---|---|
|  — افتح شاشةَ النسخ الاحتياطي. |  — ouvrez l’écran des sauvegardes. |
| SofizPay يشترط بريداً إلكترونيّاً في حسابك — أضفه أو اختر طريقةً أخرى | SofizPay exige une adresse e-mail dans votre compte — ajoutez-la ou choisissez un autre moyen. |
| {0} {1} — انتقلت الدفعة إلى الإدارة للفصل فيها. | {0} {1} — le paiement a été transmis à l’administration pour arbitrage. |
| {0} {1} — صارت الدفعة نزاعاً وتفصل فيها الإدارة. | {0} {1} — le paiement est devenu un litige ; l’administration va trancher. |
| {0} {1} — مرجع الحوالة {2} | {0} {1} — référence du virement {2} |
| {0} أو أقلّ | {0} ou moins |
| {0} أو أكثر | {0} ou plus |
| {0} بصيغةٍ غير صحيحة | {0} au format incorrect |
| {0} بنوعٍ غير صحيح | {0} de type incorrect |
| {0} على الأقل | au moins {0} |
| {0} على الأكثر | au plus {0} |
| {0} محارف | {0} caractères |
| {0} محرفاً | {0} caractères |
| {0} مطلوب | {0} : obligatoire |
| {0} مطلوبة | {0} : obligatoire |
| {0} مقاعد على الأقل | au moins {0} places |
| {0} نسخٍ لم تُسحب بعد | {0} copies pas encore récupérées |
| {0} يجب ألّا {1} عن {2} | {0} ne doit pas {1} {2} |
| {0} يجب أن {1} أصغر من {2} | {0} doit être inférieur à {2} |
| {0} يجب أن {1} أكبر من {2} | {0} doit être supérieur à {2} |
| {0} يجب أن {1} رقماً | {0} doit être un nombre |
| {0} يقول إنه حوّل {1} {2} — المرجع {3} | {0} dit avoir viré {1} {2} — référence {3} |
| {0}: {1} — افتح «حسابات في مهلة الحذف». | {0} : {1} — ouvrez « Comptes en délai de suppression ». |
| {0}: مقبولة | {0} : accepté |
| «{0}» يحمل خاناتٍ عربية-هندية — وصيغةُ العرض في المنصّة كلِّها لاتينية، والرمزُ يخرج لاتينياً | « {0} » contient des chiffres arabes-indiens — l’affichage de toute la plateforme est en chiffres latins, et le code sort en chiffres latins |
| «{0}» يحمل رابطاً ({1}) — ورسائلُ هذا الرقم بلا روابط، وهو شرطُ بقائه | « {0} » contient un lien ({1}) — les messages de ce numéro sont sans liens, c’est la condition de son maintien |
| «اقتصادي» و«مريحة» تتبعان فئةَ المركبة — لا تُمنحان ولا تُنزعان يدوياً | « Économique » et « Confort » suivent la catégorie du véhicule — elles ne s’attribuent ni ne se retirent à la main |
| «اقتصادي» و«مريحة» مدمجتان — يُعدَّلان ولا يُنشآن | « Économique » et « Confort » sont intégrées — elles se modifient mais ne se créent pas |
| «محجوب» | « masqué » |
| ،  | ,  |
| أبعاد الصورة أكبر من المسموح — قلّل مقاسها ثم أعد الرفع | Les dimensions de l’image dépassent la limite — réduisez sa taille puis renvoyez-la |
| أثبت أن رمز الاسترداد يعمل قبل إلزام الجميع بالتحقق الثنائي | Prouvez que le code de récupération fonctionne avant d’imposer la double vérification à tous |
| أثر المستوى لا يتجاوز {0} متراً | L’effet du niveau ne dépasse pas {0} mètres |
| أدخلتَ مرجعَ الحوالة — لا تُبدَّل الطريقةُ بعده | Vous avez saisi la référence du virement — le moyen ne peut plus être changé ensuite |
| أرسل رقمَ الهاتف أو اسمَ المستخدم — لا كليهما | Envoyez le numéro de téléphone ou le nom d’utilisateur — pas les deux |
| أضف alias كليك في ملفك قبل طلب السحب عبره | Ajoutez un alias CliQ à votre profil avant de demander un retrait par ce moyen |
| أطفئ هذه الفئةَ أوّلاً — لا تُحذف أسعارُ فئةٍ مشتعلة | Désactivez d’abord cette catégorie — les tarifs d’une catégorie active ne se suppriment pas |
| الصورةُ غيرُ واضحة | La photo n'est pas nette |
| أقرب حجزٍ بعد {0} دقيقة — وما هو أقرب فاطلبه الآن | La réservation la plus proche est dans {0} minutes — pour plus tôt, commandez maintenant |
| أقررتَ بتسليم المبلغ — لا تُبدَّل الطريقةُ بعد الإقرار | Vous avez confirmé la remise du montant — le moyen ne peut plus être changé après la confirmation |
| أقصى بقشيش {0} {1} | Pourboire maximum : {0} {1} |
| أقصى حجزٍ بعد {0} يوماً | Réservation au plus tard dans {0} jours |
| أقصى عدد محطاتٍ وسيطة {0} | Nombre maximal d’arrêts intermédiaires : {0} |
| أكثرُ ما تُرسم به المنطقة {0} نقطة | Une zone se dessine avec {0} points au maximum |
| أكّد الكابتنُ استلام المبلغ — شكراً لك. | Le capitaine a confirmé la réception du montant — merci. |
| أكّد رقم هاتفك | Confirmez votre numéro de téléphone |
| ألغى الراكب الآخر مشاركته. رحلتك مستمرة بسعرها كما وافقت عليه. | L’autre passager a annulé sa participation. Votre course continue au prix que vous avez accepté. |
| ألغى الراكب الآخر مشاركته، فصارت رحلتك منفردة بسعرها الكامل. | L’autre passager a annulé sa participation ; votre course devient individuelle, à son prix plein. |
| أنهِ رحلتك الجارية قبل استبدال مستنداتك | Terminez votre course en cours avant de remplacer vos documents |
| أيامُك على وشك أن تضيع | Vos jours sont sur le point d’être perdus |
| أُضيف تعويضُ الرحلة الملغاة إلى رصيدك المتاح. | L’indemnité de la course annulée a été ajoutée à votre solde disponible. |
| أُضيف راكبٌ ثانٍ إلى رحلتك المشتركة — راجع المسار في التطبيق. | Un second passager a été ajouté à votre course partagée — vérifiez l’itinéraire dans l’application. |
| أُضيفت إلى محفظتك، وتُقتطع من أرباح رحلاتك | Ajoutée à votre portefeuille, et prélevée sur les gains de vos courses |
| أُضيفت مكافأةُ إحالتك إلى محفظتك. | Votre prime de parrainage a été ajoutée à votre portefeuille. |
| أُطفئ التحقق الثنائي | Double vérification désactivée |
| أُطفئ التحقق الثنائي على حسابك. إن لم تكن أنت من فعل، راجع الإدارة فوراً. | La double vérification a été désactivée sur votre compte. Si ce n’est pas vous, contactez immédiatement l’administration. |
| أُلغي الوضع النسائي | Le mode femmes a été retiré |
| أُلغيت الرحلة | Course annulée |
| أُلغيت الرحلة بعد قبولك. تعويضُك مسجَّلٌ ويصلك حين يسدّده الراكب. | La course a été annulée après votre acceptation. Votre indemnité est enregistrée et vous parviendra lorsque le passager la réglera. |
| أُلغيت الرحلة بعد قبولك، وأُضيف تعويضُها إلى محفظتك. | La course a été annulée après votre acceptation ; son indemnité a été ajoutée à votre portefeuille. |
| أُلغيت الرحلة — أنت متاحٌ لطلبٍ جديد | Course annulée — vous êtes disponible pour une nouvelle demande |
| أُوقفت الطلبات — سلفةٌ تجاوزت مهلتها | Demandes suspendues — une avance a dépassé son délai |
| إثبات ملكية الرقم مطلوب للتسجيل | La preuve de propriété du numéro est requise pour l’inscription |
| إشعار الدفع بلا مُعرّف متجر | Notification de paiement sans identifiant de boutique |
| إشعار الدفع ناقص الحقول | Notification de paiement incomplète |
| إطفاء مفتاحٍ حارس إجراء طوارئ — اكتب سببه (8 أحرف على الأقل) | Désactiver un interrupteur de garde est une mesure d’urgence — indiquez-en la raison (8 caractères au moins) |
| ابدأ بتسجيل التحقق الثنائي | Commencez par activer la double vérification |
| اثنتان على الأقل | au moins deux |
| اثنتان على الأكثر | au plus deux |
| اختبارُ اتصال. | Test de connexion. |
| اختر خطةَ الاشتراك | Choisissez le forfait d’abonnement |
| اختر يوماً واحداً على الأقل | Choisissez au moins un jour |
| اخترتَ أن تدفع أنت — بالمحفظة أو البطاقة | Vous avez choisi de payer vous-même — par portefeuille ou carte |
| استأنفتَ من هذه المحطة بالفعل | Vous avez déjà repris depuis cet arrêt |
| استؤنفت الرحلة | La course a repris |
| استلم الكابتن غرضك | Le capitaine a récupéré votre objet |
| استُؤنفت الرحلة | La course a repris |
| استُخدم رمز استرداد | Un code de récupération a été utilisé |
| استُعمل هذا العرضُ في {0} اشتراكاً أو منحة ولا يُحذف — ومحوُه يترك خصومَهم أرقاماً بلا سبب. أطفئه بدل ذلك | Cette offre a été utilisée dans {0} abonnements ou dons et ne peut pas être supprimée — l’effacer laisserait leurs réductions sans motif. Désactivez-la plutôt |
| استُعملت هذه البطاقة من قبل | Cette carte a déjà été utilisée |
| اسم المستخدم بين {0} و{1} حرفاً | Le nom d’utilisateur doit compter entre {0} et {1} caractères |
| اسم المستخدم مأخوذ | Ce nom d’utilisateur est déjà pris |
| اسم المستخدم هذا محجوز — اختر غيره | Ce nom d’utilisateur est réservé — choisissez-en un autre |
| اسم المستخدم: حروفٌ وأرقامٌ و«.» و«_» و«-» فقط | Nom d’utilisateur : lettres, chiffres, « . », « _ » et « - » uniquement |
| اسم كليك | Nom CliQ |
| اسمُ صاحب الحساب أطولُ من المسموح | Le nom du titulaire du compte est trop long |
| اشتراكك يقارب الانتهاء | Votre abonnement expire bientôt |
| اعتذر كابتنُ حجزك المضمون. نبحث عن غيره، ويُردّ رسمُ الضمان إن لم نجد. | Le capitaine de votre réservation garantie s’est désisté. Nous en cherchons un autre, et les frais de garantie sont remboursés si nous n’en trouvons pas. |
| اعترضتَ على هذا المبلغ سلفاً — وهو بيد فريق TAXO | Vous avez déjà contesté ce montant — il est entre les mains de l’équipe TAXO |
| اعتمد هذا المشوارَ كابتنٌ آخر | Un autre capitaine a validé ce trajet |
| اعتُمد مستندك | Votre document a été approuvé |
| افتح التطبيق لترى اليومَ والساعةَ والمكان. | Ouvrez l’application pour voir le jour, l’heure et le lieu. |
| افتح التطبيق للرد | Ouvrez l’application pour répondre |
| افتح الرحلة لتعاود الاتصال أو تراسل | Ouvrez la course pour rappeler ou écrire |
| افتح الرحلة لقراءتها | Ouvrez la course pour le lire |
| اكتب اسمَ الراكب | Saisissez le nom du passager |
| اكتب اسمَ صاحب الحساب كما في دفتره | Saisissez le nom du titulaire du compte tel qu’il figure sur son livret |
| اكتب السببَ كما سيقرؤه صاحبُ الدفعة | Rédigez le motif tel que le titulaire du paiement le lira |
| اكتب رصيدك الحالي كما هو للموافقة على ضياعه | Saisissez votre solde actuel tel quel pour accepter sa perte |
| اكتب سبباً من {0} أحرف على الأقل | Saisissez un motif d’au moins {0} caractères |
| اكتمل دفع رحلتك | Le paiement de votre course est terminé |
| الأيقونة «{0}» ليست من القائمة المقرَّرة — اخترها من المنتقي، ولا تُكتب باليد | L’icône « {0} » ne fait pas partie de la liste définie — choisissez-la dans le sélecteur, ne la saisissez pas à la main |
| الإحالة غير موجودة | Parrainage introuvable |
| الإصدار غير موجود | Version introuvable |
| الإقرارُ بالتسليم للدفع نقداً وحدَه — وكليك يُقَرّ بمرجع الحوالة | La confirmation de remise concerne uniquement le paiement en espèces — CliQ se confirme par la référence du virement |
| الاسم | Nom |
| الاسم مطلوب — ولا يُمحى اسمُ حساب. | Le nom est obligatoire — le nom d’un compte ne peut pas être effacé. |
| الاسمُ العربيُّ إلزاميّ | Le nom en arabe est obligatoire |
| الاشتراك غير موجود | Abonnement introuvable |
| الاشتراكُ للكباتن وحدَهم | L’abonnement est réservé aux capitaines |
| الاعتراضُ على مبلغٍ أُتمّ آلياً وحدَه | La contestation ne concerne qu’un montant finalisé automatiquement |
| البريد الإلكتروني أطول من المسموح | L’adresse e-mail est trop longue |
| البريد الإلكتروني غير صالح — تحقّق من كتابته | Adresse e-mail invalide — vérifiez sa saisie |
| البريد الإلكتروني مطلوب | L’adresse e-mail est obligatoire |
| البطاقة المحفوظة غير موجودة | Carte enregistrée introuvable |
| البطاقةُ غيرُ موجودة | Carte introuvable |
| البقشيش بعد اكتمال الرحلة | Le pourboire se donne après la fin de la course |
| البلاطة غير موجودة | Tuile introuvable |
| البلاغ غير موجود | Signalement introuvable |
| البلاغ محسومٌ سلفاً | Signalement déjà traité |
| البوابةُ تعمل والجلسةُ «{0}» — {1} | La passerelle fonctionne et la session est « {0} » — {1} |
| البوابةُ تعمل والجلسةُ غيرُ مربوطة — امسح رمزَ الربط أولاً | La passerelle fonctionne mais la session n’est pas liée — scannez d’abord le code de liaison |
| التأمينُ منتهٍ — يُمنح التصريحُ بتأمينٍ سارٍ | L’assurance a expiré — l’autorisation exige une assurance valide |
| التحقق الثنائي مؤكَّدٌ على هذا الحساب | La double vérification est confirmée sur ce compte |
| التحقّق بالبريد غير مفعَّل في هذا السوق | La vérification par e-mail n’est pas activée sur ce marché |
| التحويل الآلي متاح لكليك وحدها — الحوالة البنكية يدوية | Le virement automatique n’est disponible que pour CliQ — le virement bancaire est manuel |
| التحويل بين المحافظ غير مفعّل في بلدك | Le transfert entre portefeuilles n’est pas activé dans votre pays |
| التحويل متاح بين محافظ الركاب فقط | Le transfert n’est possible qu’entre portefeuilles de passagers |
| التسجيل بالبريد غير مفعَّل في هذا السوق | L’inscription par e-mail n’est pas activée sur ce marché |
| التسجيلُ يُقبل بصيغة webm أو ogg وحدَهما | L’enregistrement n’est accepté qu’au format webm ou ogg |
| التسعيرة غير موجودة | Tarif introuvable |
| التسمية | Libellé |
| التصريح غير موجود | Autorisation introuvable |
| التقييم بعد اكتمال الرحلة | L’évaluation se fait après la fin de la course |
| التنبيهُ غيرُ موجود | Alerte introuvable |
| التوصيل (TAXO MARKET) مؤجَّلٌ بأمر المالك ولم يُبنَ بعد — لا يُشعَل حتى يُبنى | La livraison (TAXO MARKET) est reportée sur décision du propriétaire et n’est pas encore construite — elle ne s’active pas avant d’être construite |
| الجنس | Sexe |
| الجنسُ يُعلَن مرّةً — وتغييرُه عبر الدعم | Le sexe se déclare une seule fois — pour le changer, passez par le support |
| الحجز غير موجود | Réservation introuvable |
| الحجزُ المضمون قبل موعده بساعتين على الأقل | La réservation garantie se fait au moins deux heures avant l’heure |
| الحجزُ المضمون لـ«اقتصادي» و«مريح» وحدهما الآن | La réservation garantie est réservée à « Économique » et « Confort » pour le moment |
| الحجوزاتُ المضمونةُ للكباتن المشتركين | Les réservations garanties sont réservées aux capitaines abonnés |
| الحدُّ الأدنى فوق رقم الإصدار — يُقفل صاحبُ أحدث حزمةٍ بلا مخرج. | Le minimum dépasse le numéro de version — le détenteur du paquet le plus récent serait bloqué sans issue. |
| الحساب غير موجود | Compte introuvable |
| الحكمُ «غيرُ مدفوع» على إتمامٍ آليٍّ لم يُبنَ قيدُه المقابلُ بعد — احكم «مدفوع» أو انتظر بناءه | Le verdict « non payé » sur une finalisation automatique dont l’écriture inverse n’est pas encore construite — tranchez « payé » ou attendez sa construction |
| الحملات حسب الشريحة تأتي مع ميزات المرحلة 12 | Les campagnes par segment arrivent avec les fonctionnalités de la phase 12 |
| الحملة غير موجودة | Campagne introuvable |
| الحملة منتهيةٌ أصلاً | La campagne est déjà terminée |
| الخادم لا يستجيب — أعد المحاولة | Le serveur ne répond pas — réessayez |
| الخدمة غير متاحة الآن — أعد المحاولة | Le service n’est pas disponible pour le moment — réessayez |
| الخطة غير موجودة | Forfait introuvable |
| الخطةُ من سوقٍ آخر — العرضُ وخطّتُه في سوقٍ واحد | Le forfait appartient à un autre marché — l’offre et son forfait doivent être sur le même marché |
| الدخول إلى اللوحة يستلزم تسجيل التحقق الثنائي أولاً | L’accès au tableau de bord exige d’abord l’activation de la double vérification |
| الدفع بالبطاقة غير مفعّل في بلدك | Le paiement par carte n’est pas activé dans votre pays |
| الدفعة غير موجودة | Paiement introuvable |
| الدفعةُ غيرُ موجودة | Paiement introuvable |
| الدفعُ بهذه الطرق غيرُ متاحٍ في بلدك الآن | Le paiement par ces moyens n’est pas disponible dans votre pays pour le moment |
| الدفعُ نقداً موقوفٌ لحسابك — ادفع بالمحفظة أو البطاقة أو كليك | Le paiement en espèces est suspendu pour votre compte — payez par portefeuille, carte ou CliQ |
| الدولة | Pays |
| الرابط غير موجود | Lien introuvable |
| الرابطُ ينتهي بـ.apk لكنه يردّ صفحةَ ويب (text/html) — غالباً عنوانُ التطبيق لا عنوانُ صفحة التحميل. | Le lien se termine par .apk mais renvoie une page web (text/html) — c’est probablement l’adresse de l’application et non celle de la page de téléchargement. |
| الرحلة خارج نطاق بلدك | La course est hors de la zone de votre pays |
| الرحلة غير موجودة | Course introuvable |
| الرحلةُ بالساعة بسعر الفئة الأساسيّة وحدَها | La course à l’heure se fait au tarif de la catégorie de base uniquement |
| الرحلةُ بالساعة لا تجتمع مع طلبٍ لغيرك ولا طردٍ ولا محطاتٍ ولا مشاركة | La course à l’heure ne se combine pas avec une commande pour autrui, un colis, des arrêts ou un partage |
| الرحلةُ لم تنطلق بعد | La course n’a pas encore commencé |
| الرحلةُ ليست متاحةً للحجز | La course n’est pas disponible à la réservation |
| الرحلةُ ليست مفتوحة | La course n’est pas ouverte |
| الرسالة غير موجودة | Message introuvable |
| الرسالةُ أطولُ من {0} حرف | Le message dépasse {0} caractères |
| الرسمة تحمل إعلانَ نوعٍ أو كياناً | Le dessin contient une déclaration de type ou une entité |
| الرسمة تحمل عنصر <{0}> | Le dessin contient un élément <{0}> |
| الرسمة تحمل مرجعاً خارجياً في إحدى سماتها | Le dessin contient une référence externe dans l’un de ses attributs |
| الرسمة تحمل معالجَ حدث | Le dessin contient un gestionnaire d’événement |
| الرسمة تشير إلى ملفٍّ خارجي | Le dessin pointe vers un fichier externe |
| الرسمة فارغة | Le dessin est vide |
| الرصيد المتاح لا يكفي هذا الطلب | Le solde disponible ne suffit pas pour cette demande |
| الرصيد غير كافٍ | Solde insuffisant |
| الرمز | Code |
| الرمز غير مطابق — تأكدي من الرمز الظاهر في تطبيق الراكبة قبل بدء الرحلة. | Le code ne correspond pas — vérifiez le code affiché dans l’application de la passagère avant de commencer la course. |
| الرمزُ غيرُ صحيح — ستّةَ عشرَ حرفاً كما في البطاقة | Code incorrect — seize caractères comme sur la carte |
| الساعاتُ المحجوزةُ تُدفع من المحفظة أو نقداً عند البدء | Les heures réservées se paient par portefeuille ou en espèces au départ |
| الساعاتُ من 1 إلى {0} | Les heures vont de 1 à {0} |
| السبب | Motif |
| السقف الشهري يكون أكبر من صفر، أو بلا سقف | Le plafond mensuel doit être supérieur à zéro, ou sans plafond |
| السلفة غير موجودة | Avance introuvable |
| الشارة غير موجودة | Badge introuvable |
| الشحنُ ببطاقات TAXO غيرُ متاحٍ في بلدك الآن | La recharge par cartes TAXO n’est pas disponible dans votre pays pour le moment |
| الشركة الصانعة | Constructeur |
| الصورةُ محجوبةٌ سلفاً وتنتظر المشرف | La photo est déjà masquée et attend le superviseur |
| الطراز | Modèle |
| الطردُ لا يُطلب لشخصٍ آخر — المستلمُ هو الطرفُ الآخر | Un colis ne se commande pas pour autrui — le destinataire est l’autre partie |
| الطريقةُ اليدويّةُ لا رسومَ وسيطٍ لها | Un moyen manuel n’a pas de frais d’intermédiaire |
| الطلب غير موجود | Demande introuvable |
| الطلبُ لشخصٍ آخر غيرُ مفعّلٍ في بلدك | La commande pour autrui n’est pas activée dans votre pays |
| العدّاد تجاوز الدقائق المجانية — وما بعدها يُحتسب على الرحلة. | Le compteur a dépassé les minutes gratuites — la suite est facturée sur la course. |
| العدّادُ ما زال يعمل — أبلغ الكابتن حين تجهز. | Le compteur tourne toujours — prévenez le capitaine quand vous êtes prêt. |
| العرض غير موجود | Offre introuvable |
| العقد غير موجود | Contrat introuvable |
| العملة | Devise |
| العنصر غير موجود | Élément introuvable |
| العنوان | Titre |
| الفئةُ إلزاميّة | La catégorie est obligatoire |
| الفئةُ غيرُ متاحةٍ في هذا السوق | La catégorie n’est pas disponible sur ce marché |
| الفئةُ غيرُ موجودة | Catégorie introuvable |
| الفترةُ المخصَّصة تحتاج تاريخَي البداية والنهاية | La période personnalisée nécessite une date de début et une date de fin |
| الفترةُ المخصَّصة لا تتجاوز {0} يوماً | La période personnalisée ne dépasse pas {0} jours |
| القالب «{0}» غير معتمد بعد ({1}) | Le modèle « {0} » n’est pas encore approuvé ({1}) |
| القيد «{0}» يجب أن يكون سالباً | L’écriture « {0} » doit être négative |
| القيد «{0}» يجب أن يكون موجباً | L’écriture « {0} » doit être positive |
| الكاش وكليك يقبضهما الكابتن مباشرة — لا استرداد لهما من المنصة | Les espèces et CliQ sont encaissés directement par le capitaine — pas de remboursement par la plateforme |
| الكابتن {0} قبل حجزَك، ويؤكّد قبل الموعد بساعة. | Le capitaine {0} a accepté votre réservation et confirmera une heure avant l’horaire. |
| الكابتن بانتظارك في نقطة الانطلاق | Le capitaine vous attend au point de départ |
| الكابتن غير موجود | Capitaine introuvable |
| الكابتن في طريقه إلى نقطة الانطلاق | Le capitaine est en route vers le point de départ |
| اللافتة غير موجودة | Bannière introuvable |
| اللافتةُ تفتح شيئاً ولم يُكتب عنوانُه | La bannière ouvre quelque chose mais son titre n’est pas renseigné |
| اللون | Couleur |
| المبلغ | Montant |
| المبلغ أكبر من المستحقّ عليك | Le montant dépasse ce que vous devez |
| المبلغ الذي وصل مطلوب | Le montant reçu est obligatoire |
| المبلغ الواصل يجب أن يكون أكبر من صفر | Le montant reçu doit être supérieur à zéro |
| المبلغ غير صحيح | Montant incorrect |
| المبلغ يتجاوز سقفك — يحتاج موافقة الإدارة | Le montant dépasse votre plafond — il nécessite l’approbation de l’administration |
| المبلغ يجب أن يكون أكبر من صفر | Le montant doit être supérieur à zéro |
| المبلغُ أقلُّ من ثمن الاشتراك ({0}) | Le montant est inférieur au prix de l’abonnement ({0}) |
| المبلغُ بـ{0} بلا كسور — «{1}» = {2} | Le montant en {0} sans décimales — « {1} » = {2} |
| المبلغُ بـ«{0}» {1} — {2} أو {3} | Le montant en « {0} » {1} — {2} ou {3} |
| المبلغُ يجب أن يكون أكبرَ من صفر | Le montant doit être supérieur à zéro |
| المبلغُ يكون من مضاعفات {0} — {1} أو {2} | Le montant doit être un multiple de {0} — {1} ou {2} |
| المبلغُ يكون من مضاعفات وحدة الدفع في بلدك | Le montant doit être un multiple de l’unité de paiement de votre pays |
| المتاح {0} مقعداً | {0} places disponibles |
| المحطات | Arrêts |
| المحطة غير موجودة في هذه الرحلة | Cet arrêt n’existe pas dans cette course |
| المحفظة غير مفعّلة في بلدك | Le portefeuille n’est pas activé dans votre pays |
| المحفظة مجمّدة — راجع الدعم | Le portefeuille est gelé — contactez le support |
| المحلُّ غيرُ متاحٍ في هذا السوق | Le point de vente n’est pas disponible sur ce marché |
| المحلُّ غيرُ موجود | Point de vente introuvable |
| المرجع | Référence |
| المرفق غير موجود | Pièce jointe introuvable |
| المركبة غير موجودة | Véhicule introuvable |
| المزود الوهمي جاهز — لا شبكة خارجية | Le prestataire fictif est prêt — aucun réseau externe |
| المسار غير موجود | Itinéraire introuvable |
| المسار يُعرض بعد انتهاء الرحلة | L’itinéraire s’affiche après la fin de la course |
| المستحقّ غير موجود | Somme due introuvable |
| المستند غير موجود | Document introuvable |
| المستوى خارج المدى | Niveau hors limites |
| المشاركة لا تجتمع مع محطاتٍ وسيطة | Le partage ne se combine pas avec des arrêts intermédiaires |
| المشاويرُ الثابتةُ للكباتن المشتركين | Les trajets fixes sont réservés aux capitaines abonnés |
| المطالبة غير موجودة | Réclamation introuvable |
| المقاعدُ من 1 إلى {0}، وأقلُّ ما تنطلق به لا يزيد عليها | Les places vont de 1 à {0}, et le minimum pour partir ne peut pas les dépasser |
| المقصد «{0}» غير مبنيٍّ في التطبيق — والإشعالُ عليه يَعِد بشاشةٍ لا وجودَ لها | La destination « {0} » n’existe pas dans l’application — l’activer promet un écran qui n’existe pas |
| المقصد «{0}» غير مبنيٍّ في التطبيق — ولافتةٌ تفتح شاشةً لا وجودَ لها أسوأُ من لافتةٍ لا تُنقر | La destination « {0} » n’existe pas dans l’application — une bannière qui ouvre un écran inexistant est pire qu’une bannière non cliquable |
| المقصد «{0}» ليس مبنيّاً في تطبيق {1} — وبلاطةٌ تُشعَل لمن لا شاشةَ له تقع على صفحةٍ مفقودة | La destination « {0} » n’existe pas dans l’application {1} — une tuile activée pour qui n’a pas l’écran mène à une page introuvable |
| المكالمة غير موجودة | Appel introuvable |
| المكان غير موجود | Lieu introuvable |
| المكانُ غيرُ موجود | Lieu introuvable |
| الملف فارغ | Le fichier est vide |
| الملف ليس رسمةَ SVG | Le fichier n’est pas un dessin SVG |
| الملف ليس صورةً صالحة | Le fichier n’est pas une image valide |
| المنحُ اليدويُّ لعروض الجمهور اليدويِّ وحدَها | L’attribution manuelle est réservée aux offres à public manuel |
| المنشورةُ الآن أحدثُ من هذه — ولا يُنشر نصٌّ أقدمُ فوق أحدث. | La version publiée est plus récente que celle-ci — un texte plus ancien ne se publie pas par-dessus un plus récent. |
| المنطقةُ تتقاطع مع نفسها — ارسمها بلا تقاطع | La zone se croise elle-même — dessinez-la sans croisement |
| المنطقةُ ثلاثُ نقاطٍ على الأقل | La zone compte au moins trois points |
| المنطقةُ ثلاثُ نقاطٍ مختلفةٍ على الأقل | La zone compte au moins trois points distincts |
| المهلة بين يومٍ وتسعين | Le délai est compris entre un et quatre-vingt-dix jours |
| المهمّة غير موجودة | Mission introuvable |
| الموقعُ والإخفاءُ لا يُفرَّغان | La position et le masquage ne peuvent pas être vidés |
| النزاع متاح على دفعات كليك وحدها | Le litige n’est possible que sur les paiements CliQ |
| النسخ الاحتياطي يحتاج انتباهك | La sauvegarde demande votre attention |
| الوثيقة غير موجودة | Document introuvable |
| الوسومُ لتقييم الكابتن وحدَه | Les étiquettes servent uniquement à évaluer le capitaine |
| الوقفة تكون أثناء الرحلة | La pause se fait pendant la course |
| انتهاءُ الصلاحية بعد بدء العمل | L’expiration doit suivre le début de validité |
| انتهت الرحلة | Course terminée |
| انتهت الرحلة — بطاقة الكابتن تُقرأ أثناءها | Course terminée — la carte du capitaine se lit pendant la course |
| انتهت صلاحية {0} — ارفع الوثيقة الجديدة لتعود للمراجعة | {0} a expiré — envoyez le nouveau document pour repasser en vérification |
| انتهت صلاحية الرابط أو استُعمل | Le lien a expiré ou a déjà été utilisé |
| انتهت صلاحيةُ هذه البطاقة | Cette carte a expiré |
| انتهت مهلة التبديل — أعد المحاولة من التطبيق الآخر | Le délai de changement a expiré — réessayez depuis l’autre application |
| انتهت مهلة التحقق الثنائي — أعد الدخول | Le délai de la double vérification a expiré — reconnectez-vous |
| انتهت مهلة هذا الطلب أو عُرض على كابتن آخر | Le délai de cette demande a expiré ou elle a été proposée à un autre capitaine |
| انتهى اشتراكك | Votre abonnement a expiré |
| انتهى هذا الحجز | Cette réservation est terminée |
| انضم راكب ثانٍ | Un second passager a rejoint |
| انقضت مهلة تأكيد الحوالة | Le délai de confirmation du virement est écoulé |
| انقضت مهلةُ الاعتراض على هذا المبلغ | Le délai de contestation de ce montant est écoulé |
| انقطع الاتصالُ وتجري إعادةُ المحاولة. إن طال فبدّل القناة. | La connexion a été coupée et une nouvelle tentative est en cours. Si cela dure, changez de canal. |
| انقطعت جلسةُ واتساب | La session WhatsApp a été interrompue |
| بانتظار اختيار الراكب طريقةَ الدفع | En attente du choix du moyen de paiement par le passager |
| بانتظار من يسلّمه الغرض | En attente de la personne qui lui remet l’objet |
| بانتظارك عند المحطة | Il vous attend à l’arrêt |
| بدأ احتساب وقت الانتظار. | Le temps d’attente a commencé à être compté. |
| بدأ شهرُ هذه المهمّة ويعمل عليها كباتن — لا تُحذف. أطفئها بدل ذلك | Le mois de cette mission a commencé et des capitaines y travaillent — elle ne peut pas être supprimée. Désactivez-la plutôt |
| بدأت الرحلة | La course a commencé |
| بطاقاتُ الشحن تُدخل برمزها | Les cartes de recharge se saisissent avec leur code |
| بقشيش من راكب | Pourboire d’un passager |
| بلغت قناةُ واتساب سقفَها لهذه الساعة — جرّب قناةً أخرى | Le canal WhatsApp a atteint son plafond pour cette heure — essayez un autre canal |
| بلغتَ الحد الأقصى ({0}) من الأماكن المحفوظة | Vous avez atteint le maximum ({0}) de lieux enregistrés |
| بوابةُ واتساب لا تُجيب | La passerelle WhatsApp ne répond pas |
| بيانات الدخول غير صحيحة | Identifiants incorrects |
| بيانات حساب الخدمة صالحة — مشروع {0} | Identifiants du compte de service valides — projet {0} |
| بيانات غير صالحة | Données invalides |
| تأجّل حذفُ حساب | La suppression d’un compte a été reportée |
| تأكيدُ المدفوعات المعلَّقة غيرُ مفعّلٍ في بلدك | La confirmation des paiements en attente n’est pas activée dans votre pays |
| تاريخُ الانتهاء مضى | La date d’expiration est passée |
| تاريخُ البداية بعد تاريخ النهاية | La date de début est postérieure à la date de fin |
| تجاوز الانتظار حدَّه | L’attente a dépassé sa limite |
| تجاوز الانتظار عند المحطة | Attente dépassée à l’arrêt |
| تجاوز الراكب سقف الانتظار — يمكنك إنهاء الرحلة عند هذه المحطة. | Le passager a dépassé le plafond d’attente — vous pouvez terminer la course à cet arrêt. |
| تجاوزت الحد المسموح | Vous avez dépassé la limite autorisée |
| تجاوزت حد التحويل الشهري ({0}) | Vous avez dépassé le plafond de transfert mensuel ({0}) |
| تجاوزت حد التحويل اليومي ({0}) | Vous avez dépassé le plafond de transfert quotidien ({0}) |
| تزيد | dépasser |
| تعارض في البيانات | Conflit de données |
| تعدد الوجهات غير مفعّل في هذه الدولة | Les destinations multiples ne sont pas activées dans ce pays |
| تعذّر إرسال الإشعار | Impossible d’envoyer la notification |
| تعذّر التبديل — أعد الدخول | Changement impossible — reconnectez-vous |
| تعذّر التجديد التلقائي | Le renouvellement automatique a échoué |
| تعذّر الحصول على توكن FCM | Impossible d’obtenir le jeton FCM |
| تعذّر العثور على ملف المستند | Fichier du document introuvable |
| تعذّر الوصول إلى بوابة واتساب | Impossible de joindre la passerelle WhatsApp |
| تعذّر الوصول إلى خدمة البوابة — راجع الخادم. | Impossible de joindre le service de passerelle — vérifiez le serveur. |
| تعذّر الوصول إلى خدمة واتساب | Impossible de joindre le service WhatsApp |
| تعذّر الوصول إلى رابط التحميل — ولا يُحفظ إصدارٌ برابطٍ لا يُفتح. | Impossible d’accéder au lien de téléchargement — une version avec un lien qui ne s’ouvre pas n’est pas enregistrée. |
| تعذّر الوصول إلى عنوان مزود التحويلات | Impossible de joindre l’adresse du prestataire de virements |
| تعذّر الوصول إلى عنوان مزود الرسائل | Impossible de joindre l’adresse du prestataire de messages |
| تعذّر الوصول إلى عنوان مزود كليك | Impossible de joindre l’adresse du prestataire CliQ |
| تعذّر تنفيذ الطلب | Impossible d’exécuter la demande |
| تعذّر جلب مفاتيح التحقق من Google | Impossible de récupérer les clés de vérification de Google |
| تعذّر حساب المسار الآن. حاول بعد قليل. | Impossible de calculer l’itinéraire pour le moment. Réessayez dans un instant. |
| تعذّر حساب المسار بين النقطتين | Impossible de calculer l’itinéraire entre les deux points |
| تعذّر فك تشفير بيانات المزود — تحقق من مفتاح التشفير | Impossible de déchiffrer les données du prestataire — vérifiez la clé de chiffrement |
| تعذّر فكُّ الصورة — الملف تالفٌ أو غيرُ مدعوم | Impossible de décoder l’image — fichier endommagé ou non pris en charge |
| تعذّرت قراءة الطلب | Impossible de lire la demande |
| تعويضُ إلغاء | Indemnité d’annulation |
| تغيّر حالُ الحساب — راجع الطلب من جديد | L’état du compte a changé — revoyez la demande |
| تغيّرت مشاركة رحلتك | Le partage de votre course a changé |
| تقريبٌ آخرُ مسجَّلٌ لهذه المعاملة بقيمٍ أخرى | Un autre arrondi est enregistré pour cette opération avec d’autres valeurs |
| تقلّ | être inférieur à |
| تكون | être |
| تم إلغاء الرحلة | La course a été annulée |
| تم قبول رحلتك | Votre course a été acceptée |
| توجد حملةٌ حيّةٌ في هذا السوق — أنهِها أو ألغِها أولاً | Une campagne active existe sur ce marché — terminez-la ou annulez-la d’abord |
| توسيعُ البحث للطلب النسائيّ وحدَه | L’élargissement de la recherche concerne uniquement les demandes femmes |
| توقّف إرسالُ رموز التحقق عبر واتساب. افتح صفحةَ العقود وامسح رمزَ الربط من هاتف الرقم المخصّص. | L’envoi des codes de vérification via WhatsApp s’est arrêté. Ouvrez la page des contrats et scannez le code de liaison depuis le téléphone du numéro dédié. |
| توقّف احتساب وقت الانتظار. | Le décompte du temps d’attente s’est arrêté. |
| توقّف مؤقّت | Pause |
| تُبدَّل طريقةُ الكاش وكليك وحدَهما — المحفظةُ والبطاقةُ تُحسمان لحظتَهما | Seuls les paiements en espèces et CliQ peuvent changer de moyen — le portefeuille et la carte sont réglés immédiatement |
| جدّد لتبقى ضمن التوزيع | Renouvelez pour rester dans la répartition |
| جلسة غير صالحة أو منتهية | Session invalide ou expirée |
| جلسةُ واتساب تنتظر ربطاً | La session WhatsApp attend une liaison |
| جنس الكابتن يثبّته المشرف من الهوية | Le sexe du capitaine est fixé par le superviseur à partir de la pièce d’identité |
| جنس الكابتن يثبّته المشرف من الهوية، لا يُكتب عند التسجيل | Le sexe du capitaine est fixé par le superviseur à partir de la pièce d’identité, il ne se saisit pas à l’inscription |
| جواب البوابة غير مقروء | Réponse de la passerelle illisible |
| جواب خدمة التوكن غير مقروء | Réponse du service de jetons illisible |
| جواب مزود التحويلات غير مقروء | Réponse du prestataire de virements illisible |
| جواب مزود الدفع غير مقروء | Réponse du prestataire de paiement illisible |
| جواب مزود الدفع لا يحمل حال الطلب | La réponse du prestataire de paiement ne contient pas l’état de la commande |
| جواب مزود الرسائل غير مقروء | Réponse du prestataire de messages illisible |
| جواب مزود كليك غير مقروء | Réponse du prestataire CliQ illisible |
| جواب واتساب غير مقروء | Réponse WhatsApp illisible |
| جوابٌ غيرُ مقروءٍ من Chargily | Réponse illisible de Chargily |
| جوابٌ غيرُ مقروءٍ من SofizPay | Réponse illisible de SofizPay |
| جوابُ Chargily بلا معرّفٍ أو رابط | Réponse de Chargily sans identifiant ni lien |
| جوابُ SofizPay بلا معرّفٍ أو رابط | Réponse de SofizPay sans identifiant ni lien |
| جُدِّد اشتراكك تلقائياً | Votre abonnement a été renouvelé automatiquement |
| حال الطلب عند المزود غير مقروءة | L’état de la commande chez le prestataire est illisible |
| حالٌ لا يُطبَّق من الوسيط | État non applicable par l’intermédiaire |
| حجزُك المضمون بعد ساعة — أكّد الآن، وإلا عاد لغيرك. | Votre réservation garantie est dans une heure — confirmez maintenant, sinon elle revient à quelqu’un d’autre. |
| حجزُك مضمون | Votre réservation est garantie |
| حجم الرسمة أكبر من المسموح ({0} ميغابايت) | La taille du dessin dépasse la limite ({0} Mo) |
| حجم الطلب أكبر من المسموح | La taille de la demande dépasse la limite |
| حجم الملف أكبر من المسموح | La taille du fichier dépasse la limite |
| حجم الملف أكبر من المسموح ({0} ميغابايت) | La taille du fichier dépasse la limite ({0} Mo) |
| حدث خطأ | Une erreur est survenue |
| حدود التحويل لبلدك غير مضبوطة — راجع لوحة الإدارة | Les plafonds de transfert de votre pays ne sont pas configurés — vérifiez le tableau de bord |
| حدّد الدولة لجمهور «مستخدمو دولة» | Indiquez le pays pour le public « utilisateurs d’un pays » |
| حساب الكابتن غير معتمد بعد | Le compte du capitaine n’est pas encore approuvé |
| حساب الكابتن غير موجود | Compte capitaine introuvable |
| حساب المستلم محظور | Le compte du destinataire est bloqué |
| حسابات الإدارة لا تُحذف من التطبيق | Les comptes d’administration ne se suppriment pas depuis l’application |
| حسابك مجدولٌ للحذف — استعده أولاً من شاشة الحساب | Votre compte est programmé pour suppression — restaurez-le d’abord depuis l’écran du compte |
| حسابك موقوف | Votre compte est suspendu |
| حسابُ التجربة لا يُدخله مالٌ حقيقيّ ولا يخرج منه — رصيدُه من «تصحيحِ تجربة» في اللوحة وحدَه | Aucun argent réel n’entre ni ne sort d’un compte de test — son solde provient uniquement d’une « correction de test » dans le tableau de bord |
| حقل غير معروف لهذا المزود: {0} | Champ inconnu pour ce prestataire : {0} |
| حقلٌ مطلوبٌ ناقص | Un champ obligatoire est manquant |
| حلَّ موعدُ حجزك وأنت في رحلةٍ جارية، فلم نطلب سيارةً أخرى. | L’heure de votre réservation est arrivée alors que vous êtes en course ; nous n’avons donc pas commandé d’autre voiture. |
| حلَّ موعدُ حجزك ودفعُ رحلةٍ سابقةٍ لم يُحسم، فلم نطلب سيارة — افتح التطبيق لتحسمه. | L’heure de votre réservation est arrivée alors que le paiement d’une course précédente n’est pas réglé ; nous n’avons donc pas commandé de voiture — ouvrez l’application pour le régler. |
| حملة مجدولة بلا موعد لا تُرسل أبداً | Une campagne programmée sans date n’est jamais envoyée |
| حوالة كليك بانتظار تأكيدك | Virement CliQ en attente de votre confirmation |
| حوالةُ كليك بانتظار تأكيدك | Virement CliQ en attente de votre confirmation |
| حُجزت مقاعدُ في هذه الرحلة — احجز مقعداً | Des places de cette course ont été réservées — réservez une place |
| حُدِّد موعدُ فحص مركبتك | L’inspection de votre véhicule a été programmée |
| خدمة الإشعارات غير مهيأة — راجع عقد FCM في لوحة الإدارة | Le service de notifications n’est pas configuré — vérifiez le contrat FCM dans le tableau de bord |
| خدمة التوصيل النسائي غير مفعّلة في هذه الدولة | Le service de transport féminin n’est pas activé dans ce pays |
| خدمة التوكن لم تعد بتوكن | Le service de jetons n’a pas renvoyé de jeton |
| خدمةٌ فعّالةٌ بلا مقصد — اختر شاشةً أو اجعلها «قريباً» | Service actif sans destination — choisissez un écran ou mettez-le « bientôt » |
| خدمةُ الكابتنات غير مفعّلة الآن، فطُلبت رحلتُك من أي كابتنٍ متاح. | Le service des conductrices n’est pas activé pour le moment ; votre course a donc été commandée auprès de n’importe quel capitaine disponible. |
| خدمةُ الكابتنات متوقّفةٌ الآن. اختاري: رحلةٌ بأي كابتن، أو إلغاءُ الحجز بلا رسم. | Le service des conductrices est suspendu pour le moment. Choisissez : une course avec n’importe quel capitaine, ou l’annulation de la réservation sans frais. |
| خطأٌ في الخادم — أعد المحاولة | Erreur du serveur — réessayez |
| خطة الاشتراك غير موجودة | Forfait d’abonnement introuvable |
| خُصم من محفظتك — وأنت ضمن التوزيع | Débité de votre portefeuille — et vous êtes dans la répartition |
| دخلتَ اللوحة برمز استرداد. بقي {0} من رموزك. | Vous vous êtes connecté au tableau de bord avec un code de récupération. Il vous reste {0} codes. |
| دفعة هذا الطلب غير موجودة | Paiement de cette demande introuvable |
| رابطٌ صريح | Lien direct |
| رابطُ التتبّع لرحلةٍ جارية | Le lien de suivi concerne une course en cours |
| رابطُ التحميل ردَّ {0} — ولا يُحفظ إصدارٌ برابطٍ لا يُفتح. | Le lien de téléchargement a répondu {0} — une version avec un lien qui ne s’ouvre pas n’est pas enregistrée. |
| رحلة موفقة | Bonne route |
| رحلةٌ جارية | Course en cours |
| رسالةٌ جديدة من الراكب | Nouveau message du passager |
| رسالةٌ جديدة من الكابتن | Nouveau message du capitaine |
| رسمةُ هذه المركبة غير موجودة | Le dessin de ce véhicule est introuvable |
| رسمُ إلغاءٍ مستحقٌّ عليه | Frais d’annulation dus par lui |
| رسمُ الإلغاء غير موجود | Frais d’annulation introuvables |
| رسمُ الضمان يُدفع من محفظتك — اشحنها أولاً | Les frais de garantie se paient depuis votre portefeuille — rechargez-le d’abord |
| رصيدُ الراكب لا يغطّي الساعاتِ المحجوزة — يشحن محفظتَه أو يختار الدفعَ نقداً | Le solde du passager ne couvre pas les heures réservées — il recharge son portefeuille ou choisit de payer en espèces |
| رصيدُ محفظة الراكب تغيّر بعد موافقته على ضياعه | Le solde du portefeuille du passager a changé après qu’il a accepté sa perte |
| رصيدُك أقلُّ من أصغر مبلغٍ يُدفع في بلدك — اختر قناة أخرى | Votre solde est inférieur au plus petit montant payable dans votre pays — choisissez un autre canal |
| رصيدُك لا يغطّي الأجرة — اشحن محفظتك أو ادفع بالبطاقة | Votre solde ne couvre pas le prix — rechargez votre portefeuille ou payez par carte |
| رصيدُك لا يغطّي الشهر — اشحن محفظتك أولاً | Votre solde ne couvre pas le mois — rechargez d’abord votre portefeuille |
| رصيدُك لا يغطّي المقاعد — اشحن محفظتك أولاً | Votre solde ne couvre pas les places — rechargez d’abord votre portefeuille |
| رفض المزود الحوالة: {0} | Le prestataire a refusé le virement : {0} |
| رفعٌ آخر لنفس المستند يجري الآن — أعد المحاولة | Un autre envoi du même document est en cours — réessayez |
| رفعُ الحدِّ يقفل التطبيقَ على كلِّ من حزمتُه أقلُّ من {0} — أعِد كتابة الرقم لتأكيده. | Relever le minimum bloque l’application pour tous ceux dont le paquet est inférieur à {0} — ressaisissez le numéro pour confirmer. |
| رقم اللوحة | Numéro de plaque |
| رقم اللوحة مسجَّل لمركبةٍ أخرى | Ce numéro de plaque est enregistré pour un autre véhicule |
| رقم اللوحة مسجّل مسبقاً | Ce numéro de plaque est déjà enregistré |
| رقم الهاتف | Numéro de téléphone |
| رقم الهاتف مسجّل مسبقاً | Ce numéro de téléphone est déjà enregistré |
| رقمُ CCP: رقمُ الحساب ثمّ مفتاحُه (خانتان) | Numéro CCP : le numéro de compte puis sa clé (deux chiffres) |
| رقمُ {0} عشرون خانة | Le numéro {0} compte vingt chiffres |
| رقمُ {0}: {1} | Numéro {0} : {1} |
| رقمُ التحويل كما في الإيصال مطلوب | Le numéro de virement tel qu’il figure sur le reçu est obligatoire |
| رقمُ الراكب: {0} | Numéro du passager : {0} |
| رمز الإحالة | Code de parrainage |
| رمز الاسترداد غير صحيح أو سبق استعماله | Code de récupération incorrect ou déjà utilisé |
| رمز التحقق | Code de vérification |
| رمز التحقق الثنائي غير صحيح أو انتهت صلاحيته | Code de double vérification incorrect ou expiré |
| رمز التحقق بلا رقم هاتف صالح | Code de vérification sans numéro de téléphone valide |
| رمز التحقق غير صحيح أو انتهت صلاحيته | Code de vérification incorrect ou expiré |
| رمز التحقق لا يخص هذا الرقم | Ce code de vérification ne correspond pas à ce numéro |
| رمز الخصم غير موجود | Code de réduction introuvable |
| رمز تأكيد رقمك في تاكسو: {code} صالح {minutes} دقيقة. لا تشاركه مع أحد. | Votre code de confirmation TAXO : {code} Valable {minutes} minutes. Ne le partagez avec personne. |
| رمزُ QR صورةٌ (PNG أو JPEG أو WebP) لا PDF | Le code QR est une image (PNG, JPEG ou WebP), pas un PDF |
| رمزُ التبديل لا يخصّ هذا التطبيق | Ce code de changement ne concerne pas cette application |
| رُدّ رسمُ الضمان | Les frais de garantie ont été remboursés |
| رُفضت {0} | {0} refusé(e) |
| {0} — أعد رفعها من «وثائقي» | {0} — renvoyez-la depuis « Mes documents » |
| سبب الإعفاء مطلوب | Le motif de l’exonération est obligatoire |
| سبب الإلغاء لا ينطبق على هذه الرحلة | Ce motif d’annulation ne s’applique pas à cette course |
| سبب الإيقاف مطلوب | Le motif de la suspension est obligatoire |
| سبب الاسترداد مطلوب | Le motif du remboursement est obligatoire |
| سبب الحظر مطلوب | Le motif du blocage est obligatoire |
| سبب الرفض مطلوب | Le motif du refus est obligatoire |
| سبب الشطب مطلوب | Le motif de la radiation est obligatoire |
| سبب النزاع مطلوب | Le motif du litige est obligatoire |
| سبب سحب الشارة مطلوب | Le motif du retrait du badge est obligatoire |
| سبب منح الشارة مطلوب | Le motif de l’attribution du badge est obligatoire |
| سببُ الاعتراض مطلوب | Le motif de la contestation est obligatoire |
| سببُ الرفض مطلوب — اكتبه (8 أحرف على الأقل) | Le motif du refus est obligatoire — rédigez-le (8 caractères au moins) |
| سببُ المخالفة مطلوب — فهو ما يُقرأ في سجل التدقيق بعد شهر | Le motif de l’infraction est obligatoire — c’est ce qui se lira dans le journal d’audit dans un mois |
| سبق أن قيّمت هذه الرحلة | Vous avez déjà évalué cette course |
| سجّل تحققك الثنائي أولاً ثم أثبت رمز الاسترداد | Activez d’abord votre double vérification, puis validez le code de récupération |
| سجّل مركبتك قبل الاتصال | Enregistrez votre véhicule avant de vous connecter |
| سدّد ما تبقّى قبل انقضائها | Réglez le reste avant son échéance |
| سدّد ما تبقّى ليعود حسابُك إلى التوزيع | Réglez le reste pour que votre compte revienne dans la répartition |
| سرُّ التحقق الثنائي غير صالح | Secret de double vérification invalide |
| سلفةٌ غيرُ مسدَّدة | Avance non remboursée |
| سنة الصنع | Année de fabrication |
| سوقٌ مكرَّرٌ في قائمة الأسعار | Marché en double dans la liste des tarifs |
| سيشاركك الرحلة راكبٌ آخر كما طلبت، وسعرك المخصوم كما هو. | Un autre passager partagera la course comme vous l’avez demandé, et votre prix réduit reste le même. |
| سُحب الحجزُ المضمون | La réservation garantie a été retirée |
| سُدِّدت السلفة | L’avance a été remboursée |
| شاشة الدفع بانتظارك | L’écran de paiement vous attend |
| شحنٌ أو سحبٌ أو دفعُ بطاقةٍ لم يُحسم | Une recharge, un retrait ou un paiement par carte non réglé |
| شكراً لك — بيدك مالُ زميلك. استلمتَ مع الأجرة مبلغاً مستوفىً لكابتنٍ آخر ولم يكفِ رصيدُك لتحويله، فاشحن محفظتك ليصله. | Merci — vous avez entre les mains l’argent d’un collègue. Vous avez reçu avec le prix un montant encaissé pour un autre capitaine, et votre solde n’a pas suffi pour le lui transférer ; rechargez votre portefeuille pour qu’il lui parvienne. |
| شكراً لك — نقلتَ لزميلك مالَه. استلمتَ مع الأجرة مبلغاً مستوفىً لكابتنٍ آخر، وحُوِّل من محفظتك إليه. | Merci — vous avez transmis son argent à votre collègue. Vous avez reçu avec le prix un montant encaissé pour un autre capitaine, et il lui a été transféré depuis votre portefeuille. |
| شكراً — حسابُك يعمل كالمعتاد | Merci — votre compte fonctionne normalement |
| شكرك راكبٌ ببقشيش — أُضيف إلى محفظتك. | Un passager vous a remercié avec un pourboire — ajouté à votre portefeuille. |
| صاحبُ الدفعة غيرُ موجود | Titulaire du paiement introuvable |
| صورةُ الإيصال مطلوبة | La photo du reçu est obligatoire |
| صِف الغرضَ بكلماتٍ قليلة — ليعرفه الكابتنُ عند الاستلام | Décrivez l’objet en quelques mots — pour que le capitaine le reconnaisse à la récupération |
| ضع أسعارَ هذه الفئة في «التسعير» أوّلاً — لا تُشغَّل فئةٌ بلا أسعار | Définissez d’abord les tarifs de cette catégorie dans « Tarification » — une catégorie sans tarifs ne s’active pas |
| طال الانتظار عند المحطة | Attente prolongée à l’arrêt |
| طريقةُ الدفع غيرُ متاحة | Moyen de paiement indisponible |
| طريقةُ الدفع غيرُ موجودة | Moyen de paiement introuvable |
| طريقةُ الدفع هذه لا يختارها الراكب | Ce moyen de paiement ne peut pas être choisi par le passager |
| طريقةُ السحب هذه لا تُتاح في بلدك | Ce moyen de retrait n’est pas disponible dans votre pays |
| طريقةُ تحويلٍ بلا رقمِ حسابٍ ولا رمزِ QR لا تُفعَّل | Un moyen de virement sans numéro de compte ni code QR ne peut pas être activé |
| طلب الدفع غير موجود | Demande de paiement introuvable |
| طلب السحب غير موجود | Demande de retrait introuvable |
| طلب الشحن غير موجود | Demande de recharge introuvable |
| طلب رحلة جديد | Nouvelle demande de course |
| طلباتٌ كثيرة — انتظر قليلاً ثم أعد المحاولة | Trop de demandes — patientez un peu puis réessayez |
| طلبٌ غير مدعوم | Demande non prise en charge |
| طلبُ الحذف قائمٌ بالفعل | La demande de suppression existe déjà |
| طلبُ الدفع غيرُ موجود | Demande de paiement introuvable |
| طُلب رمزُ واتساب لهذا الرقم مرات كثيرة — جرّب قناةً أخرى | Le code WhatsApp a été demandé trop de fois pour ce numéro — essayez un autre canal |
| طُلبت رحلتك بلا تفضيل | Votre course a été commandée sans préférence |
| عاد إرسالُ رموز التحقق عبر واتساب. | L’envoi des codes de vérification via WhatsApp a repris. |
| عادت جلسةُ واتساب | La session WhatsApp est rétablie |
| عدد الرحلات لا يكون سالباً | Le nombre de courses ne peut pas être négatif |
| عددُ البطاقات بين 1 و{0} | Le nombre de cartes est compris entre 1 et {0} |
| عرضُ الكباتن حولك غيرُ مفعّلٍ في سوقك | L’affichage des capitaines autour de vous n’est pas activé sur votre marché |
| عقد FCM ناقص معرّف المشروع أو ملف حساب الخدمة | Le contrat FCM n’a pas d’identifiant de projet ou de fichier de compte de service |
| عقد Firebase بلا معرّف مشروع | Contrat Firebase sans identifiant de projet |
| عقد {0} عقد عام — لا يُربط بدولة | Le contrat {0} est un contrat général — il ne se rattache pas à un pays |
| عقد {0} يُدار لكل دولة على حدة — حدّد الدولة | Le contrat {0} se gère pays par pays — indiquez le pays |
| عقد التحويلات الآلية ناقص العنوان أو المفتاح | Le contrat de virements automatiques n’a pas d’adresse ou de clé |
| عقد كليك الآلي ناقص الحقول | Le contrat CliQ automatique est incomplet |
| عقد مزود الرسائل ناقص العنوان أو المفتاح | Le contrat du prestataire de messages n’a pas d’adresse ou de clé |
| عقد واتساب الذاتي ناقص: يلزم عنوان البوابة ومفتاحُها | Le contrat WhatsApp autonome est incomplet : l’adresse de la passerelle et sa clé sont requises |
| عقد واتساب ناقص: يلزم Phone Number ID وToken واسم القالب | Le contrat WhatsApp est incomplet : Phone Number ID, Token et nom du modèle sont requis |
| علاوة الإحالة النسائية لا تكون سالبة | La prime de parrainage féminin ne peut pas être négative |
| على الأقل | au moins |
| على الأكثر | au plus |
| على وشك الوصول إلى نقطة الانطلاق — استعدّ. | Sur le point d’arriver au point de départ — préparez-vous. |
| عليك رسومُ إلغاءٍ غيرُ مسدَّدة — اشحن محفظتك ليُخصم المستحق ثم أعد الطلب | Vous avez des frais d’annulation impayés — rechargez votre portefeuille pour que la somme due soit prélevée, puis renouvelez la demande |
| عليك سلفةٌ تجاوزت مهلتها — سدّدها ثم اشترِ اشتراكاً يومياً | Vous avez une avance qui a dépassé son délai — remboursez-la puis achetez un abonnement journalier |
| عُلِّق حسابك | Votre compte a été suspendu |
| غرضُ طلب الدفع لا تسوّيه هذه القناة — لم يُقيَّد شيء | Ce canal ne règle pas l’objet de cette demande de paiement — rien n’a été enregistré |
| غير صالح | invalide |
| غير صالحة | invalide |
| غير موجود | Introuvable |
| فئة المركبة | Catégorie du véhicule |
| فراغ | espace |
| فشلت النسخة: {0} | La sauvegarde a échoué : {0} |
| فعّل عقدَ الوسيط لهذه الدولة في «عقود مزوّدي API» أوّلاً | Activez d’abord le contrat de l’intermédiaire pour ce pays dans « Contrats des prestataires API » |
| في «أحضر غرضي» تدفع أنت — بالمحفظة أو البطاقة أو نقداً عند التسليم | Avec « Apportez mon objet », c’est vous qui payez — par portefeuille, carte ou en espèces à la livraison |
| في الطرد يدفع المرسلُ أو المستلمُ نقداً | Pour un colis, l’expéditeur ou le destinataire paie en espèces |
| في الطريق إلى الوجهة التالية | En route vers la destination suivante |
| في الطريق إليك | En route vers vous |
| في طريقه إلى مكان غرضك | En route vers l’emplacement de votre objet |
| في محفظة الكابتن رصيدٌ لم يُسحب | Le portefeuille du capitaine contient un solde non retiré |
| في هذه الدولة فئةٌ بهذا المفتاح | Une catégorie avec cette clé existe déjà dans ce pays |
| قالب استعادة كلمة المرور | Modèle de récupération du mot de passe |
| قالب التسجيل | Modèle d’inscription |
| قناة الدفع «{0}» غير مفعّلة في بلدك | Le canal de paiement « {0} » n’est pas activé dans votre pays |
| قناة الشحن هذه لا تُطلب من التطبيق | Ce canal de recharge ne se demande pas depuis l’application |
| قناة الشحن هذه لا تُنشأ من اللوحة | Ce canal de recharge ne se crée pas depuis le tableau de bord |
| قناةُ الدفع لا تطابق من يدفع هذه الرحلة | Le canal de paiement ne correspond pas à qui paie cette course |
| قيدٌ بكسرٍ في عملةٍ بلا كسور ({0}): {1} | Écriture avec décimales dans une devise sans décimales ({0}) : {1} |
| قيمةُ الفئة أكبرُ من صفر | La valeur de la coupure doit être supérieure à zéro |
| قَبِل كابتنٌ طلبك | Un capitaine a accepté votre demande |
| كابتنُك يقترب | Votre capitaine approche |
| كلمة المرور | Mot de passe |
| كلمة المرور الجديدة | Nouveau mot de passe |
| كلمة المرور الحالية غير صحيحة | Le mot de passe actuel est incorrect |
| كلمة المرور تكرارٌ لحرفٍ أو نمطٍ قصير — اختر غيرها | Le mot de passe répète un caractère ou un motif court — choisissez-en un autre |
| كلمة المرور ضعيفة — اختر غيرها | Mot de passe faible — choisissez-en un autre |
| كلمة المرور غير صحيحة | Mot de passe incorrect |
| كلمة المرور هذه من الأكثر شيوعاً — اختر غيرها | Ce mot de passe fait partie des plus courants — choisissez-en un autre |
| كلمة المرور يجب ألا تزيد عن {0} خانة | Le mot de passe ne doit pas dépasser {0} caractères |
| كلمة المرور يجب ألا تقل عن {0} خانات | Le mot de passe doit compter au moins {0} caractères |
| كليك غير مفعّل في بلدك | CliQ n’est pas activé dans votre pays |
| لا إيصالَ لهذا الطلب | Aucun reçu pour cette demande |
| لا اشتراك ساري لهذا الكابتن | Aucun abonnement valide pour ce capitaine |
| لا بلاغَ بهذا المعرّف | Aucun signalement avec cet identifiant |
| لا تجعل كلمة المرور رقمَ هاتفك — من يعرف رقمك يعرفها | N’utilisez pas votre numéro de téléphone comme mot de passe — qui connaît votre numéro le connaît |
| لا تسجيلَ لهذه المكالمة | Aucun enregistrement pour cet appel |
| لا تعمل هذه البطاقةُ قبل {0} | Cette carte ne fonctionne pas avant le {0} |
| لا تملك صلاحية هذا الإجراء | Vous n’avez pas l’autorisation pour cette action |
| لا تملك هذه المركبة | Vous ne possédez pas ce véhicule |
| لا تنطبق عليك شروط السلفة بعد | Les conditions de l’avance ne s’appliquent pas encore à vous |
| لا توجد تسعيرة معتمدة لهذه الفئة في بلدك | Aucun tarif approuvé pour cette catégorie dans votre pays |
| لا توجد نسخة بهذا الاسم | Aucune sauvegarde de ce nom |
| لا توكن سري في العقد | Aucun jeton secret dans le contrat |
| لا تُحذف نسخةٌ منشورة — انشُر غيرَها، ويبقى نصُّها شاهداً على من وافق. | Une version publiée ne se supprime pas — publiez-en une autre ; son texte reste témoin de qui l’a acceptée. |
| لا تُرسل إلا حملة مجدولة | Seule une campagne programmée peut être envoyée |
| لا تُرسل رسالةُ عملاءَ إلى حساب موظّف — القناةُ لصاحب التطبيق. | Un message clients ne s’envoie pas à un compte employé — le canal est réservé au titulaire de l’application. |
| لا تُشغَّل فئةٌ بسعرٍ صفر — الأساسيّة والكيلومتر والحدُّ الأدنى موجبة، والدقيقةُ صفرٌ أو أكثر | Une catégorie au prix zéro ne s’active pas — le prix de base, le kilomètre et le minimum doivent être positifs, la minute zéro ou plus |
| لا تُطفئ نارك | N’éteignez pas votre flamme |
| لا تُطلق إلا مسوّدة | Seul un brouillon peut être lancé |
| لا تُعدَّل حملة أُرسلت أو أُلغيت | Une campagne envoyée ou annulée ne se modifie pas |
| لا تُلغى حملة أُرسلت أو أُلغيت | Une campagne envoyée ou annulée ne s’annule pas |
| لا حجزَ على الرحلة | Aucune réservation sur la course |
| لا حسابَ في عقد SofizPay | Aucun compte dans le contrat SofizPay |
| لا رحلاتَ في هذا الشهر بالأيام المختارة | Aucune course ce mois-ci aux jours choisis |
| لا رحلاتِ لهذا الحساب من هذا الجانب | Aucune course pour ce compte de ce côté |
| لا رسمةَ بهذا الاسم | Aucun dessin de ce nom |
| لا رسمةَ بهذا المفتاح | Aucun dessin avec cette clé |
| لا رصيد في محفظتك — اختر قناة أخرى | Aucun solde dans votre portefeuille — choisissez un autre canal |
| لا رمزَ لهذه الرحلة | Aucun code pour cette course |
| لا رمزَ لهذه الطريقة | Aucun code pour ce moyen |
| لا سلفةَ قائمة | Aucune avance en cours |
| لا صورةَ على هذه اللافتة | Aucune image sur cette bannière |
| لا صورةَ لهذا الراكب | Aucune photo pour ce passager |
| لا صورةَ لهذه اللافتة | Aucune image pour cette bannière |
| لا طلب دفعٍ لدى المزود يمكن الردّ عليه | Aucune demande de paiement chez le prestataire à laquelle répondre |
| لا طلبَ بهذا المعرّف | Aucune demande avec cet identifiant |
| لا طلبَ حذفٍ قائم | Aucune demande de suppression en cours |
| لا طلبَ قائم | Aucune demande en cours |
| لا عقد مفعّل لهذا المتجر | Aucun contrat actif pour cette boutique |
| لا فئةَ بهذا المعرّف | Aucune catégorie avec cet identifiant |
| لا قالب باسم «{0}» في هذا الحساب | Aucun modèle nommé « {0} » sur ce compte |
| لا قالبَ بهذا الاسم | Aucun modèle de ce nom |
| لا كابتن لهذه الرحلة بعد | Pas encore de capitaine pour cette course |
| لا كابتن لهذه المطالبة | Aucun capitaine pour cette réclamation |
| لا كابتنَ بهذا المعرّف | Aucun capitaine avec cet identifiant |
| لا محفظة لهذا الحساب من هذا النوع | Aucun portefeuille de ce type pour ce compte |
| لا محفظة لهذا النوع من الحسابات | Aucun portefeuille pour ce type de compte |
| لا مركبةَ بهذا المعرّف لهذا الكابتن | Aucun véhicule avec cet identifiant pour ce capitaine |
| لا مسارَ اقترابٍ لهذه الرحلة | Aucun itinéraire d’approche pour cette course |
| لا مسارَ لهذا العرض | Aucun itinéraire pour cette offre |
| لا مستحقّات عليك | Vous ne devez rien |
| لا مفتاحَ سرّيّاً في عقد Chargily | Aucune clé secrète dans le contrat Chargily |
| لا نزاع قائم على هذه الدفعة | Aucun litige en cours sur ce paiement |
| لا وسيطَ مفعَّلٌ بهذا الاسم | Aucun intermédiaire actif de ce nom |
| لا وصول إلى البوابة: {0} | Pas d’accès à la passerelle : {0} |
| لا يبدأ هذا الحسابُ دفعاً من هذا التطبيق | Ce compte ne démarre pas de paiement depuis cette application |
| لا يكفي رصيدُ المحفظة لردّ هذه الدفعة ({0}) | Le solde du portefeuille ne suffit pas pour rembourser ce paiement ({0}) |
| لا يمكن إحالة نفسك | Vous ne pouvez pas vous parrainer vous-même |
| لا يمكن إطفاء التحقق الثنائي وهو مُلزَمٌ على دورك | Impossible de désactiver la double vérification alors qu’elle est obligatoire pour votre rôle |
| لا يمكن الاشتراك قبل اعتماد حسابك | Impossible de s’abonner avant l’approbation de votre compte |
| لا يمكن الانتقال من «{0}» إلى «{1}» | Impossible de passer de « {0} » à « {1} » |
| لا يمكن التبديل الآن — أنهِ رحلتك الجارية أولاً | Changement impossible pour le moment — terminez d’abord votre course en cours |
| لا يمكن التحويل إلى نفسك | Vous ne pouvez pas vous transférer à vous-même |
| لا يمكن التحويل بين حسابين في دولتين مختلفتين | Impossible de transférer entre deux comptes de pays différents |
| لا يمكن الدفع قبل اكتمال الرحلة | Impossible de payer avant la fin de la course |
| لا يمكن تأكيدُ هذا الحجز الآن — على الراكب دفعٌ لم يُحسم بعد | Impossible de confirmer cette réservation pour le moment — le passager a un paiement non réglé |
| لا يمكن تعديل بيانات المركبة أثناء رحلة جارية — أنهِ الرحلة ثم عدّلها | Impossible de modifier les informations du véhicule pendant une course — terminez la course puis modifiez |
| لا يمكن تقييم هذه الرحلة | Impossible d’évaluer cette course |
| لا يمكن تنفيذ هذا الإجراء على حالة الدفعة الحالية | Impossible d’effectuer cette action dans l’état actuel du paiement |
| لا يمكن تنفيذ هذا الإجراء على حالة الرحلة الحالية | Impossible d’effectuer cette action dans l’état actuel de la course |
| لا يمكن تنفيذ هذا الإجراء على حالة الطلب الحالية | Impossible d’effectuer cette action dans l’état actuel de la demande |
| لا يمكن حذفُ الحساب الآن | Impossible de supprimer le compte pour le moment |
| لا يمكن طلبُ رحلةٍ جديدةٍ حتى يُحسم دفعُ هذه الرحلة | Impossible de commander une nouvelle course avant le règlement du paiement de celle-ci |
| لا يوجد alias كليك لهذا الكابتن | Ce capitaine n’a pas d’alias CliQ |
| لا يوجد تحقق ثنائي مسجّل على هذا الحساب | Aucune double vérification enregistrée sur ce compte |
| لا يوجد حساب بهذا الرقم | Aucun compte avec ce numéro |
| لا يوجد حساب بهذا الرقم — أنشئ حساباً أولاً | Aucun compte avec ce numéro — créez d’abord un compte |
| لا يوجد مسار بري بين النقطتين | Aucun itinéraire terrestre entre les deux points |
| لا يوجد ملفٌّ بهذا الاسم في النسخة | Aucun fichier de ce nom dans la sauvegarde |
| لا يُحظر حسابٌ إداريٌّ من هذه الشاشة | Un compte d’administration ne se bloque pas depuis cet écran |
| لا يُشعَل التحقّق بالبريد بلا عقدِ مُرسِلٍ فعّال — أدخِل العقد من صفحة العقود وفعّله، ثم أشعِل المفتاح | La vérification par e-mail ne s’active pas sans contrat d’expéditeur actif — saisissez le contrat depuis la page des contrats et activez-le, puis activez l’interrupteur |
| لا يُعتمد الكابتن قبل اعتماد مستنداته المطلوبة | Le capitaine n’est pas approuvé avant l’approbation de ses documents requis |
| لا يُلغى هذا الحجزُ الآن | Cette réservation ne peut pas être annulée pour le moment |
| لا يُنشأ حساب قبل الموافقة على: {0}. | Aucun compte n’est créé avant l’acceptation de : {0}. |
| لديك {0} حجوزٍ تنتظر — ألغِ واحداً قبل إضافة آخر | Vous avez {0} réservations en attente — annulez-en une avant d’en ajouter une autre |
| لديك رحلة جارية بالفعل | Vous avez déjà une course en cours |
| لديك سلفةٌ قائمةٌ لم تُسدَّد | Vous avez une avance en cours non remboursée |
| لديك مكانٌ محفوظ بهذا الاسم | Vous avez déjà un lieu enregistré sous ce nom |
| لست طرفاً في هذه الرحلة | Vous n’êtes pas partie prenante de cette course |
| لك أن تستأنف أو تُنهي — القرارُ قرارك. | Vous pouvez reprendre ou terminer — c’est à vous de décider. |
| للحساب تحققٌ ثنائيٌّ مسجّل — أطفئه أولاً | Le compte a une double vérification enregistrée — désactivez-la d’abord |
| لم تؤكّد في المهلة، فعاد الحجزُ لغيرك — بلا أثرٍ عليك. | Vous n’avez pas confirmé dans le délai ; la réservation est revenue à quelqu’un d’autre — sans conséquence pour vous. |
| لم تركب اليوم بعد — رحلةٌ واحدةٌ تحفظ أيامك ({0})، وبقي لك {1}. | Vous n’avez pas encore roulé aujourd’hui — une seule course préserve vos jours ({0}), il vous en reste {1}. |
| لم تصل هذه المحطة بعد | Vous n’avez pas encore atteint cet arrêt |
| لم تطابق وثائقُك ما أُقرّ في الحساب، فأُلغي الوضعُ النسائي. للتصحيح راسل الدعم. | Vos documents ne correspondent pas à la déclaration du compte ; le mode femmes a donc été retiré. Pour corriger, écrivez au support. |
| لم تُرفع صورةُ الرمز لهذا السوق | L’image du code n’a pas été envoyée pour ce marché |
| لم نجد كابتناً لحجزك | Aucun capitaine trouvé pour votre réservation |
| لم نجد كابتناً متاحاً | Aucun capitaine disponible trouvé |
| لم نجد كابتناً يضمن حجزَك، فعاد الرسمُ إلى محفظتك. ونطلب لك سيارةً في موعدك كالمعتاد. | Nous n’avons pas trouvé de capitaine pour garantir votre réservation ; les frais sont revenus dans votre portefeuille. Nous vous commanderons une voiture à l’heure prévue comme d’habitude. |
| لم نطلب رحلتك المجدولة | Nous n’avons pas commandé votre course programmée |
| لم يؤكّد الكابتن حوالتك | Le capitaine n’a pas confirmé votre virement |
| لم يضف الكابتن alias كليك — اختر قناة أخرى | Le capitaine n’a pas ajouté d’alias CliQ — choisissez un autre canal |
| لم يعد الملفُّ موجوداً | Le fichier n’existe plus |
| لم يقبل أي كابتن الطلب — حاول مرة أخرى | Aucun capitaine n’a accepté la demande — réessayez |
| لم يقبل أيُّ كابتنٍ رحلتَك المجدولة. جرّب الطلبَ الآن. | Aucun capitaine n’a accepté votre course programmée. Essayez de commander maintenant. |
| لم يكفِ رصيدُ محفظتك — جدّد يدوياً لتبقى ضمن التوزيع | Le solde de votre portefeuille n’a pas suffi — renouvelez manuellement pour rester dans la répartition |
| المُرسِلُ الوهميُّ لا يعمل في الإنتاج — أدخِل عقدَ Resend. | L’expéditeur fictif ne fonctionne pas en production — saisissez le contrat Resend. |
| عقدُ البريد ناقص — المفتاحُ وعنوانُ المُرسِل مطلوبان. | Le contrat e-mail est incomplet — la clé et l’adresse d’expéditeur sont requises. |
| لم يُدفع هذا الطلب لدى المزود فلا شيء يُردّ | Cette demande n’a pas été payée chez le prestataire, il n’y a donc rien à rembourser |
| لم يُنفَّذ حجزك | Votre réservation n’a pas été exécutée |
| لن تصلك طلبات جديدة حتى التجديد | Aucune nouvelle demande ne vous parviendra avant le renouvellement |
| لهذا الرقم حسابٌ مجدولٌ للحذف — سجّل الدخول لاستعادته | Ce numéro a un compte programmé pour suppression — connectez-vous pour le restaurer |
| مبلغ البقشيش يجب أن يكون أكبر من صفر | Le montant du pourboire doit être supérieur à zéro |
| مبلغ التحويل يجب أن يكون أكبر من صفر | Le montant du transfert doit être supérieur à zéro |
| مبلغ السحب يجب أن يكون أكبر من صفر | Le montant du retrait doit être supérieur à zéro |
| مبلغ السداد يجب أن يكون أكبر من صفر | Le montant du remboursement doit être supérieur à zéro |
| مبلغ الشحن يجب أن يكون أكبر من صفر | Le montant de la recharge doit être supérieur à zéro |
| مبلغ القيد لا يكون صفراً | Le montant de l’écriture ne peut pas être nul |
| مبلغ المكافأة لا يكون سالباً | Le montant de la récompense ne peut pas être négatif |
| مبلغٌ مستوفى لكابتنٍ آخر | Montant encaissé pour un autre capitaine |
| متجرُ المركبات غير مفعّلٍ في سوقك | La boutique de véhicules n’est pas activée sur votre marché |
| مجموعٌ غير معروف | Total inconnu |
| محاكاة الدفع متاحة على المزود الوهمي وحده | La simulation de paiement n’est disponible qu’avec le prestataire fictif |
| محاولات كثيرة لرمز الرحلة — انتظري عشر دقائق، واطلبي من الراكبة أن تقرأ الرمز من تطبيقها. | Trop de tentatives pour le code de la course — attendez dix minutes, et demandez à la passagère de lire le code depuis son application. |
| محاولات كثيرة — حاول لاحقاً | Trop de tentatives — réessayez plus tard |
| محاولاتٌ خاطئةٌ كثيرة — حاول بعد قليل | Trop de tentatives erronées — réessayez dans un instant |
| محرفان | deux caractères |
| محرفٌ واحد | un caractère |
| محفظة المستلم مجمّدة | Le portefeuille du destinataire est gelé |
| مرجع التحويل مطلوب لتعليم الطلب مدفوعاً | La référence du virement est obligatoire pour marquer la demande comme payée |
| مرجع الحوالة مسجَّل على هذه الدفعة ولا يُعدَّل | La référence du virement est enregistrée sur ce paiement et ne se modifie pas |
| مرجع الحوالة مطلوب | La référence du virement est obligatoire |
| مرجع الحوالة يخص دفعات كليك وحدها | La référence du virement concerne uniquement les paiements CliQ |
| مركبةٌ من {0} فأحدث | Véhicule de {0} ou plus récent |
| مزود الدفع لم يعد برابط صفحة الدفع | Le prestataire de paiement n’a pas renvoyé de lien vers la page de paiement |
| مزود كليك لم يعد برمز الدفع | Le prestataire CliQ n’a pas renvoyé de code de paiement |
| مساحةُ النسخ بلغت {0}٪ من سقفها | L’espace des sauvegardes a atteint {0} % de son plafond |
| مستندات لم تُعتمد بعد: {0} | Documents pas encore approuvés : {0} |
| مستندك يقترب من الانتهاء | Votre document approche de son expiration |
| مضى {0} ساعةً بلا نسخةٍ ناجحة | {0} heures se sont écoulées sans sauvegarde réussie |
| مضى وقتٌ طويل على هذه الرحلة | Beaucoup de temps s’est écoulé depuis cette course |
| مطلوب توكن دخول | Jeton de connexion requis |
| مطلوب رمزٌ حاضرٌ أو رمزُ استرداد لإطفاء التحقق الثنائي | Un code actuel ou un code de récupération est requis pour désactiver la double vérification |
| مطلوب رمزُ التحقق الثنائي أو رمزُ استرداد | Le code de double vérification ou un code de récupération est requis |
| معيار المهمة غير معروف | Critère de mission inconnu |
| مفاتيح التحقق غير مقروءة | Clés de vérification illisibles |
| مفتاح CREDENTIALS_ENCRYPTION_KEY غير صالح (مطلوب مفتاح Fernet) | La clé CREDENTIALS_ENCRYPTION_KEY est invalide (une clé Fernet est requise) |
| مفتاح الشارة مستعمل | Clé de badge déjà utilisée |
| مكالمةٌ فائتة من الراكب | Appel manqué du passager |
| مكالمةٌ فائتة من الكابتن | Appel manqué du capitaine |
| مكالمةٌ من الراكب | Appel du passager |
| مكالمةٌ من الكابتن | Appel du capitaine |
| ملف الكابتن غير موجود | Dossier du capitaine introuvable |
| ملف حساب الخدمة ليس JSON صالحاً | Le fichier du compte de service n’est pas un JSON valide |
| ملف حساب الخدمة ناقص client_email أو private_key | Il manque client_email ou private_key dans le fichier du compte de service |
| ملفُّ SVG غير سليم | Fichier SVG invalide |
| مهلةُ السلفة تقترب | L’échéance de l’avance approche |
| موعد الحجز يحتاج منطقةً زمنية | L’horaire de réservation nécessite un fuseau horaire |
| مُعرّف الجهاز ورمز الإشعارات مطلوبان | L’identifiant de l’appareil et le jeton de notifications sont obligatoires |
| مِنطقة زمنية غير معروفة: {0} | Fuseau horaire inconnu : {0} |
| نبحث لك عن كابتنٍ آخر | Nous vous cherchons un autre capitaine |
| نتيجة غير معروفة للمزود الوهمي: {0} | Résultat inconnu pour le prestataire fictif : {0} |
| نزاعٌ مفتوح على دفعة | Litige ouvert sur un paiement |
| نزاعُ الحوالة يفصل فيه فريقُ TAXO — لا يُدفع فوقه | Le litige sur le virement est tranché par l’équipe TAXO — on ne paie pas par-dessus |
| نصُّ «{0}» أطولُ مما تقبله القناة: {1} بايت والحدُّ {2} | Le texte « {0} » est plus long que ce qu’accepte le canal : {1} octets pour une limite de {2} |
| نصُّ «{0}» فارغ | Le texte « {0} » est vide |
| نصُّ الوثيقة العربيُّ مطلوب — ولا تُحفظ وثيقةٌ فارغة. | Le texte arabe du document est obligatoire — un document vide ne s’enregistre pas. |
| نطاقُ الخدمة لهذا السوق غيرُ مضبوط — راجع الدعم | La zone de service de ce marché n’est pas configurée — contactez le support |
| نفدت الكمية — لم تعد هذه المركبة متاحة | Épuisé — ce véhicule n’est plus disponible |
| نقطة الانطلاق على بُعد {0} كم — {1} {2} | Le point de départ est à {0} km — {1} {2} |
| نقطةٌ خارج الخريطة | Point hors de la carte |
| نوع الحساب | Type de compte |
| نوع الملف غير مدعوم — الصور (JPEG/PNG/WebP) وملفات PDF فقط | Type de fichier non pris en charge — images (JPEG/PNG/WebP) et fichiers PDF uniquement |
| نوع برنامج الإحالة غير معروف | Type de programme de parrainage inconnu |
| هدف المهمة يكون أكبر من صفر | L’objectif de la mission doit être supérieur à zéro |
| هذا الإجراء يحتاج صلاحية «{0}» | Cette action nécessite l’autorisation « {0} » |
| هذا البريد مسجَّل على حسابٍ آخر | Cette adresse e-mail est enregistrée sur un autre compte |
| هذا الحجز لم يعد منتظراً | Cette réservation n’est plus en attente |
| هذا الحجز لم يعد منتظراً — إن كانت له رحلةٌ فألغِها من شاشتها | Cette réservation n’est plus en attente — si elle a une course, annulez-la depuis son écran |
| هذا الحساب لا يدخل باسم مستخدم | Ce compte ne se connecte pas avec un nom d’utilisateur |
| هذا الحساب محذوف — لا تُقبل له معاملاتٌ جديدة | Ce compte est supprimé — aucune nouvelle opération n’est acceptée |
| هذا الحساب محظور | Ce compte est bloqué |
| هذا الحساب مُحالٌ بالفعل | Ce compte est déjà parrainé |
| هذا الحساب مُغلقٌ بطلب صاحبه | Ce compte est fermé à la demande de son titulaire |
| هذا الرقم ليس على واتساب — جرّب الرسائل القصيرة | Ce numéro n’est pas sur WhatsApp — essayez les SMS |
| هذا الرقم مسجَّلٌ لهذا التطبيق على هذا النظام وهذا المتجر — والرقمُ هو هويةُ الحزمة. | Ce numéro est enregistré pour cette application sur ce système et cette boutique — le numéro est l’identité du paquet. |
| هذا الرمز ليس تحققاً من رقم هاتف | Ce code n’est pas une vérification de numéro de téléphone |
| هذا الرمز مستعملٌ — أطفئه بدل حذفه | Ce code est utilisé — désactivez-le au lieu de le supprimer |
| هذا الصفُّ عُرض على الناس ولا يُحذف — أخفِه بدل ذلك، فحذفُه يمحو شاهداً على ما عُرض | Cette ligne a été montrée au public et ne se supprime pas — masquez-la plutôt ; la supprimer effacerait un témoin de ce qui a été montré |
| هذا الطلب ليس لك | Cette demande ne vous appartient pas |
| هذا العرضُ ممنوحٌ لهذا الكابتن سلفاً | Cette offre a déjà été attribuée à ce capitaine |
| هذا الكابتن ليس موقوفاً | Ce capitaine n’est pas suspendu |
| هذا المستحقّ ليس قائماً | Cette somme due n’est pas en cours |
| هذا المعرّفُ مستعملٌ لطريقةٍ أخرى في السوق نفسِه | Cet identifiant est déjà utilisé par un autre moyen sur le même marché |
| هذا الوسيطُ لا يوثّق تحميلَ رسومه بهذا الشكل — اتركها على TAXO | Cet intermédiaire ne documente pas ce mode de répartition des frais — laissez-les à la charge de TAXO |
| هذا اليومُ ليس من أيام مشوارك | Ce jour ne fait pas partie des jours de votre trajet |
| هذا رقمُك — اطلب الرحلةَ لنفسك | C’est votre numéro — commandez la course pour vous-même |
| هذه البطاقةُ ملغاة | Cette carte est annulée |
| هذه الخطة موقوفة — اختر خطة أخرى | Ce forfait est suspendu — choisissez-en un autre |
| هذه الدفعة تُحصَّل آلياً ولا تحتاج تأكيدك | Ce paiement est encaissé automatiquement et ne nécessite pas votre confirmation |
| هذه الدفعة في نزاع — تفصل فيها الإدارة ولا تُؤكَّد من التطبيق | Ce paiement est en litige — l’administration tranche et il ne se confirme pas depuis l’application |
| هذه الدفعة لم تعد بانتظار التسليم | Ce paiement n’attend plus de remise |
| هذه الدفعة لم تعد بانتظار حوالة | Ce paiement n’attend plus de virement |
| هذه الدفعة ليست على رحلة مُسندة إليك | Ce paiement ne concerne pas une course qui vous est attribuée |
| هذه الدفعة ليست في طابور المعلَّقات | Ce paiement n’est pas dans la file des paiements en attente |
| هذه الدفعة ليست معلَّقةً تنتظر أحداً | Ce paiement n’est pas en attente de quelqu’un |
| هذه الرحلة لها دفعة قائمة تغطي قيمتها | Cette course a déjà un paiement en cours qui couvre son montant |
| هذه الرحلة ليست مُسندة إليك | Cette course ne vous est pas attribuée |
| هذه السلفة ليست قائمة | Cette avance n’est pas en cours |
| هذه الشارة مُنحت لـ{0} من الكباتن ولا تُحذف — ومحوُها يمحو منحةً نالها إنسان | Ce badge a été attribué à {0} capitaines et ne peut pas être supprimé — l’effacer effacerait une distinction obtenue par une personne |
| هذه الطريقةُ تُدفع بطلبٍ يُعتمد لا من صفحة وسيط | Ce moyen se paie par une demande validée, pas depuis la page d’un intermédiaire |
| هذه الطريقةُ تُدفع من صفحة الوسيط لا بطلبٍ يُعتمد | Ce moyen se paie depuis la page de l’intermédiaire, pas par une demande validée |
| هذه الطريقةُ لا تدفع الاشتراك | Ce moyen ne permet pas de payer l’abonnement |
| هذه الطريقةُ لا تشحن المحفظة | Ce moyen ne permet pas de recharger le portefeuille |
| هذه العملية نُفّذت بالفعل | Cette opération a déjà été effectuée |
| هذه الفئةُ موجودةٌ في السوق | Cette catégorie existe déjà sur le marché |
| هذه القناة تُؤكَّد آلياً — لا يُعلَن الدفعُ فيها | Ce canal se confirme automatiquement — le paiement n’y est pas déclaré |
| هذه القناة لا تُسجَّل من اللوحة | Ce canal ne s’enregistre pas depuis le tableau de bord |
| هذه القيمة | Cette valeur |
| هذه المحطة عند وجهتك | Cet arrêt est à votre destination |
| هذه المركبة تُفتح عند مستوى أعلى | Ce véhicule se débloque à un niveau supérieur |
| هذه المركبة غير متاحة الآن | Ce véhicule n’est pas disponible pour le moment |
| هذه المركبة غير موجودة | Ce véhicule n’existe pas |
| هذه المركبة في كراجك بالفعل | Ce véhicule est déjà dans votre garage |
| هذه المطالبة حُسمت أصلاً | Cette réclamation est déjà tranchée |
| هذه المطالبة حُسمت — لا يُعلَن دفعُها الآن | Cette réclamation est tranchée — son paiement ne peut plus être déclaré |
| هذه المطالبةُ ليست اشتراكاً | Cette réclamation n’est pas un abonnement |
| هذه المطالبةُ ليست سدادَ دَين | Cette réclamation n’est pas un remboursement de dette |
| هذه المطالبةُ ليست يدويّةً — تأكيدُها من مزوّدها | Cette réclamation n’est pas manuelle — sa confirmation vient de son prestataire |
| هذه الميزة غير مفعّلة بعد | Cette fonctionnalité n’est pas encore activée |
| هذه الميزة غير مفعّلة في بلدك | Cette fonctionnalité n’est pas activée dans votre pays |
| هذه النسخة ليست منشورةً أصلاً. | Cette version n’est pas publiée. |
| هذه النسخة منشورةٌ أصلاً. | Cette version est déjà publiée. |
| هذه الوجهة خارج نطاق خدمتنا | Cette destination est hors de notre zone de service |
| هذه الوجهة خارج نطاق خدمتنا — اختر مكاناً داخل {0}. | Cette destination est hors de notre zone de service — choisissez un lieu dans {0}. |
| هذه طريقتُك الآن — اختر غيرَها | C’est déjà votre moyen actuel — choisissez-en un autre |
| هل أنت في الطريق؟ | Êtes-vous en route ? |
| واتساب: {0} | WhatsApp : {0} |
| واحدةٌ على الأقل | au moins une |
| واحدةٌ على الأكثر | au plus une |
| وافق على هذه النسخة {0} حساباً — ولا يُمحى نصٌّ وافق عليه أحد. | {0} comptes ont accepté cette version — un texte accepté par quelqu’un ne s’efface pas. |
| وجدنا شريكاً لرحلتك | Nous avons trouvé un partenaire pour votre course |
| وصل الكابتن | Le capitaine est arrivé |
| وصل الكابتن إلى المحطة | Le capitaine est arrivé à l’arrêt |
| وصل الكابتن إلى مكان غرضك | Le capitaine est arrivé à l’emplacement de votre objet |
| وصل غرضك | Votre objet est arrivé |
| وصلتك السلفة | Vous avez reçu l’avance |
| وصلتك مكافأة إحالة | Vous avez reçu une prime de parrainage |
| وصلتَ هذه المحطة بالفعل | Vous avez déjà atteint cet arrêt |
| وصلك تعويضُ الإلغاء | Vous avez reçu l’indemnité d’annulation |
| يبدأ الاشتراكُ من الغد على الأقل | L’abonnement commence au plus tôt demain |
| يدفع هذا الطردَ مستلمُه نقداً للكابتن | Le destinataire de ce colis le paie en espèces au capitaine |
| يدفع هذه الرحلةَ راكبُها نقداً للكابتن | Le passager de cette course la paie en espèces au capitaine |
| يدفع هذه الرحلةَ غيرُك نقداً للكابتن | Quelqu’un d’autre paie cette course en espèces au capitaine |
| يدفع هذه الرحلةَ غيرُك نقداً — والإقرارُ لمن سلّم | Quelqu’un d’autre paie cette course en espèces — la confirmation revient à qui a remis l’argent |
| يزيد | dépasser |
| يقلّ | être inférieur à |
| يكون | être |
| يملك هذه المركبةَ {0} من الكباتن ولا تُحذف — ومنهم من دفع ثمنَها. أخفِها بدل ذلك | {0} capitaines possèdent ce véhicule et il ne peut pas être supprimé — certains l’ont payé. Masquez-le plutôt |
| يوجد رمزٌ بنفس الاسم في هذه الدولة | Un code du même nom existe déjà dans ce pays |
| يوجد عرضٌ بهذا الاسم في هذه الدولة | Une offre du même nom existe déjà dans ce pays |
| يوجد عقد محفوظ لهذا المزود بنفس النطاق | Un contrat enregistré existe déjà pour ce prestataire avec la même portée |
| يومٌ جديدٌ في سلسلتك | Un nouveau jour dans votre série |
| يُبدَّل الدفعُ قبل بدء الرحلة وحدَه | Le paiement ne peut être changé qu’avant le début de la course |
| يُرفض الطردُ عند الاستلام وحدَه | Le colis ne peut être refusé qu’à la récupération |
| يُعلَّق يومٌ قادمٌ لا يومُ اليوم | On suspend un jour à venir, pas le jour même |
| الخدمةُ غيرُ متاحةٍ في بلدك الآن | Le service n’est pas disponible dans votre pays pour le moment |
| الخدمةُ غيرُ متاحةٍ في {0} الآن — رحلاتُك الجارية تكتمل ورصيدُك محفوظ. | Le service n’est pas disponible en {0} pour le moment — vos courses en cours se terminent et votre solde est conservé. |
| التسجيلُ في هذه الدولة غيرُ متاحٍ بعد | L’inscription n’est pas encore ouverte dans ce pays |
| الأردن | Jordanie |
| ليبيا | Libye |
| الجزائر | Algérie |
| {0} قصيرةٌ جداً — {1} على الأقل | {0} : longueur insuffisante — au moins {1} |
| {0} قصيرٌ جداً — {1} على الأقل | {0} : longueur insuffisante — au moins {1} |
| {0} طويلةٌ جداً — {1} على الأكثر | {0} : longueur excessive — au plus {1} |
| {0} طويلٌ جداً — {1} على الأكثر | {0} : longueur excessive — au plus {1} |
| {0} ليست من القيم المسموحة | {0} ne fait pas partie des valeurs autorisées |
| {0} ليس من القيم المسموحة | {0} ne fait pas partie des valeurs autorisées |
| بطاقة TAXO | Carte TAXO |
| البطاقة الذهبية وCIB | Edahabia et CIB |
| {0} — يومي | {0} — Journalier |
| {0} — أسبوعي | {0} — Hebdomadaire |
| {0} — شهري | {0} — Mensuel |
| د.ج | DA |
| دينار جزائري | dinar algérien |
| رفض الوسيطُ الدفع | Le paiement a été refusé |
| أُلغي الدفعُ عند الوسيط | Le paiement a été annulé sur la page de paiement |
| انتهت صلاحيةُ صفحة الدفع عند الوسيط | La page de paiement a expiré |
| انتهت مهلةُ الدفع — لم يُدفع شيء | Délai de paiement dépassé — rien n’a été payé |
| ألغاه صاحبُه | Annulé par vous |
| لم يكتمل الدفعُ عند {0} خلال المهلة — وإن اكتمل بعدها يُحتسب وحدَه | Le paiement n’a pas abouti chez {0} dans le délai — s’il aboutit ensuite, il sera pris en compte automatiquement |
| حُسمت هذه الدفعة — لا صفحةَ تُستأنف | Ce paiement est déjà clos — aucune page à reprendre |
| صفحةُ هذه الدفعة لم تعد تنتظر — انظر حالَها في طلباتك | La page de ce paiement n’est plus en attente — consultez son état dans vos demandes |
| هذه الدفعةُ لا تُدفع من صفحة وسيط | Ce paiement ne se règle pas sur une page de paiement |
| جوابُ Chargily بلا معرّف عميل | Réponse de Chargily sans identifiant client |
| هذا حسابُ تجربة — لا يُغيَّر من التطبيق | Ceci est un compte de test — il ne peut pas être modifié depuis l’application |
| كلمةُ مرور حساب التجربة لا تُغيَّر من التطبيق | Le mot de passe d’un compte de test ne peut pas être modifié depuis l’application |
| حسابُ التجربة لا يُحذف من التطبيق | Un compte de test ne peut pas être supprimé depuis l’application |
| وصل الدفعُ بمبلغ {0} لا يطابق مبلغَ الطلب {1} — قيد المعالجة | Paiement reçu d’un montant de {0} qui ne correspond pas au montant demandé {1} — en cours de traitement |
| دفعتَ للغرض نفسِه مرّتين — أُضيف مبلغُ هذه الدفعة إلى رصيد محفظتك | Vous avez payé deux fois pour le même objet — le montant de ce paiement a été ajouté au solde de votre portefeuille |
| وصل الدفعُ ولم يُفعَّل بعد — قيد المعالجة: {0} | Paiement reçu mais pas encore activé — en cours de traitement : {0} |
| أقلُّ مبلغٍ بهذه الطريقة {0} | Montant minimum avec ce moyen : {0} |
| أكثرُ مبلغٍ بهذه الطريقة {0} | Montant maximum avec ce moyen : {0} |
| تاريخُ التحويل كما في الإيصال مطلوب | La date du virement, telle qu’indiquée sur le reçu, est obligatoire |
| تاريخُ التحويل غيرُ صحيح | Date du virement invalide |
| صفحةُ الدفع تُفتح الآن — انتظر لحظة | La page de paiement est en cours d’ouverture — patientez un instant |
| طلبُ التحويل غيرُ موجود | Demande de virement introuvable |
| رقمُ RIP عشرون رقماً بالضبط | Le RIP comporte exactement 20 chiffres |
| الاسمُ اللاتينيُّ بالحروف اللاتينيّة كما تعرضه بريدُ الجزائر | Le nom en lettres latines, tel qu’affiché par Algérie Poste |
| المبلغُ أكبرُ من صفر | Le montant doit être supérieur à zéro |
| الحدُّ الأدنى أكبرُ من الأعلى | Le minimum dépasse le maximum |
| أكمل RIP والاسمين والحدّين قبل التفعيل | Complétez le RIP, les deux noms et les deux limites avant l’activation |
| حسابُ BaridiMob يضبطه المالكُ وحدَه | Seul le propriétaire configure le compte BaridiMob |
| اكتب اسمَ المراجع | Saisissez le nom du vérificateur |
| لم يكتمل الدفع | Paiement non finalisé |
| وصل دفعُك ويُعالَج — لا يُلغى | Votre paiement a été reçu et est en cours de traitement — il ne peut pas être annulé |
| لتدفع بالبطاقة أضف بريدك الإلكترونيّ — حدّث التطبيق من المتجر ليظهر لك حقلُه | Pour payer par carte, ajoutez votre e-mail — mettez à jour l’application depuis le store pour voir le champ |
| سدادُ المستحقّات في سوقك من صفحة الدفع: البطاقة الذهبية أو CIB، أو BaridiMob | Dans votre pays, les dettes se règlent depuis la page de paiement : carte Edahabia ou CIB, ou BaridiMob |
| بطاقة الذهبية أو CIB (SofizPay) | Carte Edahabia ou CIB (SofizPay) |
| هذا الرقمُ مسجّلٌ لديك في التطبيق الآخر — سجّل الدخول بكلمة مرورك لتضيف هذا الملفَّ إلى حسابك نفسِه | Ce numéro est déjà inscrit dans l’autre application — connectez-vous avec votre mot de passe pour ajouter ce profil à votre même compte |
| حسابُك مسجّلٌ في التطبيق الآخر — يمكنك إضافة هذا الملفّ إلى حسابك نفسِه برقمك | Votre compte est inscrit dans l’autre application — vous pouvez ajouter ce profil à votre même compte avec votre numéro |
| حسابُ الراكب موقوفٌ — تواصل مع الدعم | Le compte passager est suspendu — contactez le support |
| لا تأخذ رحلةً طلبتَها أنت | Vous ne pouvez pas prendre une course que vous avez demandée |
| انتهت مهلةُ إضافة الملف — سجّل الدخول مرّةً أخرى | Le délai d’ajout du profil a expiré — reconnectez-vous |
| هذا الرمزُ لا يخصّ هذا التطبيق | Ce code ne concerne pas cette application |
| لا يُضاف هذا الملفُّ إلى هذا الحساب | Ce profil ne peut pas être ajouté à ce compte |
| تعذّرت إضافةُ الملف — أعد الدخول | Impossible d’ajouter le profil — reconnectez-vous |
| أدخل كلمة مرورك لتضيف هذا الملفّ إلى حسابك نفسِه | Entrez votre mot de passe pour ajouter ce profil à votre même compte |
| رمز التحقّق (CVV) غير صحيح، أعد المحاولة | Code de sécurité (CVV) incorrect, réessayez |
| البطاقة منتهية الصلاحية | Carte expirée |
| بيانات البطاقة غير صحيحة | Données de carte incorrectes |
| تجاوزت الحدّ المسموح | Plafond dépassé |
| انتهت مهلة الدفع، أعد المحاولة | Délai de paiement dépassé, réessayez |
| اعتُمد حسابك | Votre compte a été approuvé |
| أصبحتَ كابتناً في تاكسو — اشترك لتبدأ استقبال الطلبات. | Vous êtes désormais capitaine TAXO — abonnez-vous pour commencer à recevoir des courses. |
| قريباً في {0} | Bientôt en {0} |
| خادم الدولة متوقف حالياً | Le serveur de ce pays est actuellement arrêté |
| البحرين | Bahreïn |
| جزر القمر | Comores |
| جيبوتي | Djibouti |
| مصر | Égypte |
| العراق | Irak |
| الكويت | Koweït |
| لبنان | Liban |
| موريتانيا | Mauritanie |
| المغرب | Maroc |
| عُمان | Oman |
| فلسطين | Palestine |
| قطر | Qatar |
| السعودية | Arabie saoudite |
| الصومال | Somalie |
| السودان | Soudan |
| سوريا | Syrie |
| تونس | Tunisie |
| الإمارات | Émirats arabes unis |
| اليمن | Yémen |
| تركيا | Turquie |
| فرنسا | France |
| ألمانيا | Allemagne |
| المملكة المتحدة | Royaume-Uni |
| إيطاليا | Italie |
| إسبانيا | Espagne |
| بلجيكا | Belgique |
| هولندا | Pays-Bas |
| سويسرا | Suisse |
| النمسا | Autriche |
| السويد | Suède |
| النرويج | Norvège |
| الدنمارك | Danemark |
| مالطا | Malte |
| قبرص | Chypre |
| كندا | Canada |
| الولايات المتحدة | États-Unis |
| ارفع وثائقك | Envoyez vos documents |
| المهلة تقترب — ارفع وثائقك | Le délai approche — envoyez vos documents |
| ارفع الوثائق الناقصة من «حسابي ← المركبة والوثائق» قبل انتهاء المهلة، وإلا جُمِّد حسابك حتى ترفعها. | Envoyez les documents manquants depuis « Mon compte → Véhicule et documents » avant la fin du délai, sinon votre compte sera suspendu jusqu'à leur envoi. |
| ارفع الوثائق الناقصة من «حسابي ← المركبة والوثائق» لتكتمل مراجعة حسابك. | Envoyez les documents manquants depuis « Mon compte → Véhicule et documents » pour finaliser la vérification de votre compte. |
| جُمِّد حسابك | Votre compte est suspendu |
| {0} — ارفع الوثائق الناقصة ليعود حسابك للعمل. | {0} — envoyez les documents manquants pour réactiver votre compte. |
| السبب: {0} — تواصل مع الدعم لأيِّ استفسار. | Motif : {0} — contactez le support pour toute question. |
| أُعيد تفعيل حسابك | Votre compte est réactivé |
| يمكنك العمل واستقبال الطلبات من جديد. | Vous pouvez de nouveau travailler et recevoir des courses. |
| انتهت مهلةُ رفع الوثائق | Le délai d'envoi des documents a expiré |
| ملخّص أسبوعك جاهز | Votre bilan de la semaine est prêt |
| رحلاتك وأرباحك وأفضل أيامك وساعاتك في الأسبوع الماضي — افتح «الأرباح». | Vos courses, vos gains, vos meilleurs jours et heures de la semaine passée — ouvrez « Gains ». |
| «وجهتي» غير متاحة في دولتك الآن | « Ma destination » n'est pas disponible dans votre pays pour le moment |
| استنفدت مرّات «وجهتي» لهذا اليوم | Vous avez épuisé vos utilisations de « Ma destination » pour aujourd'hui |
| موضعٌ غيرُ صالح | Position invalide |
| درجتك تحتاج انتباهاً | Votre score demande votre attention |
| افتح «درجتي» لترى ما يرفعها. | Ouvrez « Mon score » pour voir ce qui l'améliore. |
| اقبل ما يصلك من طلباتٍ أكثر — كلُّ عرضٍ يمرّ بلا ردٍّ يُحسب. | Acceptez davantage de demandes — chaque offre laissée sans réponse est comptée. |
| لا تلغِ بعد القبول إلا لضرورة — الإلغاءُ يؤخّر الراكبَ ويُحسب عليك. | N'annulez après acceptation qu'en cas de nécessité — l'annulation retarde le passager et compte contre vous. |
| اعتنِ بنظافة السيارة والتحيّة والقيادة الهادئة — التقييمُ يأتي منها. | Soignez la propreté du véhicule, l'accueil et une conduite calme — c'est de là que viennent les notes. |
| اتّفق مع الراكب على الدفع بوضوحٍ قبل نهاية الرحلة — الاعتراضاتُ تُحسب عليك. | Mettez-vous clairement d'accord sur le paiement avant la fin de la course — les litiges comptent contre vous. |
| رحلاتٌ مكتملةٌ أكثر ترفع درجتك — اتّصل في ساعات الذروة. | Plus de courses terminées augmentent votre score — connectez-vous aux heures de pointe. |
| ردٌّ من فريق الدعم | Réponse de l'équipe d'assistance |
| افتح الطلب لتقرأ الردّ. | Ouvrez la demande pour lire la réponse. |
| راكبٌ يبحث عن غرضٍ نسيه في رحلتك | Un passager cherche un objet oublié lors de votre course |
| افتح الطلب وأخبره إن وجدته — التواصلُ عبر التطبيق. | Ouvrez la demande et dites-lui si vous l'avez trouvé — l'échange se fait dans l'application. |
| حُسم طلبك | Votre demande a été traitée |
| افتح الطلب لترى القرار وسببه. | Ouvrez la demande pour voir la décision et son motif. |
| أُغلق طلبك | Votre demande a été clôturée |
| افتح الطلب لترى السبب. | Ouvrez la demande pour voir le motif. |
| طلبك قيد المراجعة | Votre demande est en cours d'examen |
| يراجعه فريقُ الدعم الآن. | L'équipe d'assistance l'examine maintenant. |
| ردٌّ من الكابتن على غرضك المفقود | Le chauffeur a répondu au sujet de votre objet perdu |
| اقتربت من هدفك | Vous approchez de votre objectif |
| بقيت رحلاتٌ قليلة — افتح «أهدافي» لترى ما بقي. | Il reste quelques courses — ouvrez « Mes objectifs » pour voir ce qu'il reste. |
| وصلت مكافأةُ هدفك | Votre prime d'objectif est arrivée |
| أُضيفت المكافأةُ إلى محفظتك. | La prime a été ajoutée à votre portefeuille. |
| الهدفُ غيرُ موجود | Objectif introuvable |
| المبلغُ بخانات عملة الدولة | Le montant doit respecter les décimales de la devise du pays |
| سقفُ الميزانيّة لا يقلّ عن مكافأةٍ واحدة | Le plafond du budget ne peut pas être inférieur à une prime |
| النهايةُ بعد البداية | La fin doit être après le début |
| أُضيفت أيّامٌ إلى اشتراكك | Des jours ont été ajoutés à votre abonnement |
| تبدأ بعد اشتراكك القائم — افتح «اشتراكي» لترى حتى متى | Ils commencent après votre abonnement en cours — ouvrez « Mon abonnement » pour voir jusqu’à quand. |
| أنت الآن سفير TAXO | Vous êtes désormais ambassadeur TAXO |
| اشتراكك دائمٌ لا ينتهي — شكراً لك | Votre abonnement est permanent et n’expire pas — merci. |
| أُلغي اشتراكك الدائم | Votre abonnement permanent a été annulé |
| لم تعد سفير TAXO — افتح «اشتراكي» لترى حالَ اشتراكك | Vous n’êtes plus ambassadeur TAXO — ouvrez « Mon abonnement » pour voir son état. |
| اشتراكك دائمٌ (سفير TAXO) — لا يحتاج شراءً | Votre abonnement est permanent (ambassadeur TAXO) — aucun achat n’est nécessaire. |
| اختر «عدد أيام» أو «دائم» — لا الاثنين | Choisissez « nombre de jours » ou « permanent » — pas les deux. |
| عدد الأيام بين {0} و{1} | Le nombre de jours doit être entre {0} et {1}. |
| «عدد أيام» و«سفير TAXO» غير مفعّلين لهذه الدولة | « Nombre de jours » et « ambassadeur TAXO » ne sont pas activés pour ce pays. |
| اكتب المبلغ المقبوض فعلاً — أو صفراً للهديّة | Saisissez le montant réellement encaissé — ou zéro pour un cadeau. |
| لا اشتراكَ دائمَ لهذا الكابتن | Ce chauffeur n’a pas d’abonnement permanent. |
| منحُ الاشتراك الدائم ونزعُه للمالك وحدَه | Seul le propriétaire peut accorder ou retirer l’abonnement permanent. |
| شُحنت محفظتك ببطاقة TAXO | Votre portefeuille a été rechargé avec une carte TAXO |
| الرصيدُ الجديد في محفظتك الآن | Le nouveau solde est dans votre portefeuille. |
| هذا المبلغُ لا يُدفع بالبطاقة الآن — ادفع بطريقةٍ أخرى | Ce montant ne peut pas être payé par carte pour le moment — choisissez un autre moyen |
| الدفعُ بالبطاقة المصرفية غيرُ متاحٍ في هذه النسخة الآن | Le paiement par carte bancaire n’est pas disponible dans cette version pour le moment |
| بيعُ بطاقات TAXO للكباتن غيرُ مفتوحٍ في بلدك الآن | La vente de cartes TAXO par les chauffeurs n’est pas ouverte dans votre pays pour le moment |
| بلغتَ سقفَ شراء البطاقات لهذا اليوم | Vous avez atteint la limite d’achat de cartes pour aujourd’hui |
| بيعُ البطاقات للكباتن المعتمَدين وحدَهم | La vente de cartes est réservée aux chauffeurs approuvés |
| لا تشحن ببطاقةٍ بعتَها — هي للراكب | Vous ne pouvez pas recharger avec une carte que vous avez vendue — elle est destinée au passager |
| هذه البطاقةُ لمحفظة الراكب | Cette carte est destinée au portefeuille passager |
| لا رمزَ لهذه البطاقة — استُعملت أو أُلغيت | Aucun code pour cette carte — elle a été utilisée ou annulée |
| مفتاحُ التكرار مطلوب | Clé d’idempotence requise |
| {0}: تنتهي بعد {1} — ويُعلَّق حسابك يومها | {0} : expire dans {1} — votre compte sera suspendu ce jour-là |
| أقصى التعليق {0} | Suspension maximale : {0} |
| أنجزتَ {0}، وبقي لك {1}. | Vous avez effectué {0}, il vous en reste {1}. |
| التأكيدُ قبل الموعد بـ{0} | Confirmation {0} avant l’heure |
| تُعلَن الرحلةُ قبل موعدها بأكثرَ من {0} | La course s’annonce plus de {0} avant son horaire |
| رحلةٌ اليومَ تُبقي سلسلتك حيّة — بقي لك {0}. | Une course aujourd’hui garde votre série en vie — il vous reste {0}. |
| فات موعدُ الإلغاء ({0} قبل الانطلاق) — راجع الدعم | Le délai d’annulation est dépassé ({0} avant le départ) — contactez le support |
| يتبقى أقل من {0} | Il reste moins de {0} |
| يوم واحد | 1 jour |
| يومان | 2 jours |
| يومين | 2 jours |
| {0} أيام | {0} jours |
| {0} يوماً | {0} jours |
| {0} يوم | {0} jours |
| ساعة واحدة | 1 heure |
| ساعتان | 2 heures |
| ساعتين | 2 heures |
| {0} ساعات | {0} heures |
| {0} ساعةً | {0} heures |
| {0} ساعة | {0} heures |
| دقيقة واحدة | 1 minute |
| دقيقتان | 2 minutes |
| دقيقتين | 2 minutes |
| {0} دقائق | {0} minutes |
| {0} دقيقةً | {0} minutes |
| {0} دقيقة | {0} minutes |
| رحلة واحدة | 1 course |
| رحلتان | 2 courses |
| رحلتين | 2 courses |
| {0} رحلات | {0} courses |
| {0} رحلةً | {0} courses |
| {0} رحلة | {0} courses |
| نقطة واحدة | 1 point |
| نقطتان | 2 points |
| نقطتين | 2 points |
| {0} نقاط | {0} points |
| {0} نقطةً | {0} points |
| {0} نقطة | {0} points |
| لا رمزَ دعوةٍ لهذا الحساب | Ce compte n'a pas de code d'invitation |
| السحب يبدأ من رصيد {0} | Le retrait est possible à partir d'un solde de {0} |
| لم تبدأ رحلتك بعد | Votre course n'a pas encore commencé |
| رحلتك الأولى علينا — لا شيء عليك | Votre première course est offerte — rien à payer |
| دُفعت الأجرة إلكترونياً وقُيّدت في محفظتك | La course a été payée électroniquement et créditée sur votre portefeuille |

## أكوادُ أخطاء الخلفيّة (223)

| الكود | النصُّ الأصليّ |
|---|---|
| `account_blocked` | هذا الحساب محظور |
| `account_closed` | هذا الحساب مُغلقٌ بطلب صاحبه |
| `account_deleted` | هذا الحساب محذوف — لا تُقبل له معاملاتٌ جديدة |
| `account_deletion_pending` | حسابك مجدولٌ للحذف — استعده أولاً من شاشة الحساب |
| `account_exists` | لهذا الرقم حسابٌ قائم — افتحه بدل إنشاء آخر |
| `account_not_registered` | لا يوجد حساب بهذا الرقم — أنشئ حساباً أولاً |
| `advance_not_allowed` | لا تنطبق عليك شروط السلفة |
| `advance_unavailable` | السلف غير متاحة الآن |
| `already_rated` | سبق أن قيّمت هذه الرحلة |
| `already_revoked` | أُلغيت هذه الجلسةُ من قبل |
| `ambiguous_role` | — |
| `amount_not_multiple` | المبلغُ يكون من مضاعفات وحدة الدفع في بلدك |
| `app_error` | حدث خطأ |
| `backup_already_running` | نسخةٌ احتياطيةٌ قيد الأخذ الآن |
| `badge_already_granted` | الشارة ممنوحةٌ لهذا الكابتن |
| `badge_not_found` | الشارة غير موجودة |
| `booking_not_allowed` | لا يمكن تنفيذ هذا الطلب على الحجز |
| `break_not_allowed` | الاستراحةُ للكابتن المتّصل بلا رحلةٍ جارية |
| `call_busy` | مكالمةٌ جاريةٌ على هذه الرحلة الآن. |
| `call_not_active` | انتهت هذه المكالمة. |
| `call_not_ringing` | لم تعد هذه المكالمةُ ترنّ. |
| `call_recording_notice_required` | هذه المكالمةُ مسجَّلة — يجب الإقرارُ بالتنبيه قبل المتابعة. |
| `call_recording_refused` | لا يُرفع تسجيلٌ لهذه المكالمة. |
| `call_signal_refused` | لا تُقبل هذه الإشارةُ في حال المكالمة الآن. |
| `call_signal_too_large` | الإشارةُ أكبرُ من المسموح. |
| `call_start_raced` | بدأت مكالمةٌ على هذه الرحلة في اللحظة نفسِها. |
| `call_window_closed` | المكالمةُ متاحةٌ من قبول الكابتن حتى انتهاء الرحلة. |
| `cancel_reason_not_applicable` | سبب الإلغاء لا ينطبق على هذه الرحلة |
| `cancellation_charge_not_open` | هذا الرسم لم يعد معلّقاً |
| `cancellation_debt_blocked` | عليك رسومُ إلغاءٍ غيرُ مسدَّدة — اشحن محفظتك ليُخصم المستحق ثم أعد الطلب |
| `captain_card_daily_cap` | بلغتَ سقفَ شراء البطاقات لهذا اليوم |
| `captain_card_sales_closed` | بيعُ بطاقات TAXO للكباتن غيرُ مفتوحٍ في بلدك الآن |
| `card_gateway_error` | تعذّر إتمام العملية عند مزود الدفع |
| `card_gateway_unavailable` | الدفع بالبطاقة غير متاح الآن — اختر طريقة دفع أخرى. |
| `card_seller_daily_cap` | بلغتَ سقفَ البيع لهذا اليوم |
| `card_seller_not_bound` | هذا الحسابُ غيرُ مربوطٍ بمحلٍّ فعّال — تواصل مع الإدارة |
| `card_selling_closed` | البيعُ في المحلّات غيرُ مفتوحٍ في هذا السوق بعد |
| `cash_channel_off` | الدفعُ نقداً موقوفٌ لحسابك — ادفع بالمحفظة أو البطاقة أو كليك |
| `category_retired` | — |
| `category_unavailable` | هذه الفئةُ غيرُ متاحةٍ في بلدك |
| `chat_closed` | انتهت الرحلة، وأُغلقت المحادثة. |
| `chat_empty` | اكتب رسالتك أولاً. |
| `chat_link` | لا تُرسَل الروابطُ في المحادثة. |
| `chat_phone_number` | لا تُرسَل أرقامُ الهواتف في المحادثة. |
| `chat_report_already_handled` | عولج هذا البلاغُ من قبل. |
| `chat_report_own_message` | يُبلَّغ عن رسالة الطرف الآخر وحدَها. |
| `cliq_acquirer_error` | تعذّر إتمام العملية عند مزود كليك |
| `cliq_acquirer_unavailable` | الشحن عبر كليك غير متاح الآن — جرّب طريقة أخرى. |
| `cliq_alias_not_configured` | الشحن بكليك غير متاح في هذا السوق الآن. |
| `conflict` | تعارض في البيانات |
| `country_stopped` | خادم الدولة متوقف حالياً |
| `credentials_encryption_unavailable` | مفتاح تشفير بيانات المزودين غير مضبوط |
| `deactivation_blocked` | لا يمكن إلغاء التفعيل الآن |
| `deletion_balance_unacknowledged` | اكتب رصيدك الحالي كما هو للموافقة على ضياعه |
| `deletion_blocked` | لا يمكن حذفُ الحساب الآن |
| `destination_change_not_allowed` | لا يمكن تعديلُ وجهة هذه الرحلة |
| `destination_quote_expired` | انتهت صلاحيةُ السعر المعروض — اطلب سعراً جديداً |
| `document_file_missing` | تعذّر العثور على ملف المستند |
| `document_too_large` | حجم الملف أكبر من المسموح |
| `documents_incomplete` | لا يُعتمد الكابتن قبل اعتماد مستنداته المطلوبة |
| `driver_position_unknown` | تعذّر معرفةُ موضع الكابتن الآن — حاول بعد لحظات |
| `email_already_registered` | هذا البريد مسجَّل على حسابٍ آخر |
| `email_send_failed` | تعذّر إرسال رسالة البريد |
| `email_unavailable` | تعذّر إرسال رمز البريد الآن. حاول بعد قليل. |
| `feature_disabled` | هذه الميزة غير مفعّلة في بلدك |
| `feature_disabled` | تعديلُ الوجهة غيرُ متاحٍ الآن |
| `feature_not_available` | هذه الميزة غير مفعّلة بعد |
| `firebase_auth_unavailable` | التحقق من رقم هاتفك غير متاح حالياً. حاول بعد قليل. |
| `first_ride_unavailable` | عرض الرحلة الأولى لم يعد متاحاً لهذه الرحلة |
| `gateway_ledger_unavailable` | لا حسابَ SofizPay بمفتاحٍ عامٍّ صالح في عقد هذه الدولة — أدخله في «عقود مزوّدي API». |
| `gift_fund_exhausted` | نفدت لهذا الشهر |
| `gift_not_found` | الرابطُ غيرُ صحيح |
| `gift_points_disabled` | نقاطُ الهدايا غيرُ متاحةٍ في بلدك الآن |
| `gift_points_frozen` | نقاطُك موقوفةٌ مؤقّتاً — تواصل مع الدعم |
| `gift_unavailable` | لا تُكشط هذه البطاقة الآن |
| `gift_unavailable` | هذه الهديةُ غيرُ متاحةٍ الآن |
| `gifts_not_configured` | بطاقاتُ الهدية غيرُ متاحةٍ الآن. |
| `guarantee_banned` | أنت محجوبٌ عن الحجوزات المضمونة مؤقّتاً |
| `guarantee_not_yours` | هذا الحجزُ ليس محجوزاً لك |
| `guarantee_taken` | قبل هذا الحجزَ كابتنٌ آخر |
| `guaranteed_booking_unavailable` | الحجزُ المضمون غيرُ مفعّلٍ في بلدك |
| `handoff_add_role` | أدخل كلمة مرورك لتضيف هذا الملفّ إلى حسابك نفسِه |
| `handoff_blocked_by_active_work` | لا يمكن التبديل الآن — أنهِ رحلتك الجارية أولاً |
| `hourly_unavailable` | الرحلةُ بالساعة غيرُ مفعّلةٍ في بلدك |
| `insufficient_balance` | الرصيد غير كافٍ |
| `intercity_permit_required` | رحلاتُ بين المدن بتصريحٍ بعد فحص مركبتك — راجع الدعم |
| `intercity_unavailable` | رحلاتُ بين المدن غيرُ مفعّلةٍ في بلدك |
| `invalid_credentials` | بيانات الدخول غير صحيحة |
| `invalid_id_token` | رمز التحقق غير صالح أو انتهت صلاحيته |
| `invalid_input` | بيانات غير صالحة |
| `invalid_otp` | رمز التحقق غير صحيح أو انتهت صلاحيته |
| `invalid_otp_template` | — |
| `invalid_payment_transition` | لا يمكن تنفيذ هذا الإجراء على حالة الدفعة الحالية |
| `invalid_ride_transition` | لا يمكن تنفيذ هذا الإجراء على حالة الرحلة الحالية |
| `invalid_skin_artwork` | الملف ليس صورةً صالحة |
| `invalid_status_transition` | لا يمكن تنفيذ هذا الإجراء على حالة الطلب الحالية |
| `invalid_token` | جلسة غير صالحة أو منتهية |
| `invalid_totp` | رمز التحقق الثنائي غير صحيح أو انتهت صلاحيته |
| `invalid_webhook_signature` | توقيع إشعار الدفع غير صالح |
| `last_permissions_manager` | لا يُنزع آخرُ من يملك «إدارة الصلاحيات» —  |
| `launch_gift_already_held` | يملك الكبتنُ الهديةَ أو أكثرَ منها — لم يُكتب شيء |
| `launch_gift_nothing_to_undo` | لا هديةَ ممنوحةً من اللوحة لهذا الكبتن يُتراجع عنها |
| `launch_gift_unavailable` | حملةُ الإطلاق في دولة الكبتن مطفأة أو بلا خطّةٍ شهريّة — لا هديةَ تُمنح |
| `market_closed` | الخدمةُ غيرُ متاحةٍ في بلدك الآن |
| `market_not_ready` | السوقُ غيرُ جاهزٍ للفتح — أكمل ما ينقص، أو افتح رغم ذلك بسببٍ مكتوب |
| `mission_exists` | لهذا المعيار مهمةٌ في هذا الشهر |
| `mission_not_found` | المهمة غير موجودة |
| `multi_stop_unavailable` | تعدد الوجهات غير مفعّل في هذه الدولة |
| `no_open_pause` | لا توجد وقفةٌ مفتوحة |
| `no_subscription_to_cancel` | لا اشتراك ساري لهذا الكابتن |
| `not_enough_points` | نقاطُك لا تكفي لهذه الهدية |
| `not_found` | العنصر غير موجود |
| `objection_counter_entry_pending` | الحكمُ «غيرُ مدفوع» على إتمامٍ آليٍّ لم يُبنَ قيدُه المقابلُ بعد — احكم «مدفوع» أو انتظر بناءه |
| `objection_window_closed` | انقضت مهلةُ الاعتراض على هذا المبلغ |
| `online_as_captain` | أنت متّصلٌ كابتناً الآن — أوقف الاستقبال في تطبيق الكابتن ثمّ اطلب رحلتك |
| `outside_service_area` | هذه الوجهة خارج نطاق خدمتنا |
| `own_session` | هذه جلستُك أنت — اخرج من حسابك بدل إلغائها |
| `parcel_fetch_unavailable` | «أحضر غرضي» غيرُ مفعّلةٍ في بلدك |
| `parcel_unavailable` | الطرد غيرُ مفعّلٍ في بلدك |
| `password_change_required` | غيّر كلمة المرور أولاً قبل المتابعة في اللوحة |
| `pause_already_open` | ثمّة وقفةٌ مفتوحةٌ بالفعل |
| `payer_method_mismatch` | قناةُ الدفع لا تطابق من يدفع هذه الرحلة |
| `payment_already_submitted` | هذا التحويلُ قُدِّم من قبل — مرجعُه أو إيصالُه في طلبٍ آخر |
| `payment_email_required` | لتدفع بالبطاقة أضف بريدك الإلكترونيّ — حدّث التطبيق من المتجر ليظهر لك حقلُه |
| `payment_gateway_country_unavailable` | هذه الخدمة غير متاحة في بلدك حالياً |
| `payment_gateway_down` | الدفعُ الإلكترونيُّ متوقّفٌ مؤقّتاً لدى مزوّد الدفع. حاول مجدّداً بعد دقائق. |
| `payment_gateway_error` | تعذّر إتمامُ العملية عند وسيط الدفع |
| `payment_gateway_unavailable` | الدفعُ بهذه الطريقة غيرُ متاحٍ الآن — اختر طريقةً أخرى. |
| `payment_test_mode_only` | هذه الطريقةُ في وضع التجربة — لحسابات التجربة وحدَها |
| `payout_failed` | تعذّر تنفيذ التحويل عند المزود |
| `payout_unavailable` | التحويل الآلي غير مهيأ — راجع عقد payout في لوحة الإدارة |
| `permission_denied` | لا تملك صلاحية هذا الإجراء |
| `phone_already_registered` | رقم الهاتف مسجّل مسبقاً |
| `phone_has_other_role` | هذا الرقمُ مسجّلٌ لديك في التطبيق الآخر — سجّل الدخول بكلمة مرورك لتضيف هذا الملفَّ إلى حسابك نفسِه |
| `phone_not_verified` | يجب إثبات ملكية رقم الهاتف أولاً |
| `phone_pending` | أكّد رقم هاتفك أولاً — سجّلتَ ببريدك، والرقمُ محجوزٌ باسمك ولم يُثبَت بعد. |
| `phone_scheduled_for_deletion` | لهذا الرقم حسابٌ مجدولٌ للحذف — سجّل الدخول لاستعادته |
| `places_service_unavailable` | خدمةُ الأماكن لا تجيب الآن — أعد المحاولة بعد قليل |
| `points_not_saved` | تعذّر حفظُ نقاط الرحلة — يُعاد إرسالُها تلقائياً |
| `pricing_rule_missing` | لا توجد تسعيرة معتمدة لهذه الفئة في بلدك |
| `pricing_writes_disabled` | التسعيرُ مجمَّدٌ الآن — لا يمكن تعديلُ الصفوف حتى يُرفع التجميد |
| `privacy_line_in_use` | — |
| `privacy_line_unpublished` | — |
| `promo_already_used` | استعملتَ هذا العرض سابقاً |
| `promo_below_min_fare` | العرض لا ينطبق على هذه الرحلة |
| `promo_exhausted` | انتهت صلاحية هذا العرض |
| `promo_invalid` | رمز الخصم غير صالح |
| `promo_unavailable` | الكوبونات غير مفعّلة في بلدك |
| `push_failed` | تعذّر إرسال الإشعار |
| `push_unavailable` | خدمة الإشعارات غير مهيأة — راجع عقد FCM في لوحة الإدارة |
| `rate_limited` | محاولات كثيرة — حاول لاحقاً |
| `rating_not_allowed` | لا يمكن تقييم هذه الرحلة |
| `referral_code_unknown` | رمز الإحالة غير صحيح |
| `referral_not_allowed` | لا يمكن استخدام رمز الإحالة |
| `ride_already_active` | لديك رحلة جارية بالفعل |
| `ride_already_paid` | هذه الرحلة لها دفعة قائمة تغطي قيمتها |
| `ride_calls_disabled` | المكالمةُ داخل التطبيق غيرُ مفعّلةٍ في بلدك. |
| `ride_for_other_unavailable` | الطلبُ لشخصٍ آخر غيرُ مفعّلٍ في بلدك |
| `ride_not_available` | الرحلة لم تعد متاحة |
| `ride_not_payable` | لا يمكن الدفع قبل اكتمال الرحلة |
| `ride_offer_expired` | انتهت مهلة هذا الطلب أو عُرض على كابتن آخر |
| `ride_sharing_gender_choice_required` | طلبك يحدّد جنس الكابتن — المشاركة فيه اختيارٌ منفصل تختارينه بنفسك |
| `ride_sharing_unavailable` | مشاركة الرحلة غير متاحة في بلدك الآن |
| `rider_subscription_unavailable` | اشتراكُ المشوار الثابت غيرُ مفعّلٍ في بلدك |
| `riding_as_rider` | لديك رحلةٌ جاريةٌ راكباً — أنهِها أو ألغِها ثمّ ابدأ الاستقبال |
| `role_can_be_added` | حسابُك مسجّلٌ في التطبيق الآخر — يمكنك إضافة هذا الملفّ إلى حسابك نفسِه برقمك |
| `routing_failed` | تعذّر حساب المسار بين النقطتين |
| `routing_unavailable` | تعذّر حساب المسار الآن. حاول بعد قليل. |
| `row_in_use` | — |
| `savings_disabled` | الحصّالة غير مفعّلة في دولتك |
| `savings_limit` | تجاوزتَ حدَّ الحصّالة |
| `savings_not_free` | المبلغ أكبر من رصيدك الحرّ بعد ما عليك |
| `scheduled_rides_unavailable` | الرحلات المجدولة غير مفعّلة في بلدك |
| `self_elevation` | لا تُعدَّل صلاحياتُك بيدك — يفعلها مشرفٌ آخر |
| `service_area_undeclared` | نطاقُ الخدمة لهذا السوق غيرُ مضبوط — راجع الدعم |
| `share_group_unavailable` | لم تعد هذه الرحلة قابلة للمشاركة |
| `signup_closed` | التسجيلُ في هذه الدولة غيرُ متاحٍ بعد |
| `skin_already_owned` | هذه المركبة في كراجك بالفعل |
| `skin_level_locked` | هذه المركبة تُفتح عند مستوى أعلى |
| `skin_not_owned` | لا تملك هذه المركبة |
| `skin_sold_out` | نفدت الكمية — لم تعد هذه المركبة متاحة |
| `skin_unavailable` | هذه المركبة غير متاحة الآن |
| `sms_send_failed` | تعذّر إرسال الرسالة القصيرة |
| `sms_unavailable` | تعذّر إرسال رمز التحقق الآن. حاول بعد قليل. |
| `start_code_locked` | محاولات كثيرة لرمز الرحلة — انتظري عشر دقائق، واطلبي من الراكبة أن تقرأ الرمز من تطبيقها. |
| `start_code_mismatch` | الرمز غير مطابق — تأكدي من الرمز الظاهر في تطبيق الراكبة قبل بدء الرحلة. |
| `subscription_already_purchased` | هذه العملية نُفّذت بالفعل |
| `support_ticket_active` | لك طلبٌ قائمٌ من هذا النوع على هذه الرحلة |
| `support_ticket_closed` | الطلبُ مغلق — افتح طلباً جديداً إن احتجت |
| `support_ticket_transition` | لا يُنقل الطلبُ من حاله إلى هذه |
| `taxo_card_not_usable_now` | لا تعمل هذه البطاقة الآن |
| `taxo_card_rejected` | الرمزُ غيرُ صحيح |
| `taxo_cards_not_configured` | بطاقاتُ الشحن غيرُ متاحةٍ الآن. |
| `test_account_locked` | هذا حسابُ تجربة — لا يُغيَّر من التطبيق |
| `test_account_no_real_money` | حسابُ التجربة لا يُدخله مالٌ حقيقيّ ولا يخرج منه — رصيدُه من «تصحيحِ تجربة» في اللوحة وحدَه |
| `tip_already_given` | سبق أن أضفت بقشيشاً لهذه الرحلة |
| `tip_not_allowed` | لا يمكن إضافة بقشيش لهذه الرحلة |
| `tips_unavailable` | البقشيش غير مفعّل في بلدك |
| `totp_already_enrolled` | للحساب تحققٌ ثنائيٌّ مسجّل — أطفئه أولاً |
| `totp_enforcement_active` | لا يمكن إطفاء التحقق الثنائي وهو مُلزَمٌ على دورك |
| `totp_enrollment_required` | الدخول إلى اللوحة يستلزم تسجيل التحقق الثنائي أولاً |
| `totp_not_enrolled` | لا يوجد تحقق ثنائي مسجّل على هذا الحساب |
| `totp_recovery_proof_required` | أثبت أن رمز الاسترداد يعمل قبل إلزام الجميع بالتحقق الثنائي |
| `track_link_unavailable` | رابطُ التتبّع لرحلةٍ جارية |
| `trip_chat_disabled` | المحادثةُ داخل الرحلة غيرُ مفعّلةٍ في بلدك. |
| `unconfirmed_payment_blocked` | لا يمكن طلبُ رحلةٍ جديدةٍ حتى يُحسم دفعُ هذه الرحلة |
| `unsafe_artwork` | الرسمة تحمل عناصر غير مسموحة — يُقبل الرسمُ والتدرّجاتُ فقط |
| `unsupported_document` | نوع الملف غير مدعوم — الصور (JPEG/PNG/WebP) وملفات PDF فقط |
| `unsupported_order_purpose` | غرضُ طلب الدفع لا تسوّيه هذه القناة — لم يُقيَّد شيء |
| `verification_channel_unavailable` | قناة التحقق المطلوبة غير متاحة لهذا الرقم |
| `verification_send_failed` | تعذّر إرسال رمز التحقق |
| `verification_unavailable` | التحقق من رقم هاتفك غير متاح حالياً. حاول بعد قليل. |
| `wallet_frozen` | المحفظة مجمّدة — راجع الدعم |
| `wallet_limit_exceeded` | تجاوزت الحد المسموح |
| `weak_password` | كلمة المرور ضعيفة — اختر غيرها |
| `webhook_signature_invalid` | توقيعٌ غيرُ صالح |
| `whatsapp_number_unanswered` | لم يُجب واتساب عن هذا الرقم |
| `whatsapp_number_unknown` | هذا الرقم غير مسجَّل على واتساب |
| `whatsapp_send_failed` | تعذّر إرسال رمز واتساب |
| `whatsapp_unavailable` | تعذّر إرسال الرمز عبر واتساب الآن. جرّب طريقة أخرى. |
| `withdrawal_payout_disabled` | صرفُ السحوبات موقوفٌ الآن — الطلبُ يبقى معتمَداً حتى يُستأنف |
| `women_service_unavailable` | خدمة التوصيل النسائي غير مفعّلة في هذه الدولة |
| `wrong_app_for_role` | — |
