# الفحوصُ المجدولة — تُعاد أوّلَ كلِّ جلسة

**الكرونُ يعيش في الجلسة وحدَها**: مسحُ الجلسة أو انتهاؤها يُسقطه كلَّه، وكلُّ كرونٍ متكرّرٍ ينتهي وحدَه بعد ٧ أيام.
فـ**أوّلُ عملٍ في كلِّ جلسةٍ جديدة**: `CronList`، ثمّ `CronCreate` لكلِّ ما ينقص هنا **بنصّه حرفاً وجدولِه** (`recurring: true`)، **مرّةً واحدةً لكلٍّ** — المكرَّرُ يُرسل المتابعةَ مرّتين.
وما انتهى سببُه (ردٌّ نهائيّ، قرارُ المالك) يُحذف من هنا ومن الجلسة معاً. **وخطّافُ `SessionStart` في `.claude/settings.json` يذكّر بهذا الملفّ.**

آخرُ تحديث: ٢٠٢٦-١١-٢٣ (أُضيف ١٠–١٢: طلبُ إنتاج الكبتن يومَ ٢٥/١١، وحارسُ المختبِرين، وفقاعةُ Note 20؛ والبند ٢ صار ٢٥/١١ بأمر المالك)

## 1. الجولة الثالثة — `13 9,19 * * *`

**ما يفعله:** ردودُ BMT Micro وDigistore24 وMoonbase وPaymentwall.

```text
متابعةُ بوّابات الجولة الثالثة (أمرُ المالك ٢٠٢٦-١١-١٥: بطاقةٌ لاشتراك الكبتن الشهريّ وحدَه). افتح Gmail ‏/mail/u/4 في تبويبٍ جديد وابحث: from:(bmtmicro OR digistore24 OR moonbase OR terminal3 OR paymentwall) newer_than:3d، وسلسلة "Card payments for a monthly driver app subscription". لكلِّ ردٍّ جديد: أضِفه بنصّه وترجمته العربيّة إلى قسم «الجولة الثالثة» في C:\Users\loly3\OneDrive\Desktop\PAYMENT-GATEWAYS-ROUND-2.md، وصوّر الردَّ البشريَّ وأرسله إلى المالك بـSendUserFile، وسطرٌ في HANDOFF.md ‏(WSL ~/prj/TAXO) يُودَع بمساره. أجِب بالصدق وحدَه: Mohammad Alsaidat، فردٌ بنشاطٍ فرديّ، مقيمٌ في الأردن (مأدبا)، والمنتجُ اشتراكٌ شهريٌّ للسائقين لاستعمال تطبيق TAXO Driver فقط — لا محفظةَ ولا باقاتِ راكبٍ ولا رحلات، ولا كلمةَ «company»، ولا جنسيّة. إن طُلبت مكالمةٌ فبالعربيّة وحدَها أو بالبريد. لا حسابَ يُفتح، ولا رسمَ يُدفع، ولا هويّةَ ولا صورةَ ولا بنكَ (للمالك)، ولا كلمةَ مرور، ولا VPN، ولا عبارةَ استرداد ولا مفتاحَ خاصّ (العنوانُ العامُّ من المالك وحدَه). إن قبلت جهةٌ: أخبر المالكَ وقِف. وإن لم يصل جديدٌ فسطرٌ واحدٌ بالعربيّة.
```

## 2. Play — `17 10 * * *`

**ما يفعله:** قراءةُ Play Console اليوميّة للتطبيقين، وردُّ Google على طلب إنتاج الكبتن (يُرسل يومَ ٢٥/١١ وحدَه — البند ١٠).

```text
متابعةُ Play اليوميّة (أمرُ المالك ٢٠٢٦-١١-٢٣، design/OWNER-2026-11-23-DRIVER-PLAY.md): في Chrome (Play Console على /u/4/، انظر ذاكرة chrome-mcp-hidden-tab) اقرأ قراءةً حالَ التطبيقين وحالَ طلب «الوصول إلى الإنتاج» لتطبيق الكبتن. **لا تُرسل طلبَ إنتاج الكبتن قبل ٢٥ نوفمبر ٢٠٢٦ ولو ظهر الزرّ** — يرسله فحصُ ٢٥/١١ (البند ١٠). وبعد الإرسال: Play Console وGmail المالك قراءةً مرّةً يوميّاً عن ردّ Google؛ **عند الموافقة نفّذ البند ٥ من ملفّ الأمر كاملاً بلا سؤال** (عبر البوّابات، Note 20 بقفله، لا S21)، وعند الرفض السببُ للمالك بعربيّةٍ بسيطة **ولا إعادةَ إرسالٍ قبل إخباره**. أثناء المراجعة: لا تغييرَ للبطاقة ولا للأذونات ولا لغرض التطبيق، والإصلاحاتُ الضروريّةُ وحدَها. لا إنفاق، لا كلمات مرور، لا مختبِرين وهميّين. اكتب سطراً بالنتيجة في HANDOFF.md (WSL ~/prj/TAXO) وأودعه بمساره إن تغيّر شيء.
```

## 3. الجولة الثانية — `17 10,21 * * *`

**ما يفعله:** ردودُ Freemius وFungies وTazapay وHyperPay وPayTabs و2Checkout وPayPro وWert وغيرها، ولقطةُ كلِّ ردٍّ بشريّ.

```text
متابعةُ بوّابات الدفع، الجولة الثانية. افتح Gmail ‏/mail/u/4 في تبويبٍ جديد وابحث بـ: from:(freemius OR fungies OR tazapay OR hyperpay OR mercuryo OR mepspay OR meps OR paytabs OR 2checkout OR verifone OR wert OR moonpay OR helio OR payproglobal) newer_than:2d. وراجع أيضاً سلسلة "Card payments for TAXO"، وسلسلة Wert مع partner@wert.io (Joe).
- لكلِّ ردٍّ بشريٍّ جديد: صوّره وأرسل اللقطةَ إلى المالك بـSendUserFile، وحدّث عمودَ «الردّ» في Desktop\PAYMENT-GATEWAYS-ROUND-2.md.
- إن طلبت جهةٌ معلوماتٍ صادقةً موجودةً في الرسالة الأصليّة فأجبها. وإن سألت عن تسجيل الشركة فالجواب: «not registered yet». اسمُ المالك «Mohammad Alsaidat».
- حجزُ PayPro أو أيُّ مكالمة: يُردّ بنصّ «العربيّة وحدَها» (ذاكرة owner-arabic-only-calls)، ولا إلغاءَ بلا إخبار المالك.
- لا تفتح حساباً، ولا توقّع، ولا ترفع وثيقة، ولا تدفع رسماً، ولا تكتب كلمةَ مرور، ولا VPN.
- لا تطلب عبارةَ استرداد المحفظة ولا مفتاحها الخاصّ. إن احتاجت جهةٌ عنوانَ محفظة فاطلب من المالك عنوانَه العامّ.
- إن قبلت جهةٌ: أخبر المالكَ أوّلاً وقِف عندها.
- سطرٌ في HANDOFF.md (WSL ~/prj/TAXO) وإيداعٌ بمساره إن وصل جديد؛ وإن لم يصل شيءٌ جديد فسطرٌ واحد بالعربيّة.
```

## 4. Banxa — `17 9,18 * * *`

**ما يفعله:** ردُّ Banxa على التذكرة.

```text
متابعةُ Banxa (أمرُ المالك ٢٠٢٦-١١-١٢): افتح Gmail u/4 (aldeeb7767@gmail.com، وبريدُ support@tajora.ly يُحوَّل إليه) في تبويبٍ جديد، وابحث في الوارد والمزعج عن رسائل Banxa (banxa.com) — آخرُ ما أُرسل استمارةُ «Talk to our team» باسم المالك. إن سألوا: هل الشركةُ مسجّلة؟ فالجوابُ الصادق «not registered yet» من الردّ في السلسلة نفسها. وأيُّ سؤالٍ آخر أو طلبُ وثائق أو عقدٍ أو دفع: لا تُجب، وأبلغ المالكَ بالعربيّة القصيرة بنصّ ما طلبوه. اسمُ المالك «Mohammad Alsaidat». لا تنقر روابطَ في رسائل مشبوهة، ولا تكتب كلماتِ مرور، ولا تدفع شيئاً، ولا VPN. سطرٌ في HANDOFF.md (WSL ~/prj/TAXO) وإيداعٌ بمساره إن وصل جديد. إن لم يصل شيءٌ فلا تقرير.
```

## 5. المدفوعات — `29 9,18 * * *`

**ما يفعله:** ردودُ Gate to Pay/MEPS وFungies وPaddle وLemon Squeezy وGumroad وغيرها.

```text
Payments follow-up (owner's orders 2026-11-14): open Gmail u/4 (aldeeb7767@gmail.com) in Chrome and search inbox+spam for NEW messages (after 2026-11-14 00:19) from lemonsqueezy.com, paddle.com, gatetopay.com, gumroad.com, triple-a.io, coinflow.cash, crossmint.com, coingate.com. Context: Gate to Pay got the owner's text (electronic payment gateway for an individual); Triple-A (Gabriel) asked KYB questions — shown to the owner, unanswered; Gumroad's country change is the owner's to do. (Polar/FastSpring/Banxa/D&B have their own crons; Whop, Nuvei, Adyen are closed — don't follow; Checkout.com: nothing was sent, send nothing without the owner's command.) If a real reply arrived: send the owner a short Arabic summary of exactly what they said/asked. Don't reply yourself except: if asked whether the company is registered, the truthful answer is «not registered yet»; and on the first reply from Coinflow/Triple-A/Crossmint add one line correcting the name spelling to «Mohammad Alsaidat» (as in the passport). Anything about location, documents, KYB, call, contract, signature or payment: don't act, tell the owner exactly. If one accepts, do NOT open an account (it will be opened from Jordan). Don't click suspicious links, never type passwords, never pay, no VPN. Write a line in HANDOFF.md (WSL ~/prj/TAXO) and commit by explicit path. If nothing new, no message.
```

## 6. FastSpring / Polar — `41 9,18 * * *`

**ما يفعله:** ردودُ FastSpring وPolar.

```text
FastSpring / Polar follow-up: open Gmail u/4 (aldeeb7767@gmail.com) in Chrome and search inbox+spam for new messages after 2026-11-14 from fastspring.com and polar.sh. Context: Polar (Won) replied for real on 2026-11-13 and we answered «a Jordanian JOD bank account in my name»; org `taxo` exists at Polar with one private product (TAXO Driver monthly, 84.63 USD); the API token, Account Review (identity) and Stripe Connect payout are the owner's to do. If a real (non-automated) reply arrived: send the owner a short Arabic summary of exactly what they said/asked. Don't answer anything yourself about location, company, identity, documents, bank or call scheduling — tell the owner. Don't open accounts, don't sign, never type passwords, never pay, no VPN. Owner name spelling: «Mohammad Alsaidat». Write a line in HANDOFF.md (WSL ~/prj/TAXO) and commit by explicit path. If nothing new, no message.
```

## 7. D-U-N-S — **موقوفٌ بقرار المالك ٢٠٢٦-١٢-٢٢ — لا يُعاد إنشاؤه**

الموضوعُ كلُّه متوقّف: لا متابعةَ ولا تواصلَ ولا تذكير. (التفصيلُ في ذاكرة الوكيل لا هنا — المستودعُ عامّ.)

## 8. مختبِرو الكبتن — **منتهٍ ٢٠٢٦-١٢-٢١ — لا يُعاد إنشاؤه**

**لماذا انتهى:** أمرُه كان «حتى إعادة الطلب في ٢٦ نوفمبر»، وتطبيقُ الكبتن منشورٌ للجميع منذ ٢٥/١١ فلا قائمةَ مختبِرين تُعدّ.
حُذف كرونُه (`CronDelete`) يومَ ٢١/١٢؛ والنصُّ أدناه للتاريخ وحدَه.

**ما كان يفعله:** عدُّ مختبِري تطبيق الكبتن اليوميّ وسطرٌ في FACEBOOK-REQUESTS.

```text
عدُّ مختبِري تطبيق الكبتن اليوميّ (أمرُ المالك ٢٠٢٦-١١-١٠، البند ٤ — حتى إعادة الطلب في ٢٦ نوفمبر). في تبويبي من Chrome (لا يُغلق Chrome المالك):
(١) Play Console /u/4، التطبيق 4976364282254058582، لوحة المعلومات: اقرأ سطرَ «عدد المختبرين المشتركين حاليًا لمدة N أيام: X». ثمّ «الإحصاءات»: المستخدمون الذين ثبّتوا التطبيق يوميّاً، آخرُ يوم.
(٢) groups.google.com/u/4/g/taxo-testers/pending-members: اقبل كلَّ طلب انضمامٍ ينتظر (هذا مأذونٌ من المالك)، واذكر العدد.
(٣) اكتب سطراً تحت طلب «منشورُ تجنيد مختبِري تطبيق الكبتن» في D:\prj\TAXO\FACEBOOK-REQUESTS.md (التاريخ · المشتركون/الأيام · النشطون يوميّاً · أعضاءُ المجموعة · المقبولون)، وأودعه بمساره.
(٤) سطرٌ واحدٌ للمالك بالعربيّة بالأرقام نفسِها؛ وإن كان المشتركون < 12 فابدأ السطرَ بـ«⚠».
لا ضغطَ على «إيقاف مسار الاختبار مؤقتًا» ولا إرسالَ لطلب الإنتاج ولا حذفَ لقائمة مختبِرين.
```

## 9. Dpay — **موقوفٌ بقرار المالك ٢٠٢٦-١٢-١٥ — لا يُعاد إنشاؤه**

> «Dpay: أوقف المتابعة الآن. لا تذكيرات أخرى، ولا رسائل لهم. سجّل القرار في ملف المتابعات وأزله من المتابعات المجدولة.
> لا تغيّر أي شيء في النظام أو اللوحة يخص Dpay.» — أُزيل الكرون، **ولا يُرسل إليهم شيء**، ولا مساسَ بشيفرة Dpay ولا بعقده في اللوحة.
> (آخرُ ما أُرسل: تذكيرُ ١٣/١٢؛ ولا ردَّ منهم منذ ١٧/١١، وعنوانُ الدعم رفض الأولى.) النصُّ أدناه للتاريخ وحدَه.

**ما كان يفعله:** ردودُ Dpay (dpay.ly / DITS) على رسالة ١٧/١١، وتُضاف مترجمةً إلى `Desktop\DPAY-REQUIREMENTS.md`.

```text
متابعةُ Dpay (أمرُ المالك ٢٠٢٦-١١-١٧): ابحث في Gmail (aldeeb7767) عن ردودٍ جديدة: from:(dpay.ly OR dits.ly) newer_than:3d، وسلسلة «استفسار تاجر — TAXO» المرسلة ١٧/١١ إلى support@dpay.ly. لكلِّ ردٍّ بشريّ: أضِفه بنصّه وترجمته العربيّة إلى قسم «الردود» في C:\Users\loly3\OneDrive\Desktop\DPAY-REQUIREMENTS.md، وحدّث قسمَي المتطلّبات و«Dpay للأردن» بما قالوه، وسطرٌ في HANDOFF.md (WSL ~/prj/TAXO) يُودَع بمساره. أجب بالصدق وحدَه: محمد الصيدات (Mohammad Alsaidat)، TAXO تطبيقُ نقلٍ في ليبيا، تسجيلُ الشركة قيدَ الإجراء والترخيصُ يُرسل عند صدوره، ولنا سائقون في الأردن؛ ولا جنسيّة. المكالمةُ بالعربيّة وحدَها أو البريد. لا حسابَ يُفتح، ولا رسمَ يُدفع، ولا وثيقةَ ولا هويّةَ ولا توقيع (للمالك)، ولا كلمةَ مرور. Dpay وحدَه من مزوّدي الدفع. إن طلبوا ما يحتاج المالك: أخبره برسالةٍ قصيرةٍ بما طلبوه بالضبط. وإن لم يصل جديدٌ فلا تقرير. وإن مرّ يومان بلا ردٍّ على آخر رسالة: متابعةٌ قصيرةٌ مهذّبةٌ في السلسلة نفسِها (threadId 1a1e6f8443d375d7).
```

## 10. طلبُ إنتاج الكبتن — `37 11 25 11 *` (مرّةً واحدة)

**ما يفعله:** يومَ ٢٥/١١ وحدَه: يفحص الزرَّ ويرسل الطلبَ بالأجوبة الجاهزة، أو يحسب موعدَ التفعيل ويُبلغ به.

```text
طلبُ الإنتاج لتطبيق الكبتن — يومَ ٢٥/١١ (أمرُ المالك ٢٣/١١، اقرأ design/OWNER-2026-11-23-DRIVER-PLAY.md في WSL ~/prj/TAXO أوّلاً، وdesign/PLAY-PRODUCTION-APPLICATION.md). (١) في Chrome، Play Console على /u/4/، تطبيقُ ly.tajora.driver: أاكتملت ١٤ يوماً بـ١٢ مختبِراً مشتركاً، وأزرُّ «Apply for production» مفعَّل؟ (٢) مفعَّل ⇐ املأ الطلبَ بالأجوبة الجاهزة صادقةً وأرسله، وأخبر المالكَ بالعربيّة بالإرسال والتاريخِ الذي يعرضه Google. (٣) غيرُ مفعَّل ⇐ أخبر المالكَ باليوم والساعة بالضبط، وأنشئ فحصاً لمرّةٍ عند ذلك الوقت يرسل حالَ التفعيل. لا كلمةَ مرور (دخولٌ أو رمز ⇐ خطواتٌ للمالك)، لا دفع، لا تغييرَ للبطاقة ولا الأذونات. سطرٌ في STATE.md وHANDOFF.md وإيداعٌ بالمسار، وحدّث ذاكرةَ play-production-apply-hold.
```

## 11. حارسُ مختبِري الكبتن — `23 11 * * *` (حتى ٢٥/١١)

**ما يفعله:** إن نزل مشتركو المسار المغلق عن ١٢ يُبلَغ المالكُ فوراً.

```text
حارسُ مختبِري الكبتن حتى ٢٥/١١ (أمرُ المالك ٢٣/١١ البند ٢): اقرأ آخرَ سطرٍ لعدِّ مختبِري الكبتن في FACEBOOK-REQUESTS.md (يكتبه عدُّ 10:07 اليوميّ). إن كان المشتركون أقلَّ من 12 ⇐ أخبر المالكَ فوراً بالعربيّة بسطرٍ واحد: كم بقي وكم خرج ومتى. وإن لم يُكتب سطرُ اليوم ⇐ شغّل العدَّ من Play Console قراءةً. 12 أو أكثر ⇐ لا تقرير. وبعد ٢٥/١١ احذفه.
```

## 12. فقاعةُ الراكب على Note 20 — `17,47 * * * *`

**ما يفعله:** حين يتّصل Note 20 وتصحّ قاعدةُ الهاتف: يجرّب الفقاعة، ثم يُشعل `rider_bubble` في JO وDZ بنسخةٍ وبصمات.

```text
فحصُ Note 20 لتجربة فقاعة الراكب (أمرُ المالك ٢٢/١١ الثاني، البند ٤): `adb devices`؛ إن لم يظهر RF8N80XEHBD ⇐ لا شيء. إن ظهر: القفلُ حرّ، والواجهةُ الشاشةُ الرئيسيّة أو تطبيقُ TAXO، ولقطتان بفاصل دقيقتين متطابقتان — وإلا لا لمسة. ثم خذ القفل وجرّب الفقاعة (بحث ⇐ مغادرة ⇐ الفقاعة ⇐ المروحة ⇐ «إلغاء الطلب» مجاناً) بفحص الواجهة قبل كلِّ لمسة، وأغلق التطبيق وحرّر القفل. نجحت ⇐ نسخةٌ وبصمةُ مال ⇐ publish_flags_on.py بـKEYS=rider_bubble COUNTRIES=JO,DZ APPLY=1 ⇐ بصمةٌ بعد ⇐ احذف هذا الفحص. لا تقريرَ إلا في التقرير النهائيّ.
```

## 13. تحديثُ الكباتن — `23 */2 * * *` (كلَّ ساعتين) و`12 9 * * *` (يوميّاً)

**ما يفعله:** كم كابتناً حدّث إلى 2419 وكم بقي، وكم متّصلٌ الآن مقابل الوقت نفسِه أمس (أمرُ المالك ٢٠٢٧-٠١-٠١، `design/OWNER-2027-01-01-WHATSAPP-AND-CAPTAINS.md`).
الأدواتُ قراءةٌ وحدَها: `taxo-keep/captains_ver.sh` و`taxo-keep/online_cmp.sh`. صندوقُ كودٍ واحد، بلا أسماءٍ ولا أرقام؛ وليلاً لا تقرير إلا إن نزل المتّصلون عن نصف أمس. ينتهي بقول المالك.

## ١٤ — تقريرُ الصباح عن التحديث (أمرُ المالك ٢٠٢٧-٠١-٠١ ليلاً) — `8 8 * * *`

كم راكباً وكابتناً حدّث في الأردن وكم بقي (`taxo-keep/force.py MODE=show`)، وأسماءُ أنشط ٢٠ كابتناً لم يحدّثوا وهواتفُهم للمالك وحدَه في الردّ (`taxo-keep/top20.py` — لا تُكتب في ملفّ)، وأسبابُ الرفض
وعددُ الرحلات المكتملة أمس. **يحلّ محلَّ §١٣**.


## ١٥ — مقارنةُ النطاق بعد سبعة أيّام (أمرُ المالك ٢٠٢٧-٠١-٠٢ الثاني، البند ٦) — `13 9 8 1 *` مرّةً واحدة

**ثلاثُ فتراتٍ لا اثنتان** (أمرُ المالك ٢/١ بعد الظهر، البند ٩): قبل التغيير (`2026-12-31T22:30Z`) · ٣/٦/١٠ بالخطّ المستقيم · ٣/٦/١٠ **بالطريق** (منذ `2027-01-02T06:40Z`) — كم طلباً وكم وجد كابتناً وكم اكتمل،
وكم طلباً لم يجد كابتناً **بسبب القياس بالطريق وحدَه**، وأسبابُ الرفض. الأداة `taxo-keep/range_split.sh`. قراءةٌ وحدَها، وصندوقُ كودٍ واحد. ولا يُغيَّر النطاق.

## ١٦ — راكبٌ ينتظر ولا كابتنَ يُرسل إليه (أمرُ المالك ٢٠٢٧-٠١-٠٢، §١٩٦) — مراقبٌ دائم

`bash taxo-keep/unserved_watch.sh` في الخلفيّة: يخرج عند أوّل تنبيهٍ فيصل الوكيلَ فوراً، ثمّ يُعاد تشغيلُه. والمالكُ يصله الإشعارُ نفسُه من الخادم.
