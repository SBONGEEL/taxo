# أمرُ المالك الخامس — ٢٠٢٦-١٢-٠٨

> **نصُّه بلا تحرير** (بالإنجليزيّة كما أُرسل)، ثمّ القراراتُ التقنيّةُ بتاريخها تحته.

Do all of this without stopping and without asking me anything, under my standing approval. One release if possible. One short report in Arabic at the end.

A. Register a vehicle for a captain (panel and supervisor app)
1. A "تسجيل المركبة" section on the captain's profile showing his car photos and vehicle documents side by side, with zoom, and a form: make, model, manufacture year (same car list as sign-up, with search and "other"), color, plate number, category.
2. "حفظ" saves the vehicle; "حفظ واعتماد" saves and approves the vehicle (and the captain if all his other documents are approved) in one click. Works for captains who never added a vehicle. Every save and approval logged with audit. Permission-restricted.
3. After it is live: register vehicles for all real captains with no registered vehicle, from their photos and documents. Read them on the server only; no names, plates or document details in reports (captain IDs only). Fill only what is clearly visible; register as pending (not approved); do not set or change any category; I review and approve from the new screen. Captains with missing or unclear photos/documents get a notification asking for clear car photos and the vehicle license, with a button opening the upload screen.

B. Category suggestions and unclear documents
4. The rule suggested "اقتصادي" instead of "مريح" for all 14 captains, including cars like ID.4 and Destroyer. Review the rule itself, fix it if wrong, re-run it, and give me a per-captain list (captain ID, car, current category, suggested category, reason). Do not change any category; I decide.
5. The 11 unclear documents: each captain gets a notification asking for a clear photo of the exact missing or unreadable document, with a button opening the upload screen.

C. Founders per country, with manual ordering
6. Founders are numbered separately per country (Jordan, Libya, Algeria each with its own #1, #2, …) and its own settings (maximum founders, end date). Re-number the existing 40 per country, keeping their current order.
7. In the panel founders page: tap any founder to move him up or down (drag, or up / down / to position N), remove him from the founders, or add an approved captain as a founder at a chosen position.
8. After any change the numbering re-orders automatically with no gaps or duplicates. Every change logged with audit; the captain's card, certificate and badge update automatically. Owner only.

D. Back button bug (everywhere)
9. When I open a document image and press back (button, gesture, or browser back), it exits the whole profile/page instead of closing only the image; the same happens on several screens. Fix it in the panel, the supervisor app and both apps: back closes only the top layer first (image viewer, popup, bottom sheet, dialog, menu), then the previous page. Use one shared mechanism for all overlays so new screens get it automatically, with tests on the main screens.

Conditions: no change to prices, commission or subscriptions; tests must pass; five-gate deploy (low memory allowed, rollback if interrupted at gate 4 or 5); never print secrets or personal data. If the usage limit is reached, write HANDOFF and resume from the same point. Screenshots in the report.

## القرارات (تُكتب لحظتَها)

### د — الرجوع (تمّ، `c6a260d4f`)
- **العلّة**: المكدَّسُ (`back-layers.ts`) كان يسمعه زرُّ أندرويد في التطبيقين وحدَه؛ ورجوعُ المتصفّح وإيماءتُه وزرُّ غلاف المشرف (بلا مستمعٍ: يرجع في
  تاريخ الصفحة) تتخطّاه. واللوحةُ لم يسجّل فيها عارضٌ ولا حوارٌ ولا درج.
- **القرار**: لكلِّ طبقةٍ **مدخلُ تاريخٍ بعنوان الصفحة نفسِه** وحالُ الملاح منسوخة؛ `popstate` يغلق ما فوق ما وصلنا إليه؛ الإغلاقُ باليد يزيل مدخلَه
  برجوعٍ يُبلع. **واللبناتُ تسجّل بنفسها** فالشاشةُ الجديدةُ تأخذه بلا سطر، **ومسحُ الشجرة** يُسقط البناءَ على طبقةٍ لا تسجّل ولا تُستثنى بعلّة.

### ج — المؤسّسون لكلِّ دولة (الترحيلة 0214)
- `founders.country_code` (من حساب الكابتن)، **والفريدُ (الدولة، الرقم)**؛ وأُعيد ترقيمُ القائمين لكلِّ دولةٍ **بترتيبهم الحاليّ**.
- `founder_settings` **صفٌّ لكلِّ دولة** (المفتاحُ `country_code`)، يبدأ كلُّها بقيم الصفِّ الواحد؛ و`next_number` نُزع: **الترقيمُ متّصلٌ دائماً**.
  وهذا ينسخ قاعدةَ §١٤٤ «الرقمُ لا يُعاد» بأمر المالك: بعد كلِّ تغييرٍ ١..ن بلا فجوة.
- **الترتيبُ للمالك**: نقلٌ إلى الموضع N (فوق/تحت = ±١، والسحبُ على الحاسوب) · إزالةٌ بسبب · إضافةُ معتمدٍ حقيقيٍّ في موضعٍ يختاره (**قرارُه فلا يحدّه
  الحدُّ ولا التاريخ** — يحكمان الترقيمَ الآليَّ وحدَه). كلُّ تغييرٍ قيدُ تدقيقٍ واحدٌ بالقبل والبعد ومن تزحزح.
- **القفلُ صفُّ إعداد الدولة** قبل قراءة ترتيبها — واختبارُ تزامنٍ لنقلين: بحذفه يضيع نقلُ الأوّل.
- البطاقةُ والشهادةُ والشارةُ تقرأ الرقمَ لحظةَ عرضها — فتتبع التغييرَ بلا خطوة؛ والمقاعدُ والجدارُ في التطبيق لدولة الكابتن.

### ب/٤ — قاعدةُ اقتراح الفئة (مقيسةٌ على إعداد الإنتاج ٠٨/١٢)
- **إرشادُ «مريح» في الأردن**: أدنى سنة 2018 **و**قائمةُ ٧٢ طرازاً (كامري، سوناتا، توسان، أيونيك 5، Model 3، BYD Han/Seal، Atto 3…). **والقاعدةُ
  كانت تقرأ غيابَ الطراز من القائمة دليلاً على «اقتصادي»** — فكلُّ «مريح» طرازُه خارجها (ID.4، ديستروير، دولفين، إيدو، سيغل…) اقتُرح له «اقتصادي».
- **الإصلاح** (`categories.suggest`): السنةُ الأقدمُ من الحدِّ وحدَها دليلٌ على الأدنى؛ **وسنةٌ تستوفي وطرازٌ خارج القائمة ⇒ لا اقتراح** بعلّته («ليس في
  قائمة طُرز مريح… يقرّره المشرف»). **والمطابقةُ بالاسم المطبَّع** وباسمَي القائمة العربيّ والإنجليزيّ («ID.4» = «id-4» = «ID4»).
- **لم تُمسّ فئةٌ ولا قائمةُ طُرز** — القائمةُ بيانُ المالك.

### أ — تسجيلُ المركبة (SPEC §١٤٢-أ)
- **بابٌ واحدٌ للحفظ والاعتماد** (`PUT /admin/drivers/{d}/vehicle-registration`): «حفظ» لا يعتمد ولا يُسقط اعتماداً ولا يمسّ الفئةَ إلا باختيار المشرف؛
  «حفظ واعتماد» يشترط الفئة، ويقبل وثائقَ المركبة المنتظرة، ويعتمد الكابتن إن اكتمل. **«اعتمادُ المركبة» في هذا النموذج = وثائقُها مقبولةٌ وفئتُها
  مؤكَّدة** — لا عمودَ حالٍ للمركبة.
- **إشعارٌ واحدٌ** (اعتمادُ الحساب) لا إشعارٌ لكلِّ صورة. **وتعيينُ الفئة بصلاحيّتها** (`settings.write`) كما في «الفئة».
- **«اطلب صورةً أوضح»** إشعارٌ يسمّي الوثيقةَ وزرُّه يفتح شاشةَ الرفع — **طلبٌ لا يغيّر حالَ وثيقة** (لا رفضَ يُسقط شيئاً). وهو ما يُرسل للأحد عشر (ب/٥).

### النتائج (الرفع ١٩، ٢٠٢٦-١٢-٠٨ — أرقامُ الكباتن وحدَها)
**ب/٤ — إعادةُ الاقتراح** (`GET …/category-suggestion` على الإنتاج بعد الرفع؛ لم تُمسّ فئة):

| الكابتن | المركبة | الحالية | المقترحة | العلّة |
|---|---|---|---|---|
| 6e9f1083 | BYD Dolphin 2023 | مريح | — | خارج قائمة «مريح» والسنةُ تستوفي |
| f1647054 | Changan Eado 2021 | مريح | — | كذلك |
| 8a6a7282 | BYD Seagull 2024 | مريح | — | كذلك |
| a9bd635b | Dongfeng Mage 2027 | مريح | — | كذلك |
| a94b77fb | BYD E2 2022 | مريح | — | كذلك |
| 7389088e | BYD Destroyer 2024 | مريح | — | كذلك |
| 4a938aa3 | BYD Seagull 2023 | مريح | — | كذلك |
| 87c33763 | BYD Qin Plus 2022 | مريح | — | كذلك |
| 8156de64 | BYD Seagull 2024 | مريح | — | كذلك |
| 50070f88 | Dongfeng Box 2026 | مريح | — | كذلك |
| ecb1980f | BYD Destroyer 2025 | مريح | — | كذلك |
| 682e8915 | Volkswagen ID.4 2021 | مريح | — | كذلك |
| 2773a3c7 | Dongfeng Vigo 2027 | مريح | — | كذلك |
| 09009319 | Changan Eado 2027 | مريح | — | كذلك |

**أ/٣ — مركباتٌ سُجّلت معلَّقة** (من رخصة المركبة؛ بلا فئةٍ ولا اعتماد): 8a1bb9d6 · 9733e63c · a019cc60 · 8a15ea3c · 501c9d91 · 6b8f707f ·
c1e16903 · ecf1acca. **«اطلب صورةً أوضح»** لثلاثين: صورُ السيارة لخمسةٍ منهم، ورخصةُ المركبة لاثنين، والكلُّ لثلاثةٍ وعشرين بلا وثيقة مركبة؛
وتُرك المعطَّل 6443b4e4. **ب/٥**: رخصةُ المركبة للأحدَ عشر. **المجموع ٤١ إشعاراً و٤١ قيدَ تدقيقٍ بلا تكرار.**

