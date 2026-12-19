# الرفع ٧٦ — فاتورةُ الرحلة وتعرفةُ الهيئة: دفعاتُ الاختبار (١٩/١٢)

**أمرُ المالك**: الاختباراتُ دفعاتٍ صغيرة، وكلُّ دفعةٍ تُكتب هنا قبل التي بعدها، والفاشلُ باسمه وسببه (من عملنا أم قديم). بعاملَين، وبالقفل الثقيل.

| # | الوقت (UTC) | الملفّات | النتيجة |
|---|---|---|---|
| 1 | 05:28 | `test_trip_invoices` (٧: النسختان بالأرقام الحقيقيّة، التجميد والترقيم، إعدادُ المالك، حسابُ التجربة قبل يوم البدء بتسلسله `JO-X`، الكنسُ لا يعيد ما قبل يوم البدء، دقّةُ تعرفة الهيئة بأربع خاناتٍ والأجرةُ بثلاث) | ✓ خضراء |
| 2 | 05:31 | `test_migrations` + `test_migration_enum_commit` (الترحيلتان 0251 و0252 صعوداً ونزولاً) | ✓ خضراء |
| 3 | 05:34 | `test_pricing` + `test_night_pricing` + `test_fare_rounding` + `test_fare_lines` | ✗ واحد: `test_night_pricing::test_the_panel_writes_the_night_with_its_audit_and_the_ride_freezes_it` — **من عملنا**: السعرُ بأربع خاناتٍ فيعود `0.0900` لا `0.090` (القيمةُ نفسُها). أُصلح التوقّع |
| 3ب | 05:38 | `test_night_pricing` + `test_multi_stop` | ✗ واحد: `test_multi_stop::test_the_estimate_carries_the_waiting_terms_before_the_ride_exists` — **من عملنا، وعيبٌ حقيقيّ أمسكه**: التقديرُ قبل الطلب كان يقرّب سعرَ الدقيقة بثلاث (`as_money`) فيَعِد الراكبَ بـ0.058 ويُجمَّد 0.0576. أُصلح بـ`pricing.as_minute_rate` (أربعُ خانات)، **وعرضُ التطبيقين** (`formatAmount`) كان يقطع إلى 0.057 فصار لا يقطع خانةً غيرَ صفريّةٍ بعد الثالثة |
| 3ج | 05:42 | `test_night_pricing` + `test_multi_stop` + `test_pricing` + `test_fare_rounding` + `test_fare_lines` | ✓ خضراء |
| 4 | 05:47 | `test_trip_invoices` (+ سباقُ إصدارَين على رحلةٍ واحدة) + `test_ride_pauses` | ✓ خضراء — **وأُصلح قبلها عيبٌ رأيتُه بالقراءة**: إصداران متزامنان (الكنسُ وطلبُ الراكب) كان ثانيهما يصطدم بالقيد الفريد فيُسقط الطلبَ 500 أو دفعةَ الكنس كلَّها؛ صار نقطةَ حفظٍ تعيد ما صدر |
| 5 | 05:50 | `test_admin_users` + `test_captains_page` + `test_admin_list_guard` + `test_locks_have_tests` | ✓ خضراء |
| 5ب | 05:53 | `test_captains_page` (+ قسمُ «الاشتراك»: آخرُ اشتراكٍ بخطّته وحاله وأيامه وطريقة دفعه، و`null` بلا اشتراك) | ✓ خضراء |
| 6 | 05:57 | `test_full_staff_parity` + `test_market_marking` + `test_i18n` + `test_money_guards` + `test_admin_permissions` | ✓ خضراء — ورقمٌ هنديٌّ في رسالة خطأ («٩٢ يوماً») صار لاتينيّاً كقاعدة النصوص المنشورة |
| CI | 06:31 | **CI 50452811139 على f2b9c20ca أحمر** — واحدٌ وحده في الجزء 4/8: `test_country_settings::test_every_one_per_country_table_is_counted` — **من عملنا**: `trip_invoice_settings` جدولُ إعدادٍ لكلِّ دولةٍ ولم يُحصَ. أُدرج في `country_settings.DECLARED` بعلّته (الترحيلةُ تبذر الثلاث، والغيابُ يُقرأ مطفأً ولا يُكتب من قراءة). **وفاتني محلّيّاً** لأنّي اخترتُ ملفّات المسح بـ`grep` ولم أُدخله | — |
| 9 | 06:38 | `test_country_settings` + `test_stored_files` + `test_dz_payments_82` (كلُّ ما يمسح الجداول كلَّها) | ✓ خضراء |
| 7 | 06:00 | الواجهات: `tsc -b` للّوحة والراكب والكابتن | ✓ صفرٌ لكلٍّ |
| 8 | 06:03 | الواجهات: `test:unit` وكلُّ `check:*` | ✗ **من عملنا**: `check:money-format` (تعديلُ `formatAmount` غيّر الجزائريّ «150.500» إلى «150.5») ⇐ ضُيّق إلى ما فوق الثلاث وحدَه فعاد ✓؛ و`check:client-doors` (`tripInvoiceState`/`tripInvoiceLink` «بلا زرّ») — **الحارسُ يقرأ بـ`git grep` فلا يرى الملفّين الجديدين قبل الإيداع**، ويُقاس في خطّاف الإيداع. و`check:dist`/`check:served` بيئيّان (لا بناءَ محلّيّ — CI والخادمُ يبنيان) |
