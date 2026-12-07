# أمرُ المالك ٢٠٢٦-١٢-٠٧ — ثلاثةَ عشرَ بنداً عاجلة (نصُّه حرفاً)

> كُتب لحظةَ وصوله (قاعدة «ما لم يُكتب في ملفٍّ لم يحدث»). وما نُفّذ منه يُسجَّل تحته في «ما نُفّذ».

```
URGENT, do it all as fast as possible, without stopping and without asking me anything. Keep reports short.
1. WhatsApp is down. I disconnected it from the panel and the QR scan to reconnect does not work. Fix it so I can scan and reconnect from the panel.
2. Integrate more than one open-source WhatsApp library as alternatives. If one stops, I switch to another from the panel with one button.
3. Permanent fallback when WhatsApp is down: OTP and messages switch automatically to the support email, then back to WhatsApp when it returns.
4. Email field on the sign-up and login screens (both apps), with a panel switch to show/hide it. Send OTP through the support email. Test that it works with no errors.
5. I turned off the number-verification guard, but the panel still says I cannot approve the account. Let me approve ANY account whatever its status, and choose temporary approval (with an end date) or permanent approval.
6. Bug: on the documents page and the profile page, clicking "اجتياز الفحص" or a field like gender "ذكر" exits the page. Fix every such click.
7. Reorganize the WHOLE admin panel: clear menu, pages and sub-pages, grouped logically, easy to use. Include one clear review screen per captain (all documents, approve or reject per document, approve the account in one click).
8. Panel: edit document requirements and permissions (required or optional, per country and vehicle category).
9. Panel: create a new account for any user (rider or captain) with a temporary password that the user must change at first login, and upload all his documents for him in the same flow. Also add documents manually to any existing account.
10. Staff accounts: I create employee accounts with roles and permissions. They install the supervisor app, get its notifications, sign in with their credentials, and only see and do what their permissions allow.
11. Filters and bulk notifications for users, not only documents: filter by many criteria (incomplete documents, pending review, approval status, active/inactive, subscription status, country, city, vehicle category, sign-up date, last activity, app version, and more where useful), then send a notification to one user, selected users, or all filtered.
12. Easier, clearer captain sign-up:
   - Required "City" field: the captain picks his city from a dropdown list of cities for his country (Jordan, Libya, Algeria). I manage the city lists from the panel.
   - Existing captains without a city are asked to choose it once on their next app open (no other change to their account).
   - A much larger list of car makes, models and types. If the captain cannot find his make or model, show a hint to type it himself. The system checks the typed name is not a duplicate (same name with different spelling or case); if not a duplicate it is added to the list automatically, and I can edit or remove it from the panel.
13. Captains map for Jordan in the panel, to plan rider ad campaigns:
   - Where my captains are by governorate, city and area, from the city field and their recent online locations (last 30 days, selectable period).
   - Heatmap plus a table per area: number of captains, approved, online recently, rides done there.
   - Rider demand per area next to it (ride requests, and requests with no captain found), to show where captains are many and riders are few.
   - Filters: country, approval status, vehicle category, period. Export to CSV.
   - Aggregated counts only, no captain names or exact addresses.
Conditions: every admin and staff action logged with audit; no change to money, prices, commission or subscriptions; test accounts only for tests; tests must pass; five-gate deploy (low memory allowed, retry once then switch to a lighter item, rollback if interrupted at gate 4 or 5); close Docker/WSL when not needed; never print secrets, passwords or OTP codes. One short report in Arabic at the end.
```

## ترتيبُ التنفيذ (قراري — المديرُ العامّ)

العطلُ الحيّ أوّلاً ثمّ ما يحرس الدخول ثمّ اللوحة: **١ ⇐ ٣ ⇐ ٦ ⇐ ٥ ⇐ ٤ ⇐ ٢ ⇐ ١٢ ⇐ ٨ ⇐ ٩ ⇐ ١١ ⇐ ١٠ ⇐ ١٣ ⇐ ٧**.
كلُّ دفعةٍ ترفع عبر البوّابات الخمس، ولا بندَ يمسّ المالَ أو الأسعارَ أو العمولةَ أو الاشتراكات.

## ما نُفّذ

(يُملأ بنداً بنداً.)

### الدفعةُ الأولى — البنود ١ · ٢ · ٣ · ٤ · ٥ · ٦ (SPEC §١٢٣)

- **١ — سببُ العطل مقيس**: البوابةُ على Baileys 6.7.24 (صارت `legacy` على npm، والأحدثُ 7.1.0)، وعلى الإنتاج **٦٦٣ ألفَ سطرٍ** من «انتهت دورةُ
  الرمز ولم يُمسح» — الاتصالُ يُغلق في ثانيتين **قبل أن يُعرض رمزٌ واحد**. وفي ٦/١٢ 20:21Z ربطت الجلسةُ نفسَها ثانيةً (حالُها `linked` يومَ كُتب
  هذا). **والإصلاح**: المحرّكُ الأصلُ Baileys 7، وإغلاقٌ قبل الرمز يُسمّى بحالته ويتباعد ويقول «بدّل المحرّك»، وأحداثُ المقبس القديم تُهمَل
  (كان الفصلُ يكتب «انتهت» فوق الجلسة الجديدة). **وقِيس محلّياً**: المحرّكان يعرضان رمزاً في ٢ ث.
- **٢ — ثلاثةُ محرّكاتٍ من مكتبتين** (Baileys 7 · Baileys 6 · whatsapp-web.js) وزرُّ تبديلٍ في بطاقة الجلسة، مدقَّق. **والربطُ القائم لا يُكسر
  بالرفع**: مفاتيحُ 6.x موجودةٌ ⇐ تبقى هي المحرّكَ حتى يبدّله المالك.
- **٣ — ارتدادٌ دائمٌ إلى البريد** وعودةٌ بلا زرّ؛ والرمزُ رمزُ الرقم.
- **٤ — حقلُ البريد الاختياريّ** في التسجيل والاستعادة في التطبيقين، بمفتاح `email_otp_enabled` لكلِّ دولة. **وعقدُ البريد كان مطفأً** على الإنتاج
  منذ ١/١٢ 02:03Z (أطفأه حسابُ المالك أثناء محاولات واتساب) — يُشغَّل بعد الرفع من `support@tajora.ly` كما طلب المالك.
- **٥ — «اعتماد الحساب»** لأيِّ حالٍ ولو بلا رقمٍ مُثبَت، مؤقّتاً بتاريخٍ أو دائماً (الترحيلة `0195`، عمودٌ واحدٌ في `drivers`، لا جدولَ مال).
- **٦ — الدرجُ لا يُغلق بعد الفعل** في الكابتن والراكب.

### الدفعةُ الثانية — البنود ١٢ · ٨ · ٩ (SPEC §١٢٤ · §١٢٥ · §١٢٦)

- **١٢ — المدينة**: قائمةٌ لكلِّ دولة (الأردنُّ ١٢ محافظةً بمدنها، ليبيا ٤٨، الجزائرُ ٥٨ ولاية) تُدار من «المدن وقائمة السيارات»؛ حقلٌ مطلوبٌ في التسجيل،
  **والقائمُ بلا مدينةٍ يُسأل مرّةً** ولا يتغيّر غيرُها. **وقائمةُ السيارات** نحو ٧٠ شركةً بطُرزها، «اكتبه بنفسك»، **وتكرارٌ بإملاءٍ آخر يُحفظ باسم القائمة،
  وجديدٌ يُضاف آلياً** بعلامة «أضافه كابتن» والمالكُ يعدّله أو يحذفه.
- **٨ — «متطلّبات الوثائق»**: مطلوبةٌ أو اختياريّةٌ لكلِّ دولةٍ وفئة؛ الافتراضُ كما كان حتى يُغيَّر، ولا أثرَ رجعيّ.
- **٩ — «حسابٌ جديد»**: راكبٌ أو كابتنٌ بكلمةٍ مؤقّتةٍ تُعرض مرّةً ويُجبَر صاحبُها على تغييرها، ورفعُ وثائقه في الخطوة نفسِها، **ورفعُ وثائق لأيِّ كابتنٍ من درجه**.
- **١١ — «الجمهور والإشعارات»**: ١٢ مرشِّحاً للركّاب والكباتن، والإرسالُ لواحدٍ أو للمحدَّدين أو لكلِّ من يطابق، مدقَّق، وحساباتُ التجربة خارجه (SPEC §١٢٧).
- **١٠ — حساباتُ الموظّفين**: «موظّفٌ جديد» في اللوحة بدورٍ وصلاحيّات، بلا هاتف، وكلمةٌ مؤقّتةٌ تُعرض مرّةً وتُغيَّر عند أوّل دخول، مدقَّق (SPEC §١٢٨).
- **١٣ — خريطةُ الكباتن والطلب**: الطلبُ والمتّصلون وغيرُ المخدوم في خلايا، والكباتنُ في كلِّ مدينة، وCSV مدقَّق؛ أعدادٌ مجمَّعةٌ وحدَها (SPEC §١٢٩).
- **٧ — إعادةُ تنظيم اللوحة ومراجعةُ الكابتن**: ثماني مجموعاتٍ بحسب العمل (لا بندَ حُذف)، و«مراجعة الكباتن» قائمةً وصفحةً كاملةً لكلِّ كابتنٍ بالتالي والسابق (SPEC §١٣٠).
