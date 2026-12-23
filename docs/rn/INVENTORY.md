# جردُ التطبيقين الحاليّين — مرجعُ تسليم نسخة React Native

> **يُولَّد من الشيفرة بـ`node tools/rn-inventory.mjs` ولا يُحرَّر بيد.** وما تغيّر بعده يُقرأ بـ`--diff` قبل كلِّ تسليم، وجدولُ المقارنة بـ`--table`.

## العدد

| البند | الراكب | الكابتن |
|---|---|---|
| إذن | 10 | 15 |
| باب خادم | 165 | 211 |
| حدث مباشر | 15 | 22 |
| حفظ على الجهاز | 71 | 69 |
| خانة | 76 | 80 |
| رابط | 30 | 24 |
| رابط عميق | 4 | 3 |
| رسالة خطأ | 164 | 184 |
| زرّ | 549 | 617 |
| شاشة | 49 | 56 |
| صوت | 40 | 28 |
| قناة إشعار | 13 | 14 |
| كود خطأ | 23 | 24 |
| لوح أو مكوّن | 180 | 172 |
| مفتاح | 4 | 2 |
| مفتاح إدارة | 98 | 92 |
| مكوّن أصليّ | 24 | 19 |
| نموذج | 6 | 9 |
| ودجة | 17 | 7 |
| وظيفة أصليّة | 33 | 47 |
| **المجموع** | **1571** | **1695** |

## تطبيق الراكب (`customer-app`)

الشيفرة: 287 ملفّاً، 53837 سطراً، وCSS 12198 سطراً، والأصليّ 48 ملفّاً و5418 سطراً.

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

### مفاتيحُ الإدارة التي يقرؤها (98 من 139)

`cliq_enabled` · `card_enabled` · `wallet_enabled` · `wallet_transfer_enabled` · `women_service_enabled` · `multi_stop_enabled` · `promo_codes_enabled` · `scheduled_rides_enabled` · `voice_order_enabled` · `rider_plans_enabled` · `loyalty_enabled` · `gift_points_enabled` · `ride_sharing_enabled` · `eta_enabled` · `ride_for_other_enabled` · `airport_enabled` · `guaranteed_booking_enabled` · `parcel_enabled` · `parcel_fetch_enabled` · `delivery_enabled` · `hourly_enabled` · `rider_subscription_enabled` · `intercity_enabled` · `weekly_cashback_enabled` · `unconfirmed_payments_enabled` · `trip_chat_enabled` · `ride_calls_enabled` · `map_places_enabled` · `payment_requests_enabled` · `whop_rider_topup_enabled` · `whop_rider_trip_enabled` · `moonpay_rider_enabled` · `dpay_topup_enabled` · `dpay_trip_enabled` · `open_map_display` · `rider_order_sheet_v2` · `places_search_v2` · `destination_change_searching` · `destination_change_in_ride` · `icons_v2` · `permissions_center` · `notification_tones_enabled` · `quick_tile` · `home_widget` · `boot_resume` · `app_shortcuts` · `haptics` · `status_bubble` · `native_location` · `in_app_update` · `in_app_review` · `rate_prompt_rider` · `rich_notifications` · `display_accessibility` · `native_crash_reports` · `bubble_demand_heat` · `pickup_wait_timer` · `smart_destination` · `native_call_ui` · `bubble_offer_card` · `offer_tts` · `screen_secure` · `auto_night_keep_awake` · `motion_aware_location` · `ride_live_notification` · `ride_live_tracking` · `mock_location_report` · `root_report` · `volume_emergency` · `ride_widget` · `weak_network_retry` · `sms_autofill` · `voice_ride_phrase` · `last_ride_mode` · `map_open_places` · `map_place_suggestions` · `map_live_traffic` · `map_road_reports` · `bubble_radial_menu` · `bubble_online_toggle` · `bubble_today_card` · `driver_break` · `bubble_busy_area` · `bubble_last_ride` · `bubble_goal_ring` · `bubble_subscription_ring` · `bubble_ride_panel` · `quick_replies` · `bubble_wait_counter` · `bubble_road_report` · `bubble_sos` · `voice_offer_answer` · `rider_bubble` · `driver_widgets_plus` · `rider_widgets_plus` · `home_cars` · `taxo_cards_enabled` · `cross_country_transfer_enabled`

### الأزرارُ والخاناتُ والمفاتيح


**App.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/login`
- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/`
- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/`

**components/DemoBanner.tsx**

- زرّ: خروج

**components/DisplaySettings.tsx**

- زرّ: يفعل: onToggle
- زرّ: نص كبير
- زرّ: تباين عالٍ

**components/FollowUs.tsx**

- زرّ: يفعل: AppLauncher.openUrl({ url: link.url }).catch(() => window.op

**components/GiftShortcut.tsx**

- زرّ: متجر الهدايا / نقاط الهدايا

**components/HelpImprove.tsx**

- زرّ: بطاقة Google داخل التطبيق، بدون ما تطلع منه / قيّم التطبيق
- زرّ: بتوصل للدعم مباشرة وبخصوصيّة / شاركنا ملاحظاتك

**components/NotificationTones.tsx**

- زرّ: يفعل: pick(tone)
- زرّ: استمع إلى {0}

**components/PackagesShortcut.tsx**

- زرّ: {0} كم باقية · تنتهي {1} / باقاتي
- زرّ: {0} كم في باقتك / باقاتي

**components/PermissionHint.tsx**

- زرّ: ليس الآن / متابعة
- زرّ: ليس الآن / متابعة
- زرّ: متابعة
- زرّ: ليس الآن

**components/PhonePendingNotice.tsx**

- رابط: أكّده الآن ⇐ `CONFIRM_PATH`
- رابط: أكّده الآن ⇐ `CONFIRM_PATH`
- رابط: أكّده الآن ⇐ `CONFIRM_PATH`

**components/ProfilePhoto.tsx**

- زرّ: صورة الملف
- خانة: أيقونة add_photo_alternate + أيقونة delete — يفعل: { pick(e.target.files?.[0]); e.target.value = ""; }
- خانة: أيقونة add_photo_alternate + أيقونة delete — يفعل: { pick(e.target.files?.[0]); e.target.value = ""; }
- زرّ: اختيار من المعرض / التقاط صورة / تراجع
- زرّ: اختيار من المعرض / التقاط صورة / تراجع
- زرّ: التقاط صورة
- زرّ: اختيار من المعرض
- زرّ: تعديل
- زرّ: نعم، احذفها
- زرّ: تراجع
- زرّ: حذف
- زرّ: يفعل: onPointerDown
- خانة: التكبير
- زرّ: جارٍ الحفظ… / حفظ
- زرّ: إلغاء

**components/RateCard.tsx**

- زرّ: قيّم الآن
- زرّ: لاحقاً
- زرّ: لا تُظهرها مجدداً

**components/RiderBubbleSetting.tsx**

- زرّ: فقاعة الرحلة / فقاعةٌ صغيرةٌ فوق التطبيقات أثناء البحث والرحلة: وقتُ الوصول والمركبة، والاتصالُ والرسائلُ والم

**components/StaleShellNotice.tsx**

- زرّ: إغلاق

**components/Toasts.tsx**

- زرّ: إغلاق

**components/VolumeEmergencySetting.tsx**

- زرّ: اضغط «خفض الصوت» ثلاث مرّات سريعاً أثناء الرحلة والتطبيق مفتوح. / زرّ الصوت للطوارئ
- خانة: رقم الجهة
- زرّ: فعّل

**components/WomenModeNotice.tsx**

- زرّ: إغلاق

**components/account/SignOutEverywhere.tsx**

- زرّ: إنهاء كل الجلسات
- زرّ: إنهاء كل الجلسات
- زرّ: إلغاء

**components/city/CityField.tsx**

- زرّ: أعد المحاولة
- زرّ: اختر مدينتك / جارٍ تحميل المدن… / نحدّد مدينتك من موقعك…
- زرّ: إغلاق
- خانة: ابحث عن مدينتك
- زرّ: أيقونة check — يفعل: onPick(city.id)
- خانة: يفعل: pick(cityId)

**components/home/DestinationSearch.tsx**

- خانة: ابحث عن عنوان أو معلم
- زرّ: قل وجهتك بصوتك / يستمع…
- زرّ: حدّدها على الخريطة بالدبوس
- زرّ: موقعي الحالي
- زرّ: بلا وجهة — تقولها للكابتن في الطريق
- زرّ: أيقونة flight_takeoff — يفعل: { onPick(airport); onOpenChange(false); }
- زرّ: يفعل: { onPick({ id: `place:${place.id}`, name: place.label, addre
- زرّ: أيقونة schedule — يفعل: { onPick({ id: `recent:${recent.key}`, name: recent.address,
- زرّ: أيقونة location_on — يفعل: { onPick(place); onOpenChange(false); }

**components/home/MapCard.tsx**

- زرّ: توسيع
- زرّ: إغلاق الخريطة

**components/home/PlaceSearchV2.tsx**

- زرّ: حدّد على الخريطة
- خانة: ابحث عن المكان لحفظه / ابحث عن مكان أو شارع أو حي
- زرّ: امسح البحث
- زرّ: قل وجهتك بصوتك / يستمع…
- زرّ: إلغاء
- زرّ: موقعي الحالي
- زرّ: بلا وجهة — تقولها للكابتن في الطريق
- زرّ: يفعل: choose(savedRow(place), false)
- زرّ: أيقونة add — يفعل: { setSavingAs(kind); input.current?.focus(); }
- زرّ: احذف من الأخيرة
- زرّ: أعد المحاولة
- زرّ: أزل من المحفوظة / احفظ هذا المكان
- زرّ: يفعل: onChoose(row)

**components/home/PromoBanners.tsx**

- زرّ: يفعل: openable ? () => open(only) : undefined
- زرّ: لافتة {0}
- زرّ: يفعل: onPointerDown
- زرّ: يفعل: openable ? () => open(slide) : undefined

**components/home/ServiceTiles.tsx**

- زرّ: جديد / قريباً

**components/home/StopsEditor.tsx**

- زرّ: تحريك لأعلى
- زرّ: تحريك لأسفل
- زرّ: حذف المحطة

**components/map/PlaceSuggestSheet.tsx**

- زرّ: تمّ
- خانة: الاسمُ الصحيح بالعربيّة
- زرّ: يفعل: setCategory(value)
- خانة: ملاحظة (اختياري)
- زرّ: أرسل للمراجعة

**components/payment/CardChoice.tsx**

- زرّ: ادفع الآن / متابعة إلى صفحة الدفع
- زرّ: تراجع
- زرّ: بطاقة / تنتهي
- زرّ: بطاقة جديدة
- مفتاح: أيقونة check — يفعل: setSave(event.target.checked)

**components/payment/CliqPanel.tsx**

- رابط: افتح تطبيق البنك ⇐ `charge.deep_link`
- زرّ: نسخ {0}

**components/payment/PaymentPicker.tsx**

- زرّ: إغلاق
- زرّ: أيقونة check — يفعل: { onSelect(method); onClose(); }

**components/ride/DestinationChangeT2.tsx**

- زرّ: تأكيد / جارٍ التأكيد…
- زرّ: إلغاء
- زرّ: تعديل الوجهة / نحسب السعر الجديد…

**components/ride/EmergencyT2.tsx**

- زرّ: طوارئ
- زرّ: نبّه فريق TAXO الآن / يُرسل…
- رابط: اتّصل بالطوارئ ⇐ ``tel:${number}``

**components/ride/TripInvoiceButton.tsx**

- زرّ: تنزيل الفاتورة PDF / جارٍ تجهيز الفاتورة…

**components/t2/AddWidgetCard.tsx**

- زرّ: أضف ودجت TAXO لشاشتك
- زرّ: أضف
- زرّ: إغلاق

**components/t2/BecomeButton.tsx**

- زرّ: أيقونة arrow_back + أيقونة local_taxi — يفعل: become.press()

**components/t2/PolicyConsentT2.tsx**

- زرّ: يفعل: { const current = checked ? docs.map((doc) => doc.id) : acce

**components/t2/TestMarket.tsx**

- زرّ: حسابُ تجربة — تصل كلَّ سوقٍ ولو كان مغلقاً، ورصيدُه «رصيد تجريبي» لا يغادر المنصّة

**components/t2/VerifyCode.tsx**

- زرّ: تعديل الرقم
- نموذج: إعادة إرسال الرمز / إعادة الإرسال خلال / جارٍ إرسال الرمز…
- خانة: أيقونة refresh — يفعل: setCode
- زرّ: إعادة إرسال الرمز
- زرّ: يفعل: send(fallback)

**components/ui/ErrorBoundary.tsx**

- زرّ: أعد المحاولة
- زرّ: العودة للرئيسية
- زرّ: أرسل تقريراً
- خانة: ماذا كنت تفعل حين توقفت الشاشة؟
- زرّ: إرسال / يُرسل…

**components/ui/Screen.tsx**

- زرّ: رجوع

**components/wallet/TopupSheet.tsx**

- زرّ: الدفع بالبطاقة / ببطاقتك البنكيّة — يُضاف فورَ تأكيد الدفع / مقترحة — ببطاقتك البنكيّة، يُضاف فورَ تأكيد الدفع
- زرّ: الشحن بالعملات الرقمية / من محفظتك الرقميّة بباقاتٍ ثابتة: {0} — تُضاف فورَ تأكيد الدفع
- خانة: المبلغ
- زرّ: أدخل رمز البطاقة — يُضاف فوراً / اختر أحد المبالغ أعلاه للدفع عبر {0} / ادفع بالبطاقة عبر {0} — يُضاف فورَ تأك
- زرّ: بطاقة / شحن فوري عبر صفحة الدفع الآمنة
- زرّ: حوّل ثم يُضاف بعد التأكد / كليك

**components/welcome/Welcome.tsx**

- زرّ: إعادة المحاولة

**lib/app-tour.tsx**

- زرّ: تخطٍّ
- زرّ: السابق
- زرّ: ابدأ / التالي

**lib/city-gate.tsx**

- خانة: يفعل: setCity
- زرّ: حفظ / لحظة…
- زرّ: لاحقاً

**lib/pay-return.tsx**

- رابط: افتح تطبيق TAXO ⇐ `open`

**lib/reconsent-gate.tsx**

- زرّ: إخفاء النص الكامل / اقرأ النص الكامل
- زرّ: أوافق
- زرّ: لا أوافق — تسجيل الخروج

**lib/sofizpay-cvv.tsx**

- زرّ: ؟ / أين أجد CVV2؟
- زرّ: لا تظهر صفحة الدفع؟ افتحها كاملةً
- زرّ: 3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف. / أين أجد CVV2؟ / فهمت
- زرّ: 3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف. / أين أجد CVV2؟ / فهمت
- زرّ: فهمت

**lib/update-gate.tsx**

- رابط: تحديث ⇐ `verdict.download_url ?? "#"`
- رابط: حدّث الآن ⇐ `verdict.download_url ?? "#"`
- زرّ: لاحقاً

**screens/Bookings.tsx**

- زرّ: ألغِ الحجز
- رابط: تفاصيل الرحلة ⇐ ``/rides/${booking.ride_id}``

**screens/CardReturn.tsx**

- زرّ: أعد الاستعلام
- زرّ: متابعة

**screens/Cards.tsx**

- زرّ: اجعلها الافتراضية
- زرّ: حذف البطاقة

**screens/DeleteAccount.tsx**

- زرّ: يفعل: setStep(hasBalance ? "balance" : "confirm")
- زرّ: يفعل: navigate("/wallet/transfer")
- خانة: يفعل: setTyped(event.target.value)
- زرّ: يفعل: setStep("confirm")
- زرّ: يفعل: confirm()
- زرّ: يفعل: goBack()

**screens/Home.tsx**

- زرّ: الازدحام
- زرّ: أضف مكاناً
- زرّ: اذهب إلى هنا
- زرّ: انطلق من هنا
- زرّ: اقترح تصحيحاً
- زرّ: يفعل: setChoice(dark ? "light" : "dark")

**screens/Login.tsx**

- زرّ: أضف ملفّ الراكب إلى حسابي
- نموذج: أرسل رمز الدخول / أضف ملفّ الراكب إلى حسابي / الدخول بحساب آخر
- خانة: يفعل: (dialCode === null ? undefined : setPhone(toNational(event.t
- زرّ: أضف ملفّ الراكب إلى حسابي
- زرّ: الدخول بـ
- زرّ: الدخول بحساب آخر
- رابط: أنشئ حساباً ⇐ `/register`

**screens/Payment.tsx**

- زرّ: قيّم رحلتك
- زرّ: الدفع بالبطاقة
- زرّ: يفعل: (resolved.method === "card" ? setChoosingCard(true) : pay(re
- زرّ: يفعل: { setPickedOther(true); choose("cliq"); void pay("cliq"); }
- زرّ: طريقة أخرى
- زرّ: الدفع بالبطاقة / الدفع عبر Dpay / جارٍ…
- زرّ: يفعل: { setPickedOther(true); choose(method); }

**screens/Permissions.tsx**

- زرّ: تفعيل
- زرّ: تحقّق / تفعيل

**screens/Places.tsx**

- زرّ: أعد المحاولة
- زرّ: تعديل
- زرّ: احفظ
- خانة: يفعل: setLabel(event.target.value)
- زرّ: يفعل: setIcon(option.value)
- زرّ: حفظ
- زرّ: إلغاء
- زرّ: حذف
- زرّ: تأكيد
- زرّ: تراجع

**screens/Profile.tsx**

- زرّ: أثبت رقمي الآن
- خانة: من يقودني افتراضياً
- زرّ: تسجيل الخروج

**screens/Referrals.tsx**

- زرّ: انسخ / نُسخ
- زرّ: شارك

**screens/Register.tsx**

- نموذج: الاسم الكامل / البريد الإلكتروني (اختياري) / التالي
- خانة: الاسم الكامل
- خانة: الجنس
- خانة: البريد الإلكتروني (اختياري)
- خانة: يفعل: setBirth
- خانة: رمز الدعوة (اختياري)
- مفتاح: أيقونة error — يفعل: setAgreed
- زرّ: تسجيل الدخول
- نموذج: ادخل بحسابي / رقم الهاتف / لحظة…
- زرّ: ادخل بحسابي
- خانة: يفعل: (dialCode === null ? undefined : setPhone(toNational(event.t
- رابط: ادخل ⇐ `/login`

**screens/RestoreAccount.tsx**

- زرّ: يفعل: restore()
- زرّ: يفعل: signOut()

**screens/RideDetails.tsx**

- زرّ: رجوع
- زرّ: رجوع
- زرّ: رجوع
- زرّ: إكمال الدفع
- زرّ: قيّم هذه الرحلة
- زرّ: أعد الطلب
- زرّ: نسيت شيئاً في السيارة
- زرّ: شكوى على هذه الرحلة

**screens/Settings.tsx**

- زرّ: إشعارات العروض والكوبونات
- زرّ: صوت الإشعارات
- زرّ: أصوات التطبيق
- خانة: المظهر
- زرّ: السِمة الوردية
- خانة: اللغة
- زرّ: الدخول بـ{0}
- زرّ: إرسال تقارير الأعطال
- زرّ: يفعل: onToggle

**screens/WalletTopup.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/wallet/pay`
- رابط: افتح تطبيق البنك ⇐ `cliq.deep_link`
- زرّ: حوّلتُ — تحقّق الآن
- زرّ: رجوع
- خانة: المبلغ
- زرّ: كليك — رمز فوري
- زرّ: بطاقة
- زرّ: حوالة يدوية
- خانة: يفعل: setReference(event.target.value)
- زرّ: متابعة
- زرّ: يفعل: onSelect

**screens/WalletTransfer.tsx**

- زرّ: تغيير
- خانة: المبلغ / المبلغ بعملتك
- زرّ: تأكيد التحويل
- زرّ: متابعة
- زرّ: العودة للمحفظة
- زرّ: أرسل الآن
- زرّ: رجوع

**screens/t2/AccountT2.tsx**

- زرّ: بياناتي
- زرّ: أيقونة chevron_left — يفعل: navigate(row.to)
- زرّ: شارك التطبيق
- زرّ: جولة في التطبيق
- زرّ: تسجيل الخروج

**screens/t2/CardRedeemT2.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/wallet/card`
- زرّ: إلى المحفظة
- خانة: يفعل: setCode(grouped(event.target.value))
- زرّ: اشحن
- خانة: أيقونة qr_code_scanner — يفعل: async (event) => { const file = event.target.files?.[0]; eve

**screens/t2/CommsT2.tsx**

- زرّ: {0} غير مقروءة / رسالة
- زرّ: اتصال
- زرّ: إرسال / إغلاق / اتصال
- زرّ: إرسال / إغلاق / اتصال
- زرّ: إغلاق
- زرّ: اتصال
- نموذج: إرسال / اكتب رسالة… / الرسالة
- خانة: اكتب رسالة… / الرسالة
- زرّ: يفعل: press
- زرّ: أبلغ / أبلغ عن الرسالة / السبب
- زرّ: أبلغ / أبلغ عن الرسالة / السبب
- زرّ: تمّ
- زرّ: يفعل: setReason(option.value)
- خانة: سطرٌ يوضّح ما وقع (اختياريّ) / ملاحظة
- زرّ: أبلغ
- زرّ: تراجع
- زرّ: تصغير
- زرّ: إلغاء
- زرّ: متابعة
- زرّ: رفض
- زرّ: ردّ
- زرّ: كتم
- زرّ: مكبّر الصوت
- زرّ: إنهاء
- زرّ: رسالة
- زرّ: راسِله بدلاً من ذلك
- زرّ: أعد المحاولة
- زرّ: إغلاق
- زرّ: مسجَّلة
- زرّ: إنهاء

**screens/t2/CommuteT2.tsx**

- زرّ: أيقونة schedule — يفعل: open
- خانة: أيقونة schedule — يفعل: { if (event.target.value) onChange(event.target.value.slice(
- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/account`
- زرّ: اشتراكاتي
- زرّ: اختر نقطة الانطلاق / من / موقعك على الخريطة
- زرّ: إلى / اختر الوجهة / نقطة على الخريطة
- زرّ: أيقونة check — يفعل: toggleDay(day.bit)
- خانة: وقت الذهاب
- زرّ: رحلةُ عودة / من الوجهة إلى نقطة الانطلاق في اليوم نفسِه
- خانة: وقت العودة
- خانة: يبدأ الاشتراك من
- زرّ: اشحن محفظتك
- زرّ: اشترك — من محفظتك / نرسل…
- زرّ: اشترك في مشوارٍ ثابت
- زرّ: يفعل: setDay(iso)
- زرّ: اختر يوماً / علّق {0}
- زرّ: تراجع
- زرّ: نعم، ألغِ الاشتراك / نعم، استبدله
- زرّ: تراجع
- زرّ: علّق يوماً
- زرّ: استبدل الكابتن
- زرّ: ألغِ الاشتراك

**screens/t2/ConfirmRideT2.tsx**

- زرّ: خيارات
- زرّ: يفعل: setOptionsOpen(true)
- خانة: يفعل: setBargain
- زرّ: أيقونة expand_more — يفعل: c.setPickingPay(true)
- زرّ: مطبّق
- زرّ: عندي كوبون خصم
- زرّ: أزل الكوبون
- خانة: يفعل: c.setCouponInput(event.target.value)
- زرّ: تطبيق
- مفتاح: أيقونة group — يفعل: { c.setShare(event.target.checked); if (!event.target.checke
- مفتاح: يفعل: c.setShareGendered(event.target.checked)
- خانة: موعد الانطلاق
- زرّ: حجزٌ مضمون / كابتنٌ يُحجز لك مسبقاً ويؤكّد قبل موعدك بساعة. رسمُ الضمان من محفظتك، يُردّ إن لم نجد كابتناً أو 
- زرّ: ثبّت الحجز
- زرّ: إلغاء
- زرّ: حدّد موعداً
- خانة: يفعل: setPackageOn
- زرّ: أكمل بيانات الطرد / أكمل بيانات الغرض / اطلب {0}
- زرّ: اضبط الدبّوس / تغيير
- زرّ: استعملها
- زرّ: أبقِ دبّوسي
- زرّ: إلى / إلى · اختياريّة / الوجهة المحددة
- زرّ: إضافة محطة
- خانة: يفعل: onStopsChange
- خانة: يفعل: c.setHourly
- زرّ: · غير متاح قريباً / · يصل خلال {0} د / كابتنة موثّقة
- زرّ: يفعل: c.setPreference(option.value)
- زرّ: اقبل أي كابتن
- زرّ: افتح ما ينتظر تأكيدك
- زرّ: اشحن الآن
- زرّ: اشحن مبلغ الرحلة الآن
- زرّ: يفعل: c.choose
- زرّ: تم

**screens/t2/FeedbackT2.tsx**

- زرّ: رجوع
- زرّ: أرسل ملاحظةً أخرى
- خانة: ما الذي حدث؟ ما الذي توقّعتَه؟ / ملاحظتك
- خانة: أيقونة add_photo_alternate — يفعل: { setShot(event.target.files?.[0] ?? null); event.target.val
- زرّ: أزل الصورة
- زرّ: أرفق صورة شاشة (اختياري)
- زرّ: أرسل / يُرسل… {0}٪

**screens/t2/FirstRideT2.tsx**

- زرّ: إلى أين؟
- زرّ: العودة إلى الرئيسية
- زرّ: حاول مرة ثانية
- زرّ: اطلب الآن وادفع {0} / اطلب الآن وادفع الأجرة

**screens/t2/ForOtherT2.tsx**

- زرّ: تعديل الراكب
- زرّ: إزالة — الرحلة لي
- زرّ: اطلبها لغيرك — يصله الكابتنُ ويتصل به باسمه ورقمه. / لشخص آخر
- خانة: يفعل: setPhone(event.target.value)
- زرّ: تأكيد
- خانة: الاسم كما يناديه الكابتن
- زرّ: يفعل: setPayer(option.value)
- زرّ: شارك رابط التتبّع

**screens/t2/GiftPointsT2.tsx**

- زرّ: رجوع
- زرّ: أعد المحاولة
- زرّ: المتجر / نقاطي / هداياي
- زرّ: سجلّ النقاط
- زرّ: استبدل
- زرّ: نقطة
- زرّ: نقطة
- زرّ: يفعل: setOnly(chip.id)
- زرّ: إغلاق / الصورة مكبّرة
- زرّ: إغلاق
- زرّ: كبّر الصورة {0}
- زرّ: الصورة {0}
- زرّ: استبدل بـ{0}
- زرّ: تصفّح متجر الهدايا
- زرّ: افتح صفحة الدعوة
- زرّ: تأكيد
- زرّ: رجوع
- زرّ: أظهر الرمز
- زرّ: اشحن محفظتي الآن
- زرّ: أرسلها هديةً لصديق

**screens/t2/HelpT2.tsx**

- زرّ: رجوع
- زرّ: جولة في التطبيق
- زرّ: أعد المحاولة
- رابط: طلباتي / محادثاتك مع الدعم والمفقودات والشكاوى ⇐ `/support`
- رابط: تواصل معنا على واتساب / فريقُ الدعم يردّ عليك هناك ⇐ `whatsapp`
- رابط: راسل فريق الدعم ⇐ `mail`
- زرّ: أيقونة expand_more — يفعل: setOpen(expanded ? null : index)

**screens/t2/HomeCarsT2.tsx**

- زرّ: إلى أين؟ / د / يصل خلال
- زرّ: إلى {0}؟
- زرّ: يفعل: onChip(chip)
- زرّ: د / مقاعد

**screens/t2/HomeMapT2.tsx**

- زرّ: رجوع
- زرّ: حسابي
- زرّ: الإشعارات
- زرّ: الوضع الليلي / الوضع النهاري
- زرّ: موقعي الحالي
- زرّ: ابحث عن الوجهة بالاسم
- زرّ: تأكيد الموقع
- زرّ: إلغاء
- زرّ: ابحث عن وجهتك أو حدّدها بالدبوس
- زرّ: أيقونة star — يفعل: onPickPlace(place)
- زرّ: تغيير / نقطة الانطلاق

**screens/t2/HourlyT2.tsx**

- زرّ: ساعةٌ أقل
- زرّ: ساعةٌ أكثر
- زرّ: يفعل: onChange({ ...draft, prepay: option.value })
- زرّ: ادفع الساعاتِ نقداً بدل المحفظة / ادفعها من المحفظة بدل النقد

**screens/t2/IntercityT2.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/account`
- زرّ: حجوزاتي بين المدن
- زرّ: احجز / اكتملت المقاعد
- زرّ: للمقعد، ويعود كاملاً إن ألغيتَ قبل الانطلاق / مقاعد — يُدفع من محفظتك
- زرّ: السيارةُ كاملة — نقداً للكابتن / تسلّمه للكابتن بيدك عند الانطلاق
- زرّ: مقعدٌ أقل
- زرّ: مقعدٌ أكثر
- زرّ: اشحن محفظتك
- زرّ: احجز السيارة — نقداً / نرسل…
- زرّ: حجوزاتي بين المدن
- زرّ: تمّ
- زرّ: الرحلاتُ المفتوحة
- زرّ: نعم، ألغِ الحجز
- زرّ: تراجع
- زرّ: ألغِ الحجز

**screens/t2/KitT2.tsx**

- زرّ: رجوع

**screens/t2/LegalT2.tsx**

- زرّ: رجوع
- زرّ: سياسة الخصوصية / شروط الاستخدام

**screens/t2/LicensesT2.tsx**

- زرّ: رجوع
- زرّ: أيقونة map + أيقونة open_in_new — يفعل: openLegal(credit.url)

**screens/t2/LoyaltyT2.tsx**

- زرّ: رجوع
- زرّ: استبدل

**screens/t2/MoneyT2.tsx**

- زرّ: رجوع
- زرّ: إغلاق
- خانة: يفعل: onChange(event.target.value.replace(/[^\d.]/g, ""))
- زرّ: يفعل: onPick(amount)

**screens/t2/NegotiationT2.tsx**

- زرّ: تفاوض على السعر / يُعرض عرضُك على كابتنٍ واحدٍ في كلِّ مرّة — يقبله، أو يعرض سعراً آخر تقبله أو ترفضه.
- خانة: يفعل: onChange(event.target.value.trim())
- زرّ: اقبل
- زرّ: ارفض — كابتنٌ آخر بعرضي
- زرّ: غيّر عرضك
- خانة: يفعل: setEditing(event.target.value.trim())
- زرّ: أرسل

**screens/t2/NotificationsT2.tsx**

- زرّ: رجوع
- زرّ: قراءة الكل
- زرّ: غير مقروء

**screens/t2/OutcomeT2.tsx**

- زرّ: الانتقال إلى الدفع
- زرّ: لاحقاً
- زرّ: أقبل أي كابتن متاح
- زرّ: حسناً
- زرّ: ارفع عرضك أو اطلب بالسعر العاديّ
- زرّ: حسناً
- زرّ: حسناً

**screens/t2/PackageOptionT2.tsx**

- زرّ: الدفع من باقة الكيلومترات / تخصم {0} كم · يبقى {1} كم
- زرّ: اشحن كيلومتراتٍ إضافيّة

**screens/t2/PackagesT2.tsx**

- زرّ: رجوع
- زرّ: جدِّد الآن
- زرّ: غيّر باقتك
- زرّ: التجديدُ التلقائيّ / مشغَّل: نذكّرك قبل التجديد بيوم، ويُدفع من محفظتك. أطفئه متى شئت. / مطفأ. إن شغّلتَه نذكّ
- زرّ: اختر باقة {0} كم / جدِّد باقة {0} كم
- زرّ: يفعل: setMethod(m.key)
- زرّ: اشحن الفرق {0}
- زرّ: ادفع {0} وفعّل الباقة
- زرّ: اشحن المحفظة ثمّ فعّل الباقة
- زرّ: ادفع {0} بكليك
- زرّ: أدخل رمز بطاقة الشحن
- زرّ: اطلب رحلة الآن
- زرّ: إلى باقاتي

**screens/t2/ParcelT2.tsx**

- زرّ: تعديل بيانات الطرد / تعديل بيانات الغرض
- زرّ: اقرأ الشروط، واكتب الغرضَ ومن يسلّمه للكابتن. / اقرأ الشروط، واكتب المستلمَ ومن يدفع. / بيانات الطرد
- زرّ: تأكيد
- زرّ: قرأتُ الشروط وأوافق عليها
- خانة: مثلاً: شاحن هاتف على طاولة المدخل
- خانة: الاسم كما يناديه الكابتن
- خانة: الحيّ والشارع والبناية / الحيّ والشارع والبناية والطابق
- زرّ: يفعل: setPayer(option.value)

**screens/t2/PayDz.tsx**

- خانة: يفعل: setEmail(event.target.value)
- زرّ: احفظ وتابع الدفع
- زرّ: نسخ {0}
- زرّ: أعد المحاولة
- زرّ: ادفع بتحويل BaridiMob
- زرّ: الدعم

**screens/t2/PayRequestT2.tsx**

- زرّ: إلى المحفظة
- زرّ: أكمل الدفع
- زرّ: ألغِها
- زرّ: ادفع ثمّ يُضاف بعد المراجعة / بطاقة الذهبية أو CIB على صفحة {0} الآمنة — يُضاف فورَ تأكيده / تحويلٌ من تطبيق B
- زرّ: نسخ الرقم
- خانة: اختر مبلغ الشحن / المبلغ
- خانة: يفعل: setReference(event.target.value)
- خانة: يفعل: setTransferDate(event.target.value)
- خانة: يفعل: setReceipt(event.target.files?.[0] ?? null)
- زرّ: ادفع {0} عبر {1}
- زرّ: رجوع
- زرّ: أرسل للمراجعة / ادفع عبر {0}
- رابط: ‹SupportLine› بلا اسمٍ ثابت ⇐ `/account/help`

**screens/t2/PayReturnT2.tsx**

- زرّ: حاول مرّةً أخرى
- زرّ: تحقّق الآن
- زرّ: إلى المحفظة
- رابط: أيقونة block + أيقونة check_circle ⇐ `/account/help`

**screens/t2/PlansT2.tsx**

- زرّ: رجوع
- زرّ: اشترك من محفظتي / جدّد من محفظتي

**screens/t2/PublicTrackT2.tsx**

- رابط: افتح الموقع في الخرائط ⇐ `mapsUrl(position)`

**screens/t2/RatingT2.tsx**

- زرّ: تخطّي
- زرّ: {0} من 5
- زرّ: يفعل: r.toggleTag(tag)
- خانة: ملاحظة (اختيارية) / ملاحظة (اختيارية) — ما الذي أعجبك أو يمكن تحسينه؟
- زرّ: بدون
- زرّ: يفعل: r.setChosenTip(r.chosenTip === amount ? null : amount)
- زرّ: أرسل
- زرّ: العودة للرئيسية
- زرّ: إرسال التقييم

**screens/t2/RiderHomeT2.tsx**

- زرّ: فتح الخريطة
- زرّ: إغلاق الخريطة
- زرّ: إلى أين؟ اطلب رحلة
- زرّ: تنتظرك
- زرّ: فهمت
- زرّ: أيقونة expand_more + أيقونة location_on — يفعل: onChangePickup
- زرّ: الوضع الليلي / الوضع النهاري
- زرّ: الإشعارات
- زرّ: حسابي
- زرّ: تحديث / جارٍ تحديد موقعك…
- زرّ: يفعل: locationOff.action.onPress
- زرّ: اختر على الخريطة
- زرّ: تسوّق — TAXO MARKET / مطاعم ومتاجر قريبة، يوصلها كباتن TAXO.
- زرّ: إلى أين؟ / د / يصل خلال
- زرّ: إلى {0}؟
- زرّ: د / رحلة
- زرّ: طرد
- زرّ: المطار / جديد
- زرّ: مجدولة
- زرّ: نسائية
- زرّ: بالساعة
- زرّ: بالساعة / قريباً
- زرّ: أغراضي
- زرّ: تسوّق — TAXO MARKET / قريباً / مطاعم ومتاجر قريبة، يوصلها كباتن TAXO.
- زرّ: د
- زرّ: يفعل: item.onPress

**screens/t2/RiderOffersT2.tsx**

- زرّ: عروضي
- زرّ: نسخ / نُسخ
- زرّ: يفعل: navigate(action.to)
- زرّ: سجّليني
- خانة: اكتب الرمز / رمز الخصم
- زرّ: احفظ / حُفظ
- زرّ: أعد المحاولة

**screens/t2/RidesT2.tsx**

- زرّ: يفعل: choose(key)
- رابط: · مضمون / تقديرياً / مجدولة · ⇐ `/account/bookings`
- رابط: بانتظار التأكيد / لم تُدفع / نزاع ⇐ ``/rides/${ride.id}``
- زرّ: عرض المزيد

**screens/t2/ServiceRouteT2.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/`
- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `RIDER_SERVICE_TARGETS[service] ?? "/"`

**screens/t2/ShareFeedbackT2.tsx**

- زرّ: رجوع
- زرّ: يفعل: setKind(item.key)
- خانة: احكيلنا شو صار أو شو بتقترح…
- زرّ: أرسل / يُرسل…
- زرّ: ملاحظاتي
- زرّ: رجوع

**screens/t2/SheetT2.tsx**

- زرّ: صغّر الورقة / وسّع الورقة

**screens/t2/SupportT2.tsx**

- زرّ: رجوع
- خانة: يفعل: setBody(e.target.value)
- زرّ: أرسل
- زرّ: محادثة جديدة مع الدعم
- زرّ: يفعل: navigate(`/support/${row.id}`)
- خانة: رسالتك
- زرّ: أرسل
- زرّ: يفعل: setCategory(item.key)
- خانة: يفعل: setBody(e.target.value)
- خانة: يفعل: setPhoto(e.target.files?.[0] ?? null)
- زرّ: أرسل

**screens/t2/TrackingT2.tsx**

- زرّ: يفعل: t.setReason(option)
- زرّ: نعم، ألغِ الرحلة
- زرّ: تراجع
- زرّ: يفعل: { choose(method); setPickingPay(false); }
- زرّ: يفعل: setOpenStop(openStop === which ? null : which)
- زرّ: مشاركة الرحلة / نُسخت التفاصيل
- زرّ: إلغاء الطلب
- زرّ: شارك رحلتك مع شخص تثق به / نُسخت التفاصيل
- زرّ: مشاركة
- زرّ: ليس الآن
- زرّ: الدفع: / تغيير
- زرّ: إلغاء الرحلة · قد تُطبَّق رسوم
- زرّ: الوضع الليلي / الوضع النهاري

**screens/t2/TransferPhoneT2.tsx**

- خانة: يفعل: setPhone(event.target.value)

**screens/t2/TripPrefsT2.tsx**

- زرّ: يفعل: toggle(option.key)
- خانة: يفعل: setNote(event.target.value)

**screens/t2/UnconfirmedT2.tsx**

- زرّ: أعد المحاولة
- زرّ: لاحقاً
- خانة: يفعل: { setError(null); setChanging(item); }
- زرّ: ابقَ في الرئيسية / لاحقاً
- زرّ: ادفع الآن
- زرّ: سلّمتُه
- زرّ: سأدفع الآن
- زرّ: انسخ بيانات التحويل
- زرّ: غيّر طريقة الدفع
- زرّ: غيّر طريقة الدفع
- زرّ: أيقونة chevron_left — يفعل: (method === "card" ? setCard(true) : void pick(method))
- زرّ: إغلاق
- زرّ: أيقونة chevron_left + أيقونة error — يفعل: onOpen
- زرّ: تأكيدٌ ينتظرك

**screens/t2/WalletT2.tsx**

- زرّ: الشحن بالعملات الرقمية
- زرّ: شحن الرصيد
- زرّ: شحن ببطاقة TAXO
- زرّ: نقاطي
- زرّ: نقاط الهدايا
- زرّ: اشتراكي
- زرّ: باقاتي
- زرّ: تحويل لصديق
- زرّ: الإيصال
- زرّ: أكمل الدفع / يُفتح…
- زرّ: إلغاء
- زرّ: إدارة
- زرّ: شحن المحفظة بالبطاقة
- زرّ: افتراضية / البطاقات / لا بطاقة محفوظة
- زرّ: شحن المحفظة بالبطاقة
- زرّ: كليك

**screens/t2/WomenRideT2.tsx**

- زرّ: متابعة / نرسل طلبك…
- زرّ: إلغاء الطلب
- زرّ: يفعل: setChoice(option.value)
- زرّ: اطلبيها بأي كابتن
- زرّ: ألغي الحجز

**screens/t2/WomenServiceT2.tsx**

- زرّ: حسناً
- خانة: نخاطبك بصيغة
- زرّ: تأكيد / نحفظ…
- زرّ: ليس الآن
- زرّ: الخدمة النسائية / الخدمة النسائية — {0} / تُعرض على من أعلنت أنها أنثى
- زرّ: سجّلنا اهتمامكِ — نُخبركِ حين تبدأ / طلبُ كابتنة… قريباً / قريباً
- زرّ: سجّلي اهتمامي / نحفظ…
- زرّ: ليس الآن
- زرّ: حسناً
- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/account`
- زرّ: إيقاف الخدمة — أقبل أي كابتن / نحفظ…
- زرّ: تفعيل الخدمة النسائية / نحفظ…
- زرّ: إعلان الجنس

**taxo2/Auth.tsx**

- زرّ: رجوع
- زرّ: رجوع
- زرّ: الدولة: {0}، +{1} — غيّرها
- زرّ: إغلاق
- خانة: ابحث عن دولتك
- زرّ: قريباً / متوقفة
- نموذج: أعلمني فور الإطلاق / تعذّر الحفظ — حاول مجدّداً / رقم هاتفك
- خانة: رقم هاتفك
- زرّ: إخفاء كلمة المرور / إظهار كلمة المرور
- زرّ: أيقونة check_circle — يفعل: onChange(option.value)
- زرّ: قرأتُ ووافقتُ على {0}
- زرّ: يفعل: setOpen(open === doc.id ? null : doc.id)
- زرّ: رمز التحقق
- خانة: رمز التحقق
- زرّ: حذف
- زرّ: يفعل: onDigit(key)
- زرّ: أضف صورتك الشخصية / غيّر الصورة الشخصية
- خانة: أيقونة person + أيقونة photo_camera — يفعل: { onPick(event.target.files?.[0] ?? null); event.target.valu
- زرّ: اختر التاريخ
- خانة: أيقونة calendar_month + أيقونة expand_more — يفعل: onChange(event.target.value)
- خانة: رقم اللوحة — الجزء {0} من {1}
- زرّ: ابدأ التسجيل
- زرّ: لدي حساب بالفعل

**taxo2/DateField.tsx**

- زرّ: يفعل: open
- خانة: يفعل: onChange(event.target.value)

**taxo2/FloatBar.tsx**

- زرّ: يفعل: pick(i)

**taxo2/ThemePicker.tsx**

- زرّ: يفعل: onChange(option.value)

**taxo2/W1.tsx**

- زرّ: تجربة كضيف
- زرّ: لديّ حساب — دخول
- زرّ: يفعل: onCreate
- زرّ: تسجيل الدخول
- زرّ: تجربة كضيف — بلا رقمٍ ولا حساب
- زرّ: الشروط
- زرّ: سياسة الخصوصية

### رسائلُ الأخطاء المكتوبةُ في التطبيق

- أعد إرسال الرمز أولاً
- أعد الاستعلام
- أعد الطلب
- أعد المحاولة
- الشبكةُ ضعيفة…
- انتهت الرحلة
- انتهت الرحلة، فلا اتصال الآن.
- انتهت الرحلة، وأُغلقت المحادثة.
- انتهت الصلاحية
- انتهت المكالمة
- انتهت المكالمة · {0}
- انتهت صلاحية السعر — اختر الوجهة مرة أخرى
- انتهت مهلة الرفع — أعد المحاولة
- انقطع اتصال الكابتن
- تعذّر إتمام الشحن
- تعذّر إثبات الرقم
- تعذّر إرسال البقشيش
- تعذّر إرسال البلاغ — أعد المحاولة.
- تعذّر إرسال التقييم
- تعذّر إرسال التنبيه — اتّصل بالطوارئ مباشرة
- تعذّر إرسال الجواب
- تعذّر إرسال الطلب
- تعذّر إرسال الطلب — أعد المحاولة
- تعذّر إرسال رمز التحقق
- تعذّر إرسالُ الملاحظة — أعد المحاولة
- تعذّر إلغاء الرحلة
- تعذّر إلغاء الطلب
- تعذّر إنشاء رابط التتبّع
- تعذّر إنهاء الجلسات — أعد المحاولة
- تعذّر استعمال البطاقة — أعد المحاولة
- تعذّر الإرسال — تحقّق من الاتصال وأعد المحاولة.
- تعذّر الإرسال — حاول ثانية
- تعذّر الإرسال — حاولي ثانية
- تعذّر الإرسال، حاول ثانيةً
- تعذّر الإلغاء
- تعذّر الإلغاء — حاول ثانية
- تعذّر الإلغاء — حاولي ثانية
- تعذّر الاتصال بالخادم
- تعذّر الاتصال بالخادم — أعد المحاولة
- تعذّر الاتصال، الشبكةُ ضعيفة.
- تعذّر الاستعلام
- تعذّر الاستعلام عن حال الدفع
- تعذّر الاشتراك — حاول ثانية
- تعذّر الانتقال
- تعذّر التأكيد — تحقّق من الاتصال ثم اضغط «تأكيد» مرة أخرى
- تعذّر التحديد
- تعذّر التحقق من الرمز
- تعذّر التحميل
- تعذّر التسجيل — أعيدي المحاولة
- تعذّر التنفيذ
- تعذّر الحجز — حاول ثانية
- تعذّر الحفظ
- تعذّر الحفظ — أعد المحاولة
- تعذّر الحفظ — تحقّق من الاتصال وأعد المحاولة.
- تعذّر الحفظ — حاول مجدّداً
- تعذّر الدخول بالبصمة
- تعذّر الدخول — أعد المحاولة
- تعذّر الردّ — تحقّق من الاتصال.
- تعذّر السؤال عن الدفعة — أعد المحاولة
- تعذّر العثور على الحساب
- تعذّر الوصول — نعيد المحاولة
- تعذّر بدء التجربة — تحقّق من الاتصال وأعد المحاولة
- تعذّر بدءُ المكالمة — تحقّق من الاتصال.
- تعذّر تبديل طريقة الدفع
- تعذّر تثبيت الحجز
- تعذّر تثبيتُ السعر
- تعذّر تجديدُ الدخول بالبصمة
- تعذّر تجهيز الفاتورة — أعد المحاولة
- تعذّر تحديد موقعك — ابحث عن العنوان أو اختره من أماكنك.
- تعذّر تحميل المساعدة
- تعذّر تحميل قائمة المدن — تحقّق من الاتصال.
- تعذّر تحميلُ أماكنك المحفوظة
- تعذّر تحميلُ العروض
- تعذّر تحميلُ ملاحظاتك — أعد المحاولة
- تعذّر تسجيل الإقرار
- تعذّر تسجيل الجهاز للإشعارات
- تعذّر تعديل التفضيل
- تعذّر تغيير طريقة الدفع
- تعذّر تفعيل الدخول بالبصمة
- تعذّر تفعيل الدخول بالبصمة — أعد المحاولة
- تعذّر تنفيذ الإجراء
- تعذّر تنفيذ التحويل
- تعذّر تنفيذ الدفع
- تعذّر حذف الصورة
- تعذّر حساب التحويل
- تعذّر حساب السعر
- تعذّر حساب السعر الجديد — حاول مرة أخرى
- تعذّر حفظ الإعداد
- تعذّر حفظ البريد — أعد المحاولة
- تعذّر حفظ التفضيل
- تعذّر حفظ الصورة
- تعذّر حفظ النغمة — حاول مرّةً أخرى.
- تعذّر حفظ بيان الجهاز في المخزن الآمن
- تعذّر حفظ رمز التجديد في المخزن الآمن
- تعذّر حفظ موافقتك — تحقّق من الاتصال وأعد المحاولة.
- تعذّر رفع التسجيل
- تعذّر رفع الملف — أعد المحاولة
- تعذّر سؤالُ الملحق عن البصمة
- تعذّر فتح الدفع بالبطاقة — أعد المحاولة
- تعذّر فتح المحادثة — تحقّق من الاتصال.
- تعذّر فتح صفحة الدفع — أعد المحاولة
- تعذّر فتحُ التطبيق.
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
- تعذّر قراءةُ ما ينتظرك
- تعذّر نسخ الرابط — انسخه من هنا: {0}
- تعذّرت إضافة الملف — أعد المحاولة
- تعذّرت المشاركة — جرّب مرة أخرى.
- تعذّرت قراءة الشروط — أغلق الورقة وأعد المحاولة.
- تعذّرت قراءة الصورة — اختر صورةً أخرى
- جرّب TAXO: اطلب رحلتك، واعرف السعر قبل أن تؤكّد، وتابع كابتنك على الخريطة.
- جرّب اسماً أقصر، أو اختر من أماكنك المحفوظة
- جرّب اسماً أقصر، أو حدّد الوجهة على الخريطة
- جرّب التبديل بين Wi-Fi وبيانات الهاتف
- حدث خطأ في هذه الشاشة
- غير متاحة لك
- لا اتصال بالإنترنت
- لا يمكن التراجع بعد الإرسال — راجعِ الاسمَ لا الرقم وحدَه.
- لا يمكن الدفعُ ببطاقةٍ بنكيّة هنا، ولا تطلب الصفحةُ صورةَ هويّة — تحتاج محفظةً رقميّةً فيها رصيد.
- لا يمكن حذف الحساب الآن
- لا يمكن طلبُ رحلةٍ جديدةٍ حتى يُحسم دفعُ هذه الرحلة
- لم تتمّ الدفعة
- لم تدفع شيئاً بعد — يُلغى حجزُ السيارة وتعود متاحةً لغيرك.
- لم تستبدل هديةً بعد.
- لم تصل الحوالة بعد — أعد المحاولة بعد لحظات.
- لم تكتمل العملية
- لم توافق على هذه الوثيقة من قبل.
- لم تُحفظ التفضيلات — حاول مرّةً أخرى.
- لم تُدفع
- لم نتأكّد من دفعتك بعد. إن خُصم المبلغ فسيُضاف وحدَه حين يصل التأكيد — ويمكنك أن تدفع من جديد الآن.
- لم نتمكن من تحديد موقعك الحالي. تأكد أن زر الموقع (GPS) مفعّل في هاتفك، ثم اضغط تحديث الموقع
- لم نجد كابتناً
- لم نجد كابتناً متاحاً
- لم نجد كابتناً من الذكور
- لم نجد كابتنة متاحة
- لم نجد هذا المكان
- لم نطلب رحلتك — خدمةُ الكابتنات متوقّفةٌ الآن
- لم يؤكّد الكابتنُ استلامَ المبلغ
- لم يبدأ بعد
- لم يحسمها المزود بعد. لا نعدّها مدفوعةً ولا ساقطة — أعد الاستعلام بعد لحظات.
- لم يسجّل أحدٌ برمزك بعد
- لم يشترِ اشتراكاً بعد
- لم يصل الجواب بعد
- لم يقبل أحدٌ دعوتك بعد
- لم يقبل أي كابتن الطلب — حاول مرة أخرى
- لم يقبل المشغِّلُ الطلب — أضفها من قائمة الودجات في هاتفك
- لم يقع شيءٌ على حسابك أو رحلتك — المشكلة في العرض وحده. أعد المحاولة، وإن تكررت أبلغ الدعم.
- لم يكتمل دفعُ هذه الرحلة — ادفعها بالطريقة التي تناسبك.
- لم يُجب
- لم يُخصم منك شيء — حاول مرّةً أخرى أو اختر طريقةً أخرى.
- لم يُخصم منك شيء.
- لم يُعلَن جنسٌ في حسابك
- لم يُنفَّذ
- لم يُنفَّذ — كنتَ في رحلةٍ حينها

**وأكوادٌ يعاملها باسمها**: `call_not_active` · `call_not_ringing` · `call_recording_refused` · `call_window_closed` · `chat_closed` · `cliq` · `first_ride_unavailable` · `gender_mismatch` · `handoff_add_role` · `handoff_blocked_by_active_work` · `insufficient_balance` · `invalid_otp` · `moonpay_rider` · `network_offline` · `payment_email_required` · `payment_gateway_down` · `phone_has_other_role` · `rate_limited` · `role_can_be_added` · `server_down` · `unconfirmed_payment_blocked` · `whop_rider_card` · `women_service_unavailable`

### أبوابُ الخادم (165)

- `BLOB /auth/me/photo`
- `BLOB /payment-requests/methods/{}/qr`
- `GET /account/deletion`
- `GET /account/policies/pending?app={}`
- `GET /airports`
- `GET /auth/me`
- `GET /auth/method`
- `GET /auth/test-markets`
- `GET /calls/{}`
- `GET /catalog/cities/locate?country={}&lat={}&lng={}`
- `GET /catalog/cities?country={}`
- `GET /config`
- `GET /drivers/nearby`
- `GET /feedback/mine`
- `GET /gift-points/history`
- `GET /gift-points/me?role={}`
- `GET /gift-points/orders`
- `GET /gift-points/orders/{}/code`
- `GET /gift-points/store?role={}`
- `GET /intercity/bookings`
- `GET /intercity/trips`
- `GET /loyalty/me`
- `GET /map-places`
- `GET /map-places/search`
- `GET /me/bookings`
- `GET /me/cashback`
- `GET /me/commutes`
- `GET /me/notification-preferences`
- `GET /me/notifications/unread-count`
- `GET /me/notifications?limit={}&offset={}`
- `GET /me/places`
- `GET /me/referrals`
- `GET /payment-requests/me`
- `GET /payment-requests/methods`
- `GET /payments/card/orders/{}`
- `GET /payments/cards`
- `GET /payments/me/unconfirmed`
- `GET /pickup/suggestion`
- `GET /places/search`
- `GET /public/app-version`
- `GET /public/policies/required?country_code={}&app=rider`
- `GET /public/site`
- `GET /public/track/{}`
- `GET /rating-prompt/me`
- `GET /rider-offers`
- `GET /rider-offers/ride/{}`
- `GET /rider-packages/me`
- `GET /rider-plans`
- `GET /rides/eta`
- `GET /rides/first-ride`
- `GET /rides/me`
- `GET /rides/me/active?side=rider`
- `GET /rides/me/summary`
- `GET /rides/{}`
- `GET /rides/{}/approach`
- `GET /rides/{}/chat`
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
- `GET /support/contacts`
- `GET /support/tickets`
- `GET /support/tickets/{}`
- `GET /trip-preferences/me`
- `GET /wallet/me/topups`
- `GET /wallet/me/topups/cliq/{}`
- `GET /wallet/me/transactions?wallet=rider`
- `GET /wallet/me?wallet=rider`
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
- `POST /auth/register`
- `POST /auth/sessions/revoke-all`
- `POST /auth/signup-attempts`
- `POST /auth/test-markets/{}`
- `POST /calls/{}/answer`
- `POST /calls/{}/decline`
- `POST /calls/{}/end`
- `POST /calls/{}/recording-notice`
- `POST /calls/{}/signal`
- `POST /emergency`
- `POST /gift-points/orders/{}/charge`
- `POST /gift-points/redeem?role={}`
- `POST /guest/sessions`
- `POST /intercity/bookings`
- `POST /intercity/bookings/{}/cancel`
- `POST /loyalty/me/redeem`
- `POST /me/bookings`
- `POST /me/bookings/{}/any-captain`
- `POST /me/commutes`
- `POST /me/commutes/quote`
- `POST /me/commutes/{}/cancel`
- `POST /me/commutes/{}/suspend`
- `POST /me/notifications/read`
- `POST /me/places`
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
- `POST /support/tickets/{}/messages`
- `POST /taxo-cards/redeem`
- `POST /telemetry/errors`
- `POST /wallet/me/topups/card?wallet=rider`
- `POST /wallet/me/topups/cliq?wallet=rider`
- `POST /wallet/me/topups?wallet=rider`
- `POST /wallet/me/transfers`
- `PUT /account/city`
- `PUT /me/devices`
- `PUT /me/notification-preferences`
- `PUT /trip-preferences/me`

**الأحداثُ المباشرة**: `accepted` · `call_answered` · `call_ended` · `call_signal` · `chat_message` · `chat_read` · `cliq_confirmation_expired` · `completed` · `driver_location` · `incoming_call` · `no_driver_found` · `notice` · `offer_discount` · `ride_completed` · `taxo_card_topup`

**ما يُحفظ على الجهاز**: `taxo.accepted` · `taxo.access_token` · `taxo.add-role` · `taxo.approaching` · `taxo.arrived` · `taxo.auth.country` · `taxo.biometric.enabled` · `taxo.biometric.refresh` · `taxo.call` · `taxo.card` · `taxo.card_return_ride` · `taxo.chunk-retry` · `taxo.crash_reports` · `taxo.dest.history.` · `taxo.dest.seen.` · `taxo.device.secret` · `taxo.device_id` · `taxo.display.big` · `taxo.display.contrast` · `taxo.driver.access_token` · `taxo.driver.welcome.seen` · `taxo.ended` · `taxo.ended.s1_1` · `taxo.error_queue` · `taxo.general` · `taxo.general.beep` · `taxo.home` · `taxo.invite` · `taxo.invite.referrer-read` · `taxo.lang` · `taxo.map.traffic` · `taxo.outcome.closed` · `taxo.pay.open` · `taxo.pay.return` · `taxo.payment` · `taxo.payment.tone.s1_3` · `taxo.payment_preference` · `taxo.pending` · `taxo.pin` · `taxo.pink` · `taxo.pink.active` · `taxo.pink.notice` · `taxo.pks.home` · `taxo.redeem.code` · `taxo.refresh_token` · `taxo.remembered.login` · `taxo.review.asked` · `taxo.review.rides` · `taxo.ride` · `taxo.ride.live` · `taxo.rider.bubble` · `taxo.session.refresh` · `taxo.shell.build` · `taxo.shell.open_map` · `taxo.snow` · `taxo.sos.contact` · `taxo.sos.volume` · `taxo.sound` · `taxo.sound.notifications` · `taxo.source` · `taxo.splash.build` · `taxo.started` · `taxo.tajora.ly` · `taxo.test.market.auto` · `taxo.theme` · `taxo.tour.v1` · `taxo.update.country` · `taxo.update.play` · `taxo.update.snoozed_until` · `taxo.validation.rules` · `taxo.welcome.seen`

## تطبيق الكابتن (`driver-app`)

الشيفرة: 314 ملفّاً، 61542 سطراً، وCSS 13103 سطراً، والأصليّ 63 ملفّاً و8726 سطراً.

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

### مفاتيحُ الإدارة التي يقرؤها (92 من 139)

`cliq_enabled` · `card_enabled` · `withdrawal_payout_enabled` · `women_service_enabled` · `driver_map_nearby_enabled` · `vehicle_skins_enabled` · `gift_points_enabled` · `next_instruction_enabled` · `eta_enabled` · `driver_advances_enabled` · `driver_levels_enabled` · `airport_enabled` · `guaranteed_booking_enabled` · `rider_subscription_enabled` · `intercity_enabled` · `work_hours_enabled` · `unconfirmed_payments_enabled` · `trip_chat_enabled` · `ride_calls_enabled` · `map_places_enabled` · `payment_requests_enabled` · `nowpay_card_enabled` · `whop_card_enabled` · `moonpay_driver_enabled` · `polar_card_enabled` · `digistore24_card_enabled` · `digistore24_card_play_enabled` · `freemius_card_enabled` · `dpay_subscription_enabled` · `open_map_display` · `places_search_v2` · `icons_v2` · `permissions_center` · `notification_tones_enabled` · `quick_tile` · `home_widget` · `boot_resume` · `app_shortcuts` · `haptics` · `status_bubble` · `native_location` · `in_app_update` · `in_app_review` · `rate_prompt_rider` · `rate_prompt_captain` · `rich_notifications` · `display_accessibility` · `native_crash_reports` · `bubble_demand_heat` · `pickup_wait_timer` · `smart_destination` · `native_call_ui` · `bubble_offer_card` · `offer_tts` · `screen_secure` · `auto_night_keep_awake` · `motion_aware_location` · `ride_live_notification` · `ride_live_tracking` · `mock_location_report` · `root_report` · `volume_emergency` · `ride_widget` · `weak_network_retry` · `sms_autofill` · `voice_ride_phrase` · `last_ride_mode` · `map_open_places` · `map_place_suggestions` · `map_live_traffic` · `map_road_reports` · `bubble_radial_menu` · `bubble_online_toggle` · `bubble_today_card` · `driver_break` · `bubble_busy_area` · `bubble_last_ride` · `bubble_goal_ring` · `bubble_subscription_ring` · `bubble_ride_panel` · `quick_replies` · `bubble_wait_counter` · `bubble_road_report` · `bubble_sos` · `voice_offer_answer` · `rider_bubble` · `vehicle_inspection` · `driver_widgets_plus` · `rider_widgets_plus` · `home_cars` · `taxo_cards_enabled` · `taxo_cards_captain_sales`

### الأزرارُ والخاناتُ والمفاتيح


**App.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/`
- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/login`
- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/register/documents`
- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/`

**components/ActiveRide.tsx**

- زرّ: يفعل: openIn(mapTarget)
- زرّ: استئناف / نقطة توقف
- زرّ: يفعل: onArriveStop(stopAction.stop.id)
- زرّ: يفعل: waiting ? onResumeStop(waiting.id) : onAdvance() 
- زرّ: إلغاء الرحلة
- زرّ: يفعل: setReason(option)
- زرّ: تأكيد الإلغاء
- زرّ: تراجع

**components/CliqClaimView.tsx**

- زرّ: انسخ / انسخ حساب كليك / نُسخ
- زرّ: انسخ المرجع / نُسخ
- زرّ: تمّ الدفع

**components/CliqTransferSheet.tsx**

- زرّ: لم تصلني
- زرّ: وصلتني
- زرّ: لاحقاً — تبقى في تفاصيل الرحلة

**components/DemoBanner.tsx**

- زرّ: خروج

**components/DisplaySettings.tsx**

- زرّ: يفعل: onToggle
- زرّ: نص كبير
- زرّ: تباين عالٍ

**components/FollowUs.tsx**

- زرّ: يفعل: AppLauncher.openUrl({ url: link.url }).catch(() => window.op

**components/GiftShortcut.tsx**

- زرّ: نقاط الهدايا

**components/LocationHelpNotice.tsx**

- زرّ: جارٍ تحديد موقعك…
- زرّ: يفعل: (action.key === "location_services" ? openLocationServices()

**components/NotificationTones.tsx**

- زرّ: يفعل: pick(tone)
- زرّ: استمع إلى {0}

**components/OfferSheet.tsx**

- زرّ: قبول
- زرّ: رفض

**components/PermissionHint.tsx**

- زرّ: ليس الآن / متابعة
- زرّ: ليس الآن / متابعة
- زرّ: متابعة
- زرّ: ليس الآن

**components/PermissionNotice.tsx**

- زرّ: افتح الإعداد

**components/PhonePendingNotice.tsx**

- رابط: أكّده الآن ⇐ `CONFIRM_PATH`
- رابط: أكّده الآن ⇐ `CONFIRM_PATH`

**components/ProfilePhoto.tsx**

- زرّ: صورة الملف
- خانة: أيقونة add_photo_alternate + أيقونة delete — يفعل: { pick(e.target.files?.[0]); e.target.value = ""; }
- خانة: أيقونة add_photo_alternate + أيقونة delete — يفعل: { pick(e.target.files?.[0]); e.target.value = ""; }
- زرّ: اختيار من المعرض / التقاط صورة / تراجع
- زرّ: اختيار من المعرض / التقاط صورة / تراجع
- زرّ: التقاط صورة
- زرّ: اختيار من المعرض
- زرّ: تعديل
- زرّ: نعم، احذفها
- زرّ: تراجع
- زرّ: حذف
- زرّ: يفعل: onPointerDown
- خانة: التكبير
- زرّ: جارٍ الحفظ… / حفظ
- زرّ: إلغاء

**components/PushNotices.tsx**

- زرّ: إغلاق

**components/RateCard.tsx**

- زرّ: إغلاق
- زرّ: قيّم الآن
- زرّ: لاحقاً
- زرّ: لا تُظهرها مجدداً

**components/StaleShellNotice.tsx**

- زرّ: إغلاق

**components/TripInvoiceButton.tsx**

- زرّ: يفعل: download()
- زرّ: أيقونة receipt_long — يفعل: download()

**components/WelcomeSheet.tsx**

- زرّ: يفعل: dismiss

**components/WithdrawSheet.tsx**

- زرّ: ، ورصيدك / أو اكتب مبلغاً / إرسال الطلب
- زرّ: ، ورصيدك / أو اكتب مبلغاً / إرسال الطلب
- خانة: أيقونة error + أيقونة info — يفعل: setAmount(cleanAmount(event.target.value, currencyDecimals(w
- زرّ: يفعل: { setMethod(key); setAccount(""); }
- خانة: يفعل: setAccount(event.target.value)
- خانة: يفعل: setHolder(event.target.value)
- خانة: يفعل: setAlias(event.target.value)
- زرّ: إرسال الطلب
- زرّ: يفعل: onPick(value)

**components/WomenModeNotice.tsx**

- زرّ: إغلاق

**components/city/CityField.tsx**

- زرّ: أعد المحاولة
- زرّ: اختر مدينتك / جارٍ تحميل المدن… / نحدّد مدينتك من موقعك…
- زرّ: إغلاق
- خانة: ابحث عن مدينتك
- زرّ: أيقونة check — يفعل: onPick(city.id)
- خانة: يفعل: pick(cityId)

**components/home/CaptainHome.tsx**

- زرّ: غير متصل / متصل
- زرّ: الإشعارات
- زرّ: تبديل المظهر
- زرّ: يفعل: onToggleOnline
- زرّ: جدّد
- زرّ: يفعل: navigate("/account/vehicle")

**components/home/MapCard.tsx**

- زرّ: توسيع
- زرّ: إغلاق الخريطة

**components/home/PromoBanners.tsx**

- زرّ: يفعل: openable ? () => open(only) : undefined
- زرّ: لافتة {0}
- زرّ: يفعل: onPointerDown
- زرّ: يفعل: openable ? () => open(slide) : undefined

**components/home/ServiceTiles.tsx**

- زرّ: جديد / قريباً

**components/map/MapView.tsx**

- زرّ: يفعل: cycle
- زرّ: يفعل: cycle

**components/map/RoadReportButton.tsx**

- زرّ: يفعل: send(kind)
- زرّ: بلّغ عن الطريق

**components/ride/EmergencyT2.tsx**

- زرّ: طوارئ
- زرّ: نبّه فريق TAXO الآن / يُرسل…
- رابط: اتّصل بالطوارئ ⇐ ``tel:${number}``

**components/ride/RiderAvatar.tsx**

- زرّ: صورة الراكب
- زرّ: إغلاق / بلّغ عن هذه الصورة / تأكيد البلاغ
- زرّ: إغلاق / بلّغ عن هذه الصورة / تأكيد البلاغ
- زرّ: تأكيد البلاغ
- زرّ: تراجع
- زرّ: بلّغ عن هذه الصورة
- زرّ: إغلاق

**components/skins/BuyConfirmSheet.tsx**

- زرّ: السعر / تأكيد شراء / تراجع
- زرّ: السعر / تأكيد شراء / تراجع
- زرّ: خصم من المحفظة
- زرّ: تراجع

**components/skins/CelebrationSheet.tsx**

- زرّ: فعّلها الآن
- زرّ: افتح مركباتي

**components/skins/FounderGiftCard.tsx**

- زرّ: يفعل: setPicked(item.skin_id)
- زرّ: رائع
- زرّ: مركباتي
- زرّ: استلم سيّارتك
- زرّ: لاحقاً

**components/skins/GiftCardSheet.tsx**

- زرّ: ركّبه الآن
- زرّ: استلم

**components/skins/SkinCard.tsx**

- زرّ: اقتنوها / في كراجك / قريباً للبيع

**components/skins/SkinDetailSheet.tsx**

- زرّ: إغلاق / شراء بـ / فعّلها
- زرّ: إغلاق / شراء بـ / فعّلها
- زرّ: فعّلها / مفعَّلة الآن
- زرّ: شراء بـ
- زرّ: إغلاق

**components/t2/AddWidgetCard.tsx**

- زرّ: أضف ودجت TAXO لشاشتك
- زرّ: أضف
- زرّ: إغلاق

**components/t2/BecomeButton.tsx**

- زرّ: أيقونة arrow_back + أيقونة person — يفعل: become.press()

**components/t2/BubbleSettingsT2.tsx**

- زرّ: يفعل: onPick(option.value)
- زرّ: يفعل: onToggle
- زرّ: التصاق بالحافة
- خانة: هدف اليوم
- زرّ: قبول ورفض بالصوت

**components/t2/CliqAliasCard.tsx**

- زرّ: أضف
- زرّ: ليس الآن

**components/t2/DocumentRow.tsx**

- زرّ: {0}٪ / أعد الرفع / قيد المراجعة

**components/t2/PolicyConsentT2.tsx**

- زرّ: يفعل: { const current = checked ? docs.map((doc) => doc.id) : acce

**components/t2/RegisterTop.tsx**

- زرّ: رجوع

**components/t2/TestMarket.tsx**

- زرّ: حسابُ تجربة — تصل كلَّ سوقٍ ولو كان مغلقاً، ورصيدُه «رصيد تجريبي» لا يغادر المنصّة

**components/t2/VerifyCode.tsx**

- زرّ: تعديل الرقم
- نموذج: إعادة إرسال الرمز / إعادة الإرسال خلال / جارٍ إرسال الرمز…
- خانة: أيقونة refresh — يفعل: setCode
- زرّ: إعادة إرسال الرمز
- زرّ: يفعل: send(fallback)

**components/ui/ErrorBoundary.tsx**

- زرّ: أعد المحاولة
- زرّ: العودة للرئيسية
- زرّ: أرسل تقريراً
- خانة: ماذا كنت تفعل حين توقفت الشاشة؟
- زرّ: إرسال / يُرسل…

**components/ui/LoadFailed.tsx**

- زرّ: أعد المحاولة

**components/vehicle/VehiclePickers.tsx**

- زرّ: أيقونة expand_more — يفعل: onOpen
- زرّ: إغلاق
- خانة: أيقونة search — يفعل: onQuery(event.target.value)
- زرّ: أيقونة check — يفعل: onPick(primary(row))
- زرّ: استعمل «{name}»
- زرّ: يفعل: jump(letter)
- زرّ: يفعل: { close(); onChange(year); }

**components/welcome/Welcome.tsx**

- زرّ: إعادة المحاولة

**lib/app-tour.tsx**

- زرّ: تخطٍّ
- زرّ: السابق
- زرّ: ابدأ / التالي

**lib/pay-return.tsx**

- رابط: افتح تطبيق TAXO ⇐ `open`

**lib/reconsent-gate.tsx**

- زرّ: إخفاء النص الكامل / اقرأ النص الكامل
- زرّ: أوافق
- زرّ: لا أوافق — تسجيل الخروج

**lib/sofizpay-cvv.tsx**

- زرّ: ؟ / أين أجد CVV2؟
- زرّ: لا تظهر صفحة الدفع؟ افتحها كاملةً
- زرّ: 3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف. / أين أجد CVV2؟ / فهمت
- زرّ: 3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف. / أين أجد CVV2؟ / فهمت
- زرّ: فهمت

**lib/update-gate.tsx**

- رابط: تحديث ⇐ `verdict.download_url ?? "#"`
- رابط: حدّث الآن ⇐ `verdict.download_url ?? "#"`
- زرّ: لاحقاً

**screens/Account.tsx**

- زرّ: كابتن مؤسِّس
- زرّ: البطاقة والشهادة وملصق السيارة / بطاقة المؤسِّس
- زرّ: الاشتراك
- زرّ: المهامُّ والمكافآت
- زرّ: مهامّي ومستواي
- زرّ: ادعُ واربح
- زرّ: المركبة والمستندات
- زرّ: مركباتي
- زرّ: البطاقات المحفوظة
- زرّ: المستحقّات
- زرّ: حصّالتي
- زرّ: بيع بطاقات TAXO
- زرّ: السلفة
- زرّ: الإعدادات
- زرّ: أذونات الجهاز
- زرّ: سياسة الخصوصية / شروط الاستخدام
- زرّ: حول التطبيق والتراخيص
- زرّ: طلباتي
- زرّ: تواصل معنا على واتساب
- زرّ: أرسل ملاحظة
- زرّ: قيّم التطبيق
- زرّ: شاركنا ملاحظاتك
- زرّ: حذف الحساب
- زرّ: تسجيل الخروج
- زرّ: إنهاء كل الجلسات
- زرّ: إنهاء كل الجلسات / تخرج من حسابك على كلِّ جهازٍ دخلتَ منه — وهذا منها — ولا تصل إشعاراتُ حسابك ولا طلباتُ الرح
- زرّ: إنهاء كل الجلسات / تخرج من حسابك على كلِّ جهازٍ دخلتَ منه — وهذا منها — ولا تصل إشعاراتُ حسابك ولا طلباتُ الرح
- زرّ: إنهاء كل الجلسات
- زرّ: رجوع
- زرّ: أيقونة chevron_left — يفعل: onClick

**screens/Advances.tsx**

- زرّ: رجوع
- زرّ: سدّد الباقي من المحفظة
- خانة: أيقونة error — يفعل: setAmount(event.target.value)
- زرّ: اطلب السلفة
- زرّ: ، ويبقى لك منها {0} {1} على الأقل. / أوافق — اطلب السلفة / المبلغ
- زرّ: ، ويبقى لك منها {0} {1} على الأقل. / أوافق — اطلب السلفة / المبلغ
- زرّ: أوافق — اطلب السلفة
- زرّ: رجوع

**screens/CardReturn.tsx**

- زرّ: إلى الاشتراك
- زرّ: أعد الاستعلام

**screens/Cards.tsx**

- زرّ: رجوع
- زرّ: اجعلها افتراضية
- زرّ: حذف / حذف البطاقة •••• {0}

**screens/CityAsk.tsx**

- خانة: يفعل: setCity
- زرّ: حفظ / لحظة…
- زرّ: لاحقاً

**screens/CliqSubscription.tsx**

- زرّ: رجوع

**screens/Collect.tsx**

- زرّ: إنهاء / استلمت المبلغ كاش / وصلتني الحوالة

**screens/Debt.tsx**

- زرّ: الدفع بالعملات الرقمية
- زرّ: رجوع
- زرّ: سدّد كلَّه
- خانة: أيقونة error — يفعل: setAmount(event.target.value)
- زرّ: الدفع بالبطاقة المصرفية
- زرّ: جارٍ… / سدّد الآن / سدّد بكليك
- زرّ: الدفع بالبطاقة المصرفية
- زرّ: افتح التفاصيل

**screens/DebtCliq.tsx**

- زرّ: رجوع

**screens/DeleteAccount.tsx**

- زرّ: رجوع
- خانة: أيقونة delete + أيقونة error — يفعل: setTyped(event.target.value)
- زرّ: يفعل: setStep(hasBalance ? "balance" : "confirm")
- زرّ: يفعل: setStep("confirm")
- زرّ: يفعل: confirm()
- زرّ: يفعل: goBack()

**screens/Dispute.tsx**

- زرّ: رجوع
- زرّ: يفعل: setReason(option)
- خانة: أضف تفصيلاً يساعد الإدارة…
- زرّ: إرسال النزاع

**screens/Earnings.tsx**

- زرّ: رجوع
- زرّ: يفعل: setPeriod(key)

**screens/Garage.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/account`
- زرّ: رجوع
- زرّ: متجر المركبات / مركباتٌ مميزةٌ ونادرةٌ وأسطورية
- زرّ: اشترك / بلا اشتراكٍ ساري لا تصلك طلبات ولا يراك أحد. اشترك لتستقبل الطلبات. / مركبتك لا تظهر على الخريطة
- زرّ: في كراجك / مفعّلة

**screens/Home.tsx**

- زرّ: أستقبل ركاباً: / تغيير

**screens/Login.tsx**

- زرّ: رجوع
- زرّ: أضف ملفّ الكابتن إلى حسابي
- نموذج: أرسل رمز الدخول / أضف ملفّ الكابتن إلى حسابي / الدخول بحساب آخر
- خانة: يفعل: dialCode === null ? undefined : setPhone(toNational(event.ta
- زرّ: أضف ملفّ الكابتن إلى حسابي
- زرّ: الدخول بـ{0} / لحظة…
- زرّ: الدخول بحساب آخر
- زرّ: سجّل بياناتك، ثم مركبتك ووثائقك. / كابتن جديد؟

**screens/Missions.tsx**

- زرّ: رجوع

**screens/Pending.tsx**

- زرّ: أعد رفع المستندات / أكمِل ما ينقص
- زرّ: تسجيل الخروج

**screens/Permissions.tsx**

- زرّ: رجوع
- زرّ: تفعيل
- زرّ: تفعيل
- زرّ: افتح صفحة التشغيل التلقائي
- خانة: نوع الهاتف

**screens/PermissionsIntro.tsx**

- زرّ: فتح الإعدادات
- زرّ: لاحقاً / ليس الآن

**screens/RateRider.tsx**

- زرّ: {0} نجوم
- زرّ: إرسال
- زرّ: تخطي

**screens/Referrals.tsx**

- زرّ: رجوع
- زرّ: شارك الرابط
- زرّ: انسخ / نُسخ
- زرّ: نزّل PDF
- زرّ: نزّل صورة

**screens/Register.tsx**

- نموذج: الاسم الكامل / البريد الإلكتروني (اختياري) / التالي
- خانة: الاسم الكامل
- خانة: البريد الإلكتروني (اختياري)
- خانة: يفعل: setBirth
- خانة: يفعل: setCity
- خانة: رمز الدعوة (اختياري)
- مفتاح: أيقونة error — يفعل: setAgreed
- زرّ: تسجيل الدخول
- نموذج: ادخل بحسابي / رقم الهاتف / لحظة…
- زرّ: ادخل بحسابي
- خانة: يفعل: dialCode === null ? undefined : setPhone(toNational(event.ta
- رابط: ادخل ⇐ `/login`

**screens/RegisterDocuments.tsx**

- زرّ: أعد رفع «
- زرّ: إلغاء
- خانة: تنتهي في — {0}
- خانة: يفعل: { void pick(doc, event.target.files?.[0]); event.target.valu
- نموذج: التالي / الصانع / الطراز
- خانة: يفعل: { // **طرازُ شركةٍ أخرى لا يبقى** — كان يُرسل «كيا كامري» if
- خانة: يفعل: setModel
- خانة: يفعل: setYear
- خانة: مثال: أبيض
- خانة: يفعل: setPlate
- خانة: يفعل: setAlias(event.target.value)
- زرّ: إرسال للمراجعة / لحظة…

**screens/RestoreAccount.tsx**

- زرّ: أيقونة south_west — يفعل: navigate("/wallet")
- زرّ: يفعل: restore()
- زرّ: يفعل: signOut()

**screens/RideDetails.tsx**

- زرّ: رجوع
- زرّ: رجوع
- زرّ: شكوى على هذه الرحلة
- زرّ: استلمت المبلغ كاش
- زرّ: لم تصلني
- زرّ: وصلتني

**screens/Rides.tsx**

- زرّ: رجوع
- زرّ: عرض المزيد
- زرّ: استلمتَ المبلغ كاش؟ أكّد استلامه / الوجهة / بانتظار تأكيدك

**screens/Settings.tsx**

- زرّ: رجوع
- زرّ: الدخول بـ{0}
- زرّ: أصوات التطبيق
- زرّ: أصوات الرحلة والإشعارات
- زرّ: نغمة الطلب الوارد
- زرّ: إرسال تقارير الأعطال
- زرّ: إشعارات العروض والحملات / إطفاؤها لا يمنع إشعارات الطلبات والرحلات إطلاقاً
- زرّ: المظهر / ليلي / نهاري
- زرّ: السِمة الوردية / هوية خدمة التوصيل النسائي. أطفئيها متى شئتِ — الشاشة يراها من حولك.
- زرّ: يفعل: savePreference(option.value)
- خانة: يفعل: setAlias(event.target.value)
- زرّ: حفظ
- زرّ: يفعل: onToggle

**screens/SkinStore.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/account`
- زرّ: رجوع

**screens/Subscription.tsx**

- زرّ: رجوع
- زرّ: التجديد التلقائي / يُخصم ثمنُ خطتك من محفظتك قبل الانتهاء بيوم. لا يقع بلا رصيدٍ كافٍ، ونُخبرك إن تعذّر.
- زرّ: » من قبل / استفدتَ من « / خطتك الحالية
- زرّ: الدفع بالعملات الرقمية
- زرّ: اشحن الفرق {0} {1} / الدفع بالبطاقة المصرفية / الدفع بالبطاقة غير متاح بعد — لم يُفعَّل عقد المزوّد.
- زرّ: اشحن الفرق {0} {1} / الدفع بالبطاقة المصرفية / الدفع بالبطاقة غير متاح بعد — لم يُفعَّل عقد المزوّد.
- زرّ: اشحن الفرق {0} {1}
- زرّ: الدفع بالبطاقة المصرفية
- زرّ: من رصيد الاشتراك ({0})
- زرّ: خصم من المحفظة
- زرّ: الدفع بالبطاقة المصرفية
- زرّ: الدفع ببطاقة
- زرّ: الدفع بتحويلٍ أو نقداً
- زرّ: الدفع بكليك
- زرّ: تراجع

**screens/Vehicle.tsx**

- زرّ: رجوع
- زرّ: تعديل بيانات المركبة
- خانة: يفعل: { const file = event.target.files?.[0]; if (file) onPick(fil
- زرّ: ارفع صورة / استبدال الملف
- خانة: يفعل: setForm((current) => ({ ...current, [key]: event.target.valu
- خانة: يفعل: setForm((current) => ({ ...current, make: next, model: next 
- خانة: يفعل: setForm((current) => ({ ...current, model: next }))
- خانة: يفعل: setForm((current) => ({ ...current, year: next }))
- زرّ: حفظ
- زرّ: إلغاء

**screens/Wallet.tsx**

- زرّ: أرباحي
- زرّ: طلبات السحب
- زرّ: طلب سحب
- زرّ: عرض المزيد

**screens/Withdrawals.tsx**

- زرّ: رجوع
- زرّ: عرض المزيد

**screens/t2/CaptainCardsT2.tsx**

- زرّ: رجوع
- زرّ: تم
- زرّ: تدفع {0} {1}
- خانة: يفعل: setQuantity(Number(event.target.value.replace(/[^0-9]/g, "")
- زرّ: اشترِ البطاقات / جارٍ…
- زرّ: افتح للبيع

**screens/t2/CardPassT2.tsx**

- زرّ: رجوع
- زرّ: دخول
- زرّ: يفعل: setChosenId(plan.id)
- زرّ: اختر الباقة / تابع إلى صفحة البطاقة / جارٍ…

**screens/t2/CardPayT2.tsx**

- زرّ: رجوع
- زرّ: تابع إلى صفحة البطاقة / تابع إلى صفحة الدفع / جارٍ…
- زرّ: تراجع
- زرّ: الشروط والسياسات

**screens/t2/CardRedeemT2.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/wallet/card`
- زرّ: رجوع
- زرّ: إلى المحفظة
- خانة: أيقونة error + أيقونة qr_code_scanner — يفعل: setCode(grouped(event.target.value))
- زرّ: اشحن / يُشحن…
- خانة: أيقونة qr_code_scanner — يفعل: async (event) => { const file = event.target.files?.[0]; eve

**screens/t2/CollectT2.tsx**

- زرّ: {0} نجوم
- خانة: ملاحظة للدعم (اختياري)
- زرّ: أرسل البلاغ للدعم
- زرّ: لم أستلم المبلغ
- زرّ: إرسال التقييم / إنهاء / تم الاستلام

**screens/t2/CommitmentT2.tsx**

- زرّ: حوّل {0} إلى رصيد اشتراك
- زرّ: إخفاء القواعد / القواعد

**screens/t2/CommsT2.tsx**

- زرّ: {0} غير مقروءة / رسالة
- زرّ: اتصال
- زرّ: إرسال / إغلاق / اتصال
- زرّ: إرسال / إغلاق / اتصال
- زرّ: إغلاق
- زرّ: اتصال
- نموذج: إرسال / اكتب رسالة… / الرسالة
- خانة: اكتب رسالة… / الرسالة
- زرّ: يفعل: press
- زرّ: أبلغ / أبلغ عن الرسالة / السبب
- زرّ: أبلغ / أبلغ عن الرسالة / السبب
- زرّ: تمّ
- زرّ: يفعل: setReason(option.value)
- خانة: سطرٌ يوضّح ما وقع (اختياريّ) / ملاحظة
- زرّ: أبلغ
- زرّ: تراجع
- زرّ: تصغير
- زرّ: إلغاء
- زرّ: متابعة
- زرّ: رفض
- زرّ: ردّ
- زرّ: كتم
- زرّ: مكبّر الصوت
- زرّ: إنهاء
- زرّ: رسالة
- زرّ: راسِله بدلاً من ذلك
- زرّ: أعد المحاولة
- زرّ: إغلاق
- زرّ: مسجَّلة
- زرّ: إنهاء

**screens/t2/CommutesT2.tsx**

- زرّ: رجوع
- زرّ: اعتذر عن المشوار / نرسل…
- زرّ: اعتمد المشوار / نرسل…

**screens/t2/DestinationSearchT2.tsx**

- زرّ: إغلاق
- خانة: ابحث عن وجهتك
- زرّ: امسح البحث
- زرّ: احذف من الأخيرة
- زرّ: أعد المحاولة
- زرّ: حدّد على الخريطة
- زرّ: يفعل: onChoose(row)

**screens/t2/FeedbackT2.tsx**

- زرّ: رجوع
- زرّ: أرسل ملاحظةً أخرى
- خانة: ما الذي حدث؟ ما الذي توقّعتَه؟ / ملاحظتك
- خانة: أيقونة add_photo_alternate — يفعل: { setShot(event.target.files?.[0] ?? null); event.target.val
- زرّ: أزل الصورة
- زرّ: أرفق صورة شاشة (اختياري)
- زرّ: أرسل / يُرسل… {0}٪

**screens/t2/ForOtherT2.tsx**

- رابط: اتصل بالراكب ⇐ ``tel:${ride.passenger_phone}``

**screens/t2/FounderT2.tsx**

- زرّ: رجوع
- زرّ: يفعل: goTo(i)
- زرّ: حفظ
- زرّ: مشاركة
- زرّ: اظهر في جدار المؤسّسين

**screens/t2/GiftPointsT2.tsx**

- زرّ: رجوع
- زرّ: أعد المحاولة
- زرّ: المتجر / نقاطي / هداياي
- زرّ: سجلّ النقاط
- زرّ: استبدل
- زرّ: نقطة
- زرّ: نقطة
- زرّ: يفعل: setOnly(chip.id)
- زرّ: إغلاق / الصورة مكبّرة
- زرّ: إغلاق
- زرّ: كبّر الصورة {0}
- زرّ: الصورة {0}
- زرّ: استبدل بـ{0}
- زرّ: تصفّح متجر الهدايا
- زرّ: افتح ادعُ واربح
- زرّ: تأكيد
- زرّ: رجوع
- زرّ: أظهر الرمز
- زرّ: اشحن محفظتي الآن
- زرّ: أرسلها هديةً لصديق

**screens/t2/GuaranteesT2.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/`
- زرّ: رجوع
- زرّ: اقبل الحجز / نرسل…
- زرّ: أكّد: في الطريق / نرسل…
- زرّ: اعتذر

**screens/t2/HomeT2.tsx**

- زرّ: الوضع الليلي / الوضع النهاري
- زرّ: الإشعارات
- زرّ: أستقبل ركاباً: / تغيير
- زرّ: إغلاق الخريطة / توسيع
- زرّ: طبقة الزحام
- زرّ: خريطة الطلب
- زرّ: ابحث عن وجهتك
- زرّ: أيقونة local_fire_department + أيقونة search — يفعل: toggleOnline
- زرّ: جدّد
- زرّ: أيقونة chevron_left — يفعل: navigate("/account/vehicle")
- زرّ: افتح في الملاحة
- زرّ: اجعلها وجهتي
- زرّ: إغلاق
- زرّ: {0}{1}، {2} / ، {0}
- زرّ: أيقونة chevron_left + أيقونة event_repeat — يفعل: onOpen
- زرّ: بين المدن
- زرّ: إلغاء وجهتي
- زرّ: أيقونة chevron_left — يفعل: onOpen
- زرّ: كل الخدمات

**screens/t2/HourlyT2.tsx**

- زرّ: استلمتُ

**screens/t2/IntercityT2.tsx**

- زرّ: رجوع
- زرّ: {0}: أقل
- زرّ: {0}: أكثر
- زرّ: إلى / للسيارة / للمقعد ·
- خانة: موعد الانطلاق
- خانة: المقاعد
- خانة: أقلُّ عددٍ أنطلق به
- زرّ: أعلن الرحلة / نرسل…
- زرّ: نعم، ألغِها
- زرّ: تراجع
- زرّ: انطلقتُ / نرسل…
- زرّ: ألغِ الرحلة
- زرّ: نرسل… / وصلتُ — أنهِ الرحلة
- رابط: اتصل بـ{0} ⇐ ``tel:${person.phone}``

**screens/t2/LaunchT2.tsx**

- زرّ: إغلاق
- زرّ: قرأتُ وأوافق

**screens/t2/LedgerT2.tsx**

- زرّ: رجوع
- زرّ: يفعل: setSide(key)
- زرّ: عرض المزيد

**screens/t2/LicensesT2.tsx**

- زرّ: رجوع
- زرّ: أيقونة chevron_left + أيقونة map — يفعل: openLegal(credit.url)

**screens/t2/NotificationsT2.tsx**

- زرّ: رجوع
- زرّ: قراءة الكل
- زرّ: غير مقروء
- زرّ: عرض المزيد

**screens/t2/OfferT2.tsx**

- خانة: عرضك في التفاوض
- زرّ: أرسل عرضي
- زرّ: اسحب عرضي / رفض
- زرّ: عرض آخر
- زرّ: قبول / قبول بسعره

**screens/t2/OffersT2.tsx**

- زرّ: رجوع
- زرّ: أوافق على الظهور في لك اليوم

**screens/t2/ParcelT2.tsx**

- رابط: اتصل بالمستلم / اتصل بمن يسلّمك الغرض ⇐ ``tel:${ride.recipient_phone}``
- زرّ: ارفض الطرد / ارفض الغرض
- زرّ: نعم، ارفض الطرد / نعم، ارفض الغرض
- زرّ: تراجع

**screens/t2/ParcelsT2.tsx**

- زرّ: رجوع
- زرّ: أحضر غرضي · / طرد

**screens/t2/PayDz.tsx**

- خانة: يفعل: setEmail(event.target.value)
- زرّ: احفظ وتابع الدفع
- زرّ: نسخ {0}
- زرّ: أعد المحاولة
- زرّ: ادفع بتحويل BaridiMob
- زرّ: الدعم

**screens/t2/PayRequestT2.tsx**

- زرّ: رجوع
- زرّ: إلى المحفظة
- زرّ: أكمل الدفع / يُفتح…
- زرّ: ألغِها
- زرّ: لديك بطاقة TAXO؟ أدخل رمزها
- زرّ: ادفع ثمّ يُضاف بعد المراجعة / بطاقة الذهبية أو CIB على صفحة {0} الآمنة — يُضاف فورَ تأكيده / بطاقة الذهبية أو 
- زرّ: نسخ الرقم
- زرّ: يفعل: setAmount(choice)
- خانة: أيقونة error — يفعل: setAmount(cleanAmount(event.target.value, currencyDecimals(c
- خانة: يفعل: setReference(event.target.value)
- خانة: يفعل: setTransferDate(event.target.value)
- خانة: يفعل: setReceipt(event.target.files?.[0] ?? null)
- زرّ: ادفع {0} عبر {1}
- زرّ: رجوع
- زرّ: أرسل للمراجعة / ادفع عبر {0} / يُرسل…
- رابط: أيقونة arrow_back + أيقونة confirmation_number ⇐ `/account/feedback`

**screens/t2/PayReturnT2.tsx**

- زرّ: رجوع
- زرّ: تحقّق الآن / يُسأل…
- زرّ: جارٍ… / لم أدفع — ألغِ هذه الدفعة
- زرّ: حاول مرّةً أخرى
- زرّ: إلى اشتراكي / إلى المحفظة
- رابط: أيقونة arrow_forward + أيقونة block ⇐ `/account/feedback`

**screens/t2/PendingT2.tsx**

- زرّ: عرض الباقات
- زرّ: أعد رفع «{0}»
- زرّ: أعد رفع المستندات / أكمِل ما ينقص
- زرّ: تسجيل الخروج

**screens/t2/PlansPreviewT2.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/subscription`
- زرّ: رجوع
- زرّ: أعد المحاولة

**screens/t2/RideT2.tsx**

- زرّ: فتح في الملاحة
- زرّ: فتح في الملاحة
- زرّ: استئناف / نقطة توقف
- زرّ: آخر رحلة ✓ — سأخرج من الاستقبال بعدها / هذه آخر رحلة
- زرّ: يفعل: onArriveStop(stopAction.stop.id)
- خانة: يفعل: setCode
- زرّ: يفعل: (waiting ? onResumeStop(waiting.id) : onAdvance(needsCode ? 
- زرّ: إلغاء الرحلة
- زرّ: يفعل: setReason(option)
- زرّ: تأكيد الإلغاء
- زرّ: تراجع
- خانة: رمز الرحلة
- زرّ: أيقونة arrow_back — يفعل: down

**screens/t2/SavingsT2.tsx**

- زرّ: رجوع
- زرّ: رجوع
- زرّ: جمّد
- زرّ: ليس الآن
- زرّ: بطاقة الأسبوع
- زرّ: جمّد
- زرّ: فكّ
- زرّ: حالة واتساب
- زرّ: أرشفة الهدف
- زرّ: هدف جديد
- زرّ: تمّ
- زرّ: أضف تذكيراً: زيت · فحص · ترخيص
- مفتاح: يفعل: run(async () => void (await setSavingsSuggestOff(!event.targ
- خانة: يفعل: setAmount(event.target.value.replace(/[^0-9.]/g, ""))
- زرّ: جمّد الآن / فكّ الآن
- خانة: يفعل: setName(event.target.value)
- زرّ: يفعل: setIcon(option)
- خانة: يفعل: setTarget(event.target.value.replace(/[^0-9.]/g, ""))
- زرّ: أضف الهدف
- زرّ: يفعل: setKind(option)
- خانة: الموعد
- زرّ: احفظ التذكير
- زرّ: إلغاء
- زرّ: شارك في حالة واتساب
- زرّ: إغلاق
- زرّ: احفظ الصورة بلقطة شاشة، ثم شاركها في حالة واتساب. / الصورة

**screens/t2/ServiceRouteT2.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `DRIVER_SERVICE_TARGETS[service] ?? "/services"`

**screens/t2/ServicesT2.tsx**

- زرّ: {0} — وثائق تحتاج انتباهك
- زرّ: يفعل: setNotice(tr("{0} — قريباً", { 0: tile.title }))
- زرّ: رجوع

**screens/t2/SettingsT2.tsx**

- زرّ: رنين الطلب حتى في الوضع الصامت
- زرّ: جرّب النغمة
- زرّ: استقبل طلبات {0} أيضاً
- زرّ: يفعل: onToggle
- زرّ: رجوع
- زرّ: قبول تلقائي للطلبات القريبة
- زرّ: طلبات المطار
- زرّ: يفعل: savePreference(option.value)
- زرّ: نغمة الطلب الوارد
- زرّ: انطق الطلب
- زرّ: تطبيق الملاحة
- زرّ: كما اليوم — يسألك الهاتف
- زرّ: صوت الإرشاد
- زرّ: أصوات التطبيق
- زرّ: أصوات الرحلة والإشعارات
- زرّ: إشعارات العروض والحملات
- خانة: المظهر
- زرّ: السِمة الوردية
- زرّ: اللغة
- خانة: اسم كليك المستعار
- زرّ: حفظ
- زرّ: الدخول بـ{0}
- زرّ: جولة في التطبيق
- زرّ: شارك التطبيق
- زرّ: إرسال تقارير الأعطال

**screens/t2/ShareFeedbackT2.tsx**

- زرّ: رجوع
- زرّ: يفعل: setKind(item.key)
- خانة: احكيلنا شو صار أو شو بتقترح…
- زرّ: أرسل / يُرسل…
- زرّ: ملاحظاتي
- زرّ: رجوع

**screens/t2/SkinStoreT2.tsx**

- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/account`
- زرّ: رجوع
- زرّ: التأثيرات / المركبات / قريباً
- زرّ: تفاصيل {0} / هكذا يراك الراكب
- زرّ: الكل / مملوكة
- زرّ: ركّبه الآن
- زرّ: فعّلها الآن
- زرّ: تصفّح المتجر
- زرّ: تفعيل
- زرّ: قريباً للبيع / مركَّب / مفعّلة
- زرّ: شراء
- زرّ: انزعه / ركّبه
- زرّ: شراء
- زرّ: تفعيل
- زرّ: مركباتي
- زرّ: شحن المحفظة

**screens/t2/SubscriptionCardT2.tsx**

- زرّ: اشتراكك دائم · سفير TAXO / اشتراكك ساري / اعرف الخطط
- زرّ: اشتراك TAXO / اشتغل وتعرف تكلفتك من أوّل الشهر / اعرف الخطط

**screens/t2/SubscriptionT2.tsx**

- زرّ: رجوع
- زرّ: اشترك في {0} / جدِّد {0}
- زرّ: التجديد التلقائي / يُخصم ثمنُ خطتك من محفظتك قبل الانتهاء بيوم. لا يقع بلا رصيدٍ كافٍ، ونُخبرك إن تعذّر.

**screens/t2/SupportT2.tsx**

- زرّ: رجوع
- خانة: يفعل: setBody(e.target.value)
- زرّ: أرسل
- زرّ: محادثة جديدة مع الدعم
- زرّ: يفعل: navigate(`/support/${row.id}`)
- خانة: رسالتك
- زرّ: أرسل
- زرّ: يفعل: setCategory(item.key)
- خانة: يفعل: setBody(e.target.value)
- خانة: يفعل: setPhoto(e.target.files?.[0] ?? null)
- زرّ: أرسل

**screens/t2/UnconfirmedT2.tsx**

- زرّ: أعد المحاولة
- زرّ: ابقَ في الرئيسية / لاحقاً
- نموذج: لم تصلني — ما الذي وقع؟ / لم يدفع — ما الذي وقع؟
- نموذج: لم أستلم هذا المبلغ
- زرّ: لم أستلم هذا المبلغ
- زرّ: لم تصلني / لم يدفع
- زرّ: استلمت المبلغ / وصلتني
- زرّ: أضف تفصيلاً يساعد الإدارة… / اكتب سببَ اعتراضك… / السبب
- زرّ: أضف تفصيلاً يساعد الإدارة… / اكتب سببَ اعتراضك… / السبب
- زرّ: يفعل: setReason(option)
- خانة: أضف تفصيلاً يساعد الإدارة… / اكتب سببَ اعتراضك…
- زرّ: يفعل: submit()
- زرّ: تراجع
- زرّ: افتح ما ينتظر تأكيدك
- زرّ: لك أن تعترض على كلٍّ قبل مهلته / لك أن تعترض قبل / مبالغ عُدّت مستلَمة
- زرّ: تأكيدٌ ينتظرك

**screens/t2/VehicleT2.tsx**

- زرّ: رجوع
- زرّ: تعديل بيانات المركبة
- خانة: أيقونة error — يفعل: { const file = event.target.files?.[0]; if (file) onPick(fil
- زرّ: ارفع الوثيقة / ارفع صورة / جدّد

**screens/t2/WalletT2.tsx**

- زرّ: تفاصيل الأرباح
- زرّ: سحب
- زرّ: شحن
- زرّ: سداد المستحقات
- زرّ: الإيصال
- زرّ: أكمل الدفع / يُفتح…
- زرّ: إلغاء
- زرّ: كل الحركات
- زرّ: شحن ببطاقة TAXO
- زرّ: طلبات السحب
- زرّ: سجل الرحلات
- زرّ: نقاط الهدايا

**screens/t2/WomenModeT2.tsx**

- زرّ: الخدمة النسائية / تستقبلين:
- رابط: ‹Navigate› بلا اسمٍ ثابت ⇐ `/account/settings`
- زرّ: رجوع
- زرّ: يفعل: { if (!on) void savePreference(option.value); }

**screens/t2/WomenRideT2.tsx**

- زرّ: وضع نسائي / وضع نسائي — الخدمة النسائية

**screens/t2/YourCarT2.tsx**

- زرّ: اختر سيارةً من متجر المركبات لتظهر هنا وعلى خريطة راكبك / اشتراكك ساري / اشتراكك ساري — يتبقّى {0}
- زرّ: أشكالٌ جديدة لمركبتك / متجر المركبات

**taxo2/Auth.tsx**

- زرّ: رجوع
- زرّ: رجوع
- زرّ: الدولة: {0}، +{1} — غيّرها
- زرّ: إغلاق
- خانة: ابحث عن دولتك
- زرّ: قريباً / متوقفة
- نموذج: أعلمني فور الإطلاق / تعذّر الحفظ — حاول مجدّداً / رقم هاتفك
- خانة: رقم هاتفك
- زرّ: إخفاء كلمة المرور / إظهار كلمة المرور
- زرّ: أيقونة check_circle — يفعل: onChange(option.value)
- زرّ: قرأتُ ووافقتُ على {0}
- زرّ: يفعل: setOpen(open === doc.id ? null : doc.id)
- زرّ: رمز التحقق
- خانة: رمز التحقق
- زرّ: حذف
- زرّ: يفعل: onDigit(key)
- زرّ: أضف صورتك الشخصية / غيّر الصورة الشخصية
- خانة: أيقونة person + أيقونة photo_camera — يفعل: { onPick(event.target.files?.[0] ?? null); event.target.valu
- زرّ: اختر التاريخ
- خانة: أيقونة calendar_month + أيقونة expand_more — يفعل: onChange(event.target.value)
- خانة: رقم اللوحة — الجزء {0} من {1}
- زرّ: ابدأ التسجيل
- زرّ: لدي حساب بالفعل

**taxo2/DateField.tsx**

- زرّ: يفعل: open
- خانة: يفعل: onChange(event.target.value)

**taxo2/FloatBar.tsx**

- زرّ: يفعل: pick(i)

**taxo2/ThemePicker.tsx**

- زرّ: يفعل: onChange(option.value)

**taxo2/W1.tsx**

- زرّ: تجربة كضيف
- زرّ: لديّ حساب — دخول
- زرّ: يفعل: onCreate
- زرّ: تسجيل الدخول
- زرّ: تجربة كضيف — بلا رقمٍ ولا حساب
- زرّ: الشروط
- زرّ: سياسة الخصوصية

### رسائلُ الأخطاء المكتوبةُ في التطبيق

- أعد إرسال الرمز أولاً
- أعد الاستعلام
- أعد الرفع
- أعد المحاولة
- أعد رفع «
- أعد رفع «{0}»
- أعد رفع المستندات
- الشبكةُ ضعيفة…
- انتهت الرحلة، فلا اتصال الآن.
- انتهت الرحلة، وأُغلقت المحادثة.
- انتهت المكالمة
- انتهت المكالمة · {0}
- انتهت صلاحية {0} {1} — لن تصلك طلبات حتى ترفع وثيقةً ساريةً ويعتمدها المشرف.
- انتهت مهلة الرفع — أعد المحاولة
- انتهت نافذةُ اليوم
- انقطعت مدّتُك
- تعذّر إتمام الشراء
- تعذّر إرسال البلاغ
- تعذّر إرسال البلاغ — أعد المحاولة.
- تعذّر إرسال التقييم
- تعذّر إرسال التنبيه — اتّصل بالطوارئ مباشرة
- تعذّر إرسال الطلب
- تعذّر إرسال الطلب — أعد المحاولة
- تعذّر إرسال رمز التحقق
- تعذّر إرسالُ الملاحظة — أعد المحاولة
- تعذّر إلغاء الطلب
- تعذّر إنهاء الجلسات — أعد المحاولة
- تعذّر استعمال البطاقة — أعد المحاولة
- تعذّر الإرسال
- تعذّر الإرسال — تحقّق من الاتصال وأعد المحاولة.
- تعذّر الإرسال — حاول ثانية
- تعذّر الإعلان — حاول ثانية
- تعذّر الإلغاء — أعد المحاولة
- تعذّر الاتصال بالخادم
- تعذّر الاتصال بالخادم — أعد المحاولة
- تعذّر الاتصال بالخادم — تحقّق من شبكتك ثم أعد المحاولة
- تعذّر الاتصال، الشبكةُ ضعيفة.
- تعذّر الاستعلام عن حال الدفع
- تعذّر الاستلام الآن — حاول بعد قليل.
- تعذّر الاستلام — حاول مرّةً أخرى
- تعذّر الانتقال
- تعذّر التحميل
- تعذّر التحميل — أعد المحاولة
- تعذّر التحويل
- تعذّر التعليم
- تعذّر التفعيل
- تعذّر التفعيل — حاول مرّةً أخرى
- تعذّر التنفيذ
- تعذّر الحفظ
- تعذّر الحفظ — أعد المحاولة
- تعذّر الحفظ — حاول مجدّداً
- تعذّر الحفظ — حاول مرّةً أخرى
- تعذّر الدخول بالبصمة
- تعذّر الردّ — تحقّق من الاتصال.
- تعذّر الرفع
- تعذّر السؤال عن الدفعة — أعد المحاولة
- تعذّر الشراء — أعد المحاولة
- تعذّر الضغط — رُفعت كما هي ({0})
- تعذّر النسخ — حدّد المرجع بإصبعك وانسخه
- تعذّر بدء الاستقبال
- تعذّر بدء التجربة — تحقّق من الاتصال وأعد المحاولة
- تعذّر بدءُ المكالمة — تحقّق من الاتصال.
- تعذّر بدءُ خدمة الاستقبال
- تعذّر تأكيد الدفعة
- تعذّر تجديدُ الدخول بالبصمة
- تعذّر تجهيز الفاتورة — أعد المحاولة
- تعذّر تحميل قائمة المدن — تحقّق من الاتصال.
- تعذّر تحميلُ ملاحظاتك — أعد المحاولة
- تعذّر تحميلُ ملفّك — تحقّق من الاتّصال وأعد المحاولة
- تعذّر تسجيل الجهاز للإشعارات
- تعذّر تسجيل الدخول — أعد المحاولة
- تعذّر تسجيل الدفع
- تعذّر تفعيل الدخول بالبصمة
- تعذّر تفعيل الدخول بالبصمة — أعد المحاولة
- تعذّر تفعيل المركبة
- تعذّر تنزيل الملصق
- تعذّر تنفيذ الإجراء
- تعذّر تنفيذ الطلب
- تعذّر حذف الصورة
- تعذّر حفظ الاختيار
- تعذّر حفظ البريد — أعد المحاولة
- تعذّر حفظ التفضيل
- تعذّر حفظ الصورة
- تعذّر حفظ النغمة — حاول مرّةً أخرى.
- تعذّر حفظ بيان الجهاز في المخزن الآمن
- تعذّر حفظ رمز التجديد في المخزن الآمن
- تعذّر حفظ موافقتك — تحقّق من الاتصال وأعد المحاولة.
- تعذّر رفع التسجيل
- تعذّر رفع الملف
- تعذّر رفع الملف — أعد المحاولة
- تعذّر سؤالُ الملحق عن البصمة
- تعذّر فتح البطاقة
- تعذّر فتح المتجر
- تعذّر فتح المحادثة — تحقّق من الاتصال.
- تعذّر فتح المطالبة
- تعذّر فتح النزاع
- تعذّر فتح صفحة الدفع
- تعذّر فتح صفحة الدفع — أعد المحاولة
- تعذّر فتح صفحة الدفع — جرّب مرة أخرى أو ادفع من محفظتك.
- تعذّر فتحُ التطبيق.
- تعذّر قراءة الأرباح
- تعذّر قراءة الإشعارات
- تعذّر قراءة الاشتراك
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
- تعذّر قراءةُ ما ينتظر تأكيدك
- تعذّرت إضافة الملف — أعد المحاولة
- تعذّرت القراءة
- تعذّرت المشاركة — جرّب مرة أخرى.
- تعذّرت قراءة الصورة — اختر صورةً أخرى
- تعذّرت قراءة حال الأذونات من النظام. لا يعني ذلك أنّها ممنوحة ولا أنّها ممنوعة — أعد فتح الشاشة، وإن تكرّر فافتح إعدادات التطبيق.
- جرّب TAXO: اطلب رحلتك، واعرف السعر قبل أن تؤكّد، وتابع كابتنك على الخريطة.
- جرّب التبديل بين Wi-Fi وبيانات الهاتف
- جرّب النغمة
- حدث خطأ في هذه الشاشة
- غير متاحة لك
- لا اتصال بالإنترنت
- لا يمكن الدفعُ ببطاقةٍ بنكيّة هنا، ولا تطلب الصفحةُ صورةَ هويّة — تحتاج محفظةً رقميّةً فيها رصيد.
- لا يمكن السحب الآن: السحبُ يبدأ من رصيد
- لا يمكن حذف الحساب الآن
- لا يمكنك استقبال الطلبات قبل تحديد موقعك — فالطلباتُ تصلك بحسب مكانك.
- لم أدفع — ألغِ هذه الدفعة
- لم أستلم المبلغ
- لم أستلم هذا المبلغ
- لم تبدأ
- لم تتمّ الدفعة
- لم تجد شركتك؟ اكتبها
- لم تجد طرازك؟ اكتبه
- لم تستبدل هديةً بعد.
- لم تصلني
- لم تصلني الحوالة إطلاقاً
- لم تصلني — ما الذي وقع؟
- لم تعلن رحلةً بعد. أعلنها أعلاه — وتظهر للركّاب في سوقك حتى موعدها.
- لم تنقل طرداً بعد.
- لم توافق على هذه الوثيقة من قبل.
- لم تُبع بعد
- لم تُدفع
- لم تُسجّل مركبة بعد
- لم تُعتمد صورتك الجديدة: {0}
- لم تُمنح شاراتٍ بعد.
- لم نتأكّد من دفعتك بعد. إن خُصم المبلغ فسيُضاف وحدَه حين يصل التأكيد — ويمكنك أن تدفع من جديد الآن.
- لم نتمكن من تحديد موقعك الحالي. تأكد أن زر الموقع (GPS) مفعّل في هاتفك، ثم اضغط تحديث الموقع
- لم نجد هذا المكان
- لم يتحقّق
- لم يتم الدفع
- لم يختر الراكب طريقة الدفع بعد — ستظهر الدفعة هنا وفي سجل رحلاتك.
- لم يدفع
- لم يدفع إطلاقاً
- لم يدفع — ما الذي وقع؟
- لم يسجّل أحدٌ بكودك بعد.
- لم يشترِ اشتراكاً بعد
- لم يصل الجواب بعد
- لم يصل جواب المزود بعد. لا تدفع مرة أخرى — أعد الاستعلام بعد لحظات.
- لم يقبل المشغِّلُ الطلب — أضفها من قائمة الودجات في هاتفك
- لم يقع شيءٌ على حسابك أو رحلتك — المشكلة في العرض وحده. أعد المحاولة، وإن تكررت أبلغ الدعم.
- لم يُجب
- لم يُحسم بعد
- لم يُخصم من بطاقتك شيء.
- لم يُخصم من بطاقتك شيء. جرّب مرة أخرى أو ادفع من محفظتك.
- لم يُخصم منك شيء ولم يتغيّر اشتراكك.
- لم يُخصم منك شيء — حاول مرّةً أخرى أو اختر طريقةً أخرى.
- لم يُخصم منك شيء.
- لم يُرفع
- لم يُرفع رمز الاستجابة بعد — حوّل إلى الحساب أدناه يدويّاً من تطبيق بنكك.
- لم يُسجَّل الدفع بعد
- لم يُضبط حساب كليك لسوقك بعد — تواصل مع الإدارة.
- لم يُقبل الطلب
- لم يُقبل طلبك

**وأكوادٌ يعاملها باسمها**: `already_rated` · `call_not_active` · `call_not_ringing` · `call_recording_refused` · `call_window_closed` · `chat_closed` · `cliq` · `gender_mismatch` · `guarantee_banned` · `guarantee_taken` · `handoff_add_role` · `handoff_blocked_by_active_work` · `insufficient_balance` · `invalid_otp` · `network_offline` · `payment_email_required` · `payment_gateway_down` · `phone_has_other_role` · `rate_limited` · `role_can_be_added` · `server_down` · `start_code_locked` · `start_code_mismatch` · `whop_card`

### أبوابُ الخادم (211)

- `BLOB /drivers/me/founder/signature`
- `BLOB /drivers/me/invite/sticker.pdf?theme={}`
- `BLOB /drivers/me/photo`
- `BLOB /payment-requests/methods/{}/qr`
- `GET /account/deletion`
- `GET /account/policies/pending?app={}`
- `GET /auth/me`
- `GET /auth/method`
- `GET /auth/test-markets`
- `GET /calls/{}`
- `GET /catalog/cities/locate?country={}&lat={}&lng={}`
- `GET /catalog/cities?country={}`
- `GET /catalog/vehicles`
- `GET /catalog/vehicles?country={}`
- `GET /config`
- `GET /drivers/me`
- `GET /drivers/me/advances`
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
- `GET /drivers/me/goals`
- `GET /drivers/me/guarantee-offers`
- `GET /drivers/me/guarantees`
- `GET /drivers/me/heatmap`
- `GET /drivers/me/intercity/routes`
- `GET /drivers/me/intercity/trips`
- `GET /drivers/me/invite`
- `GET /drivers/me/launch-campaign`
- `GET /drivers/me/nearby`
- `GET /drivers/me/offers`
- `GET /drivers/me/payments/unconfirmed`
- `GET /drivers/me/progress`
- `GET /drivers/me/quality`
- `GET /drivers/me/rides/{}/guarantee-cost`
- `GET /drivers/me/savings`
- `GET /drivers/me/serves-lower`
- `GET /feedback/mine`
- `GET /gift-points/history`
- `GET /gift-points/me?role={}`
- `GET /gift-points/orders`
- `GET /gift-points/orders/{}/code`
- `GET /gift-points/store?role={}`
- `GET /map-places`
- `GET /me/notification-preferences`
- `GET /me/notifications`
- `GET /me/notifications/unread-count`
- `GET /me/referrals`
- `GET /payment-requests/me`
- `GET /payment-requests/methods`
- `GET /payments/card/orders/{}`
- `GET /payments/cards`
- `GET /places/search`
- `GET /public/app-version`
- `GET /public/founders/seats`
- `GET /public/founders/wall`
- `GET /public/policies/required?country_code={}&app=driver`
- `GET /rating-prompt/me`
- `GET /rides/me`
- `GET /rides/me/active?side=driver`
- `GET /rides/{}`
- `GET /rides/{}/approach`
- `GET /rides/{}/chat`
- `GET /rides/{}/invoice`
- `GET /rides/{}/offer-route`
- `GET /rides/{}/payments`
- `GET /rides/{}/ratings`
- `GET /rides/{}/route`
- `GET /rides/{}/route-line`
- `GET /social-links`
- `GET /storefront`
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
- `GET /vehicle-skins/store?limit={}&offset={}`
- `GET /wallet/me/driver`
- `GET /wallet/me/driver/days`
- `GET /wallet/me/transactions?wallet=driver`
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
- `POST /auth/register`
- `POST /auth/sessions/revoke-all`
- `POST /auth/signup-attempts`
- `POST /auth/test-markets/{}`
- `POST /calls/{}/answer`
- `POST /calls/{}/decline`
- `POST /calls/{}/end`
- `POST /calls/{}/recording-notice`
- `POST /calls/{}/signal`
- `POST /drivers/me/advances`
- `POST /drivers/me/advances/repay`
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
- `POST /gift-points/orders/{}/charge`
- `POST /gift-points/redeem?role={}`
- `POST /guest/sessions`
- `POST /me/notifications/read`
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
- `POST /subscriptions`
- `POST /subscriptions/card`
- `POST /subscriptions/cliq`
- `POST /subscriptions/credit`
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
- `PUT /drivers/me/founder/wall`
- `PUT /drivers/me/offers/spotlight?consent={}`
- `PUT /drivers/me/permissions`
- `PUT /drivers/me/savings/suggestion`
- `PUT /drivers/me/serves-lower`
- `PUT /me/devices`
- `PUT /me/notification-preferences`
- `PUT /vehicle-skins/active`

**الأحداثُ المباشرة**: `accepted` · `call_answered` · `call_ended` · `call_signal` · `chat_message` · `chat_read` · `cliq_confirmation_expired` · `cliq_transfer_submitted` · `document_rejected` · `driver_arrived` · `driver_assigned` · `incoming_call` · `notice` · `offer_expired` · `ride_cancelled` · `ride_completed` · `ride_destination_changed` · `ride_offer` · `ride_started` · `subscription_expired` · `subscription_expiring` · `taxo_card_topup`

**ما يُحفظ على الجهاز**: `taxo.access_token` · `taxo.add-role` · `taxo.auth.country` · `taxo.bubble.settings` · `taxo.call` · `taxo.chunk-retry` · `taxo.cliq_card_snooze_until` · `taxo.crash_reports` · `taxo.device.signals` · `taxo.display.big` · `taxo.display.contrast` · `taxo.driver.access_token` · `taxo.driver.auto_accept` · `taxo.driver.biometric.enabled` · `taxo.driver.biometric.refresh` · `taxo.driver.device.secret` · `taxo.driver.device_id` · `taxo.driver.nav_app` · `taxo.driver.online-intent` · `taxo.driver.overlay.asked` · `taxo.driver.permission.refusals` · `taxo.driver.permission.walk.done` · `taxo.driver.pink` · `taxo.driver.pink.active` · `taxo.driver.pink.notice` · `taxo.driver.refresh_token` · `taxo.driver.remembered.login` · `taxo.driver.session.refresh` · `taxo.driver.sound` · `taxo.driver.sound.guidance` · `taxo.driver.sound.notifications` · `taxo.driver.sound.offer` · `taxo.driver.theme` · `taxo.driver.traffic` · `taxo.driver.welcome.seen` · `taxo.ended` · `taxo.ended.s1_1` · `taxo.error_queue` · `taxo.founder` · `taxo.general` · `taxo.general.beep` · `taxo.lang` · `taxo.offer.speech` · `taxo.offer.v2` · `taxo.offer.v3` · `taxo.pay.open` · `taxo.pay.return` · `taxo.payment` · `taxo.payment.tone.s1_3` · `taxo.permissions.reported` · `taxo.pin` · `taxo.redeem.code` · `taxo.review.asked` · `taxo.review.rides` · `taxo.service-usage.v1` · `taxo.shell.build` · `taxo.shell.open_map` · `taxo.snow` · `taxo.source` · `taxo.source.referrer-read` · `taxo.splash.build` · `taxo.tajora.ly` · `taxo.test.market.auto` · `taxo.tour.v1` · `taxo.update.country` · `taxo.update.play` · `taxo.update.snoozed_until` · `taxo.validation.rules` · `taxo.welcome.seen`

## رسائلُ الخلفية بأكوادها (223)

تصل التطبيقَ نصّاً جاهزاً بلغته، ويعرضها كما وصلت.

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

## مفاتيحُ إدارةٍ لا يقرؤها أيٌّ من التطبيقين (23)

أثرُها في الخلفية أو اللوحة وحدَهما.

`otp_verification_enabled` · `pricing_writes_enabled` · `whatsapp_otp_enabled` · `email_otp_enabled` · `tips_enabled` · `driver_referrals_enabled` · `rider_referrals_enabled` · `referred_reward_enabled` · `driver_goals_enabled` · `price_experiments_enabled` · `vehicle_collection_enabled` · `vehicle_effects_enabled` · `country_visible` · `subscription_offers_enabled` · `ride_code_enabled` · `cash_auto_confirm_enabled` · `google_maps_display` · `google_places_search` · `google_routes` · `open_places_search` · `widgets_announce` · `subscription_gifts` · `launch_captain_bears_discounts`
