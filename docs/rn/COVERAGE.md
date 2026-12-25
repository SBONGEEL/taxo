# مقارنةُ الجرد بالنسخة الجديدة — آليّاً

> **يُولَّد بـ`node rn/tools/compare-inventory.mjs` ولا يُحرَّر بيد.** يقيس **حضورَ البند في شيفرة النسخة الجديدة** لا تجربتَه على الهاتف —
> «مجرَّبة» عدّادُها في `PROGRESS.md` وحدَه. «في شاشاتها» = مكتوبٌ في `rn/apps`؛ «منقولٌ يُستعمل» = في ملفٍّ منقولٍ حرفاً تصله الشاشاتُ باستيراد؛
> «غائب» = لا هذا ولا ذاك؛ «لا يُقاس» = لا اسمَ مكتوباً يُبحث عنه (زرٌّ بأيقونةٍ وحدَها، أو بابٌ لم يُعرف نداؤه).

## الشاشات (من `PROGRESS.md`)

| التطبيق | مبنيّة | مجرَّبة على الهاتف | منها جزئيّاً | لم تُبنَ | من |
|---|---|---|---|---|---|
| الراكب | 29 | 28 | 5 | 21 | 50 |
| الكابتن | 54 | 35 | 5 | 4 | 58 |

## الراكب

ملفّاتُ شاشاته 65 · وما تصله باستيراد (مع المنقول والجسر) 190.

| البند | في الجرد | في شاشاتها | منقولٌ يُستعمل | غائب | لا يُقاس | الحاضر ٪ |
|---|---|---|---|---|---|---|
| نصّ | 2340 | 1252 | 444 | 644 | 0 | 72٪ |
| باب خادم | 188 | 1 | 117 | 51 | 19 | 70٪ |
| مفتاح إدارة يقرؤه التطبيق | 101 | 25 | 66 | 10 | 0 | 90٪ |
| حدث مباشر | 26 | 10 | 16 | 0 | 0 | 100٪ |
| حفظ على الجهاز | 72 | 2 | 39 | 31 | 0 | 57٪ |
| كود خطأ يعامله باسمه | 18 | 8 | 4 | 6 | 0 | 67٪ |
| زرٌّ أو خانةٌ أو رابط | 665 | 378 | 0 | 129 | 158 | 75٪ |
| صوت | 40 | 0 | 0 | 40 | 0 | 0٪ |
| قناة إشعار | 13 | 0 | 0 | 13 | 0 | 0٪ |
| ودجة | 17 | 0 | 0 | 17 | 0 | 0٪ |
| رابط عميق | 4 | 3 | 0 | 1 | 0 | 75٪ |
| وظيفة أصليّة | 18 | 10 | 0 | 8 | 0 | 56٪ |

### الملفّاتُ الأصليّة بنصوصها — الأكثرُ غياباً أوّلاً

| الملفُّ في التطبيق الحاليّ | نصوصُه | حاضر | غائب |
|---|---|---|---|
| `screens/t2/ConfirmRideT2.tsx` | 94 | 25 | 69 |
| `screens/t2/ParcelT2.tsx` | 57 | 10 | 47 |
| `screens/t2/TrackingT2.tsx` | 75 | 34 | 41 |
| `screens/t2/ForOtherT2.tsx` | 33 | 3 | 30 |
| `screens/t2/CommsT2.tsx` | 50 | 21 | 29 |
| `screens/t2/RiderHomeT2.tsx` | 53 | 24 | 29 |
| `components/map/PlaceSuggestSheet.tsx` | 27 | 5 | 22 |
| `lib/open-layers.ts` | 25 | 5 | 20 |
| `taxo2/Fx.tsx` | 24 | 5 | 19 |
| `screens/t2/HourlyT2.tsx` | 23 | 5 | 18 |
| `lib/app-tour.tsx` | 21 | 4 | 17 |
| `screens/t2/FirstRideT2.tsx` | 21 | 5 | 16 |
| `screens/WalletTopup.tsx` | 23 | 8 | 15 |
| `screens/Home.tsx` | 25 | 11 | 14 |
| `components/ProfilePhoto.tsx` | 18 | 5 | 13 |
| `screens/t2/NegotiationT2.tsx` | 15 | 2 | 13 |
| `components/ride/DestinationChangeT2.tsx` | 16 | 4 | 12 |
| `lib/comms.tsx` | 13 | 2 | 11 |
| `lib/reconsent-gate.tsx` | 12 | 2 | 10 |
| `screens/t2/PackageOptionT2.tsx` | 10 | 0 | 10 |
| `components/home/DestinationSearch.tsx` | 16 | 7 | 9 |
| `screens/CardReturn.tsx` | 11 | 2 | 9 |
| `screens/t2/WomenRideT2.tsx` | 26 | 19 | 7 |
| `taxo2/Auth.tsx` | 30 | 23 | 7 |
| `components/ui/ErrorBoundary.tsx` | 11 | 5 | 6 |
| `components/VolumeEmergencySetting.tsx` | 7 | 1 | 6 |
| `components/welcome/Welcome.tsx` | 6 | 0 | 6 |
| `lib/sofizpay-cvv.tsx` | 11 | 5 | 6 |
| `lib/switch-app.ts` | 7 | 1 | 6 |
| `screens/Payment.tsx` | 41 | 35 | 6 |
| `taxo2/W1.tsx` | 11 | 5 | 6 |
| `components/RateCard.tsx` | 6 | 1 | 5 |
| `components/ride/PauseNotice.tsx` | 5 | 0 | 5 |
| `components/t2/TestMarket.tsx` | 5 | 0 | 5 |
| `lib/location-help.ts` | 5 | 0 | 5 |
| `screens/t2/HomeCarsT2.tsx` | 9 | 4 | 5 |
| `taxo2/splash/plugin.ts` | 5 | 0 | 5 |
| `components/DisplaySettings.tsx` | 4 | 0 | 4 |
| `components/home/AdBoard.tsx` | 6 | 2 | 4 |
| `components/home/StopsEditor.tsx` | 5 | 1 | 4 |
| `components/PhonePendingNotice.tsx` | 4 | 0 | 4 |
| `components/ride/EmergencyT2.tsx` | 6 | 2 | 4 |
| `lib/pay-return.tsx` | 4 | 0 | 4 |
| `lib/ride-live.ts` | 5 | 1 | 4 |
| `lib/update-gate.tsx` | 6 | 2 | 4 |
| `screens/Settings.tsx` | 34 | 30 | 4 |
| `screens/t2/HomeMapT2.tsx` | 16 | 12 | 4 |
| `screens/t2/OutcomeT2.tsx` | 9 | 5 | 4 |
| `screens/t2/PublicTrackT2.tsx` | 6 | 2 | 4 |
| `screens/t2/TripPrefsT2.tsx` | 4 | 0 | 4 |
| `components/home/PlaceSearchV2.tsx` | 29 | 26 | 3 |
| `components/home/PromoBanners.tsx` | 3 | 0 | 3 |
| `components/PackagesShortcut.tsx` | 5 | 2 | 3 |
| `components/payment/CardChoice.tsx` | 8 | 5 | 3 |
| `components/ride/RideOfferNoteT2.tsx` | 3 | 0 | 3 |
| `components/ride/StopProgress.tsx` | 4 | 1 | 3 |
| `components/ride/TripInvoiceButton.tsx` | 3 | 0 | 3 |
| `components/StaleShellNotice.tsx` | 5 | 2 | 3 |
| `lib/volume-emergency.ts` | 3 | 0 | 3 |
| `screens/t2/FeedbackT2.tsx` | 14 | 11 | 3 |
| `components/BottomNavT2.tsx` | 3 | 1 | 2 |
| `components/home/MapCard.tsx` | 2 | 0 | 2 |
| `components/map/MapView.tsx` | 5 | 3 | 2 |
| `components/RiderBubbleSetting.tsx` | 2 | 0 | 2 |
| `components/t2/AddWidgetCard.tsx` | 4 | 2 | 2 |
| `components/t2/VerifyCode.tsx` | 20 | 18 | 2 |
| `lib/city-gate.tsx` | 7 | 5 | 2 |
| `lib/map-rtl.ts` | 2 | 0 | 2 |
| `screens/Profile.tsx` | 19 | 17 | 2 |
| `screens/Register.tsx` | 26 | 24 | 2 |
| `screens/t2/GiftPointsT2.tsx` | 88 | 86 | 2 |
| `screens/t2/SheetT2.tsx` | 2 | 0 | 2 |
| `screens/t2/WalletT2.tsx` | 33 | 31 | 2 |
| `taxo2/DateField.tsx` | 2 | 0 | 2 |
| `App.tsx` | 1 | 0 | 1 |
| `components/account/PhotoCard.tsx` | 3 | 2 | 1 |
| `components/city/CityField.tsx` | 15 | 14 | 1 |
| `components/DemoBanner.tsx` | 2 | 1 | 1 |
| `components/QrCode.tsx` | 1 | 0 | 1 |
| `components/t2/CountryPick.tsx` | 10 | 9 | 1 |
| `components/WomenModeNotice.tsx` | 2 | 1 | 1 |
| `lib/crash-reports.ts` | 2 | 1 | 1 |
| `lib/hardware-back.ts` | 1 | 0 | 1 |
| `lib/launcher.ts` | 2 | 1 | 1 |
| `lib/map-engine.ts` | 1 | 0 | 1 |
| `lib/sound.ts` | 1 | 0 | 1 |
| `screens/t2/CardRedeemT2.tsx` | 12 | 11 | 1 |
| `screens/t2/RatingT2.tsx` | 36 | 35 | 1 |
| `screens/t2/UnconfirmedT2.tsx` | 47 | 46 | 1 |

ملفّاتٌ نصوصُها كلُّها حاضرة: 92 من 181.

### الغائب — نصّ (644)

- — الرقمُ أعلاه تقديرُ اليوم. — screens/t2/ConfirmRideT2.tsx
- — وتصل متأخراً قليلاً. والسعرُ لك حتى لو لم يوجد شريك. — screens/t2/ConfirmRideT2.tsx
- — ولن يُضاف راكبٌ من غير ذلك. — screens/t2/ConfirmRideT2.tsx
- · {0} د — screens/t2/TrackingT2.tsx، screens/t2/WomenRideT2.tsx
- · حتى {0} كم — screens/t2/HourlyT2.tsx
- · حكومي — lib/open-layers.ts
- · خاص — lib/open-layers.ts
- · غير متاح قريباً — screens/t2/ConfirmRideT2.tsx
- · قُرئت — screens/t2/CommsT2.tsx
- · محفوظةٌ لكلِّ رحلة — screens/t2/TripPrefsT2.tsx
- · يبقى {0} ث — screens/t2/NegotiationT2.tsx
- · يصل خلال {0} د — screens/t2/ConfirmRideT2.tsx
- «{0}» مطبَّق — نحو {1} — components/ride/RideOfferNoteT2.tsx
- «{0}» مطبَّق على مشوارك — components/ride/RideOfferNoteT2.tsx
- «{0}»: الخصم يُطبَّق عند قبول كابتنٍ مشارك — components/ride/RideOfferNoteT2.tsx
- «أحضر غرضي» غيرُ متاحةٍ في بلدك الآن. — screens/t2/ConfirmRideT2.tsx
- «تفاوض» لا يُجمع مع المشاركة ولا الكوبون. — screens/t2/ConfirmRideT2.tsx
- » لتحجز. — screens/t2/ConfirmRideT2.tsx
- (function(){var A={0},B={1},b=document.getElementById("boot"),I={start:performance.now(),variant:"short",reduced:false,snow:false,build:B,door:[0,0,0],xc:[195,422],s:1}; try{var s=Math.min(innerWidth/390,innerHeight/844);b.style.setProperty("--sp-s",String(s));I.s=s; var r=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches),seen=null; try{seen=localStorage.getItem("taxo.splash.build")}catch(e){} var v=seen===B?"short":"full",sn=null,a,fx=b.querySelector(".sp-fx"),mk=b.querySelector(".sp-mk");I.variant=v;I.reduced=r; try{sn=JSON.parse(localStorage.getItem("taxo.snow")//"null")}catch(e){} var t=new Date(),dy=t.getFullYear()+"-"+("0"+(t.getMonth()+1)).slice(-2)+"-"+("0"+t.getDate()).slice(-2); sn=!r&&!!sn&&sn.enabled===true&&(!sn.starts_on//dy>=sn.starts_on)&&(!sn.ends_on//dy<=sn.ends_on);a=sn&&v==="short"?A.shortSnow:A[v]; if(r){mk.innerHTML=A.still;b.className="sp-rm";I.door=A.rmDoor}else{fx.innerHTML=a.fx;mk.innerHTML=a.mark;I.door=a.door;I.xc=a.xc; if(sn){try{{2}}catch(e){}} if(v==="full"){var fr=false;try{fr=localStorage.getItem("taxo.lang")==="fr"}catch(e){}var k=document.createElement("span");k.className="sp-skip";k.textContent=fr?"Touchez l’écran pour passer":"المس الشاشة للتخطّي";b.appendChild(k); var go=function(){b.removeEventListener("pointerdown",go);b.className+=" sp-skipped";try{b.getAnimations({subtree:true}).forEach(function(x){try{x.finish()}catch(e){}})}catch(e){} I.start=Math.min(I.start,performance.now()-I.door[0]);I.skipped=true;try{window.dispatchEvent(new Event("taxo-splash-skip"))}catch(e){}};b.addEventListener("pointerdown",go)}}}catch(e){} setTimeout(function(){if(window.__taxoUp//!document.getElementById("boot")//b.querySelector(".sp-fail"))return;var fr=false;try{fr=localStorage.getItem("taxo.lang")==="fr"}catch(e){} var w=document.createElement("div"),p=document.createElement("p"),u=document.createElement("button");w.className="sp-fail";w.setAttribute("role","alert"); p.textContent=fr?"L’application n’a pas pu s’ouvrir.":"تعذّر فتحُ التطبيق.";u.type="button";u.textContent=fr?"Réessayer":"إعادة المحاولة"; u.addEventListener("click",function(){location.reload()});w.appendChild(p);w.appendChild(u);b.appendChild(w);b.className+=" sp-failed"},9000); window.__taxoSplash=I})(); — taxo2/splash/plugin.ts
- [call] تعذّر رفع التسجيل — lib/comms.tsx
- [map-engine] تعذّرت خريطةُ البيانات المفتوحة — الرجوعُ إلى Mapbox: — lib/map-engine.ts
- [map-rtl] تعذّر تحميل ملحق العربية لـMapLibre: — lib/map-rtl.ts
- [map-rtl] تعذّر تحميل ملحق العربية: — lib/map-rtl.ts
- [sound] تعذّر تحميل {0} — lib/sound.ts
- {0} — قريباً — screens/t2/RiderHomeT2.tsx
- {0} عن كلِّ اشتراكٍ تدفعه — screens/t2/GiftPointsT2.tsx
- {0} غير مقروءة — screens/t2/CommsT2.tsx
- {0} كم باقية · تنتهي {1} — components/PackagesShortcut.tsx
- {0} كم في باقتك — components/PackagesShortcut.tsx
- {0} للساعة شاملةً {1} كم — وما زاد بالتعرفة العاديّة — screens/t2/HourlyT2.tsx
- {0} يعرض — screens/t2/NegotiationT2.tsx
- {0}، {1}: {2} — components/BottomNavT2.tsx
- {0}، وعرضك يبقى كما هو. — screens/t2/FirstRideT2.tsx
- {0}{1} الآن — screens/t2/TrackingT2.tsx
- 3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف. — lib/sofizpay-cvv.tsx
- ابحث عن عنوان أو معلم — components/home/DestinationSearch.tsx
- ابحث عن وجهتك أو حدّدها بالدبوس — screens/t2/HomeMapT2.tsx
- ابدأ الاستقبال متى شئت — lib/app-tour.tsx
- ابدأ التسجيل — taxo2/Auth.tsx
- أبقِ دبّوسي — screens/t2/ConfirmRideT2.tsx
- أبلغ — screens/t2/CommsT2.tsx
- أبلغ عن الرسالة — screens/t2/CommsT2.tsx
- اتّصل بالطوارئ — components/ride/EmergencyT2.tsx
- أثرٌ ذهبيّ — taxo2/Fx.tsx
- أجرة الرحلة — screens/t2/FirstRideT2.tsx
- أحتاج مساعدة — أنا في رحلة TAXO الآن. — lib/volume-emergency.ts
- احتيال — screens/t2/CommsT2.tsx
- أحضر غرضي — screens/t2/ParcelT2.tsx، screens/t2/TrackingT2.tsx
- احفظ هذه البطاقة للدفع بضغطة لاحقاً — components/payment/CardChoice.tsx
- اختاري دولتك — components/t2/CountryPick.tsx
- اختر التاريخ — taxo2/Auth.tsx، taxo2/DateField.tsx
- اختر الفئة — screens/t2/ConfirmRideT2.tsx، screens/t2/HomeCarsT2.tsx
- اختر الموعد — taxo2/DateField.tsx
- اختر على الخريطة — screens/t2/RiderHomeT2.tsx
- اختر وجهتك، وثبّت نقطة الالتقاط على الخريطة، وأقربُ كابتن يصلك. — lib/app-tour.tsx
- اختيار من المعرض — components/ProfilePhoto.tsx
- إخفاء النص الكامل — lib/reconsent-gate.tsx
- إخفاء كلمة المرور — taxo2/Auth.tsx
- ادخل بحسابي — screens/Register.tsx
- أدخل رقم المستلم — screens/t2/ParcelT2.tsx
- أدخل رقم المُسلِّم — screens/t2/ParcelT2.tsx
- أدخلتَ مرجع الحوالة — screens/t2/UnconfirmedT2.tsx
- ادفع الساعاتِ نقداً بدل المحفظة — screens/t2/HourlyT2.tsx
- ادفع كما يناسبك — lib/app-tour.tsx
- ادفعها من المحفظة بدل النقد — screens/t2/HourlyT2.tsx
- إذا زادت الأجرة عن {0} تدفع الفرق فقط. — screens/t2/FirstRideT2.tsx
- اذهب إلى هنا — screens/Home.tsx
- أرباحك ومحفظتك — lib/app-tour.tsx
- أرسل غرضاً مع كابتن — screens/t2/RiderHomeT2.tsx
- أرسله إلى الراكب ليتابع رحلته. — screens/t2/ForOtherT2.tsx
- إرشادٌ إلى الراكب ثمّ إلى وجهته، ومحادثةٌ ومكالمةٌ بلا كشف الأرقام. — lib/app-tour.tsx
- ارفض — كابتنٌ آخر بعرضي — screens/t2/NegotiationT2.tsx
- ارفع عرضك أو اطلب بالسعر العاديّ — screens/t2/OutcomeT2.tsx
- أرفق صورة شاشة (اختياري) — screens/t2/FeedbackT2.tsx
- إزالة — الرحلة لي — screens/t2/ForOtherT2.tsx
- ازدحام — lib/open-layers.ts
- أزل الصورة — screens/t2/FeedbackT2.tsx
- أزل الكوبون — screens/t2/ConfirmRideT2.tsx
- إساءة — screens/t2/CommsT2.tsx
- استعملها — screens/t2/ConfirmRideT2.tsx
- اسم الراكب — screens/t2/ForOtherT2.tsx
- اشتراك « — components/home/AdBoard.tsx، components/home/PromoBanners.tsx
- اشحن الآن — screens/t2/ConfirmRideT2.tsx
- اشحن كيلومتراتٍ إضافيّة — screens/t2/PackageOptionT2.tsx
- اشحن مبلغ الرحلة الآن — screens/t2/ConfirmRideT2.tsx
- إضافة محطة — screens/t2/ConfirmRideT2.tsx
- اضبط الدبّوس — screens/t2/ConfirmRideT2.tsx
- اضغط «ابدأ الاستقبال» فتصلك الطلبات القريبة، و«إيقاف الاستقبال» حين تنهي نوبتك. — lib/app-tour.tsx
- اضغط «خفض الصوت» ثلاث مرّات سريعاً أثناء الرحلة والتطبيق مفتوح. — components/VolumeEmergencySetting.tsx
- اضغط مرّةً أخرى للخروج — lib/hardware-back.ts
- أضف محطة — screens/Home.tsx
- أضف مكاناً — components/map/PlaceSuggestSheet.tsx، screens/Home.tsx
- أضف ودجت TAXO لشاشتك — components/t2/AddWidgetCard.tsx
- أضواء — taxo2/Fx.tsx
- اطلب {0} — screens/t2/ConfirmRideT2.tsx
- اطلب إحضار غرضك — screens/t2/ConfirmRideT2.tsx
- اطلب الآن وادفع {0} — screens/t2/FirstRideT2.tsx
- اطلب الآن وادفع الأجرة — screens/t2/FirstRideT2.tsx
- اطلب بالساعة — screens/t2/ConfirmRideT2.tsx
- اطلب توصيل الطرد — screens/t2/ConfirmRideT2.tsx
- اطلب رحلة إلى البيت — lib/launcher.ts
- اطلب رحلتك المجانية — screens/t2/FirstRideT2.tsx
- اطلب رحلتك بلمسة — lib/app-tour.tsx
- اطلب رحلتك من الشاشة الرئيسيّة بلمسة. — screens/Settings.tsx، screens/t2/RiderHomeT2.tsx
- اطلب مشوارك، وتابع الكابتن على الخريطة حتى يصل إليك. — components/welcome/Welcome.tsx
- اطلب وادفع {0} — screens/t2/FirstRideT2.tsx
- اطلبها لغيرك — يصله الكابتنُ ويتصل به باسمه ورقمه. — screens/t2/ForOtherT2.tsx
- اطلبي كابتنة — screens/t2/ConfirmRideT2.tsx
- إظهار كلمة المرور — taxo2/Auth.tsx
- إعادة المحاولة — components/welcome/Welcome.tsx
- أعد إرسال الرمز أولاً — components/t2/VerifyCode.tsx
- أعد الاستعلام — screens/CardReturn.tsx
- اعمل بسيارتك مع TAXO — برقمك نفسِه، بلا حسابٍ جديد — lib/switch-app.ts
- اعملي بسيارتك مع TAXO — برقمك نفسِه، بلا حسابٍ جديد — lib/switch-app.ts
- إغلاق الخريطة — components/home/MapCard.tsx، screens/t2/RiderHomeT2.tsx
- افتح الرحلة لتعاود الاتصال أو تراسل — lib/comms.tsx
- افتح المحادثة لقراءتها — lib/comms.tsx
- افتح الموقع في الخرائط — screens/t2/PublicTrackT2.tsx
- افتح تطبيق TAXO — lib/pay-return.tsx
- افتح تطبيق TAXO لترى نتيجة دفعتك. لا تدفع مرّةً ثانية قبل أن تراها — ولا يُخصم شيءٌ لم يكتمل. — lib/pay-return.tsx
- اقبل — screens/t2/NegotiationT2.tsx
- اقبل أي كابتن — screens/t2/ConfirmRideT2.tsx
- أقبل أي كابتن متاح — screens/t2/OutcomeT2.tsx
- اقترح تصحيحاً — components/map/PlaceSuggestSheet.tsx، screens/Home.tsx
- اقرأ الشروط، واكتب الغرضَ ومن يسلّمه للكابتن. — screens/t2/ParcelT2.tsx
- اقرأ الشروط، واكتب المستلمَ ومن يدفع. — screens/t2/ParcelT2.tsx
- اقرأ النص الكامل — lib/reconsent-gate.tsx
- اقرأ ما تغيّر، ثم اضغط «أوافق» للمتابعة. — lib/reconsent-gate.tsx
- أقرب كابتن على بُعد {0} د تقريباً — screens/t2/TrackingT2.tsx
- أقلُّ عرضٍ لهذه الرحلة — screens/t2/NegotiationT2.tsx
- اكتب اسم المستلم — screens/t2/ParcelT2.tsx
- اكتب اسم المُسلِّم — screens/t2/ParcelT2.tsx
- اكتب رسالة… — screens/t2/CommsT2.tsx
- اكتب رقم الجهة كاملاً بمفتاح الدولة، مثل +962791234567 — components/VolumeEmergencySetting.tsx
- اكتب عنوان الاستلام — screens/t2/ParcelT2.tsx
- اكتب عنوان التسليم — screens/t2/ParcelT2.tsx
- اكتب ما الغرض — screens/t2/ParcelT2.tsx
- أكّد رقم هاتفك — components/PhonePendingNotice.tsx
- أكّده الآن — components/PhonePendingNotice.tsx
- إكليل — taxo2/Fx.tsx
- أكمل بيانات الطرد — screens/t2/ConfirmRideT2.tsx
- أكمل بيانات الغرض — screens/t2/ConfirmRideT2.tsx
- الأجرة قبل القبول — lib/app-tour.tsx
- الازدحام — screens/Home.tsx
- الاسمُ الصحيح بالعربيّة — components/map/PlaceSuggestSheet.tsx
- الاسمُ على الخريطة الآن: — components/map/PlaceSuggestSheet.tsx
- الاسم كما يناديه الكابتن — screens/t2/ForOtherT2.tsx، screens/t2/ParcelT2.tsx
- الإشارة ضعيفة، اقترب من نافذة أو اخرج قليلاً ثم اضغط تحديث — lib/location-help.ts
- الإلغاء الآن مجاني — screens/t2/TrackingT2.tsx
- الأمان — components/VolumeEmergencySetting.tsx
- الباقةُ لا تعمل في هذا الوقت — تُطلب الرحلةُ مدفوعةً كالعادة. — screens/t2/PackageOptionT2.tsx
- الباقةُ للرحلات حتى {0} كم. تُطلب هذه رحلةً عاديّةً مدفوعة · نحو {1} — screens/t2/PackageOptionT2.tsx
- البحث بالعناوين غير متاح الآن — اختر من أماكنك المحفوظة أو وجهاتك الأخيرة. — components/home/DestinationSearch.tsx
- البحث بالعناوين غير متاح الآن — حدّد الوجهة على الخريطة. — components/home/DestinationSearch.tsx
- البريد المُثبَت — components/account/PhotoCard.tsx
- التبديل إلى الكابتن — lib/switch-app.ts
- التبديل إلى الكابتنة — lib/switch-app.ts
- التقاط صورة — components/ProfilePhoto.tsx
- التكبير — components/ProfilePhoto.tsx
- التنقّل الرئيسيّ — components/BottomNavT2.tsx
- التوصيل — screens/t2/ConfirmRideT2.tsx
- الجمعةُ لا تُحسب — screens/t2/RiderHomeT2.tsx
- الحجزُ لموعدٍ لا يحمل الرحلةَ بالساعة — تُطلب الآن. — screens/t2/ConfirmRideT2.tsx
- الحجزُ لموعدٍ لا يحمل رحلةً لشخصٍ آخر بعد — أزِل «لـ: — screens/t2/ConfirmRideT2.tsx
- الحجزُ لموعدٍ لا يحمل طرداً — يُطلب الطردُ الآن. — screens/t2/ConfirmRideT2.tsx
- الحيّ والشارع والبناية — screens/t2/ParcelT2.tsx
- الحيّ والشارع والبناية والطابق — screens/t2/ParcelT2.tsx
- الخريطة غير متاحة — components/map/MapView.tsx
- الدفع بالبطاقة غير متاح الآن — اختر طريقةً أخرى. — screens/Payment.tsx
- الدفع عبر Dpay — screens/Payment.tsx
- الدفع عبر Dpay غير متاح الآن — اختر طريقةً أخرى. — screens/Payment.tsx
- الدفع من باقة الكيلومترات — screens/t2/PackageOptionT2.tsx
- الدفع: مدفوعة من اشتراكك — screens/t2/TrackingT2.tsx
- الذهبية / CIB — lib/sofizpay-cvv.tsx
- الرابط غير صحيح أو انتهى — screens/t2/PublicTrackT2.tsx
- الراكب يدفع نقداً عند الوصول — screens/t2/ForOtherT2.tsx
- الراكب: — screens/t2/ForOtherT2.tsx
- الرحلةُ أطولُ من حدِّ الباقة — screens/t2/PackageOptionT2.tsx
- الرحلةُ بالساعة غيرُ متاحةٍ في بلدك الآن. — screens/t2/ConfirmRideT2.tsx
- الرحلة والأمان — screens/Settings.tsx
- الرصيد: {0} — screens/t2/ConfirmRideT2.tsx
- الرقم يجب أن يكون من نفس دولة حسابك — screens/t2/ForOtherT2.tsx
- السعر التقديري — screens/t2/ParcelT2.tsx
- السعر الجديد — components/ride/DestinationChangeT2.tsx
- السعر الجديد = ما قطعته حتى الآن + الطريق إلى الوجهة الجديدة. لا يتغيّر شيء حتى تضغط «تأكيد». — components/ride/DestinationChangeT2.tsx
- السعر الحالي — components/ride/DestinationChangeT2.tsx
- السعر النهائي قد يتغيّر إن اختلف المسار الفعلي كثيراً عن المقدَّر. — screens/t2/ConfirmRideT2.tsx
- السعر بعد اختيار الوجهة — screens/t2/HomeCarsT2.tsx
- السعر قبل التأكيد — lib/app-tour.tsx
- السعرُ قبل أن تطلب — components/welcome/Welcome.tsx
- السِمة الوردية — screens/Settings.tsx
- الشبكةُ ضعيفة… — screens/t2/CommsT2.tsx
- الطرد غيرُ متاحٍ في بلدك الآن. — screens/t2/ConfirmRideT2.tsx
- الطريق والراكب أمامك — lib/app-tour.tsx
- ألعاب نارية — taxo2/Fx.tsx
- العملية قيد المعالجة — screens/CardReturn.tsx
- العودة إلى الرئيسية — screens/t2/FirstRideT2.tsx
- الغرض: — screens/t2/ParcelT2.tsx
- الفرق فقط — {0} — screens/t2/FirstRideT2.tsx
- الفرق فقط، نقداً للكابتن — screens/t2/FirstRideT2.tsx
- الكابتن على بعد — screens/t2/TrackingT2.tsx
- الكابتن عندك — إلغاؤك بعد وصول الكابتن يُحتسب عليه رسمُ إلغاءٍ من سعر الساعة. — screens/t2/TrackingT2.tsx
- الكابتن في الطريق — يصل خلال {0} د — lib/ride-live.ts
- الكابتن في طريقه إليك — قد تُطبَّق رسوم إلغاء، وإلغاؤك بعد وصوله يُحتسب عليه رسمُ إلغاءٍ من سعر الساعة. — screens/t2/TrackingT2.tsx
- الكابتن واقفٌ بطلبك — components/ride/PauseNotice.tsx
- الكابتن واقفٌ عند المحطة — components/ride/StopProgress.tsx
- الكابتن وصل إلى نقطة الانطلاق — lib/ride-live.ts
- الكابتن ينتظرك عند نقطة الانطلاق — components/ride/PauseNotice.tsx
- الكابتن ينتظرك في نقطة الانطلاق — screens/t2/TrackingT2.tsx
- الكابتنة على بعد — screens/t2/WomenRideT2.tsx
- المحادثةُ غيرُ متاحةٍ الآن. — screens/t2/CommsT2.tsx
- المسافةُ مقرّبةً لنصف كيلو مع فتح العدّاد. وإن طالت الرحلةُ عن المقدَّر يُخصم الفرقُ من باقتك، وما لا يغطّيه رصيدُها تدفعه كالعادة. — screens/t2/PackageOptionT2.tsx
- المستلم يدفع نقداً عند التسليم — screens/t2/ParcelT2.tsx
- المكالمة — screens/t2/CommsT2.tsx
- المكانُ في وسط الخريطة. حرّك الخريطةَ قبل الفتح لتغييره. — components/map/PlaceSuggestSheet.tsx
- الموقع المحدد — screens/Home.tsx
- الوجهة الجديدة — components/ride/DestinationChangeT2.tsx
- الوجهة المحددة — screens/t2/ConfirmRideT2.tsx
- الوضع الليلي — screens/t2/HomeMapT2.tsx، screens/t2/RiderHomeT2.tsx، screens/t2/TrackingT2.tsx
- الوضع النهاري — screens/t2/HomeMapT2.tsx، screens/t2/RiderHomeT2.tsx، screens/t2/TrackingT2.tsx
- الوقتُ الباقي — screens/t2/TrackingT2.tsx
- إلى · اختياريّة — screens/t2/ConfirmRideT2.tsx
- إلى {0}؟ — screens/t2/HomeCarsT2.tsx، screens/t2/RiderHomeT2.tsx
- إلى أين الآن؟ — components/ride/DestinationChangeT2.tsx
- إلى أين اليوم؟ — components/welcome/Welcome.tsx
- إلى أين يصلك؟ — screens/Home.tsx
- إلى أين؟ اطلب رحلة — screens/t2/RiderHomeT2.tsx
- إلى: — screens/t2/ParcelT2.tsx
- إلى: {0} — screens/t2/ParcelT2.tsx، screens/t2/TrackingT2.tsx
- امسح الرمز من تطبيق بنكك بمبلغ — screens/WalletTopup.tsx
- امسح الرمز من تطبيق بنكك ويُشحن رصيدك آلياً — screens/WalletTopup.tsx
- إن لم يُفتح: افتح التطبيق بنفسك، وستظهر لك النتيجة. — lib/pay-return.tsx
- أنا أدفع — screens/t2/ForOtherT2.tsx، screens/t2/ParcelT2.tsx
- أنا أدفع — {0} — screens/t2/ForOtherT2.tsx
- انتهت الرحلة، فلا اتصال الآن. — screens/t2/CommsT2.tsx
- انتهت الرحلة، وأُغلقت المحادثة. — screens/t2/CommsT2.tsx
- انتهت المكالمة — screens/t2/CommsT2.tsx
- انتهت المكالمة · {0} — screens/t2/CommsT2.tsx
- انتهت صلاحية السعر — اختر الوجهة مرة أخرى — components/ride/DestinationChangeT2.tsx
- أنجزتَ — screens/t2/RiderHomeT2.tsx
- أنجزتَ {0} من {1} — screens/t2/RiderHomeT2.tsx
- إنشاء حساب — components/welcome/Welcome.tsx
- انطلق مع — taxo2/Auth.tsx
- انطلق من هنا — screens/Home.tsx
- أو اطلبها رحلةً عاديّةً مدفوعة · نحو {0} — screens/t2/PackageOptionT2.tsx
- أوافق — lib/reconsent-gate.tsx
- أول {0} مجاناً — components/ride/PauseNotice.tsx
- أين أجد CVV2؟ — lib/sofizpay-cvv.tsx
- أين غرضك؟ — screens/Home.tsx
- بالساعة · {0} — screens/t2/TrackingT2.tsx
- بالساعة · اقتصادي — screens/t2/HourlyT2.tsx
- بالمتابعة توافق على — taxo2/W1.tsx
- بانتظار شريك — screens/t2/TrackingT2.tsx
- بطاقة جديدة — components/payment/CardChoice.tsx
- بلا محطاتٍ تُضاف — تقول وجهاتِك للكابتن في الطريق. وما زاد على الساعات يُدفع في النهاية كأيِّ رحلة. — screens/t2/HourlyT2.tsx
- بلا وجهة — تقولها للكابتن — screens/t2/ConfirmRideT2.tsx، screens/t2/TrackingT2.tsx
- بلا وجهة — تقولها للكابتن في الطريق — components/home/DestinationSearch.tsx، components/home/PlaceSearchV2.tsx
- بمضاعفات — screens/t2/NegotiationT2.tsx
- بيانات الطرد — screens/t2/ParcelT2.tsx
- بيانات الغرض — screens/t2/ParcelT2.tsx
- تابع كابتنك وشارك رحلتك — lib/app-tour.tsx
- تأكّد من الإملاء أو جرّب اسماً أقصر أو جزءاً من الاسم — أو حدّد المكان على الخريطة — components/home/PlaceSearchV2.tsx
- تأكيد الوجهة الجديدة — components/ride/DestinationChangeT2.tsx
- تباين عالٍ — components/DisplaySettings.tsx
- تتبّعُ الكابتن حيّاً — components/welcome/Welcome.tsx
- تجاوز الانتظارُ الحدَّ المسموح — العدّادُ ما زال يعمل، وللكابتن أن يُنهي الرحلة عند هذه النقطة. — components/ride/PauseNotice.tsx
- تجاوز الانتظار الحدَّ المسموح عند هذه المحطة — يمكن للكابتن إنهاء الرحلة هنا. — components/ride/StopProgress.tsx
- تجربة كضيف — taxo2/W1.tsx
- تجربة كضيف — بلا رقمٍ ولا حساب — taxo2/W1.tsx
- تحتاج {0} كم ومعك {1} كم. — screens/t2/PackageOptionT2.tsx
- تحديث الموقع الحالي — lib/location-help.ts
- تحديثٌ جديدٌ متاح — lib/update-gate.tsx
- تحديثٌ مطلوبٌ للمتابعة — lib/update-gate.tsx
- تحرّش — screens/t2/CommsT2.tsx
- تحريك لأسفل — components/home/StopsEditor.tsx
- تحريك لأعلى — components/home/StopsEditor.tsx
- تحقّق من الاتصال ثمّ أعد المحاولة — أو حدّد المكان على الخريطة — components/home/PlaceSearchV2.tsx
- تخصم {0} كم · يبقى {1} كم — screens/t2/PackageOptionT2.tsx
- تُخصم كاملةً لحظةَ يبدأ الكابتن الرحلة — screens/t2/HourlyT2.tsx
- تخطٍّ — lib/app-tour.tsx
- تُدفع الساعاتُ المحجوزة من محفظتك عند البدء — screens/t2/HourlyT2.tsx
- تدفع الساعاتِ المحجوزة نقداً للكابتن عند البدء — screens/t2/HourlyT2.tsx
- تدفع أنت — screens/t2/FirstRideT2.tsx، screens/t2/ForOtherT2.tsx، screens/t2/ParcelT2.tsx
- تدفع أنت حين يصلك — {0}. — screens/t2/ParcelT2.tsx
- تدفع أنت حين يصلك. — screens/t2/ParcelT2.tsx
- تدفع عنك TAXO — screens/t2/FirstRideT2.tsx
- ترى الأجرة قبل أن تطلب، ولا مفاجآت في نهاية الرحلة. — lib/app-tour.tsx
- ترى السيارة على الخريطة لحظةً بلحظة، وتراسل الكابتن أو تتصل به بلا كشف رقمك، وترسل رابط رحلتك لمن تحب. — lib/app-tour.tsx
- ترى ما كسبته رحلةً رحلة، وتسحب من محفظتك، وتختار خطة الاشتراك التي تناسبك. — lib/app-tour.tsx
- تسلّمها له بيدك قبل الانطلاق — screens/t2/HourlyT2.tsx
- تسوّق — screens/t2/RiderHomeT2.tsx
- تسوّق — TAXO MARKET — screens/t2/RiderHomeT2.tsx
- تطلبه منك الكابتنة قبل أن تركبي — screens/t2/WomenRideT2.tsx
- تعديل الراكب — screens/t2/ForOtherT2.tsx
- تعديل الصورة — components/ProfilePhoto.tsx
- تعديل بيانات الطرد — screens/t2/ParcelT2.tsx
- تعديل بيانات الغرض — screens/t2/ParcelT2.tsx
- تعذّر إتمام الشحن — screens/WalletTopup.tsx
- تعذّر إثبات الرقم — screens/Profile.tsx
- تعذّر إرسال البلاغ — أعد المحاولة. — lib/comms.tsx
- تعذّر إرسال التنبيه — اتّصل بالطوارئ مباشرة — components/ride/EmergencyT2.tsx
- تعذّر إرسال الجواب — screens/t2/NegotiationT2.tsx
- تعذّر الاتصال، الشبكةُ ضعيفة. — screens/t2/CommsT2.tsx
- تعذّر الإرسال — تحقّق من الاتصال وأعد المحاولة. — lib/comms.tsx
- تعذّر الإرسال، حاول ثانيةً — components/map/PlaceSuggestSheet.tsx
- تعذّر الاستعلام — screens/WalletTopup.tsx
- تعذّر الاستعلام عن حال الدفع — screens/CardReturn.tsx
- تعذّر الانتقال — components/t2/TestMarket.tsx
- تعذّر التأكيد — تحقّق من الاتصال ثم اضغط «تأكيد» مرة أخرى — components/ride/DestinationChangeT2.tsx
- تعذّر الحفظ — تحقّق من الاتصال وأعد المحاولة. — lib/city-gate.tsx
- تعذّر الردّ — تحقّق من الاتصال. — lib/comms.tsx
- تعذّر الوصول — نعيد المحاولة — screens/t2/PublicTrackT2.tsx
- تعذّر إنشاء رابط التتبّع — screens/t2/ForOtherT2.tsx
- تعذّر بدء التجربة — تحقّق من الاتصال وأعد المحاولة — App.tsx
- تعذّر بدءُ المكالمة — تحقّق من الاتصال. — lib/comms.tsx
- تعذّر تثبيت الحجز — screens/Home.tsx
- تعذّر تثبيتُ السعر — screens/Home.tsx
- تعذّر تجهيز الفاتورة — أعد المحاولة — components/ride/TripInvoiceButton.tsx
- تعذّر تعديل التفضيل — screens/Home.tsx
- تعذّر تغيير طريقة الدفع — screens/t2/TrackingT2.tsx
- تعذّر حذف الصورة — components/ProfilePhoto.tsx
- تعذّر حساب السعر الجديد — حاول مرة أخرى — components/ride/DestinationChangeT2.tsx
- تعذّر حفظ الصورة — components/ProfilePhoto.tsx
- تعذّر حفظ موافقتك — تحقّق من الاتصال وأعد المحاولة. — lib/reconsent-gate.tsx
- تعذّر فتح الدفع بالبطاقة — أعد المحاولة — screens/Payment.tsx
- تعذّر فتح المحادثة — تحقّق من الاتصال. — lib/comms.tsx
- تعذّر نسخ الرابط — انسخه من هنا: {0} — screens/t2/ForOtherT2.tsx
- تعذّرت قراءة الشروط — أغلق الورقة وأعد المحاولة. — screens/t2/ParcelT2.tsx
- تعذّرت قراءة الصورة — اختر صورةً أخرى — components/ProfilePhoto.tsx
- تعطّلٌ أصليّ في أندرويد — {0} — lib/crash-reports.ts
- تفاوض — screens/t2/ConfirmRideT2.tsx، screens/t2/TrackingT2.tsx
- تفاوض على السعر — screens/t2/NegotiationT2.tsx
- تفضيل الكابتن — screens/t2/ConfirmRideT2.tsx
- تفضيلاتُ رحلتي — screens/t2/TripPrefsT2.tsx
- تقييمك يهمّنا — components/RateCard.tsx
- تم إثبات رقمك. — screens/Profile.tsx
- تم الدفع — screens/CardReturn.tsx
- تم العثور على كابتن — screens/t2/TrackingT2.tsx
- تم تفعيل الوضع النسائي — يمكنك إطفاؤه من الإعدادات — components/WomenModeNotice.tsx
- تمت العملية — سيظهر الرصيد خلال لحظات. — screens/WalletTopup.tsx
- تنزيل الفاتورة PDF — components/ride/TripInvoiceButton.tsx
- توسيع — components/home/MapCard.tsx
- توهّج — taxo2/Fx.tsx
- توهّج المؤسِّس — taxo2/Fx.tsx
- ثبّت الحجز — screens/t2/ConfirmRideT2.tsx
- جارٍ الاتصال… — screens/t2/CommsT2.tsx
- جارٍ البحث عن كابتن — components/map/MapView.tsx
- جارٍ التأكيد… — components/ride/DestinationChangeT2.tsx
- جارٍ الحفظ… — components/ProfilePhoto.tsx
- جارٍ تجهيز الفاتورة… — components/ride/TripInvoiceButton.tsx
- جارٍ تحديد موقعك… — screens/t2/RiderHomeT2.tsx
- جارٍ… — screens/Payment.tsx
- جامعة — components/map/PlaceSuggestSheet.tsx، lib/open-layers.ts
- جرّب اسماً أقصر، أو اختر من أماكنك المحفوظة — components/home/DestinationSearch.tsx
- جرّب اسماً أقصر، أو حدّد الوجهة على الخريطة — components/home/DestinationSearch.tsx
- حاول مرة ثانية — screens/t2/FirstRideT2.tsx
- حدّث الآن — lib/update-gate.tsx
- حدث خطأ في هذه الشاشة — components/ui/ErrorBoundary.tsx
- حدّثنا شروطَنا — lib/reconsent-gate.tsx
- حدّد نقطة الانطلاق — screens/Home.tsx
- حدّدها على الخريطة بالدبوس — components/home/DestinationSearch.tsx
- حذف المحطة — components/home/StopsEditor.tsx
- حرّك الصورةَ وكبّرها لتملأ الدائرة — components/ProfilePhoto.tsx
- حسابُ تجربة — تصل كلَّ سوقٍ ولو كان مغلقاً، ورصيدُه «رصيد تجريبي» لا يغادر المنصّة — components/t2/TestMarket.tsx
- حسابك موقوف — components/PhonePendingNotice.tsx
- حسابك نفسُه في TAXO Driver — بلا تسجيل دخول — lib/switch-app.ts
- حكومي — lib/open-layers.ts
- حوالة يدوية — screens/WalletTopup.tsx
- حوّل ثم أدخل المرجع — تؤكده الإدارة — screens/WalletTopup.tsx
- حوّل عبر كليك — screens/WalletTopup.tsx
- حوّلتُ — تحقّق الآن — screens/WalletTopup.tsx
- ختم المؤسِّس — taxo2/Fx.tsx
- خدمة الكابتنات غير مفعّلة في بلدك الآن — screens/t2/ConfirmRideT2.tsx
- دائرة حكومية — components/map/PlaceSuggestSheet.tsx، lib/open-layers.ts
- دفع الساعات المحجوزة — screens/t2/HourlyT2.tsx
- دفعُ الساعات المحجوزة — screens/t2/HourlyT2.tsx
- دوّامة — taxo2/Fx.tsx
- راسِله بدلاً من ذلك — screens/t2/CommsT2.tsx
- راكبةٌ أخرى — screens/t2/ConfirmRideT2.tsx
- رأيك بـ TAXO بفرق معنا وبساعدنا نتحسّن. قيّمنا على Google Play من هون، بثواني وبدون ما تطلع من التطبيق. — components/RateCard.tsx
- رحلاتك المحجوزة — screens/t2/RiderHomeT2.tsx
- رحلةٌ اليوم تُبقيها مشتعلة — screens/t2/RiderHomeT2.tsx
- رحلةٌ كلَّ يومٍ لأسبوع — الجمعةُ لا تُحسب، وفواتُ يومٍ يُعيد العدّ، والمبلغُ ينزل في محفظتك في اليوم الأخير. — screens/t2/RiderHomeT2.tsx
- رحلة مشتركة — screens/t2/TrackingT2.tsx
- رحلة نسائية — screens/t2/TrackingT2.tsx، screens/t2/WomenRideT2.tsx
- رحلتك إلى المطار — screens/t2/RiderHomeT2.tsx
- رسالةٌ جديدة من {0} — lib/comms.tsx
- رسم الانتظار حتى الآن — components/ride/PauseNotice.tsx، components/ride/StopProgress.tsx
- رصيدُ باقتك لا يكفي هذه الرحلة — screens/t2/PackageOptionT2.tsx
- رقم الجهة — components/VolumeEmergencySetting.tsx
- رقم الحوالة كما يظهر في تطبيق بنكك — screens/WalletTopup.tsx
- رقم اللوحة — الجزء {0} من {1} — taxo2/Auth.tsx
- رقم المستلم — screens/t2/ParcelT2.tsx
- رقم هاتفه — screens/t2/ForOtherT2.tsx
- ركبتَ اليوم — نارُك مشتعلة — screens/t2/RiderHomeT2.tsx
- رمز التحقق غير صحيح أو انتهت صلاحيته — components/t2/VerifyCode.tsx
- رمز الدفع — components/QrCode.tsx
- رمز الرحلة — screens/t2/WomenRideT2.tsx
- رمز الرحلة {0} — screens/t2/WomenRideT2.tsx
- رمز الكوبون — screens/t2/ConfirmRideT2.tsx
- زرّ الصوت للطوارئ — components/VolumeEmergencySetting.tsx
- ساعةٌ أقل — screens/t2/HourlyT2.tsx
- ساعةٌ أكثر — screens/t2/HourlyT2.tsx
- ستُحذف صورتك، ويظهر حرفُ اسمك بدلاً منها. — components/ProfilePhoto.tsx
- سجّلتَ ببريدك، والرقمُ محجوزٌ باسمك ولم يُثبَت بعد — فلا طلبَ رحلةٍ ولا محفظةَ حتى تؤكّده. — components/PhonePendingNotice.tsx
- سجّلنا طلبك — يظهر الرصيد بعد أن تؤكده الإدارة. — screens/WalletTopup.tsx
- سطرٌ يوضّح ما وقع (اختياريّ) — screens/t2/CommsT2.tsx
- سعرٌ ثابتٌ ليلاً ونهاراً — بلا زيادة الليل والذروة — components/PackagesShortcut.tsx
- سفير TAXO — screens/t2/TrackingT2.tsx
- سوق التجربة — components/t2/TestMarket.tsx
- سيارة إلى وجهتك — screens/t2/RiderHomeT2.tsx
- سيارة بالساعة — screens/t2/RiderHomeT2.tsx
- سيُرسل التقرير حين تعود الشبكة. — components/ui/ErrorBoundary.tsx
- شارك الرحلة ووفّر — screens/t2/ConfirmRideT2.tsx
- شارك رابط التتبّع — screens/t2/ForOtherT2.tsx
- شارك رحلتك مع شخص تثق به — screens/t2/TrackingT2.tsx
- شاركي رحلتك مع من تثقين — screens/t2/TrackingT2.tsx
- شحن المحفظة بالبطاقة — screens/t2/WalletT2.tsx
- شُحن رصيدُك بقيمة الرحلة — جارٍ دفعُها من المحفظة… — screens/Payment.tsx
- شحنٌ فوري عبر صفحة دفع آمنة — screens/WalletTopup.tsx
- شرر — taxo2/Fx.tsx
- شروط الطرد — screens/t2/ParcelT2.tsx
- شفق — taxo2/Fx.tsx
- صغّر الورقة — screens/t2/SheetT2.tsx
- صورة الشاشة المرفقة — screens/t2/FeedbackT2.tsx
- صورة الملف — components/ProfilePhoto.tsx
- صيانة — lib/open-layers.ts
- صيدلية — lib/open-layers.ts
- طُبِّق الحد الأدنى للأجرة — screens/t2/ConfirmRideT2.tsx
- طردك في الطريق — screens/t2/TrackingT2.tsx
- طريق مغلق — lib/open-layers.ts
- طلبكِ يحدّد جنس الكابتن. أوافق على أن تشاركني الرحلةَ — screens/t2/ConfirmRideT2.tsx
- ظهر البطاقة: الأرقام الثلاثة الأخيرة بجانب شريط التوقيع هي CVV2 — lib/sofizpay-cvv.tsx
- عُدتَ من صفحة الدفع — lib/pay-return.tsx
- عرضك الجديد — يبدأ البحثُ من جديد — screens/t2/NegotiationT2.tsx
- عرضك في التفاوض — screens/t2/NegotiationT2.tsx
- عرضك يبقى كما هو. — screens/t2/FirstRideT2.tsx
- عند الاستلام منك — بأيِّ طريقة دفع — screens/t2/ParcelT2.tsx
- عند الضغطة الثالثة: نُنبّه فريق TAXO فوراً بموقعك وبيانات الرحلة، ونفتح لك رسالةً جاهزةً إلى الجهة التي تختارها فيها رابطُ موقعك المباشر ولوحةُ السيارة — وتضغط أنت «إرسال». رقمُ الجهة يبقى على هاتفك ولا يصلنا. — components/VolumeEmergencySetting.tsx
- عندي كوبون خصم — screens/t2/ConfirmRideT2.tsx
- عنوان الاستلام — screens/t2/ParcelT2.tsx
- عنوان التسليم — screens/t2/ParcelT2.tsx
- عيادة — lib/open-layers.ts
- عيادة / صيدلية — components/map/PlaceSuggestSheet.tsx
- غرضك في الطريق إليك — screens/t2/TrackingT2.tsx
- غير ذلك — components/map/PlaceSuggestSheet.tsx، screens/t2/CommsT2.tsx
- غيّر عرضك — screens/t2/NegotiationT2.tsx
- فئات المركبات — screens/t2/HomeCarsT2.tsx
- فئة الطلب التالي — screens/t2/HomeCarsT2.tsx
- فتح إذن الموقع — lib/location-help.ts
- فتح إعدادات الموقع — lib/location-help.ts
- فتح الخريطة — screens/t2/RiderHomeT2.tsx
- فجر — taxo2/Fx.tsx
- فقاعة الرحلة — components/RiderBubbleSetting.tsx
- فقاعةٌ صغيرةٌ فوق التطبيقات أثناء البحث والرحلة: وقتُ الوصول والمركبة، والاتصالُ والرسائلُ والمشاركة. تحتاج إذنَ «الظهور فوق التطبيقات». — components/RiderBubbleSetting.tsx
- فندق — components/map/PlaceSuggestSheet.tsx، lib/open-layers.ts
- فهمت — lib/sofizpay-cvv.tsx، screens/t2/RiderHomeT2.tsx
- فوق الساعات المحجوزة — screens/t2/TrackingT2.tsx
- في الرحلة — إلى وجهتك — lib/ride-live.ts
- في الطلب الواحد. — screens/t2/HourlyT2.tsx
- في حسابك تفضيلٌ محفوظ بطلب كابتنة، ولا يمكن تنفيذه هنا — فتُرفض كل رحلة. أعِد التفضيل إلى «أي كابتن» لتتمكّني من الطلب، ويبقى بإمكانك تغييره متى عادت الخدمة. — screens/t2/ConfirmRideT2.tsx
- في محطة توقّف — lib/ride-live.ts
- قبل أن نتّصل — screens/t2/CommsT2.tsx
- قد يستغرق دقيقتين — screens/t2/TrackingT2.tsx
- قد ينضم راكبٌ آخر في طريقك، وتدفع — screens/t2/ConfirmRideT2.tsx
- قرأتُ الشروط وأوافق عليها — screens/t2/ParcelT2.tsx
- قُطع {0}٪ من الطريق — screens/t2/TrackingT2.tsx
- قيّم الآن — components/RateCard.tsx، components/home/AdBoard.tsx
- كابتن حولك — screens/t2/RiderHomeT2.tsx
- كابتن مؤسِّس #{0} — screens/t2/TrackingT2.tsx
- كابتنٌ يُحجز لك مسبقاً ويؤكّد قبل موعدك بساعة. رسمُ الضمان من محفظتك، يُردّ إن لم نجد كابتناً أو تأخّر. — screens/t2/ConfirmRideT2.tsx
- كابتناً حولك — screens/t2/RiderHomeT2.tsx
- كابتنة لرحلتك — screens/t2/RiderHomeT2.tsx
- كل عرضٍ يحمل الأجرة والمسافة ونقطة الالتقاط، وتقرّر أنت. — lib/app-tour.tsx
- كليك — رمز فوري — screens/WalletTopup.tsx
- كم متبقية — screens/t2/TrackingT2.tsx
- كوني سائقة — lib/switch-app.ts
- لـ: — screens/t2/ForOtherT2.tsx
- لـ: {0} — screens/t2/ConfirmRideT2.tsx
- لا إذنَ للميكروفون — اسمح به من إعدادات الهاتف ثمّ أعد المحاولة. — lib/comms.tsx
- لا أوافق — تسجيل الخروج — lib/reconsent-gate.tsx
- لا بطاقة محفوظة — screens/t2/WalletT2.tsx
- لا تُجمع مع الرحلة بالساعة. — screens/t2/ConfirmRideT2.tsx
- لا تُجمع مع الطرد — المستلمُ هو الطرفُ الآخر. — screens/t2/ConfirmRideT2.tsx
- لا تُجمع مع الطرد. — screens/t2/ConfirmRideT2.tsx
- لا تُجمع مع رحلةٍ لشخصٍ آخر. — screens/t2/ConfirmRideT2.tsx
- لا تُجمع مع مشاركة الرحلة — ألغِ المشاركةَ لتطلبها لغيرك. — screens/t2/ConfirmRideT2.tsx
- لا تظهر صفحة الدفع؟ افتحها كاملةً — lib/sofizpay-cvv.tsx
- لا تُظهرها مجدداً — components/RateCard.tsx
- لا تغيير في المضمون سوى تاريخ التحديث. — lib/reconsent-gate.tsx
- لا تكتب رقمك أو رمز التحقق — تُحجب هذه تلقائياً قبل الحفظ. — components/ui/ErrorBoundary.tsx
- لا رسائلَ بعد — اكتب لـ — screens/t2/CommsT2.tsx
- لا شيء عليك في هذه الرحلة — screens/t2/FirstRideT2.tsx
- لا كابتن من الذكور متاحٌ قريباً الآن. يمكنك طلب رحلةٍ جديدة بعد قليل، أو قبول أي كابتن متاح الآن — الاختيار لك. — screens/t2/OutcomeT2.tsx
- لا كابتنة متاحة قريبة الآن. يمكنك طلب رحلةٍ جديدة بعد قليل، أو قبول أي كابتن متاح الآن — الاختيار لكِ. — screens/t2/OutcomeT2.tsx
- لا محفظةَ ولا بطاقةَ مفعّلتان في بلدك — screens/t2/ForOtherT2.tsx
- لا معرّف عملية في الرابط — افتح شاشة الدفع مجدداً. — screens/CardReturn.tsx
- لا نتائج لهذا البحث — components/home/DestinationSearch.tsx
- لا يتغيّر شيء حتى تضغط «تأكيد». — components/ride/DestinationChangeT2.tsx
- لا يظهر شيءٌ على الخريطة قبل موافقة فريق TAXO، ولا يظهر اسمُك. — components/map/PlaceSuggestSheet.tsx
- لافتة {0} — components/home/PromoBanners.tsx
- لديّ حساب — دخول — taxo2/W1.tsx
- لدي حساب بالفعل — taxo2/Auth.tsx
- لشخص آخر — screens/t2/ForOtherT2.tsx
- لك اليوم — components/home/AdBoard.tsx
- لك حسابٌ في تطبيق TAXO Driver؟ ادخل برقم هاتفك ورمزٍ يصلك، ويُضاف ملفّ الراكب إلى حسابك نفسِه. — screens/Register.tsx
- لكلِّ سوقٍ حسابُ تجربةٍ بمحفظته وعملته — والانتقالُ يُسجَّل. — components/t2/TestMarket.tsx
- لم تُحفظ التفضيلات — حاول مرّةً أخرى. — screens/t2/TripPrefsT2.tsx
- لم تصل الحوالة بعد — أعد المحاولة بعد لحظات. — screens/WalletTopup.tsx
- لم تكتمل العملية — screens/CardReturn.tsx
- لم توافق على هذه الوثيقة من قبل. — lib/reconsent-gate.tsx
- لم نتمكن من تحديد موقعك الحالي. تأكد أن زر الموقع (GPS) مفعّل في هاتفك، ثم اضغط تحديث الموقع — lib/location-help.ts
- لم يحسمها المزود بعد. لا نعدّها مدفوعةً ولا ساقطة — أعد الاستعلام بعد لحظات. — screens/CardReturn.tsx
- لم يصل الجواب بعد — components/StaleShellNotice.tsx
- لم يقبل المشغِّلُ الطلب — أضفها من قائمة الودجات في هاتفك — components/t2/AddWidgetCard.tsx
- لم يُقرأ رمزُ QR — قرّب الكاميرا أو اكتب الرمز — screens/t2/CardRedeemT2.tsx
- لم يقع شيءٌ على حسابك أو رحلتك — المشكلة في العرض وحده. أعد المحاولة، وإن تكررت أبلغ الدعم. — components/ui/ErrorBoundary.tsx
- لنخدمك أفضل ونرسل لك العروضَ التي تهمّك في مدينتك — وتغيّرها متى شئت من حسابك. — lib/city-gate.tsx
- لوحة السيارة: {0} — lib/volume-emergency.ts
- ما الغرض؟ — screens/t2/ParcelT2.tsx
- ما تغيّر منذ النسخة {0} التي وافقتَ عليها: — lib/reconsent-gate.tsx
- ما زاد على الساعات أو كيلومتراتها يُحسب في النهاية بالتعرفة العاديّة. وإلغاؤك بعد وصول الكابتن يُحتسب عليه رسمُ إلغاءٍ من سعر الساعة. — screens/t2/ConfirmRideT2.tsx
- ما يحتاج أن يعرفه. — screens/t2/CommsT2.tsx
- ماذا كنت تفعل حين توقفت الشاشة؟ — components/ui/ErrorBoundary.tsx
- متابعة إلى صفحة الدفع — components/payment/CardChoice.tsx
- مثلاً: شاحن هاتف على طاولة المدخل — screens/t2/ParcelT2.tsx
- مجاناً — components/home/AdBoard.tsx، components/home/PromoBanners.tsx
- محطات في الطريق · — components/home/StopsEditor.tsx
- محطة — components/map/PlaceSuggestSheet.tsx
- محطة وقود — lib/open-layers.ts
- محفوظة لك — screens/t2/FirstRideT2.tsx
- مدار — taxo2/Fx.tsx
- مدرسة — components/map/PlaceSuggestSheet.tsx، lib/open-layers.ts
- مذنّب — taxo2/Fx.tsx
- مركز تسوّق — components/map/PlaceSuggestSheet.tsx، lib/open-layers.ts
- مستشفى — components/map/PlaceSuggestSheet.tsx، lib/open-layers.ts
- مسجد — components/map/PlaceSuggestSheet.tsx، lib/open-layers.ts
- مطاعم ومتاجر قريبة، يوصلها كباتن TAXO. — screens/t2/RiderHomeT2.tsx
- مطبّق — screens/t2/ConfirmRideT2.tsx
- مطعم — components/map/PlaceSuggestSheet.tsx، lib/open-layers.ts
- معلم — components/map/PlaceSuggestSheet.tsx، lib/open-layers.ts
- مغلقة للعموم — components/t2/TestMarket.tsx
- مفتاحُ دولتك غير متاح الآن — أعد المحاولة بعد قليل. — screens/t2/ForOtherT2.tsx
- مقهى — lib/open-layers.ts
- مكالمةٌ فائتة من {0} — lib/comms.tsx
- مكالمةٌ واردة — screens/t2/CommsT2.tsx
- مكالمةٌ واردة — رحلتُك الحالية — screens/t2/CommsT2.tsx
- مكبّر الصوت — screens/t2/CommsT2.tsx
- ملاحظة (اختياري) — components/map/PlaceSuggestSheet.tsx
- ملاحظة (اختيارية) — ما الذي أعجبك أو يمكن تحسينه؟ — screens/t2/RatingT2.tsx
- ملاحظةٌ للكابتن (اختياريّة) — screens/t2/TripPrefsT2.tsx
- ملخّص الطلب — screens/t2/ParcelT2.tsx
- من المحفظة عند البدء — screens/t2/HourlyT2.tsx
- من تطبيقك بعد الرحلة — screens/t2/ForOtherT2.tsx
- من يدفع — screens/t2/ForOtherT2.tsx، screens/t2/ParcelT2.tsx
- من يدفع؟ — screens/t2/ForOtherT2.tsx، screens/t2/ParcelT2.tsx
- من يسلّمه للكابتن؟ — screens/t2/ParcelT2.tsx
- من: {0} · {1} — screens/t2/ParcelT2.tsx
- منارة — taxo2/Fx.tsx
- مواصلات — lib/open-layers.ts
- موعد الانطلاق — screens/t2/ConfirmRideT2.tsx
- موقعي مباشرةً: {0} — lib/volume-emergency.ts
- نبحث عن كابتنة متاحة. عددهنّ أقل، فقد يطول الانتظار قليلاً — ونوسّع دائرة البحث قبل أن نعتذر. — screens/t2/TrackingT2.tsx
- نبحث لك عن كابتن قريب — screens/t2/TrackingT2.tsx
- نبدأ البحث عن كابتنٍ قبل موعدك بعشر دقائق. — screens/t2/ConfirmRideT2.tsx
- نبض السماء — taxo2/Fx.tsx
- نبّه فريق TAXO الآن — components/ride/EmergencyT2.tsx
- نتوسّع قريباً — وتستطيع أن تجرّب التطبيقَ كاملاً الآن كضيف، بلا رقمٍ ولا حساب. — taxo2/W1.tsx
- نجمة المؤسِّس — taxo2/Fx.tsx
- نحدّد مدينتك من موقعك… — components/city/CityField.tsx
- نحسب السعر الجديد… — components/ride/DestinationChangeT2.tsx
- نُحضر غرضك إليك — screens/t2/RiderHomeT2.tsx
- نحفظ اسمَ من يسلّم الغرضَ ورقمَه ووصفَ الغرض لهذا الطلب وحده، ونحذفها بعد ثلاثين يوماً. — screens/t2/ParcelT2.tsx
- نحفظ اسمه ورقمه لهذه الرحلة وحدها، ونحذفهما بعد ثلاثين يوماً. — screens/t2/ForOtherT2.tsx
- نحفظ بيانات المستلم لهذا التوصيل وحده، ونحذفها بعد ثلاثين يوماً. — screens/t2/ParcelT2.tsx
- نرسل اسم الكابتن ولوحة المركبة والوجهة — بلا موقعك اللحظي. — screens/t2/TrackingT2.tsx
- نسأل المزود عن حال العملية… — screens/CardReturn.tsx
- نُسخ الرمز — screens/t2/GiftPointsT2.tsx
- نُسخ رابط التتبّع — screens/t2/ForOtherT2.tsx
- نُسخت التفاصيل — screens/t2/TrackingT2.tsx
- نص كبير — components/DisplaySettings.tsx
- نطلب إذنَ الكاميرا أو الصور عند الضغط فقط، ولا نستعمل الصورةَ إلا صورةً لملفّك. — components/ProfilePhoto.tsx
- نعرض طلبك على أقرب الكباتن — screens/t2/TrackingT2.tsx
- نعرض عرضك على كابتنٍ واحدٍ في كلِّ مرّة — screens/t2/TrackingT2.tsx
- نعم، احذفها — components/ProfilePhoto.tsx
- نقداً أو من محفظتك أو بالطرق المتاحة في بلدك، وإيصالٌ لكل رحلة. — lib/app-tour.tsx
- نقداً للكابتن عند البدء — screens/t2/HourlyT2.tsx
- نقرأ الشروط… — screens/t2/ParcelT2.tsx
- نقرأ العنوان… — screens/t2/HomeMapT2.tsx
- نقرأ حال الرحلة… — screens/t2/PublicTrackT2.tsx
- نقرأ سعرَ الساعة… — screens/t2/HourlyT2.tsx
- نقطة الالتقاط المقترحة — screens/Home.tsx
- نقطة الانطلاق المحددة — screens/t2/ConfirmRideT2.tsx
- نقطة التقاط أسهل — screens/t2/ConfirmRideT2.tsx
- نقطة التقاط أسهل: «{name}» على بُعد {m} م — screens/t2/ConfirmRideT2.tsx
- نوسّع البحث بين الكابتنات… — screens/t2/TrackingT2.tsx
- نيازك — taxo2/Fx.tsx
- نيون — taxo2/Fx.tsx
- هالة — taxo2/Fx.tsx
- هذا رقمُك — اطلب الرحلةَ لنفسك — screens/t2/ForOtherT2.tsx
- هذه آخرُ نسخةٍ محفوظةٍ من التطبيق، والجديدُ يُجلب في الخلفية. — components/StaleShellNotice.tsx
- هذه آخرُ نسخةٍ محفوظةٍ من التطبيق. — components/StaleShellNotice.tsx
- هذه المركبة التي تتحرّك على خريطتك — ابحث عنها في الشارع. — screens/t2/TrackingT2.tsx
- هذه المكالمة ستُسجَّل للسلامة والجودة، وتُحفظ مدّةً محدودةً ثمّ تُحذف. — screens/t2/CommsT2.tsx
- هذه النسخةُ لم تعد مدعومة، ولا يمكن استعمالُ التطبيق قبل تحديثها. — lib/update-gate.tsx
- هوية خدمة التوصيل النسائي. أطفئيها متى شئتِ — الشاشة يراها من حولك. — screens/Settings.tsx
- وافق على الشروط أولاً — screens/t2/ParcelT2.tsx
- والسعر يُحسب عند التنفيذ — screens/t2/ConfirmRideT2.tsx
- وجهات أخيرة — components/home/DestinationSearch.tsx
- وسّع الورقة — screens/t2/SheetT2.tsx
- وصل اقتراحك، شكراً — components/map/PlaceSuggestSheet.tsx
- وصل التقرير — شكراً لك. — components/ui/ErrorBoundary.tsx
- وصل التنبيه — فريق TAXO يتابع رحلتك الآن. — components/ride/EmergencyT2.tsx
- وصل بلاغُك، وسيراجعه فريقُ TAXO. — screens/t2/CommsT2.tsx
- وصلت الحوالة — شُحن رصيدك. — screens/WalletTopup.tsx
- وصلت الكابتنة — screens/t2/WomenRideT2.tsx
- وضع تجريبي — components/DemoBanner.tsx
- وقتٌ زائد · — screens/t2/TrackingT2.tsx
- ولا يقلّ عن — screens/t2/NegotiationT2.tsx
- يا كابتن، رأيك بـ TAXO بفرق معنا وبساعدنا نتحسّن. قيّمنا على Google Play من هون، بثواني وبدون ما تطلع من التطبيق. — components/RateCard.tsx
- يأخذ الكابتنُ غرضك من حيث تقول ويوصله إليك. — screens/t2/ParcelT2.tsx
- يجعل النصوصَ الباهتة والحوافَّ أوضح. — components/DisplaySettings.tsx
- يدفع المستلمُ نقداً — screens/t2/ForOtherT2.tsx
- يدفع نقداً للكابتن — screens/t2/ForOtherT2.tsx
- يراجعه فريقُ TAXO، ويظهر على الخريطة بعد الموافقة. — components/map/PlaceSuggestSheet.tsx
- يرنّ… — screens/t2/CommsT2.tsx
- يرى الكابتنُ الرقمَ أثناء هذا الطلب فقط، ويُخفى عنه بعد انتهائه. — screens/t2/ParcelT2.tsx
- يرى الكابتنُ الرقمَ أثناء هذه الرحلة فقط، ويُخفى عنه بعد انتهائها. — screens/t2/ForOtherT2.tsx
- يسلّم الأجرةَ للكابتن بيده — screens/t2/ForOtherT2.tsx، screens/t2/ParcelT2.tsx
- يشمل — screens/t2/ConfirmRideT2.tsx
- يشمل تسعيرة المناطق الوعرة — screens/t2/ConfirmRideT2.tsx
- يشمل رسمَ — screens/t2/ConfirmRideT2.tsx
- يشمل رسمَ المطار — screens/t2/ConfirmRideT2.tsx
- يصل خلال {0} د — screens/t2/ConfirmRideT2.tsx
- يُطلب قبل موعده بساعتين على الأقل — اختر موعداً أبعد. — screens/t2/ConfirmRideT2.tsx
- يُعرض عرضُك على كابتنٍ واحدٍ في كلِّ مرّة — يقبله، أو يعرض سعراً آخر تقبله أو ترفضه. — screens/t2/NegotiationT2.tsx
- يكبّر كلَّ نصوص التطبيق ليُقرأ أسهل. — components/DisplaySettings.tsx
- يلتقي الركّابُ عادةً على بُعد {m} م من دبّوسك — screens/t2/ConfirmRideT2.tsx
- يمكنك المحاولة بقناة أخرى. — screens/CardReturn.tsx
- art.json بلا تحويل العلامة — ثلجُ الحروف لا يعرف مكانها — taxo2/splash/plugin.ts
- art.json: الحرفُ {0} بلا حركة رسم — ثلجُ الحروف لا يعرف موعده — taxo2/splash/plugin.ts
- art.json: الـX بلا حركة ارتداد — ثلجُ الحروف لا يرتدّ معه — taxo2/splash/plugin.ts
- index.html بلا <!--taxo-splash--> — مكانُ الافتتاحيّة — taxo2/splash/plugin.ts
- TAXO غيرُ متاحٍ في منطقتك بعد — taxo2/W1.tsx

### الغائب — باب خادم (70)

- DELETE /account/deletion — restoreAccount
- DELETE /auth/me/photo — clearMyPhoto
- GET /account/policies/pending — pendingPolicies
- GET /auth/me/photo — getMyPhoto
- GET /auth/method — getAuthMethod
- GET /auth/test-markets — getTestMarkets
- GET /calls/{} — getRideCall
- GET /map/name-fixes — REPORT_LABEL
- GET /map/road-reports — useOpenLayers
- GET /map/traffic — useOpenLayers
- GET /payments/card/orders/{} — getCardOrder
- GET /places/reverse — ownReverse
- GET /public/app-version — getAppVersion
- GET /public/track/{} — getPublicTrack
- GET /rating-prompt/me — getRatePrompt
- GET /rider-offers/ride/{} — getRideOfferNote
- GET /rides/{}/chat — getTripChat
- GET /rides/{}/driver/photo — DriverAvatar، setRiderBubbleSession
- GET /rides/{}/driver/stats — getRideDriverStats
- GET /rides/{}/negotiation — getNegotiation
- GET /social-links — socialLinks
- GET /trip-preferences/me — myTripPreferences
- GET /wallet/me/topups/cliq/{} — checkCliqTopup
- PATCH /rides/{}/hourly-prepay — changeHourlyPrepay
- POST /account/policies/accept — acceptPolicies
- POST /auth/handoff/exchange — exchangeHandoff
- POST /auth/me/verify-phone — verifyMyPhone
- POST /auth/test-markets/{} — switchTestMarket
- POST /calls/{}/answer — answerRideCall
- POST /calls/{}/decline — declineRideCall
- POST /calls/{}/end — endRideCall
- POST /calls/{}/recording-notice — ackRecordingNotice
- POST /calls/{}/signal — signalRideCall
- POST /map/suggestions — PlaceSuggestSheet
- POST /payments/card/mock/{} — simulateMockCard
- POST /payments/{}/cliq-reference — submitCliqReference
- POST /places/health — reportMapDisplayFailure
- POST /rides/{}/calls — startRideCall
- POST /rides/{}/chat — sendTripChat
- POST /rides/{}/chat/{}/report — reportTripChat
- POST /rides/{}/counter/accept — acceptCounter
- POST /rides/{}/counter/reject — rejectCounter
- POST /rides/{}/destination/quote — quoteDestination
- POST /rides/{}/destination/{}/confirm — confirmDestination
- POST /rides/{}/destination/{}/decline — declineDestination
- POST /rides/{}/offer — changeOffer
- POST /rides/{}/track-link — createTrackLink
- POST /wallet/me/topups — createTopupRequest
- POST /wallet/me/topups/card — createCardTopup
- POST /wallet/me/topups/cliq — createCliqTopup
- PUT /trip-preferences/me — saveTripPreferences
- GET /catalog/cities/locate — (لم يُعرف نداؤه في الأصل آليّاً)
- GET /quick-replies — (لم يُعرف نداؤه في الأصل آليّاً)
- GET /rides/{}/invoice — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /auth/handoff — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /auth/refresh — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /auth/signup-attempts — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /calls/{}/recording — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /emergency — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /feedback — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /gift-points/orders/{}/charge — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /guest/feedback — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /guest/sessions — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /payment-requests — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /payment-requests/{}/receipt-link — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /rider-offers/women-interest — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /rides/{}/invoice-link — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /support/tickets — (لم يُعرف نداؤه في الأصل آليّاً)
- PUT /auth/me/photo — (لم يُعرف نداؤه في الأصل آليّاً)
- WS /rider — (لم يُعرف نداؤه في الأصل آليّاً)

### الغائب — مفتاح إدارة يقرؤه التطبيق (10)

- dpay_trip_enabled
- open_map_display
- destination_change_searching
- destination_change_in_ride
- icons_v2
- map_open_places
- map_place_suggestions
- map_live_traffic
- map_road_reports
- home_cars

### الغائب — حفظ على الجهاز (31)

- taxo.card
- taxo.card_return_ride
- taxo.chunk-retry
- taxo.dest.history.
- taxo.dest.seen.
- taxo.display.big
- taxo.display.contrast
- taxo.driver.access_token
- taxo.driver.welcome.seen
- taxo.home
- taxo.map.traffic
- taxo.pay.return
- taxo.pin
- taxo.pink
- taxo.pink.active
- taxo.pink.notice
- taxo.pks.home
- taxo.redeem.code
- taxo.review.asked
- taxo.review.rides
- taxo.rider.bubble
- taxo.shell.open_map
- taxo.sos.contact
- taxo.sos.volume
- taxo.splash.build
- taxo.test.market.auto
- taxo.tour.v1
- taxo.update.country
- taxo.update.play
- taxo.update.snoozed_until
- taxo.welcome.seen

### الغائب — كود خطأ يعامله باسمه (6)

- call_not_active
- call_not_ringing
- call_recording_refused
- call_window_closed
- first_ride_unavailable
- handoff_blocked_by_active_work

### الغائب — زرٌّ أو خانةٌ أو رابط (129)

- زرّ «نص كبير» — components/DisplaySettings.tsx
- زرّ «تباين عالٍ» — components/DisplaySettings.tsx
- رابط «أكّده الآن» — components/PhonePendingNotice.tsx
- رابط «أكّده الآن» — components/PhonePendingNotice.tsx
- رابط «أكّده الآن» — components/PhonePendingNotice.tsx
- زرّ «صورة الملف» — components/ProfilePhoto.tsx
- زرّ «اختيار من المعرض» — components/ProfilePhoto.tsx
- زرّ «اختيار من المعرض» — components/ProfilePhoto.tsx
- زرّ «التقاط صورة» — components/ProfilePhoto.tsx
- زرّ «اختيار من المعرض» — components/ProfilePhoto.tsx
- زرّ «نعم، احذفها» — components/ProfilePhoto.tsx
- خانة «التكبير» — components/ProfilePhoto.tsx
- زرّ «جارٍ الحفظ…» — components/ProfilePhoto.tsx
- زرّ «قيّم الآن» — components/RateCard.tsx
- زرّ «لا تُظهرها مجدداً» — components/RateCard.tsx
- زرّ «فقاعة الرحلة» — components/RiderBubbleSetting.tsx
- زرّ «اضغط «خفض الصوت» ثلاث مرّات سريعاً أثناء الرحلة والتطبيق مفتوح.» — components/VolumeEmergencySetting.tsx
- خانة «رقم الجهة» — components/VolumeEmergencySetting.tsx
- خانة «ابحث عن عنوان أو معلم» — components/home/DestinationSearch.tsx
- زرّ «حدّدها على الخريطة بالدبوس» — components/home/DestinationSearch.tsx
- زرّ «بلا وجهة — تقولها للكابتن في الطريق» — components/home/DestinationSearch.tsx
- زرّ «توسيع» — components/home/MapCard.tsx
- زرّ «إغلاق الخريطة» — components/home/MapCard.tsx
- زرّ «بلا وجهة — تقولها للكابتن في الطريق» — components/home/PlaceSearchV2.tsx
- زرّ «تحريك لأعلى» — components/home/StopsEditor.tsx
- زرّ «تحريك لأسفل» — components/home/StopsEditor.tsx
- زرّ «حذف المحطة» — components/home/StopsEditor.tsx
- خانة «الاسمُ الصحيح بالعربيّة» — components/map/PlaceSuggestSheet.tsx
- خانة «ملاحظة (اختياري)» — components/map/PlaceSuggestSheet.tsx
- زرّ «بطاقة جديدة» — components/payment/CardChoice.tsx
- زرّ «نبّه فريق TAXO الآن» — components/ride/EmergencyT2.tsx
- رابط «اتّصل بالطوارئ» — components/ride/EmergencyT2.tsx
- زرّ «تنزيل الفاتورة PDF» — components/ride/TripInvoiceButton.tsx
- زرّ «أضف ودجت TAXO لشاشتك» — components/t2/AddWidgetCard.tsx
- زرّ «حسابُ تجربة — تصل كلَّ سوقٍ ولو كان مغلقاً، ورصيدُه «رصيد تجريبي» لا يغادر المنصّة» — components/t2/TestMarket.tsx
- خانة «ماذا كنت تفعل حين توقفت الشاشة؟» — components/ui/ErrorBoundary.tsx
- زرّ «إعادة المحاولة» — components/welcome/Welcome.tsx
- زرّ «تخطٍّ» — lib/app-tour.tsx
- رابط «افتح تطبيق TAXO» — lib/pay-return.tsx
- زرّ «إخفاء النص الكامل» — lib/reconsent-gate.tsx
- زرّ «أوافق» — lib/reconsent-gate.tsx
- زرّ «لا أوافق — تسجيل الخروج» — lib/reconsent-gate.tsx
- زرّ «لا تظهر صفحة الدفع؟ افتحها كاملةً» — lib/sofizpay-cvv.tsx
- زرّ «3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف.» — lib/sofizpay-cvv.tsx
- زرّ «3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف.» — lib/sofizpay-cvv.tsx
- زرّ «فهمت» — lib/sofizpay-cvv.tsx
- رابط «حدّث الآن» — lib/update-gate.tsx
- زرّ «أعد الاستعلام» — screens/CardReturn.tsx
- زرّ «الازدحام» — screens/Home.tsx
- زرّ «أضف مكاناً» — screens/Home.tsx
- زرّ «اذهب إلى هنا» — screens/Home.tsx
- زرّ «انطلق من هنا» — screens/Home.tsx
- زرّ «اقترح تصحيحاً» — screens/Home.tsx
- نموذج «ادخل بحسابي» — screens/Register.tsx
- زرّ «ادخل بحسابي» — screens/Register.tsx
- زرّ «السِمة الوردية» — screens/Settings.tsx
- زرّ «حوّلتُ — تحقّق الآن» — screens/WalletTopup.tsx
- زرّ «كليك — رمز فوري» — screens/WalletTopup.tsx
- زرّ «حوالة يدوية» — screens/WalletTopup.tsx
- خانة «اكتب رسالة…» — screens/t2/CommsT2.tsx
- زرّ «أبلغ» — screens/t2/CommsT2.tsx
- زرّ «أبلغ» — screens/t2/CommsT2.tsx
- خانة «سطرٌ يوضّح ما وقع (اختياريّ)» — screens/t2/CommsT2.tsx
- زرّ «أبلغ» — screens/t2/CommsT2.tsx
- زرّ «مكبّر الصوت» — screens/t2/CommsT2.tsx
- زرّ «راسِله بدلاً من ذلك» — screens/t2/CommsT2.tsx
- زرّ «مطبّق» — screens/t2/ConfirmRideT2.tsx
- زرّ «عندي كوبون خصم» — screens/t2/ConfirmRideT2.tsx
- زرّ «أزل الكوبون» — screens/t2/ConfirmRideT2.tsx
- خانة «موعد الانطلاق» — screens/t2/ConfirmRideT2.tsx
- زرّ «ثبّت الحجز» — screens/t2/ConfirmRideT2.tsx
- زرّ «أكمل بيانات الطرد» — screens/t2/ConfirmRideT2.tsx
- زرّ «اضبط الدبّوس» — screens/t2/ConfirmRideT2.tsx
- زرّ «استعملها» — screens/t2/ConfirmRideT2.tsx
- زرّ «أبقِ دبّوسي» — screens/t2/ConfirmRideT2.tsx
- زرّ «إضافة محطة» — screens/t2/ConfirmRideT2.tsx
- زرّ «· غير متاح قريباً» — screens/t2/ConfirmRideT2.tsx
- زرّ «اقبل أي كابتن» — screens/t2/ConfirmRideT2.tsx
- زرّ «اشحن الآن» — screens/t2/ConfirmRideT2.tsx
- زرّ «اشحن مبلغ الرحلة الآن» — screens/t2/ConfirmRideT2.tsx
- زرّ «أزل الصورة» — screens/t2/FeedbackT2.tsx
- زرّ «أرفق صورة شاشة (اختياري)» — screens/t2/FeedbackT2.tsx
- زرّ «العودة إلى الرئيسية» — screens/t2/FirstRideT2.tsx
- زرّ «حاول مرة ثانية» — screens/t2/FirstRideT2.tsx
- زرّ «تعديل الراكب» — screens/t2/ForOtherT2.tsx
- زرّ «إزالة — الرحلة لي» — screens/t2/ForOtherT2.tsx
- زرّ «اطلبها لغيرك — يصله الكابتنُ ويتصل به باسمه ورقمه.» — screens/t2/ForOtherT2.tsx
- خانة «الاسم كما يناديه الكابتن» — screens/t2/ForOtherT2.tsx
- زرّ «شارك رابط التتبّع» — screens/t2/ForOtherT2.tsx
- زرّ «الوضع الليلي» — screens/t2/HomeMapT2.tsx
- زرّ «ابحث عن وجهتك أو حدّدها بالدبوس» — screens/t2/HomeMapT2.tsx
- زرّ «ساعةٌ أقل» — screens/t2/HourlyT2.tsx
- زرّ «ساعةٌ أكثر» — screens/t2/HourlyT2.tsx
- زرّ «ادفع الساعاتِ نقداً بدل المحفظة» — screens/t2/HourlyT2.tsx
- زرّ «تفاوض على السعر» — screens/t2/NegotiationT2.tsx
- زرّ «اقبل» — screens/t2/NegotiationT2.tsx
- زرّ «ارفض — كابتنٌ آخر بعرضي» — screens/t2/NegotiationT2.tsx
- زرّ «غيّر عرضك» — screens/t2/NegotiationT2.tsx
- زرّ «أقبل أي كابتن متاح» — screens/t2/OutcomeT2.tsx
- زرّ «ارفع عرضك أو اطلب بالسعر العاديّ» — screens/t2/OutcomeT2.tsx
- زرّ «الدفع من باقة الكيلومترات» — screens/t2/PackageOptionT2.tsx
- زرّ «اشحن كيلومتراتٍ إضافيّة» — screens/t2/PackageOptionT2.tsx
- زرّ «تعديل بيانات الطرد» — screens/t2/ParcelT2.tsx
- زرّ «اقرأ الشروط، واكتب الغرضَ ومن يسلّمه للكابتن.» — screens/t2/ParcelT2.tsx
- زرّ «قرأتُ الشروط وأوافق عليها» — screens/t2/ParcelT2.tsx
- خانة «مثلاً: شاحن هاتف على طاولة المدخل» — screens/t2/ParcelT2.tsx
- خانة «الاسم كما يناديه الكابتن» — screens/t2/ParcelT2.tsx
- خانة «الحيّ والشارع والبناية» — screens/t2/ParcelT2.tsx
- رابط «افتح الموقع في الخرائط» — screens/t2/PublicTrackT2.tsx
- زرّ «فتح الخريطة» — screens/t2/RiderHomeT2.tsx
- زرّ «إغلاق الخريطة» — screens/t2/RiderHomeT2.tsx
- زرّ «إلى أين؟ اطلب رحلة» — screens/t2/RiderHomeT2.tsx
- زرّ «فهمت» — screens/t2/RiderHomeT2.tsx
- زرّ «الوضع الليلي» — screens/t2/RiderHomeT2.tsx
- زرّ «اختر على الخريطة» — screens/t2/RiderHomeT2.tsx
- زرّ «تسوّق — TAXO MARKET» — screens/t2/RiderHomeT2.tsx
- زرّ «تسوّق — TAXO MARKET» — screens/t2/RiderHomeT2.tsx
- زرّ «صغّر الورقة» — screens/t2/SheetT2.tsx
- زرّ «شارك رحلتك مع شخص تثق به» — screens/t2/TrackingT2.tsx
- زرّ «الوضع الليلي» — screens/t2/TrackingT2.tsx
- زرّ «شحن المحفظة بالبطاقة» — screens/t2/WalletT2.tsx
- زرّ «شحن المحفظة بالبطاقة» — screens/t2/WalletT2.tsx
- زرّ «إخفاء كلمة المرور» — taxo2/Auth.tsx
- زرّ «اختر التاريخ» — taxo2/Auth.tsx
- زرّ «ابدأ التسجيل» — taxo2/Auth.tsx
- زرّ «لدي حساب بالفعل» — taxo2/Auth.tsx
- زرّ «تجربة كضيف» — taxo2/W1.tsx
- زرّ «لديّ حساب — دخول» — taxo2/W1.tsx
- زرّ «تجربة كضيف — بلا رقمٍ ولا حساب» — taxo2/W1.tsx

### الغائب — صوت (40)

- taxo2_accepted_1.ogg
- taxo2_accepted_2.ogg
- taxo2_accepted_3.ogg
- taxo2_accepted_4.ogg
- taxo2_accepted_5.ogg
- taxo2_captain_arrived_1.ogg
- taxo2_captain_arrived_2.ogg
- taxo2_captain_arrived_3.ogg
- taxo2_captain_arrived_4.ogg
- taxo2_captain_arrived_5.ogg
- taxo2_ended_1.ogg
- taxo2_ended_2.ogg
- taxo2_ended_3.ogg
- taxo2_ended_4.ogg
- taxo2_ended_5.ogg
- taxo2_payment_1.ogg
- taxo2_payment_2.ogg
- taxo2_payment_3.ogg
- taxo2_payment_4.ogg
- taxo2_payment_5.ogg
- taxo2_started_1.ogg
- taxo2_started_2.ogg
- taxo2_started_3.ogg
- taxo2_started_4.ogg
- taxo2_started_5.ogg
- taxo_accepted.ogg
- taxo_approaching.ogg
- taxo_arrived.ogg
- taxo_call.ogg
- taxo_captain_arrived_1.ogg
- taxo_captain_arrived_2.ogg
- taxo_captain_arrived_3.ogg
- taxo_ended.ogg
- taxo_notify.ogg
- taxo_payment.ogg
- taxo_ride_update_1.ogg
- taxo_ride_update_2.ogg
- taxo_ride_update_3.ogg
- taxo_started.ogg
- taxo_z_beep_short.ogg

### الغائب — قناة إشعار (13)

- taxo.accepted
- taxo.accepted.s2_5
- taxo.approaching
- taxo.arrived
- taxo.bubble.session
- taxo.call
- taxo.call.v2
- taxo.ended
- taxo.general
- taxo.general.beep
- taxo.payment
- taxo.ride.live
- taxo.started

### الغائب — ودجة (17)

- tw_info_current
- tw_info_discount
- tw_info_favorites
- tw_info_home
- tw_info_nearest
- tw_info_offers
- tw_info_on_the_way
- tw_info_points
- tw_info_quick
- tw_info_recent
- tw_info_request
- tw_info_schedule
- tw_info_services
- tw_info_wallet
- tw_info_work
- widget_ride_info
- widget_rider_quick_info

### الغائب — رابط عميق (1)

- taxo-driver://handoff

### الغائب — وظيفة أصليّة (8)

- AppUpdate
- HmsPush
- InstallReferrer
- RideLive
- RiderBubble
- SystemBars
- TextZoom
- VolumeTrigger

## الكابتن

ملفّاتُ شاشاته 64 · وما تصله باستيراد (مع المنقول والجسر) 181.

| البند | في الجرد | في شاشاتها | منقولٌ يُستعمل | غائب | لا يُقاس | الحاضر ٪ |
|---|---|---|---|---|---|---|
| نصّ | 2694 | 1656 | 474 | 564 | 0 | 79٪ |
| باب خادم | 237 | 1 | 152 | 53 | 31 | 74٪ |
| مفتاح إدارة يقرؤه التطبيق | 102 | 28 | 67 | 7 | 0 | 93٪ |
| حدث مباشر | 30 | 16 | 14 | 0 | 0 | 100٪ |
| حفظ على الجهاز | 70 | 3 | 40 | 27 | 0 | 61٪ |
| كود خطأ يعامله باسمه | 20 | 10 | 3 | 7 | 0 | 65٪ |
| زرٌّ أو خانةٌ أو رابط | 732 | 451 | 0 | 98 | 183 | 82٪ |
| صوت | 28 | 0 | 0 | 28 | 0 | 0٪ |
| قناة إشعار | 14 | 0 | 0 | 14 | 0 | 0٪ |
| ودجة | 7 | 7 | 0 | 0 | 0 | 100٪ |
| رابط عميق | 3 | 0 | 0 | 3 | 0 | 0٪ |
| وظيفة أصليّة | 17 | 12 | 0 | 5 | 0 | 71٪ |

### الملفّاتُ الأصليّة بنصوصها — الأكثرُ غياباً أوّلاً

| الملفُّ في التطبيق الحاليّ | نصوصُه | حاضر | غائب |
|---|---|---|---|
| `lib/founder-art.ts` | 36 | 7 | 29 |
| `screens/t2/CommsT2.tsx` | 50 | 21 | 29 |
| `screens/t2/HomeT2.tsx` | 60 | 32 | 28 |
| `screens/t2/OfferT2.tsx` | 39 | 15 | 24 |
| `lib/open-layers.ts` | 25 | 6 | 19 |
| `screens/t2/RideT2.tsx` | 50 | 31 | 19 |
| `taxo2/Fx.tsx` | 24 | 5 | 19 |
| `screens/t2/CommitmentT2.tsx` | 22 | 4 | 18 |
| `lib/app-tour.tsx` | 21 | 4 | 17 |
| `screens/t2/CaptainCardsT2.tsx` | 26 | 10 | 16 |
| `screens/t2/SubscriptionCardT2.tsx` | 18 | 4 | 14 |
| `components/ProfilePhoto.tsx` | 18 | 5 | 13 |
| `lib/invite-sticker.ts` | 12 | 0 | 12 |
| `screens/CardReturn.tsx` | 15 | 3 | 12 |
| `lib/comms.tsx` | 13 | 2 | 11 |
| `screens/t2/DestinationSearchT2.tsx` | 13 | 2 | 11 |
| `screens/Login.tsx` | 22 | 12 | 10 |
| `components/skins/FounderGiftCard.tsx` | 12 | 3 | 9 |
| `lib/reconsent-gate.tsx` | 12 | 3 | 9 |
| `screens/t2/HourlyT2.tsx` | 18 | 9 | 9 |
| `screens/t2/ParcelT2.tsx` | 13 | 4 | 9 |
| `screens/t2/YourCarT2.tsx` | 14 | 5 | 9 |
| `components/skins/GiftCardSheet.tsx` | 10 | 2 | 8 |
| `components/t2/BubbleSettingsT2.tsx` | 13 | 5 | 8 |
| `screens/Home.tsx` | 15 | 7 | 8 |
| `screens/t2/WomenRideT2.tsx` | 8 | 0 | 8 |
| `components/ui/ErrorBoundary.tsx` | 11 | 4 | 7 |
| `screens/Subscription.tsx` | 52 | 45 | 7 |
| `components/CliqTransferSheet.tsx` | 9 | 3 | 6 |
| `components/home/CaptainHome.tsx` | 12 | 6 | 6 |
| `lib/sofizpay-cvv.tsx` | 11 | 5 | 6 |
| `lib/switch-app.ts` | 7 | 1 | 6 |
| `taxo2/Auth.tsx` | 30 | 24 | 6 |
| `taxo2/W1.tsx` | 11 | 5 | 6 |
| `components/t2/TestMarket.tsx` | 5 | 0 | 5 |
| `components/welcome/Welcome.tsx` | 6 | 1 | 5 |
| `lib/location-help.ts` | 5 | 0 | 5 |
| `lib/savings-art.ts` | 6 | 1 | 5 |
| `taxo2/splash/plugin.ts` | 5 | 0 | 5 |
| `components/DisplaySettings.tsx` | 4 | 0 | 4 |
| `components/ride/EmergencyT2.tsx` | 6 | 2 | 4 |
| `components/ride/RiderAvatar.tsx` | 7 | 3 | 4 |
| `components/skins/CelebrationSheet.tsx` | 5 | 1 | 4 |
| `lib/pay-return.tsx` | 4 | 0 | 4 |
| `lib/update-gate.tsx` | 6 | 2 | 4 |
| `screens/Account.tsx` | 85 | 81 | 4 |
| `screens/Referrals.tsx` | 50 | 46 | 4 |
| `screens/Settings.tsx` | 38 | 34 | 4 |
| `screens/t2/ForOtherT2.tsx` | 6 | 2 | 4 |
| `screens/t2/PlansPreviewT2.tsx` | 9 | 5 | 4 |
| `components/ActiveRide.tsx` | 39 | 36 | 3 |
| `components/BottomNavT2.tsx` | 3 | 0 | 3 |
| `components/map/RoadReportButton.tsx` | 5 | 2 | 3 |
| `components/StaleShellNotice.tsx` | 5 | 2 | 3 |
| `components/TripInvoiceButton.tsx` | 3 | 0 | 3 |
| `lib/follow.ts` | 3 | 0 | 3 |
| `screens/t2/FounderT2.tsx` | 18 | 15 | 3 |
| `screens/t2/SettingsT2.tsx` | 69 | 66 | 3 |
| `components/home/MapCard.tsx` | 2 | 0 | 2 |
| `components/home/PromoBanners.tsx` | 3 | 1 | 2 |
| `components/LocationHelpNotice.tsx` | 2 | 0 | 2 |
| `components/OfferSheet.tsx` | 14 | 12 | 2 |
| `components/PermissionNotice.tsx` | 3 | 1 | 2 |
| `components/PhonePendingNotice.tsx` | 4 | 2 | 2 |
| `components/t2/AddWidgetCard.tsx` | 4 | 2 | 2 |
| `components/t2/CliqAliasCard.tsx` | 4 | 2 | 2 |
| `components/t2/VerifyCode.tsx` | 20 | 18 | 2 |
| `lib/map-rtl.ts` | 2 | 0 | 2 |
| `lib/ride-notice.ts` | 4 | 2 | 2 |
| `screens/Pending.tsx` | 23 | 21 | 2 |
| `screens/PermissionsIntro.tsx` | 4 | 2 | 2 |
| `screens/RateRider.tsx` | 7 | 5 | 2 |
| `screens/Register.tsx` | 24 | 22 | 2 |
| `screens/t2/GiftPointsT2.tsx` | 88 | 86 | 2 |
| `screens/t2/SubscriptionT2.tsx` | 47 | 45 | 2 |
| `screens/Vehicle.tsx` | 38 | 36 | 2 |
| `App.tsx` | 1 | 0 | 1 |
| `components/city/CityField.tsx` | 15 | 14 | 1 |
| `components/DemoBanner.tsx` | 2 | 1 | 1 |
| `components/home/AdBoard.tsx` | 6 | 5 | 1 |
| `components/map/MapView.tsx` | 4 | 3 | 1 |
| `components/t2/CountryPick.tsx` | 10 | 9 | 1 |
| `components/t2/RegisterTop.tsx` | 5 | 4 | 1 |
| `components/vehicle/VehiclePickers.tsx` | 23 | 22 | 1 |
| `components/WomenModeNotice.tsx` | 2 | 1 | 1 |
| `lib/crash-reports.ts` | 2 | 1 | 1 |
| `lib/hardware-back.ts` | 1 | 0 | 1 |
| `lib/map-engine.ts` | 1 | 0 | 1 |
| `lib/online-service.ts` | 2 | 1 | 1 |
| `lib/paymentRequests.ts` | 5 | 4 | 1 |
| `lib/sound.ts` | 1 | 0 | 1 |
| `screens/CityAsk.tsx` | 7 | 6 | 1 |
| `screens/Collect.tsx` | 23 | 22 | 1 |
| `screens/Missions.tsx` | 21 | 20 | 1 |
| `screens/t2/CardPassT2.tsx` | 19 | 18 | 1 |
| `screens/t2/CardRedeemT2.tsx` | 14 | 13 | 1 |
| `screens/t2/LaunchT2.tsx` | 3 | 2 | 1 |
| `screens/t2/PayDz.tsx` | 24 | 23 | 1 |
| `screens/t2/PayReturnT2.tsx` | 32 | 31 | 1 |
| `screens/t2/SavingsT2.tsx` | 61 | 60 | 1 |
| `screens/t2/VehicleT2.tsx` | 30 | 29 | 1 |
| `screens/t2/WalletT2.tsx` | 47 | 46 | 1 |
| `taxo2/DateField.tsx` | 2 | 1 | 1 |

ملفّاتٌ نصوصُها كلُّها حاضرة: 109 من 212.

### الغائب — نصّ (564)

- — حتى {0} — screens/Subscription.tsx، screens/t2/SubscriptionT2.tsx
- — يتبقّى {0} — screens/Home.tsx
- ، {0} — screens/t2/HomeT2.tsx
- · {0} د — screens/t2/OfferT2.tsx
- · استفدتَ من «{0}» من قبل — screens/t2/SubscriptionT2.tsx
- · المستوى {0} — components/home/CaptainHome.tsx
- · حتى {0} كم — screens/t2/HourlyT2.tsx، screens/t2/OfferT2.tsx
- · حكومي — lib/open-layers.ts
- · خاص — lib/open-layers.ts
- · قُرئت — screens/t2/CommsT2.tsx
- (function(){var A={0},B={1},b=document.getElementById("boot"),I={start:performance.now(),variant:"short",reduced:false,snow:false,build:B,door:[0,0,0],xc:[195,422],s:1}; try{var s=Math.min(innerWidth/390,innerHeight/844);b.style.setProperty("--sp-s",String(s));I.s=s; var r=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches),seen=null; try{seen=localStorage.getItem("taxo.splash.build")}catch(e){} var v=seen===B?"short":"full",sn=null,a,fx=b.querySelector(".sp-fx"),mk=b.querySelector(".sp-mk");I.variant=v;I.reduced=r; try{sn=JSON.parse(localStorage.getItem("taxo.snow")//"null")}catch(e){} var t=new Date(),dy=t.getFullYear()+"-"+("0"+(t.getMonth()+1)).slice(-2)+"-"+("0"+t.getDate()).slice(-2); sn=!r&&!!sn&&sn.enabled===true&&(!sn.starts_on//dy>=sn.starts_on)&&(!sn.ends_on//dy<=sn.ends_on);a=sn&&v==="short"?A.shortSnow:A[v]; if(r){mk.innerHTML=A.still;b.className="sp-rm";I.door=A.rmDoor}else{fx.innerHTML=a.fx;mk.innerHTML=a.mark;I.door=a.door;I.xc=a.xc; if(sn){try{{2}}catch(e){}} if(v==="full"){var fr=false;try{fr=localStorage.getItem("taxo.lang")==="fr"}catch(e){}var k=document.createElement("span");k.className="sp-skip";k.textContent=fr?"Touchez l’écran pour passer":"المس الشاشة للتخطّي";b.appendChild(k); var go=function(){b.removeEventListener("pointerdown",go);b.className+=" sp-skipped";try{b.getAnimations({subtree:true}).forEach(function(x){try{x.finish()}catch(e){}})}catch(e){} I.start=Math.min(I.start,performance.now()-I.door[0]);I.skipped=true;try{window.dispatchEvent(new Event("taxo-splash-skip"))}catch(e){}};b.addEventListener("pointerdown",go)}}}catch(e){} setTimeout(function(){if(window.__taxoUp//!document.getElementById("boot")//b.querySelector(".sp-fail"))return;var fr=false;try{fr=localStorage.getItem("taxo.lang")==="fr"}catch(e){} var w=document.createElement("div"),p=document.createElement("p"),u=document.createElement("button");w.className="sp-fail";w.setAttribute("role","alert"); p.textContent=fr?"L’application n’a pas pu s’ouvrir.":"تعذّر فتحُ التطبيق.";u.type="button";u.textContent=fr?"Réessayer":"إعادة المحاولة"; u.addEventListener("click",function(){location.reload()});w.appendChild(p);w.appendChild(u);b.appendChild(w);b.className+=" sp-failed"},9000); window.__taxoSplash=I})(); — taxo2/splash/plugin.ts
- [call] تعذّر رفع التسجيل — lib/comms.tsx
- [map-engine] تعذّرت خريطةُ البيانات المفتوحة — الرجوعُ إلى Mapbox: — lib/map-engine.ts
- [map-rtl] تعذّر تحميل ملحق العربية لـMapLibre: — lib/map-rtl.ts
- [map-rtl] تعذّر تحميل ملحق العربية: — lib/map-rtl.ts
- [sound] تعذّر تحميل {0} — lib/sound.ts
- {0} أسبوع متتالي 🔥 — lib/savings-art.ts
- {0} إلكترونياً · {1} {2} — screens/t2/OfferT2.tsx
- {0} د · — screens/t2/RideT2.tsx
- {0} عن كلِّ باقةٍ تشتريها — screens/t2/GiftPointsT2.tsx
- {0} غير مقروءة — screens/t2/CommsT2.tsx
- {0} كم · {1} د — screens/t2/OfferT2.tsx
- {0}، {1}: {2} — components/BottomNavT2.tsx
- {0}: خصم {1} {2} تتحمّله — screens/t2/OfferT2.tsx
- {0}: خصم {1} {2} تتحمّله — صافيك تقريباً {3} {2} — screens/t2/OfferT2.tsx
- {0}: خصم {1} {2} على الراكب — لا يُنقص أجرتك — screens/t2/OfferT2.tsx
- {0}{1} كم متبقية — screens/t2/RideT2.tsx
- {0}{1}، {2} — screens/t2/HomeT2.tsx
- <svg xmlns="http://www.w3.org/2000/svg" width="{0}" height="{1}" viewBox="0 0 300 280"> <polygon points="{2}" fill="{3}"/><circle cx="150" cy="141" r="92" fill="#0E0F12"/> <circle cx="150" cy="141" r="80" fill="none" stroke="{4}" stroke-width="3"/> <g transform="translate(150 118)"><rect x="-26" y="-6.5" width="52" height="13" rx="6.5" fill="#E4E5E8" transform="rotate(-50)"/> <rect x="-26" y="-6.5" width="52" height="13" rx="6.5" fill="{5}" transform="rotate(50)"/></g> <text x="150" y="170" text-anchor="middle" font-family="Reem Kufi, sans-serif" font-weight="700" font-size="24" fill="#F4F5F7">مؤسِّس</text> <text x="150" y="192" text-anchor="middle" font-family="Inter, sans-serif" font-weight="600" font-size="10" letter-spacing="2" fill="{6}">{7} · {8}</text></svg> — lib/founder-art.ts
- 3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف. — lib/sofizpay-cvv.tsx
- 30 يوماً · الأوفر للمتفرغ — screens/Subscription.tsx
- 7 أيام · الأوفر للدوام الجزئي — screens/Subscription.tsx
- آخر رحلة ✓ — سأخرج من الاستقبال بعدها — screens/t2/RideT2.tsx
- ابحث عن وجهتك — screens/t2/DestinationSearchT2.tsx، screens/t2/HomeT2.tsx
- ابدأ الاستقبال متى شئت — lib/app-tour.tsx
- ابدأ التسجيل — taxo2/Auth.tsx
- أبريل — lib/founder-art.ts
- أبلغ — screens/t2/CommsT2.tsx
- أبلغ عن الرسالة — screens/t2/CommsT2.tsx
- اتصل بالراكب — screens/t2/ForOtherT2.tsx
- اتّصل بالطوارئ — components/ride/EmergencyT2.tsx
- اتصل بالمستلم — screens/t2/ParcelT2.tsx
- اتصل بمن يسلّمك الغرض — screens/t2/ParcelT2.tsx
- اتّصل لتبدأ مدّةَ اليوم — screens/t2/CommitmentT2.tsx
- أثرٌ ذهبيّ — taxo2/Fx.tsx
- اجعلها وجهتي — screens/t2/HomeT2.tsx
- احتيال — screens/t2/CommsT2.tsx
- احذف من الأخيرة — screens/t2/DestinationSearchT2.tsx
- احفظ الصورة بلقطة شاشة، ثم شاركها في حالة واتساب. — screens/t2/SavingsT2.tsx
- اختاري دولتك — components/t2/CountryPick.tsx
- اختر اللون — components/skins/FounderGiftCard.tsx
- اختر الموعد — taxo2/DateField.tsx
- اختر سيارةً من متجر المركبات لتظهر هنا وعلى خريطة راكبك — screens/t2/YourCarT2.tsx
- اختر وجهتك، وثبّت نقطة الالتقاط على الخريطة، وأقربُ كابتن يصلك. — lib/app-tour.tsx
- اختيار من المعرض — components/ProfilePhoto.tsx
- إخفاء القواعد — screens/t2/CommitmentT2.tsx
- إخفاء النص الكامل — lib/reconsent-gate.tsx
- إخفاء كلمة المرور — taxo2/Auth.tsx
- ادخل بحسابي — screens/Register.tsx
- أدخل رقم هاتفك لتسجيل الدخول — screens/Login.tsx
- ادفع كما يناسبك — lib/app-tour.tsx
- أرباحُك في التطبيق — components/welcome/Welcome.tsx
- أرباحك ومحفظتك — lib/app-tour.tsx
- أرسل رمز الدخول — screens/Login.tsx
- أرسل عرضي — screens/t2/OfferT2.tsx
- إرشادٌ إلى الراكب ثمّ إلى وجهته، ومحادثةٌ ومكالمةٌ بلا كشف الأرقام. — lib/app-tour.tsx
- ارفض الغرض — screens/t2/ParcelT2.tsx
- ازدحام — lib/open-layers.ts
- إساءة — screens/t2/CommsT2.tsx
- استراحاتُك {0} من {1} — بقي {2} — screens/t2/CommitmentT2.tsx
- استراحةٌ الآن {0} من {1} — screens/t2/CommitmentT2.tsx
- استُرجع المبلغ — screens/CardReturn.tsx
- أستقبل ركاباً: — screens/Home.tsx، screens/t2/HomeT2.tsx
- استلم سيّارتك — components/skins/FounderGiftCard.tsx
- اسحب عرضي — screens/t2/OfferT2.tsx
- اسحب لإنهاء الرحلة — screens/t2/RideT2.tsx
- اشترِ البطاقات — screens/t2/CaptainCardsT2.tsx
- اشتراك « — components/home/AdBoard.tsx، components/home/PromoBanners.tsx
- اشتراك TAXO — screens/t2/SubscriptionCardT2.tsx
- اشتراكك دائم · سفير TAXO — screens/t2/SubscriptionCardT2.tsx
- اشتراكك ساري — يتبقّى {0} — screens/t2/YourCarT2.tsx
- اشتراكك ساري — ينتهي خلال أقل من يوم — screens/t2/YourCarT2.tsx
- اشتراكك ساري{0} — screens/Home.tsx
- اشتريتَ {0} بطاقة — خُصم {1} {2}، ورصيدُك الآن {3} {2}. — screens/t2/CaptainCardsT2.tsx
- اشتغل وتعرف تكلفتك من أوّل الشهر — screens/t2/SubscriptionCardT2.tsx
- إشعارات غير مقروءة — components/BottomNavT2.tsx
- أشكالٌ جديدة لمركبتك — screens/t2/YourCarT2.tsx
- اضغط «ابدأ الاستقبال» فتصلك الطلبات القريبة، و«إيقاف الاستقبال» حين تنهي نوبتك. — lib/app-tour.tsx
- اضغط مرّةً أخرى للخروج — lib/hardware-back.ts
- أضف عنوان كليك — components/t2/CliqAliasCard.tsx
- أضف ملفّ الكابتن إلى حسابي — screens/Login.tsx
- أضف ودجت TAXO لشاشتك — components/t2/AddWidgetCard.tsx
- أضواء — taxo2/Fx.tsx
- اطلب رحلتك بلمسة — lib/app-tour.tsx
- اطلب مشاويرك من Taxo — برقمك نفسِه، بلا حسابٍ جديد — lib/switch-app.ts
- اطلب مشوارك من وين ما كنت — lib/invite-sticker.ts
- اطلبي مشاويرك من Taxo — برقمك نفسِه، بلا حسابٍ جديد — lib/switch-app.ts
- اطلبي من الراكبة رمز الرحلة — screens/t2/RideT2.tsx
- إظهار كلمة المرور — taxo2/Auth.tsx
- أعادت الإدارة المبلغ إلى بطاقتك. — screens/CardReturn.tsx
- اعتُمد في {0} · من أوائل الكباتن الذين بُنيت عليهم TAXO — lib/founder-art.ts
- أعد إرسال الرمز أولاً — components/t2/VerifyCode.tsx
- أعد الاستعلام — screens/CardReturn.tsx
- اعرض موقعي — lib/follow.ts
- اعرف الخطط — screens/t2/SubscriptionCardT2.tsx
- أغسطس — lib/founder-art.ts
- إغلاق الخريطة — components/home/MapCard.tsx، screens/t2/HomeT2.tsx
- افتح الإعداد — components/PermissionNotice.tsx
- افتح الرحلة لتعاود الاتصال أو تراسل — lib/comms.tsx
- افتح المحادثة لقراءتها — lib/comms.tsx
- افتح تطبيق TAXO — lib/pay-return.tsx
- افتح تطبيق TAXO لترى نتيجة دفعتك. لا تدفع مرّةً ثانية قبل أن تراها — ولا يُخصم شيءٌ لم يكتمل. — lib/pay-return.tsx
- افتح في الملاحة — screens/t2/HomeT2.tsx
- افتح للبيع — screens/t2/CaptainCardsT2.tsx
- افتح مركباتي — components/skins/CelebrationSheet.tsx
- اقرأ النص الكامل — lib/reconsent-gate.tsx
- اقرأ ما تغيّر، ثم اضغط «أوافق» للمتابعة. — lib/reconsent-gate.tsx
- اكتب اسم مكانٍ أو شارعٍ أو حيّ — وتصلك الطلباتُ في طريقك إليه — screens/t2/DestinationSearchT2.tsx
- اكتب رسالة… — screens/t2/CommsT2.tsx
- أكّد رقم هاتفك — components/PhonePendingNotice.tsx
- إكليل — taxo2/Fx.tsx
- الاتّصالُ بيدك — components/welcome/Welcome.tsx
- الأجرة قبل القبول — lib/app-tour.tsx
- الاستراحةُ الواحدة {0} على الأكثر، ومجموعُها {1}، ولا تُؤخذ دفعةً واحدة. — screens/t2/CommitmentT2.tsx
- الإشارة ضعيفة، اقترب من نافذة أو اخرج قليلاً ثم اضغط تحديث — lib/location-help.ts
- التبديل إلى الراكب — lib/switch-app.ts
- التبديل إلى الراكبة — lib/switch-app.ts
- التصاق بالحافة — components/t2/BubbleSettingsT2.tsx
- التقاط صورة — components/ProfilePhoto.tsx
- التكبير — components/ProfilePhoto.tsx
- التنقّل الرئيسيّ — components/BottomNavT2.tsx
- الخريطة تتبعك — lib/follow.ts
- الخريطة تدور مع اتجاهك — lib/follow.ts
- الخريطة غير متاحة الآن — حاول بعد قليل — components/map/MapView.tsx
- الخطط المتاحة — screens/Subscription.tsx
- الدخولُ برمز التحقق غير متاح الآن — حاول بعد قليل أو تواصل مع الدعم. — screens/Login.tsx
- الدفع: {0} — screens/t2/OfferT2.tsx
- الذهبية / CIB — lib/sofizpay-cvv.tsx
- الرقم التسلسلي — lib/founder-art.ts
- السعر قبل التأكيد — lib/app-tour.tsx
- السِمة الوردية — screens/Settings.tsx، screens/t2/SettingsT2.tsx
- الشبكةُ ضعيفة… — screens/t2/CommsT2.tsx
- الشفافيّة — components/t2/BubbleSettingsT2.tsx
- الشهادة PDF (A4) — lib/founder-art.ts
- الشهادة PNG — lib/founder-art.ts
- الطريق والراكب أمامك — lib/app-tour.tsx
- الطلب مرتفع حولك الآن — screens/t2/HomeT2.tsx
- ألعاب نارية — taxo2/Fx.tsx
- العودة للرئيسية — components/ui/ErrorBoundary.tsx
- إلغاء وجهتي — screens/t2/HomeT2.tsx
- الغرض: — screens/t2/ParcelT2.tsx
- أُلغيت العملية — screens/CardReturn.tsx
- الفهرس — components/vehicle/VehiclePickers.tsx
- الكيلومترات المشمولة: — screens/t2/HourlyT2.tsx
- المحادثةُ غيرُ متاحةٍ الآن. — screens/t2/CommsT2.tsx
- المحصَّل − العمولة — screens/t2/HomeT2.tsx
- المكالمة — screens/t2/CommsT2.tsx
- النقاطُ تتحوّل إلى «رصيد اشتراك» يدفع اشتراك TAXO وحدَه — لا يُسحب ولا يُحوَّل ولا يُصرف نقداً. — screens/t2/CommitmentT2.tsx
- الوجهاتُ يقولها الراكب — screens/t2/OfferT2.tsx، screens/t2/RideT2.tsx
- الوضع الليلي — screens/t2/HomeT2.tsx
- الوضع النهاري — screens/t2/HomeT2.tsx
- الوقتُ الباقي — screens/t2/HourlyT2.tsx
- إلى نقطة الالتقاء — screens/t2/RideT2.tsx
- اليومُ يُحتسب إن عملت {0} متّصلةً بين {1} و{2}. — screens/t2/CommitmentT2.tsx
- امسح البحث — screens/t2/DestinationSearchT2.tsx
- امسح الكود ونزّل TAXO، — lib/invite-sticker.ts
- إن لم يُفتح: افتح التطبيق بنفسك، وستظهر لك النتيجة. — lib/pay-return.tsx
- انتهت الرحلة، فلا اتصال الآن. — screens/t2/CommsT2.tsx
- انتهت الرحلة، وأُغلقت المحادثة. — screens/t2/CommsT2.tsx
- انتهت المكالمة — screens/t2/CommsT2.tsx
- انتهت المكالمة · {0} — screens/t2/CommsT2.tsx
- انتهت نافذةُ اليوم — screens/t2/CommitmentT2.tsx
- إنشاء حساب كابتن — الخطوة {0} من {1}: {2} — components/t2/RegisterTop.tsx
- انضمّ كابتناً — components/welcome/Welcome.tsx
- انطلق مع — taxo2/Auth.tsx
- انقضت المهلة — components/CliqTransferSheet.tsx
- انقطعت مدّتُك — screens/t2/CommitmentT2.tsx
- أو اكتب كودي وأنت بتسجّل: — lib/invite-sticker.ts
- إيقاف الاستقبال — screens/Home.tsx
- أين أجد CVV2؟ — lib/sofizpay-cvv.tsx
- باقات الاشتراك — screens/t2/PlansPreviewT2.tsx
- بالمتابعة توافق على — taxo2/W1.tsx
- بانتظار الشبكة — سيُرسل حين تعود — screens/Home.tsx
- بانتظار الطلبات — screens/t2/HomeT2.tsx
- بانتظار الطلبات… — screens/Home.tsx
- بطاقاتي غيرُ المبيعة — screens/t2/CaptainCardsT2.tsx
- بطاقة الحالة 1080×1920 — lib/founder-art.ts
- بطاقة الملفّ — lib/founder-art.ts
- بطاقة المنشور 1080×1350 — lib/founder-art.ts
- بقي لك اليوم {0} بطاقة · رصيدُ محفظتك {1} {2} — screens/t2/CaptainCardsT2.tsx
- بلا رسومٍ ولا تكاليفَ أخرى — screens/t2/SubscriptionCardT2.tsx
- بلا عمولة على الرحلة حالياً — screens/t2/SubscriptionCardT2.tsx
- بلّغ عن هذه الصورة — components/ride/RiderAvatar.tsx
- بلّغتَ عن هذا من قبل — components/map/RoadReportButton.tsx
- بيعُ بطاقات TAXO غيرُ مفتوحٍ في بلدك الآن. — screens/t2/CaptainCardsT2.tsx
- تابع كابتنك وشارك رحلتك — lib/app-tour.tsx
- تاريخ الميلاد (اختياري) — taxo2/Auth.tsx
- تأكّد من الإملاء أو جرّب اسماً أقصر — أو حدّد المكان على الخريطة — screens/t2/DestinationSearchT2.tsx
- تأكّد من وصولها إلى حسابك قبل أن تؤكد — تأكيدُك هو ما يُثبّت الدفعة، والمال يبقى معك ولا يمر بمحفظتك. — components/CliqTransferSheet.tsx
- تأكيد البلاغ — components/ride/RiderAvatar.tsx
- تباين عالٍ — components/DisplaySettings.tsx
- تبديل المظهر — components/home/CaptainHome.tsx
- تجاوز الانتظارُ السقف — يمكنك إنهاء الرحلة عند هذه المحطة بدل الاستئناف. — components/ActiveRide.tsx، screens/t2/RideT2.tsx
- تجربة كضيف — taxo2/W1.tsx
- تجربة كضيف — بلا رقمٍ ولا حساب — taxo2/W1.tsx
- تُحتسب من هاتفٍ حقيقيّ داخل منطقة الخدمة، بلا محاكٍ ولا موقعٍ وهميّ، ولحسابٍ واحدٍ في الجهاز. — screens/t2/CommitmentT2.tsx
- تحديث الموقع الحالي — lib/location-help.ts
- تحديثٌ جديدٌ متاح — lib/update-gate.tsx
- تحديثٌ مطلوبٌ للمتابعة — lib/update-gate.tsx
- تحرّش — screens/t2/CommsT2.tsx
- تحقّق من الاتصال ثمّ أعد المحاولة — أو حدّد المكان على الخريطة — screens/t2/DestinationSearchT2.tsx
- تحقّق من الشهادة — lib/founder-art.ts
- تحقّق يومُك — تُضاف النقاطُ بعد منتصف الليل — screens/t2/CommitmentT2.tsx
- تخطٍّ — lib/app-tour.tsx
- تخطي — screens/RateRider.tsx
- تدفع {0} {1} — screens/t2/CaptainCardsT2.tsx
- تُدفع الساعاتُ المحجوزة من محفظة الراكب عند البدء — screens/t2/HourlyT2.tsx
- تراجع الإدارة مستنداتك عادةً خلال 24 ساعة. — screens/Pending.tsx
- ترفض الطرد عند الاستلام؟ — screens/t2/ParcelT2.tsx
- ترفض الغرض عند الاستلام؟ — screens/t2/ParcelT2.tsx
- ترى الأجرة قبل أن تطلب، ولا مفاجآت في نهاية الرحلة. — lib/app-tour.tsx
- ترى السيارة على الخريطة لحظةً بلحظة، وتراسل الكابتن أو تتصل به بلا كشف رقمك، وترسل رابط رحلتك لمن تحب. — lib/app-tour.tsx
- ترى ما كسبته رحلةً رحلة، وتسحب من محفظتك، وتختار خطة الاشتراك التي تناسبك. — lib/app-tour.tsx
- تستلم الساعاتِ المحجوزة نقداً عند البدء — screens/t2/HourlyT2.tsx
- تشهد TAXO بأنّ — lib/founder-art.ts
- تصلك الطلباتُ القريبة منك، وتتّصل أو تتوقّف متى شئت، وأرباحُك أمامك في التطبيق. — components/welcome/Welcome.tsx
- تصلك الطلبات في اتّجاهها وحدها — screens/t2/HomeT2.tsx
- تصلك الطلبات في اتّجاهها وحدها حتى {0} — screens/t2/HomeT2.tsx
- تطبيق الرحلات في الأردن — lib/invite-sticker.ts
- تطبيق الرحلات في الجزائر — lib/invite-sticker.ts
- تطبيق الرحلات في ليبيا — lib/invite-sticker.ts
- تعديل الصورة — components/ProfilePhoto.tsx
- تعذّر {0} لخدمة الاستقبال — lib/online-service.ts
- تعذّر إرسال البلاغ — أعد المحاولة. — lib/comms.tsx
- تعذّر إرسال التنبيه — اتّصل بالطوارئ مباشرة — components/ride/EmergencyT2.tsx
- تعذّر الاتصال، الشبكةُ ضعيفة. — screens/t2/CommsT2.tsx
- تعذّر الإرسال — تحقّق من الاتصال وأعد المحاولة. — lib/comms.tsx
- تعذّر الاستعلام عن حال الدفع — screens/CardReturn.tsx
- تعذّر الاستلام — حاول مرّةً أخرى — components/skins/GiftCardSheet.tsx
- تعذّر الاستلام الآن — حاول بعد قليل. — components/skins/FounderGiftCard.tsx
- تعذّر الانتقال — components/t2/TestMarket.tsx
- تعذّر التحويل — screens/t2/CommitmentT2.tsx
- تعذّر الحفظ — حاول مرّةً أخرى — screens/t2/FounderT2.tsx
- تعذّر الدخول بالبصمة — screens/Login.tsx
- تعذّر الردّ — تحقّق من الاتصال. — lib/comms.tsx
- تعذّر الشراء — أعد المحاولة — screens/t2/CaptainCardsT2.tsx
- تعذّر إلغاء الطلب — screens/t2/WalletT2.tsx
- تعذّر بدء التجربة — تحقّق من الاتصال وأعد المحاولة — App.tsx
- تعذّر بدءُ المكالمة — تحقّق من الاتصال. — lib/comms.tsx
- تعذّر تجهيز الفاتورة — أعد المحاولة — components/TripInvoiceButton.tsx
- تعذّر تسجيل الدخول — أعد المحاولة — screens/Login.tsx
- تعذّر تنزيل الملصق — screens/Referrals.tsx
- تعذّر حذف الصورة — components/ProfilePhoto.tsx
- تعذّر حفظ الصورة — components/ProfilePhoto.tsx
- تعذّر حفظ موافقتك — تحقّق من الاتصال وأعد المحاولة. — lib/reconsent-gate.tsx
- تعذّر فتح البطاقة — screens/t2/CaptainCardsT2.tsx
- تعذّر فتح المحادثة — تحقّق من الاتصال. — lib/comms.tsx
- تعذّر فتح صفحة الدفع — جرّب مرة أخرى أو ادفع من محفظتك. — screens/Subscription.tsx
- تعذّر قراءة الباقات — screens/t2/PlansPreviewT2.tsx
- تعذّرت إضافة الملف — أعد المحاولة — screens/Login.tsx
- تعذّرت قراءة الصورة — اختر صورةً أخرى — components/ProfilePhoto.tsx
- تعطّلٌ أصليّ في أندرويد — {0} — lib/crash-reports.ts
- تعود الفقاعةُ إلى أقرب حافّةٍ حين تتركها. ولإخفائها اسحبها إلى ✕ أسفل الشاشة. — components/t2/BubbleSettingsT2.tsx
- تُلغى الرحلةُ بلا مالٍ على أحد. — screens/t2/ParcelT2.tsx
- تم تفعيل الوضع النسائي — يمكنك إطفاؤه من الإعدادات — components/WomenModeNotice.tsx
- تنتهي في {0} — screens/t2/SubscriptionCardT2.tsx
- تنزيل الفاتورة PDF — components/TripInvoiceButton.tsx
- توسيع — components/home/MapCard.tsx، screens/t2/HomeT2.tsx
- توهّج — taxo2/Fx.tsx
- توهّج المؤسِّس — taxo2/Fx.tsx
- جارٍ البحث — screens/t2/DestinationSearchT2.tsx
- جارٍ الحفظ… — components/ProfilePhoto.tsx
- جارٍ تجهيز الفاتورة… — components/TripInvoiceButton.tsx
- جارٍ تحديد موقعك… — components/LocationHelpNotice.tsx
- جارٍ قراءة العنوان… — screens/t2/HomeT2.tsx
- جامعة — lib/open-layers.ts
- حالتك واشتراكك على الشاشة الرئيسيّة بلمسة. — screens/t2/HomeT2.tsx، screens/t2/SettingsT2.tsx
- حتى الراكب — components/OfferSheet.tsx، screens/t2/OfferT2.tsx
- حتى مكان الغرض — screens/t2/OfferT2.tsx
- حدّث الآن — lib/update-gate.tsx
- حدث خطأ في هذه الشاشة — components/ui/ErrorBoundary.tsx
- حدّثنا شروطَنا — lib/reconsent-gate.tsx
- حدّد على الخريطة — screens/t2/DestinationSearchT2.tsx
- حرّك الصورةَ وكبّرها لتملأ الدائرة — components/ProfilePhoto.tsx
- حركة المحفظة: — screens/t2/HomeT2.tsx
- حسابُ تجربة — تصل كلَّ سوقٍ ولو كان مغلقاً، ورصيدُه «رصيد تجريبي» لا يغادر المنصّة — components/t2/TestMarket.tsx
- حسابك نفسُه في تطبيق Taxo — بلا تسجيل دخول — lib/switch-app.ts
- حُفظ الملصق في {0} — screens/Referrals.tsx
- حُفظ في {0} — screens/t2/FounderT2.tsx
- حقّقت هدفي! — lib/savings-art.ts
- حكومي — lib/open-layers.ts
- حلقةٌ حول الفقاعة تمتلئ بصافي اليوم — للعرض وحدَه. — components/t2/BubbleSettingsT2.tsx
- حمّل TAXO Driver — lib/founder-art.ts، lib/savings-art.ts
- حوالة كليك بانتظار تأكيدك — components/CliqTransferSheet.tsx
- حوّل {0} إلى رصيد اشتراك — screens/t2/CommitmentT2.tsx
- ختم المؤسِّس — taxo2/Fx.tsx
- خذ قيمتَها نقداً قبل أن تُريه الرمز. — screens/t2/CaptainCardsT2.tsx
- خريطة الطلب — screens/t2/HomeT2.tsx
- خطتك الحالية — screens/Subscription.tsx
- دائرة حكومية — lib/open-layers.ts
- ديسمبر — lib/founder-art.ts
- رائع — components/skins/FounderGiftCard.tsx
- رابطك وكودك — screens/Referrals.tsx
- راجع الإدارة — screens/Account.tsx
- رادار — taxo2/Fx.tsx
- راسِله بدلاً من ذلك — screens/t2/CommsT2.tsx
- راكب هذه الرحلة — screens/RateRider.tsx
- راكب TAXO — components/ActiveRide.tsx، screens/t2/RideT2.tsx
- رحلات اليوم — components/home/CaptainHome.tsx
- رحلة مشتركة — راكبان — components/ActiveRide.tsx، screens/t2/RideT2.tsx
- رحلةٌ مضمونةٌ أكّدتَها — إلغاؤها يأخذ من محفظتك حتى — screens/t2/RideT2.tsx
- رحلة نسائية · — screens/t2/WomenRideT2.tsx
- رُدّت — lib/paymentRequests.ts
- رسالةٌ جديدة من {0} — lib/comms.tsx
- رفضتَ هذا الإذن مرّتين، فلا يعرض النظام نافذته مرّةً أخرى. امنحه من إعدادات التطبيق متى شئت. — screens/PermissionsIntro.tsx
- رقمُك مسجّلٌ في التطبيق الآخر. أضِف هذا الملفّ إلى حسابك نفسِه — رقمٌ واحد، ومحفظةٌ منفصلةٌ لكلِّ ملفّ. — screens/Login.tsx
- ركبت معي؟ — lib/invite-sticker.ts
- ركبت TAXO 2 — lib/invite-sticker.ts
- رمز التحقق غير صحيح أو انتهت صلاحيته — components/t2/VerifyCode.tsx
- رمزٌ لمرّةٍ واحدة — وتبقى داخلاً حتى تخرج بنفسك. — screens/Login.tsx
- رمز QR للبطاقة — screens/t2/CaptainCardsT2.tsx
- سبتمبر — lib/founder-art.ts
- ستُحجب صورةُ هذا الراكب فوراً عن الجميع، ويُعرض البلاغُ على مشرفٍ يفصل فيه. ولا يُلغى البلاغُ بعد إرساله. — components/ride/RiderAvatar.tsx
- ستُحذف صورتك، ويظهر حرفُ اسمك بدلاً منها. — components/ProfilePhoto.tsx
- سجّل الدخول بحساب الكابتن، ثمّ افتح هذا الرابط من جديد. — screens/t2/CardPassT2.tsx
- سجّلتَ ببريدك، والرقمُ محجوزٌ باسمك ولم يُثبَت بعد — فلا محفظةَ حتى تؤكّده، ولا اعتمادَ لوثائقك. — components/PhonePendingNotice.tsx
- سطرٌ يوضّح ما وقع (اختياريّ) — screens/t2/CommsT2.tsx
- سوق التجربة — components/t2/TestMarket.tsx
- سيارة TAXO — screens/t2/YourCarT2.tsx
- سيارة TAXO بلون مركبتك — screens/t2/YourCarT2.tsx
- سيّارتُك الآن على الطريق — components/skins/FounderGiftCard.tsx
- سيّارتُك المرقّمة وصلت — components/skins/FounderGiftCard.tsx
- سيُرسل التقرير حين تعود الشبكة. — components/ui/ErrorBoundary.tsx
- شحنها راكب — screens/t2/CaptainCardsT2.tsx
- شرر — taxo2/Fx.tsx
- شفق — taxo2/Fx.tsx
- شكراً — البلاغُ ظاهرٌ الآن على الخريطة — components/map/RoadReportButton.tsx
- شكراً — يظهر حين يؤكّده كابتنٌ آخر — components/map/RoadReportButton.tsx
- شكراً لأنّك من أوائل كباتن TAXO. رقمُك لا يتكرّر، ويراه الراكبُ على سيّارتك بعد قبول الرحلة. — components/skins/FounderGiftCard.tsx
- شهادةُ كابتنٍ مؤسِّس — lib/founder-art.ts
- شهرياً — screens/t2/SubscriptionCardT2.tsx
- صافي ({0}) — components/home/CaptainHome.tsx
- صافيك تقريباً {0} {1} بعد عمولة {2}٪ — screens/t2/OfferT2.tsx
- صورة الراكب — components/ride/RiderAvatar.tsx
- صورة الملف — components/ProfilePhoto.tsx
- صورتك الجديدة قيد المراجعة — يرى الركّابُ صورتك المعتمَدة حتى تُعتمد. — screens/Account.tsx
- صورتُك الشخصيّةُ مطلوبةٌ للعمل فلا تُحذف — يمكنك تغييرُها. — screens/Account.tsx
- صيدلية — lib/open-layers.ts
- طبقة الزحام — screens/t2/HomeT2.tsx
- طريق مغلق — lib/open-layers.ts
- طريقك يبدأ هنا. — components/welcome/Welcome.tsx
- طلب جديد · — screens/t2/OfferT2.tsx
- طلب رحلة جديد — screens/t2/OfferT2.tsx
- ظهر البطاقة: الأرقام الثلاثة الأخيرة بجانب شريط التوقيع هي CVV2 — lib/sofizpay-cvv.tsx
- عُدتَ من صفحة الدفع — lib/pay-return.tsx
- عرض آخر — screens/t2/OfferT2.tsx
- عرض الراكب في التفاوض — المقدَّر — screens/t2/OfferT2.tsx
- عرضك في التفاوض — screens/t2/OfferT2.tsx
- عرضك في التفاوض — بانتظار جواب الراكب على — screens/t2/OfferT2.tsx
- على بعد {0} كم — screens/t2/HomeT2.tsx
- عمليات البحث الأخيرة — screens/t2/DestinationSearchT2.tsx
- عمولة {0}% فقط على كلِّ رحلة طوال اشتراكك — screens/t2/SubscriptionCardT2.tsx
- عمولة {0}% فقط على كلِّ رحلة طوال الشهر — screens/t2/SubscriptionCardT2.tsx
- عند نقطة الالتقاط منذ {0} — screens/t2/RideT2.tsx
- عيادة — lib/open-layers.ts
- غير ذلك — screens/t2/CommsT2.tsx
- غير متصل — components/home/CaptainHome.tsx، screens/t2/HomeT2.tsx
- غير متصلة — screens/t2/WomenRideT2.tsx
- غُيّرت بياناتٌ في رخصة المركبة، فعاد حسابُك «قيد المراجعة» حتى يعتمدها المشرف — ولا تصلك طلباتٌ حتى ذلك. — screens/Vehicle.tsx، screens/t2/VehicleT2.tsx
- فبراير — lib/founder-art.ts
- فتح إذن الموقع — lib/location-help.ts
- فتح إعدادات الموقع — lib/location-help.ts
- فتح الإعدادات — screens/PermissionsIntro.tsx
- فتح في الملاحة — screens/t2/RideT2.tsx
- فترتك المجّانيّة — screens/t2/SubscriptionCardT2.tsx
- فجر — taxo2/Fx.tsx
- فُعّل اشتراكك — تجد تفاصيله في شاشة الاشتراك. — screens/CardReturn.tsx
- فعّلناها لك. يراها راكبُك على الخريطة بعد قبول الرحلة، وتبدّلها متى شئت من «مركباتي». — components/skins/FounderGiftCard.tsx
- فندق — lib/open-layers.ts
- فهمت — lib/sofizpay-cvv.tsx
- في الرحلة — إلى الوجهة — lib/ride-notice.ts
- في محطة توقّف — lib/ride-notice.ts
- قبل أن تصير نزاعاً — components/CliqTransferSheet.tsx
- قبل أن نتّصل — screens/t2/CommsT2.tsx
- قبول بسعره — screens/t2/OfferT2.tsx
- قبول ورفض بالصوت — components/t2/BubbleSettingsT2.tsx
- قرأتُ وأوافق — screens/t2/LaunchT2.tsx
- قل «قبول» أو «رفض» وطلبُ الرحلة ظاهر — يستمع الهاتفُ أثناء العرض وحدَه، ونغمةٌ قصيرةٌ حين يفهم. — components/t2/BubbleSettingsT2.tsx
- قيد المعالجة — screens/t2/PayDz.tsx
- قيمتُها {0} {2} · يُخصم من محفظتك {1} {2} — screens/t2/CaptainCardsT2.tsx
- كابتن مؤسس TAXO 2026 # — lib/founder-art.ts
- كابتنك — lib/invite-sticker.ts
- كل رحلة تقرّبني من هدفي — lib/savings-art.ts
- كل عرضٍ يحمل الأجرة والمسافة ونقطة الالتقاط، وتقرّر أنت. — lib/app-tour.tsx
- كوني راكبة — lib/switch-app.ts
- لا اتصال بالإنترنت — screens/t2/DestinationSearchT2.tsx
- لا إذنَ للميكروفون — اسمح به من إعدادات الهاتف ثمّ أعد المحاولة. — lib/comms.tsx
- لا اشتراك ساري — screens/t2/YourCarT2.tsx
- لا اشتراك ساري — اشترك لتستقبل الطلبات — screens/Home.tsx
- لا أوافق — تسجيل الخروج — lib/reconsent-gate.tsx
- لا باقات معروضة في سوقك الآن. — screens/t2/PlansPreviewT2.tsx
- لا تبدأ الرحلة قبل أن يطابق الرمز. — screens/t2/RideT2.tsx
- لا تظهر صفحة الدفع؟ افتحها كاملةً — lib/sofizpay-cvv.tsx
- لا تغيير في المضمون سوى تاريخ التحديث. — lib/reconsent-gate.tsx
- لا تكتب رقمك أو رمز التحقق — تُحجب هذه تلقائياً قبل الحفظ. — components/ui/ErrorBoundary.tsx
- لا رسائلَ بعد — اكتب لـ — screens/t2/CommsT2.tsx
- لا طلبَ مرتفعاً في مدينتك الآن — screens/t2/HomeT2.tsx
- لا معرّف عملية في الرابط — افتح شاشة الاشتراك مجدداً. — screens/CardReturn.tsx
- لا يمكنك استقبال الطلبات قبل تحديد موقعك — فالطلباتُ تصلك بحسب مكانك. — components/LocationHelpNotice.tsx
- لاحقاً — تبقى في تفاصيل الرحلة — components/CliqTransferSheet.tsx
- لافتة {0} — components/home/PromoBanners.tsx
- لديّ حساب — دخول — taxo2/W1.tsx
- لدي حساب بالفعل — taxo2/Auth.tsx
- لشخص آخر — screens/t2/OfferT2.tsx
- لك حسابٌ في تطبيق Taxo؟ ادخل برقم هاتفك ورمزٍ يصلك، ويُضاف ملفّ الكابتن إلى حسابك نفسِه. — screens/Register.tsx
- لكلِّ سوقٍ حسابُ تجربةٍ بمحفظته وعملته — والانتقالُ يُسجَّل. — components/t2/TestMarket.tsx
- للراكب، ويُنقص تقييمَك ويُسجَّل عليك إنذار. وبلوغُ — screens/t2/RideT2.tsx
- لم تبدأ — screens/t2/CaptainCardsT2.tsx
- لم تُبع بعد — screens/t2/CaptainCardsT2.tsx
- لم تُعتمد صورتك الجديدة: {0} — screens/Account.tsx
- لم توافق على هذه الوثيقة من قبل. — lib/reconsent-gate.tsx
- لم نتمكن من تحديد موقعك الحالي. تأكد أن زر الموقع (GPS) مفعّل في هاتفك، ثم اضغط تحديث الموقع — lib/location-help.ts
- لم نجد هذا المكان — screens/t2/DestinationSearchT2.tsx
- لم يتحقّق — screens/t2/CommitmentT2.tsx
- لم يتم الدفع — screens/CardReturn.tsx
- لم يُجب — screens/t2/CommsT2.tsx
- لم يُحسم بعد — screens/CardReturn.tsx
- لم يُخصم من بطاقتك شيء. — screens/CardReturn.tsx
- لم يُخصم من بطاقتك شيء. جرّب مرة أخرى أو ادفع من محفظتك. — screens/CardReturn.tsx
- لم يصل الجواب بعد — components/StaleShellNotice.tsx
- لم يصل جواب المزود بعد. لا تدفع مرة أخرى — أعد الاستعلام بعد لحظات. — screens/CardReturn.tsx
- لم يقبل المشغِّلُ الطلب — أضفها من قائمة الودجات في هاتفك — components/t2/AddWidgetCard.tsx
- لم يُقرأ رمزُ QR — قرّب الكاميرا أو اكتب الرمز — screens/t2/CardRedeemT2.tsx
- لم يقع شيءٌ على حسابك أو رحلتك — المشكلة في العرض وحده. أعد المحاولة، وإن تكررت أبلغ الدعم. — components/ui/ErrorBoundary.tsx
- لمدّة {0} من الاستلام — ثمّ تعود سيارتُك كما كانت — components/skins/GiftCardSheet.tsx
- لمدّة أسبوع من الاستلام — ثمّ تعود سيارتُك كما كانت — components/skins/GiftCardSheet.tsx
- لمدّة شهر من الاستلام — ثمّ تعود سيارتُك كما كانت — components/skins/GiftCardSheet.tsx
- لن تستقبل طلبات قبل الاعتماد وقبل شراء اشتراك ساري. سيصلك إشعار عند اعتماد الحساب. — screens/Pending.tsx
- لنخدمك أفضل ونرسل لك العروضَ التي تهمّك — لا تحدّد أين تعمل، وتغيّرها متى شئت من حسابك. — screens/CityAsk.tsx
- ليدفع لك الركّابُ بكليك مباشرةً إلى حسابك البنكيّ — يظهر لهم «ادفع بكليك» حين يكون لك عنوان. — components/t2/CliqAliasCard.tsx
- ليلي — screens/Settings.tsx
- ما تغيّر منذ النسخة {0} التي وافقتَ عليها: — lib/reconsent-gate.tsx
- ما زاد على الساعات يُحسب على الراكب بالتعرفة العاديّة عند الإنهاء. — screens/t2/HourlyT2.tsx
- ما يحتاج أن يعرفه. — screens/t2/CommsT2.tsx
- ماذا كنت تفعل حين توقفت الشاشة؟ — components/ui/ErrorBoundary.tsx
- مارس — lib/founder-art.ts
- مالك TAXO — lib/founder-art.ts
- مايو — lib/founder-art.ts
- مبروك! سيارتك الجديدة وصلت — components/skins/CelebrationSheet.tsx
- متصل — {0} — screens/t2/HomeT2.tsx
- متصل — تستقبل الطلبات — components/home/CaptainHome.tsx
- متصلة — بانتظار إشارة الموقع — screens/t2/WomenRideT2.tsx
- متصلة — طلبات الراكبات فقط — screens/t2/WomenRideT2.tsx
- متصلة — نفتح الطلب… — screens/t2/WomenRideT2.tsx
- متوسّطة — components/t2/BubbleSettingsT2.tsx
- محطة وقود — lib/open-layers.ts
- مدار — taxo2/Fx.tsx
- مدّتُك جارية — screens/t2/CommitmentT2.tsx
- مدرسة — lib/open-layers.ts
- مدفوعة من صاحب الطلب — — screens/t2/ForOtherT2.tsx
- مذنّب — taxo2/Fx.tsx
- مرجع الحوالة كما أدخله الراكب — components/CliqTransferSheet.tsx
- مرسل الطرد — screens/t2/RideT2.tsx
- مركبتك المسجّلة — screens/t2/YourCarT2.tsx
- مركز تسوّق — lib/open-layers.ts
- مستشفى — lib/open-layers.ts
- مستواك الحالي — screens/Missions.tsx
- مسجد — lib/open-layers.ts
- مشوارٌ ثابت — مدفوعة مقدّماً — screens/t2/OfferT2.tsx
- مطعم — lib/open-layers.ts
- معلم — lib/open-layers.ts
- مغلقة للعموم — components/t2/TestMarket.tsx
- مقهى — lib/open-layers.ts
- مكالمةٌ فائتة من {0} — lib/comms.tsx
- مكالمةٌ واردة — screens/t2/CommsT2.tsx
- مكالمةٌ واردة — رحلتُك الحالية — screens/t2/CommsT2.tsx
- مكبّر الصوت — screens/t2/CommsT2.tsx
- ملصق 30×10 سم — PDF للطباعة — lib/founder-art.ts
- ملصق 50×17 سم — PDF للطباعة — lib/founder-art.ts
- ملصق PNG — lib/founder-art.ts
- من إدارة TAXO — components/skins/GiftCardSheet.tsx
- من الاعتذارات خلال — screens/t2/RideT2.tsx
- منارة — taxo2/Fx.tsx
- مواصلات — lib/open-layers.ts
- نبض السماء — taxo2/Fx.tsx
- نبّه فريق TAXO الآن — components/ride/EmergencyT2.tsx
- نتوسّع قريباً — وتستطيع أن تجرّب التطبيقَ كاملاً الآن كضيف، بلا رقمٍ ولا حساب. — taxo2/W1.tsx
- نجمة المؤسِّس — taxo2/Fx.tsx
- نحدّد مدينتك من موقعك… — components/city/CityField.tsx
- نحدّد موقعك… — screens/t2/HomeT2.tsx
- نزّل التطبيق — كودي بينكتب لحاله — lib/invite-sticker.ts
- نُزّل الملصق — screens/Referrals.tsx
- نُزّل الملفّ — screens/t2/FounderT2.tsx
- نُسخ الرمز — screens/t2/GiftPointsT2.tsx
- نص كبير — components/DisplaySettings.tsx
- نطلب إذنَ الكاميرا أو الصور عند الضغط فقط، ولا نستعمل الصورةَ إلا صورةً لملفّك. — components/ProfilePhoto.tsx
- نعم، احذفها — components/ProfilePhoto.tsx
- نعم، ارفض الطرد — screens/t2/ParcelT2.tsx
- نعم، ارفض الغرض — screens/t2/ParcelT2.tsx
- نغمة + اهتزاز — components/OfferSheet.tsx، screens/t2/OfferT2.tsx
- نفتح الطلب… — screens/Home.tsx، screens/t2/HomeT2.tsx
- نقداً — الساعاتُ المحجوزة — screens/t2/HourlyT2.tsx
- نقداً أو من محفظتك أو بالطرق المتاحة في بلدك، وإيصالٌ لكل رحلة. — lib/app-tour.tsx
- نهاري — screens/Settings.tsx
- نوفمبر — lib/founder-art.ts
- نيازك — taxo2/Fx.tsx
- نيون — taxo2/Fx.tsx
- هالة — taxo2/Fx.tsx
- هدف اليوم — components/t2/BubbleSettingsT2.tsx
- هديّةُ المؤسِّسين — components/skins/FounderGiftCard.tsx
- هديّة أول اشتراك — components/skins/CelebrationSheet.tsx
- هديّةٌ دائمة — تبقى لك — components/skins/GiftCardSheet.tsx
- هديّة من TAXO — components/skins/GiftCardSheet.tsx
- هديّة من TAXO · {0} من {1} — components/skins/GiftCardSheet.tsx
- هذا الحساب يحتاج تحقّقاً ثنائياً — وهو لحسابات لوحة الإدارة، فادخل من اللوحة. — screens/Login.tsx
- هذه آخر رحلة — screens/t2/RideT2.tsx
- هذه آخرُ نسخةٍ محفوظةٍ من التطبيق، والجديدُ يُجلب في الخلفية. — components/StaleShellNotice.tsx
- هذه آخرُ نسخةٍ محفوظةٍ من التطبيق. — components/StaleShellNotice.tsx
- هذه المكالمة ستُسجَّل للسلامة والجودة، وتُحفظ مدّةً محدودةً ثمّ تُحذف. — screens/t2/CommsT2.tsx
- هذه النسخةُ لم تعد مدعومة، ولا يمكن استعمالُ التطبيق قبل تحديثها. — lib/update-gate.tsx
- هذه بياناتٌ في رخصة المركبة — حفظُها يعيد حسابك «قيد المراجعة» حتى يعتمدها المشرف، ولا تصلك طلباتٌ حتى ذلك. — screens/Vehicle.tsx
- هكذا يراك راكبك على الخريطة — screens/t2/YourCarT2.tsx
- هو الكابتنُ المؤسِّسُ رقم — lib/founder-art.ts
- هوية خدمة التوصيل النسائي. أطفئيها متى شئتِ — الشاشة يراها من حولك. — screens/Settings.tsx، screens/t2/SettingsT2.tsx
- وتجدها دائماً في «مركباتي». — components/skins/CelebrationSheet.tsx
- وجّه كاميرا جوّالك عالكود — lib/invite-sticker.ts
- وجهتي: {0} — screens/t2/HomeT2.tsx
- وخلّي مشوارك الجاي معي — lib/invite-sticker.ts
- وصل التقرير — شكراً لك. — components/ui/ErrorBoundary.tsx
- وصل التنبيه — فريق TAXO يتابع رحلتك الآن. — components/ride/EmergencyT2.tsx
- وصل بلاغُك، وسيراجعه فريقُ TAXO. — screens/t2/CommsT2.tsx
- وصلتني الحوالة — screens/Collect.tsx
- وضع تجريبي — components/DemoBanner.tsx
- وضع نسائي — screens/t2/WomenRideT2.tsx
- وضع نسائي — الخدمة النسائية — screens/t2/WomenRideT2.tsx
- وفّرتها من رحلاتي مع TAXO — lib/savings-art.ts
- وقتٌ زائد · — screens/t2/HourlyT2.tsx
- يبدأ احتسابُ اليوم من {0} — screens/t2/CommitmentT2.tsx
- يبقى لك معظمُ أجرة الرحلة — screens/t2/SubscriptionCardT2.tsx
- يبقى معك ولا يمرّ بمحفظتك، وتأكيدُك هو ما يُثبّته. وما زاد يُحصَّل عند الإنهاء. — screens/t2/HourlyT2.tsx
- يُتاح الشراءُ بعد اعتماد طلبك — screens/t2/PlansPreviewT2.tsx
- يتبقّى {0} — screens/t2/SubscriptionCardT2.tsx
- يتمّ الخصمُ بواسطة Digistore24.com — screens/t2/PayReturnT2.tsx
- يجعل النصوصَ الباهتة والحوافَّ أوضح. — components/DisplaySettings.tsx
- يُحتسب اليومُ ولو لم تصلك رحلة. — screens/t2/CommitmentT2.tsx
- يدفع الراكبُ نقداً عند الوصول — screens/t2/ForOtherT2.tsx
- يدفع المستلمُ نقداً عند التسليم — screens/t2/ForOtherT2.tsx
- يرنّ… — screens/t2/CommsT2.tsx
- يكبّر كلَّ نصوص التطبيق ليُقرأ أسهل. — components/DisplaySettings.tsx
- يمسح الراكبُ الرمزَ بكاميرا هاتفه أو يكتبه في «شحن ببطاقة TAXO» في محفظته. — screens/t2/CaptainCardsT2.tsx
- يمكنك أن تبدأ مدّةً جديدة الآن — screens/t2/CommitmentT2.tsx
- يمكنك تغيير ذلك من الإعدادات — screens/t2/WomenRideT2.tsx
- يناير — lib/founder-art.ts
- ينتهي خلال أقل من يوم — screens/Subscription.tsx
- ينتهي في {0} — screens/t2/SubscriptionCardT2.tsx
- ينقص ما يقوّي وصولَ الطلب — components/PermissionNotice.tsx
- يوليو — lib/founder-art.ts
- يوماً يحجبك عن الحجوزات المضمونة. — screens/t2/RideT2.tsx
- يونيو — lib/founder-art.ts
- art.json بلا تحويل العلامة — ثلجُ الحروف لا يعرف مكانها — taxo2/splash/plugin.ts
- art.json: الحرفُ {0} بلا حركة رسم — ثلجُ الحروف لا يعرف موعده — taxo2/splash/plugin.ts
- art.json: الـX بلا حركة ارتداد — ثلجُ الحروف لا يرتدّ معه — taxo2/splash/plugin.ts
- index.html بلا <!--taxo-splash--> — مكانُ الافتتاحيّة — taxo2/splash/plugin.ts
- TAXO غيرُ متاحٍ في منطقتك بعد — taxo2/W1.tsx

### الغائب — باب خادم (84)

- DELETE /account/deletion — restoreAccount
- DELETE /drivers/me/destination — clearDestination
- DELETE /drivers/me/photo — deleteMyPhoto
- GET /account/policies/pending — pendingPolicies
- GET /auth/method — getAuthMethod
- GET /auth/test-markets — getTestMarkets
- GET /calls/{} — getRideCall
- GET /drivers/me/destination — getDestination
- GET /drivers/me/founder/signature — getFounderSignature
- GET /drivers/me/invite/sticker.pdf — getMyStickerPdf
- GET /drivers/me/nearby — listNearbyColleagues
- GET /drivers/me/photo — getMyLivePhoto
- GET /map-places — mapPlaces
- GET /map/name-fixes — REPORT_LABEL
- GET /map/road-reports — useOpenLayers
- GET /map/traffic — useOpenLayers
- GET /payments/card/orders/{} — getCardOrder
- GET /places/search — placeSearch
- GET /public/app-version — getAppVersion
- GET /rides/{}/chat — getTripChat
- GET /rides/{}/rider/photo — RiderAvatar
- GET /social-links — socialLinks
- GET /taxo-cards/captain — getCaptainSales
- GET /taxo-cards/captain/cards — listCaptainCards
- GET /taxo-cards/captain/cards/{}/code — getCaptainCardCode
- GET /vehicle-skins/founder-car — getFounderCar
- GET /vehicle-skins/gifts — getPendingGifts
- POST /account/policies/accept — acceptPolicies
- POST /auth/enroll — enrollRole
- POST /auth/handoff/exchange — exchangeHandoff
- POST /auth/login/otp — loginWithCode
- POST /auth/login/otp/challenge — startLoginChallenge
- POST /auth/test-markets/{} — switchTestMarket
- POST /calls/{}/answer — answerRideCall
- POST /calls/{}/decline — declineRideCall
- POST /calls/{}/end — endRideCall
- POST /calls/{}/recording-notice — ackRecordingNotice
- POST /calls/{}/signal — signalRideCall
- POST /drivers/me/launch-campaign/ack — acknowledgeLaunchPartner
- POST /places/health — reportMapDisplayFailure
- POST /rides/{}/calls — startRideCall
- POST /rides/{}/chat — sendTripChat
- POST /rides/{}/chat/{}/report — reportTripChat
- POST /rides/{}/parcel-refuse — refuseParcel
- POST /rides/{}/rider/photo/report — reportRiderPhoto
- POST /subscriptions/card — buySubscriptionWithCard
- POST /taxo-cards/captain/purchase — buyCaptainCards
- POST /taxo-cards/captain/quote — quoteCaptainCards
- POST /vehicle-skins/founder-car/claim — claimFounderCar
- POST /vehicle-skins/gifts/{}/claim — claimGift
- PUT /drivers/me/destination — setDestination
- PUT /drivers/me/device-signals — reportDeviceSignals
- PUT /drivers/me/permissions — reportPermissions
- DELETE /drivers/me/break — (لم يُعرف نداؤه في الأصل آليّاً)
- GET /catalog/cities/locate — (لم يُعرف نداؤه في الأصل آليّاً)
- GET /drivers/me/busy-area — (لم يُعرف نداؤه في الأصل آليّاً)
- GET /drivers/me/heatmap — (لم يُعرف نداؤه في الأصل آليّاً)
- GET /drivers/me/offer-discounts — (لم يُعرف نداؤه في الأصل آليّاً)
- GET /quick-replies — (لم يُعرف نداؤه في الأصل آليّاً)
- GET /rides/{}/invoice — (لم يُعرف نداؤه في الأصل آليّاً)
- GET /rides/{}/route-line — (لم يُعرف نداؤه في الأصل آليّاً)
- PATCH /drivers/me/vehicles/{} — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /auth/handoff — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /auth/refresh — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /auth/signup-attempts — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /calls/{}/recording — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /drivers/me/break — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /drivers/me/commitment/convert — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /drivers/me/presence-token — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /emergency — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /feedback — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /gift-points/orders/{}/charge — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /guest/feedback — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /guest/sessions — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /map/road-reports — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /payment-requests — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /payment-requests/{}/receipt-link — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /rides/{}/counter — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /rides/{}/invoice-link — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /rides/{}/reroute — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /road-reports — (لم يُعرف نداؤه في الأصل آليّاً)
- POST /support/tickets — (لم يُعرف نداؤه في الأصل آليّاً)
- PUT /drivers/me/documents/{} — (لم يُعرف نداؤه في الأصل آليّاً)
- WS /driver — (لم يُعرف نداؤه في الأصل آليّاً)

### الغائب — مفتاح إدارة يقرؤه التطبيق (7)

- open_map_display
- places_search_v2
- icons_v2
- map_open_places
- map_place_suggestions
- map_live_traffic
- home_cars

### الغائب — حفظ على الجهاز (27)

- taxo.access_token
- taxo.add-role
- taxo.chunk-retry
- taxo.cliq_card_snooze_until
- taxo.device.signals
- taxo.display.big
- taxo.display.contrast
- taxo.driver.pink
- taxo.driver.pink.active
- taxo.driver.pink.notice
- taxo.founder
- taxo.pay.return
- taxo.permissions.reported
- taxo.pin
- taxo.redeem.code
- taxo.review.asked
- taxo.review.rides
- taxo.shell.open_map
- taxo.source
- taxo.source.referrer-read
- taxo.splash.build
- taxo.test.market.auto
- taxo.tour.v1
- taxo.update.country
- taxo.update.play
- taxo.update.snoozed_until
- taxo.welcome.seen

### الغائب — كود خطأ يعامله باسمه (7)

- call_not_active
- call_not_ringing
- call_recording_refused
- call_window_closed
- handoff_add_role
- handoff_blocked_by_active_work
- rate_limited

### الغائب — زرٌّ أو خانةٌ أو رابط (98)

- زرّ «لاحقاً — تبقى في تفاصيل الرحلة» — components/CliqTransferSheet.tsx
- زرّ «نص كبير» — components/DisplaySettings.tsx
- زرّ «تباين عالٍ» — components/DisplaySettings.tsx
- زرّ «جارٍ تحديد موقعك…» — components/LocationHelpNotice.tsx
- زرّ «افتح الإعداد» — components/PermissionNotice.tsx
- زرّ «صورة الملف» — components/ProfilePhoto.tsx
- زرّ «اختيار من المعرض» — components/ProfilePhoto.tsx
- زرّ «اختيار من المعرض» — components/ProfilePhoto.tsx
- زرّ «التقاط صورة» — components/ProfilePhoto.tsx
- زرّ «اختيار من المعرض» — components/ProfilePhoto.tsx
- زرّ «نعم، احذفها» — components/ProfilePhoto.tsx
- خانة «التكبير» — components/ProfilePhoto.tsx
- زرّ «جارٍ الحفظ…» — components/ProfilePhoto.tsx
- زرّ «غير متصل» — components/home/CaptainHome.tsx
- زرّ «تبديل المظهر» — components/home/CaptainHome.tsx
- زرّ «توسيع» — components/home/MapCard.tsx
- زرّ «إغلاق الخريطة» — components/home/MapCard.tsx
- زرّ «نبّه فريق TAXO الآن» — components/ride/EmergencyT2.tsx
- رابط «اتّصل بالطوارئ» — components/ride/EmergencyT2.tsx
- زرّ «صورة الراكب» — components/ride/RiderAvatar.tsx
- زرّ «تأكيد البلاغ» — components/ride/RiderAvatar.tsx
- زرّ «بلّغ عن هذه الصورة» — components/ride/RiderAvatar.tsx
- زرّ «افتح مركباتي» — components/skins/CelebrationSheet.tsx
- زرّ «رائع» — components/skins/FounderGiftCard.tsx
- زرّ «استلم سيّارتك» — components/skins/FounderGiftCard.tsx
- زرّ «أضف ودجت TAXO لشاشتك» — components/t2/AddWidgetCard.tsx
- زرّ «التصاق بالحافة» — components/t2/BubbleSettingsT2.tsx
- خانة «هدف اليوم» — components/t2/BubbleSettingsT2.tsx
- زرّ «قبول ورفض بالصوت» — components/t2/BubbleSettingsT2.tsx
- زرّ «حسابُ تجربة — تصل كلَّ سوقٍ ولو كان مغلقاً، ورصيدُه «رصيد تجريبي» لا يغادر المنصّة» — components/t2/TestMarket.tsx
- زرّ «العودة للرئيسية» — components/ui/ErrorBoundary.tsx
- خانة «ماذا كنت تفعل حين توقفت الشاشة؟» — components/ui/ErrorBoundary.tsx
- زرّ «تخطٍّ» — lib/app-tour.tsx
- رابط «افتح تطبيق TAXO» — lib/pay-return.tsx
- زرّ «إخفاء النص الكامل» — lib/reconsent-gate.tsx
- زرّ «لا أوافق — تسجيل الخروج» — lib/reconsent-gate.tsx
- زرّ «لا تظهر صفحة الدفع؟ افتحها كاملةً» — lib/sofizpay-cvv.tsx
- زرّ «3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف.» — lib/sofizpay-cvv.tsx
- زرّ «3 أرقام بجانب شريط التوقيع خلف بطاقتك — ليست رمز PIN الذي تستعمله في الصرّاف.» — lib/sofizpay-cvv.tsx
- زرّ «فهمت» — lib/sofizpay-cvv.tsx
- رابط «حدّث الآن» — lib/update-gate.tsx
- زرّ «أعد الاستعلام» — screens/CardReturn.tsx
- زرّ «أستقبل ركاباً:» — screens/Home.tsx
- زرّ «أضف ملفّ الكابتن إلى حسابي» — screens/Login.tsx
- نموذج «أرسل رمز الدخول» — screens/Login.tsx
- زرّ «أضف ملفّ الكابتن إلى حسابي» — screens/Login.tsx
- زرّ «فتح الإعدادات» — screens/PermissionsIntro.tsx
- زرّ «تخطي» — screens/RateRider.tsx
- نموذج «ادخل بحسابي» — screens/Register.tsx
- زرّ «ادخل بحسابي» — screens/Register.tsx
- زرّ «السِمة الوردية» — screens/Settings.tsx
- زرّ «اشترِ البطاقات» — screens/t2/CaptainCardsT2.tsx
- زرّ «افتح للبيع» — screens/t2/CaptainCardsT2.tsx
- زرّ «إخفاء القواعد» — screens/t2/CommitmentT2.tsx
- خانة «اكتب رسالة…» — screens/t2/CommsT2.tsx
- زرّ «أبلغ» — screens/t2/CommsT2.tsx
- زرّ «أبلغ» — screens/t2/CommsT2.tsx
- خانة «سطرٌ يوضّح ما وقع (اختياريّ)» — screens/t2/CommsT2.tsx
- زرّ «أبلغ» — screens/t2/CommsT2.tsx
- زرّ «مكبّر الصوت» — screens/t2/CommsT2.tsx
- زرّ «راسِله بدلاً من ذلك» — screens/t2/CommsT2.tsx
- خانة «ابحث عن وجهتك» — screens/t2/DestinationSearchT2.tsx
- زرّ «امسح البحث» — screens/t2/DestinationSearchT2.tsx
- زرّ «احذف من الأخيرة» — screens/t2/DestinationSearchT2.tsx
- زرّ «حدّد على الخريطة» — screens/t2/DestinationSearchT2.tsx
- رابط «اتصل بالراكب» — screens/t2/ForOtherT2.tsx
- زرّ «الوضع الليلي» — screens/t2/HomeT2.tsx
- زرّ «أستقبل ركاباً:» — screens/t2/HomeT2.tsx
- زرّ «إغلاق الخريطة» — screens/t2/HomeT2.tsx
- زرّ «طبقة الزحام» — screens/t2/HomeT2.tsx
- زرّ «خريطة الطلب» — screens/t2/HomeT2.tsx
- زرّ «ابحث عن وجهتك» — screens/t2/HomeT2.tsx
- زرّ «افتح في الملاحة» — screens/t2/HomeT2.tsx
- زرّ «اجعلها وجهتي» — screens/t2/HomeT2.tsx
- زرّ «إلغاء وجهتي» — screens/t2/HomeT2.tsx
- زرّ «قرأتُ وأوافق» — screens/t2/LaunchT2.tsx
- خانة «عرضك في التفاوض» — screens/t2/OfferT2.tsx
- زرّ «أرسل عرضي» — screens/t2/OfferT2.tsx
- زرّ «اسحب عرضي» — screens/t2/OfferT2.tsx
- زرّ «عرض آخر» — screens/t2/OfferT2.tsx
- رابط «اتصل بالمستلم» — screens/t2/ParcelT2.tsx
- زرّ «نعم، ارفض الطرد» — screens/t2/ParcelT2.tsx
- زرّ «فتح في الملاحة» — screens/t2/RideT2.tsx
- زرّ «فتح في الملاحة» — screens/t2/RideT2.tsx
- زرّ «آخر رحلة ✓ — سأخرج من الاستقبال بعدها» — screens/t2/RideT2.tsx
- زرّ «احفظ الصورة بلقطة شاشة، ثم شاركها في حالة واتساب.» — screens/t2/SavingsT2.tsx
- زرّ «السِمة الوردية» — screens/t2/SettingsT2.tsx
- زرّ «اشتراكك دائم · سفير TAXO» — screens/t2/SubscriptionCardT2.tsx
- زرّ «اشتراك TAXO» — screens/t2/SubscriptionCardT2.tsx
- زرّ «وضع نسائي» — screens/t2/WomenRideT2.tsx
- زرّ «اختر سيارةً من متجر المركبات لتظهر هنا وعلى خريطة راكبك» — screens/t2/YourCarT2.tsx
- زرّ «أشكالٌ جديدة لمركبتك» — screens/t2/YourCarT2.tsx
- زرّ «إخفاء كلمة المرور» — taxo2/Auth.tsx
- زرّ «ابدأ التسجيل» — taxo2/Auth.tsx
- زرّ «لدي حساب بالفعل» — taxo2/Auth.tsx
- زرّ «تجربة كضيف» — taxo2/W1.tsx
- زرّ «لديّ حساب — دخول» — taxo2/W1.tsx
- زرّ «تجربة كضيف — بلا رقمٍ ولا حساب» — taxo2/W1.tsx

### الغائب — صوت (28)

- taxo2_ended_1.ogg
- taxo2_ended_2.ogg
- taxo2_ended_3.ogg
- taxo2_ended_4.ogg
- taxo2_ended_5.ogg
- taxo2_payment_1.ogg
- taxo2_payment_2.ogg
- taxo2_payment_3.ogg
- taxo2_payment_4.ogg
- taxo2_payment_5.ogg
- taxo2_ride_request_1.ogg
- taxo2_ride_request_2.ogg
- taxo2_ride_request_3.ogg
- taxo2_ride_request_4.ogg
- taxo2_ride_request_5.ogg
- taxo_call.ogg
- taxo_ended.ogg
- taxo_notify.ogg
- taxo_offer_beep.ogg
- taxo_payment.ogg
- taxo_request.ogg
- taxo_ride_request_1.ogg
- taxo_ride_request_2.ogg
- taxo_ride_request_3.ogg
- taxo_ride_update_1.ogg
- taxo_ride_update_2.ogg
- taxo_ride_update_3.ogg
- taxo_z_beep_short.ogg

### الغائب — قناة إشعار (14)

- taxo.call
- taxo.call.v2
- taxo.ended
- taxo.general
- taxo.general.beep
- taxo.offer.labels
- taxo.offer.presence
- taxo.offer.session
- taxo.offer.v2
- taxo.offer.v3
- taxo.offer.v3.quiet
- taxo.online
- taxo.payment
- taxo.tone

### الغائب — رابط عميق (3)

- taxo-driver://handoff
- taxo-driver://pay
- taxo-rider://handoff

### الغائب — وظيفة أصليّة (5)

- AppUpdate
- HmsPush
- InstallReferrer
- SystemBars
- TextZoom

