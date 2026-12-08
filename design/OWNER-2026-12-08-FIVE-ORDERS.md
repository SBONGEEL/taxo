# أوامرُ المالك ٢٠٢٦-١٢-٠٨ (الثالث) — خمسةُ أوامر وإذنُ بوّابة المال الدائم

> **نصُّ المالك محفوظٌ بحرفه** تحت كلِّ عنوان (بالإنجليزيّة كما كُتب)، **والحالُ في آخر الملفّ** يُحدَّث مع العمل.
> **ترتيبُ البناء**: (١) تعديلُ مركبة الكابتن ⇐ (٣) اختصارُ الإشعار في الرئيسيّة ⇐ (أ) الكابتنُ المؤسِّس ⇐ (ب) التسعيرُ الجديد ⇐ (ج) حصّالةُ الكابتن —
> **ثم رفعٌ واحدٌ للكلّ** (أمرُه)، **ثم (٢) مراجعةُ وثائق الكباتن** لأنها تشترط أن يكون التعديلُ حيّاً.

## إذنُ بوّابة المال الدائم (قرارُ المالك ٢٠٢٦-١٢-٠٨) — **مكتوبٌ أيضاً في CLAUDE.md و`design/APPROVALS-MONEY.md`**

> Owner standing approval: I give my money-gate word (TAXO_MONEY_OK) in advance for all my current orders (pricing: night/peak/weather/per-city;
> captain savings freeze below; founders program; vehicle edit and documents review; home notification shortcut; and the rest of the open orders).
> Do not wait for my approval on anything. Build everything, then deploy all of it in one release, and continue without stopping.
> Record this standing approval in CLAUDE.md and the approvals file.
> Protections that replace my manual approval:
> - every new money-related feature is deployed OFF; no fare, price, commission or subscription value changes until I set values and switch it ON from the panel;
> - full backup verified before deploy, all tests green (ledger, concurrency, caps, rounding), five gates, automatic rollback if interrupted at gate 4 or 5;
> - every money movement through the ledger with audit;
> - if a migration could change existing money data (not just add new tables/columns), stop only that part and tell me why in one line; deploy the rest.

**حدُّه**: يشمل **هذه الأوامرَ المفتوحةَ وحدَها**، لا ما يأتي بعدها. **وما يغيّر بياناتِ مالٍ قائمة** (لا ما يضيف جدولاً أو عموداً) يُوقَف وحدَه ويُقال بسطر.

## (١) تعديلُ مركبة الكابتن من اللوحة وتطبيق المشرف

> Panel and supervisor app: on each captain's profile, let me (and staff with permission) edit the vehicle make, model and manufacture year, using
> the same car list as sign-up (with search), plus "other" with free text that goes through the duplicate check. Every change is logged with audit
> (who, when, old value, new value). If a change would move the captain to a different vehicle category, show a warning and do not change his
> category automatically; the category stays a separate decision.

## (٢) مراجعةُ وثائق كلِّ الكباتن — **بعد أن يصير (١) حيّاً**

> Review the documents of ALL captains (the vehicle registration/license photos and car photos) and correct their vehicle make, model and year to
> match the documents.
> - Read the documents directly on the server; do not copy them to the PC or anywhere else, and do not print names, numbers or document details in
>   reports (use captain IDs only).
> - Dry-run first: a table per captain: current make/model/year → what the documents show → confidence (clear / unclear).
> - Apply automatically only the clear matches, each change logged with audit as "corrected from documents". Leave unclear ones unchanged and list them for me.
> - Never change approval status, category, subscriptions or money. If a correction means the captain may belong to a different category, list it separately for my decision.
> - Report: how many reviewed, corrected, unclear, and with a possible category change.

## (٣) اختصارُ «إرسال إشعار» في الرئيسيّة (اللوحة وتطبيق المشرف)

> A clean, simple "إرسال إشعار" card/button that opens a short, easy form: audience in a few clear choices: captains / riders / everyone, country,
> city, and a few ready filters (missing documents, waiting review, approved, inactive for 7 days), with the live count of recipients before sending;
> title and message with a phone preview of how it will look, and an optional link to a screen in the app; send now or schedule; "advanced options"
> link that opens the full notifications page for complex filters. Same rules as the notifications page: permission-restricted (marketing permission
> or owner), logged with audit, counts only (no names) in the preview, a confirmation step before sending. No overlap with other home elements;
> works well on the phone.

## (أ) «كابتن مؤسِّس»

> A. Founder status and numbering
> 1. Every approved captain who becomes a founder gets the badge "كابتن مؤسس" and a permanent founder number "كابتن مؤسس #N". The number never changes and is never reused.
> 2. Initial numbering of existing captains: take all currently APPROVED real captains (exclude test accounts and unapproved ones), order them by their
>    sign-up date, and number them from #1. Captain سمير السعيدات is #1 (owner decision); the rest follow by sign-up date. Apply it directly (no list for my review), logged with audit.
> 3. After that, each newly approved captain gets the next free number at the moment of approval. A captain is never numbered before approval.
> 4. Panel settings (owner only): maximum number of founders and the founders' end date (default: approved before 1/1/2027). When the limit or the date is reached, no new founder numbers are given.
> B. In the captain app
> 5. Profile header card: brand background, his photo, name, the "كابتن مؤسس #N" badge with a gold accent, approval check, and his rating. Non-founders get a clean card without the founder badge.
> 6. Founder card: name, photo, founder number, join date, "معتمد من TAXO" seal and the owner's signature line, with a button to save it and to share it to WhatsApp status and other apps, including the TAXO Driver download link.
> 7. Founder certificate: a digital certificate (image/PDF) with his name, founder number, join date and "معتمد من TAXO", downloadable from his account.
> 8. Seats counter on the captain sign-up screen and in the app: "باقي X مقعد مؤسس", updated automatically from the settings.
> 9. Anniversary: every 1/1 each founder gets a celebration notification, and the badge shows the years ("مؤسس · سنة 2").
> C. For riders — 10. On the captain card the rider sees during a ride, founders show the "كابتن مؤسس" badge with a gold frame.
> D. Recognition — 11. Founders wall (website and app) ONLY for founders who opt in (off by default). 12. "سفير المؤسسين": each week, the founder who
> brought the most newly approved captains (referral) gets the title in the app and listed in the panel. No money. 13. Car sticker: print-ready file with his number; printing is the owner's decision.
> E. Panel — 14. Founders page: list, numbers, filters, export, and an owner-only way to fix a number in exceptional cases (audit).
> Conditions: no money, subscriptions or commission changes; test accounts excluded; every number assignment and change logged with audit; personal data public only with opt-in.

## (ب) التسعيرُ الجديد — **كلُّ مفتاحٍ مطفأٌ ولا قيمةَ تُضبط**

> 1. Night tariff: per country and city, a night period (start and end time, default empty) with its own price rule (multiplier or fixed values for base fare, per km, per minute, minimum fare).
> 2. Automatic peak-time pricing: per city, based on live demand vs available captains (waiting requests / online free captains) in the area, plus
>    optional fixed peak hours; levels and multipliers set by me, with a hard maximum cap; increases and decreases smoothly; the panel shows when and where it is active.
> 3. Winter / bad-weather pricing: automatic from a free weather source with no key and no cost (rain, snow, storm, very low temperature), per city,
>    with thresholds I set; plus a manual ON/OFF switch per city; its own multiplier and cap.
> 4. Per-city pricing: each city can have its own full price table; cities without one use the country's default. Applies to all categories.
> 5. Only one extra rule applies at a time, or a combined cap; the final fare never exceeds the cap; the rider sees the final price and a reason label
>    ("تسعيرة ليلية" / "وقت ذروة" / "طقس") before confirming; the captain sees his net before accepting; rounding rules stay; every price change audited;
>    a preview calculator in the panel; applies only to new requests.
> Conditions: no change to current fares until values are set and a rule switched ON; tests including cap and rounding.

## (ج) «حصّالة الكابتن» — تجميدٌ حقيقيٌّ داخل المحفظة، **مطفأةٌ لكلِّ دولة (للمالك وحده)**

> 1. Goals ("أهدافي") with name, optional photo/icon, target amount; progress bar. 2. Freeze part of the AVAILABLE wallet balance into a goal; frozen money
> stays in his wallet but cannot be spent on subscriptions, debts or anything else; unfreeze any time, fully or partly, instantly; no interest; TAXO never
> uses it. Every freeze/unfreeze through the ledger with audit, double-submit protection and concurrency tests. 3. Limits in the panel: max frozen per
> captain and per goal, max goals; totals and per-captain view for the owner only. 4. Debts rule: freezing only from the balance left after what he owes;
> frozen money never hides what he owes. 5. Smart suggestion after each completed ride (amount and frequency are panel settings; captain can turn it off).
> 6. Streaks and badges (bronze/silver/gold), weekly shareable card, car reminders (oil, inspection, license renewal), celebration screen and WhatsApp
> status card when a goal is reached. 7. Text: "المبلغ المجمّد في محفظتك، وتقدر تفكّه بأي وقت". Dark and light mode, RTL, Latin digits.
> Conditions: no change to top-up rules, subscription prices or commission; tests: ledger balance, unfreeze, concurrency, debts rule.

## الحال

(يُحدَّث مع العمل)

- **(١) تعديلُ المركبة — مبنيٌّ** (`64f6def09`، SPEC §١٤٢): بابُ التصحيح ومعاينتُه وتحذيرُ الفئة والتدقيق، وأربعةُ اختباراتٍ خضر.
- **(٣) «إرسال إشعار» — مبنيٌّ** (SPEC §١٤٣): البطاقةُ والحوارُ والعددُ والرابط، وأربعةُ اختباراتٍ خضر مع اختبارات الحملات (42).
- **(ج) «حصّالة الكابتن» — مبنيّةٌ مطفأة** (SPEC §١٤٦، ترحيلة 0213): تجميدٌ بقيدين داخل المحفظة · قاعدةُ الدَّين · فكٌّ فوريٌّ ولو أُطفئت · حدودُ اللوحة والمجاميعُ للمالك · أهدافٌ بشريط · اقتراحٌ بعد الرحلة · سلسلةٌ وشارات · بطاقةُ الأسبوع والاحتفالُ وبطاقةُ الحالة · تذكيراتُ الزيت والفحص والترخيص. **عشرةُ اختباراتٍ خضر** (توازنُ الدفترين، الفكّ، الدَّين، الضغطةُ المزدوجة، تزامنان، الحدود).
- **(ب) التسعير — مبنيٌّ مطفأً** (SPEC §١٤٥، ترحيلة 0212): ليليّ · ذروة آليّة بخطوةٍ وسقف · طقس Open-Meteo ويدويّ · جداولُ المدن · سقفٌ مجمَّع · السببُ للراكب وصافي الكبتن قبل القبول · حاسبةُ معاينة · تدقيقٌ لكلِّ تغيير. **عشرةُ اختباراتٍ خضر** (السقف والتقريب بخاصّيّةٍ على مئتي حالة، والخطوة، والتجميد، والتزامن).
- **(أ) «كابتن مؤسِّس» — مبنيٌّ** (SPEC §١٤٤): الخلفيّةُ وسبعةُ اختبارات، وتطبيقُ الكابتن (الرأس، البطاقة، الشهادة، الملصق، المقاعد، الجدار)، وشارةُ الراكب، وصفحةُ اللوحة، وصفحةُ الموقع. **الترقيمُ الأوّليُّ بعد الرفع** من صفحة اللوحة.

## الأمرُ الرابع ٠٨/١٢ — بقيّتان وبلاغُ البوّابة ٦، ثم الرفعُ الواحد

> Continue without stopping:
> 1. Fix the two leftovers: the "حذف" button dropping to a second line in "المدن والسيارات" on the phone, and the long "سجل الرحلات" row.
> 2. Gate 6 false alarm: this is a technical decision, decide it yourself. Fix the log check so it counts real errors only (not the word
>    "errors" in paths like telemetry/errors), without weakening the gate, with a test.
> 3. Then build all my queued orders and deploy them in one release under my standing approval: vehicle make/model/year edit and the
>    documents review; the home "إرسال إشعار" shortcut; the founders program; pricing (night, peak, weather, per city, all OFF); captain
>    savings freeze (OFF). Same conditions as before. One short report in Arabic at the end.

**ما فُعل** (`e1afe7178`): (١) صفُّ المدينة كتلتان لا تنكسر أفعالُها — ١٦٦ ← ١٠٠ نقطة وسطرُ أزرارٍ واحد؛ وصفُّ الرحلة خمسةُ أسطر — ٣١٥ ← ١٩٠
(قِيسا على ٣٩٠ في الإنتاج بالأسلوب الجديد حقناً في المتصفّح قبل الإيداع). (٢) `scripts/log-errors.sh`: سطرُ الطلب المقتبَس يُمحى من نسخة المطابقة
فلا يُقرأ مسارٌ خطأً، **وردُّ 5xx يُعدّ جديداً** (البوّابةُ أشدّ)، وجلبُ سجلٍّ فارغٍ يوقف؛ `scripts/tests/log-errors.test.sh` ‏13/13 في `guards.sh`.
(٣) الخمسةُ مبنيّةٌ سلفاً — والرفعُ الأوّلُ لها أُوقف عند البوّابة ٢ قبل أيِّ مساسٍ بالإنتاج ليُضمّ إليه (١) و(٢)، ثمّ رفعٌ واحد: `deploy-20261208T085653Z`.

**والرفعُ `085653Z` وقف عند البوّابة ٢** (CI ‏`48023460805` أحمر، والإنتاجُ لم يُمسّ): حارسان صادقان أمسكا ما فاتني —
`test_locks_have_tests` (المؤسّسون والحصّالة والتسعيرُ الإضافيّ تأخذ قفلَ صفٍّ بلا ملفِّ تزامنٍ يسمّيها) و`test_country_settings`
(`savings_settings` غيرُ محصيّ). **والعلاج بلا مساسٍ بحارس** (`33990c637`): ثلاثةُ ملفّاتِ تزامنٍ بتداخلٍ مقصود، كلٌّ يقيس ما يملكه
قفلُه وحدَه، و`savings_settings` في `DECLARED` بعلّته. **وأنّها تسقط بحذف الأقفال قِيس على فرع مِسبارٍ في CI** (`probe/lock-delete-1208`)،
لا على الجهاز: الذاكرةُ الحرّةُ ٨٦٠ MB تحت حدِّ العمل الثقيل.
**وقِيس**: CI على المِسبار (`7c8daf69`، التشغيل `48029114515`) أسقط **الأربعةَ وحدَها ولا غيرَها** — اعتمادان معاً وانتظارُ الثاني (المؤسّسون)،
وتجميدٌ يسابق أرشفة (الحصّالة)، وسلسلةُ التدقيق (التسعير). وحُذف فرعُ المِسبار بعد القياس.
**⚠ وأمسك اختبارُ الحصّالة عطباً حقيقيّاً قبل أن يصل أحداً** (الميزةُ مطفأة): مفتاحُ قيد المحفظة `savings:<الكابتن>:<مفتاحُ العميل>` يتجاوز
عمودَه (٦٤) — والتطبيقُ يرسل `randomUUID` فيبلغ ٨١، **فكان كلُّ تجميدٍ من التطبيق سيسقط بخطأ قاعدة**. صار تجزئةً ثابتةً بطولٍ محدود (نمطُ
`driver_goals`)، ومعه `test_keys_the_app_really_sends_fit_the_ledger`. **ولأن المِسبارَ الأوّل أسقط اختبارَ الحصّالة بهذا العطب لا بحذف القفل،
أُعيد قياسُه بمِسبارٍ ثانٍ** — والسلسلةُ تُقارن قيماً لا تمثيلاً (`'10'` و`'10.00'`).
**والمِسبارُ الثاني** (`b998f25b`، التشغيل `48032228350`، قفلُ الهدف وحدَه محذوف) أسقط اختبارَ الحصّالة وحدَه **بالسبب الصحيح**: التجميدُ أُجيب
200 في هدفٍ مؤرشف بدل 409. فالثلاثةُ مقيسةٌ بحذف أقفالها. وحُذف الفرع.

**والرفعُ ١٧ (`deploy-20261208T095137Z`) سقط عند البوّابة ٤، في الترحيلة** — وقف ولم يُصلَح على الإنتاج. البوّاباتُ ١–٣ خضر، والنسخةُ المحقَّقةُ
`/home/taxo/backups/20261208T100605Z`. **العلّةُ من سجلّ `taxo-db` قراءةً** (لا أمرَ على القاعدة): `unsafe use of new value "savings_release"`
— 0213 أضاف قيمتَي التعداد ثمّ استعملهما في قيد `wallet_transactions` في المعاملة نفسِها. **Postgres يقبله على نوعٍ يُنشأ في المعاملة (وهو
ما يفعله CI من الصفر) ويرفضه على نوعٍ قائم (الإنتاج)**. **والترحيلةُ معاملةٌ واحدة فارتدّت كلُّها: القاعدةُ عند 0209 لم تتغيّر**، والحاوياتُ
القديمةُ تخدم (`/health` و`/config` ‏200). **العلاج**: `COMMIT` بعد `ADD VALUE` (نمطُ 0190)، **وحارسٌ نصّيٌّ** `tests/test_migration_enum_commit.py`
يمسك الشكلَ في كلِّ ترحيلة — يمسك 0213 القديمةَ، ولا يصيح على 0009 (`::text = 'subscription'` مقارنةٌ نصّيّةٌ لا تمسّ التعداد). ثمّ رفعٌ جديدٌ
بالبوّابات الخمس.
