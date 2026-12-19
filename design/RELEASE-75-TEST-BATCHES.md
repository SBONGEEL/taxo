# الرفع ٧٥ — نتائجُ الاختبارات دفعةً دفعة (أمرُ المالك ١٩/١٢: دفعاتٌ صغيرةٌ وتُكتب كلُّ نتيجةٍ قبل التي بعدها)

بعاملَين (`SUITE_WORKERS=2`)، والفاتورةُ مُنحّاةٌ عن الشجرة (`~/taxo-parked/invoice-2026-12-19`). الدفعاتُ بين نحو 03:55Z و04:25Z
(الأوقاتُ الأولى في هذا الملفّ كُتبت بساعةٍ خاطئة وصُحّحت بساعة الخادم والملفّ: آخرُ دفعة خلفيّةٍ 04:21Z).

| # | الدفعة | النتيجة |
|---|---|---|
| 1 | `tests/test_online_hours.py` | ✓ 5 من 5 |
| 2 | `tests/test_demand_stats.py` | ✗ ثمّ ✓ 3 من 3 — **الفاشلُ من عملنا**: `test_the_hourly_cycle_writes_both_summaries_once_and_the_page_reads_them`. السببُ (١) `Literal[1,7,30]` لا يقبل نصَّ الاستعلام «7» فكلُّ فترةٍ 422 — صار عدداً يُفحص في الباب؛ (٢) رسالةُ الخطأ بخاناتٍ عربيّة-هنديّة يرفضها حارسُ النصّ المنشور — صارت لاتينيّة |
| 3 | `tests/test_heatmap.py` · `tests/test_captain_map.py` | ✓ 5 من 5 |
| 4 | `tests/test_live_map_order.py` · `tests/test_captains_page.py` | ✓ 10 من 10 |
| 5 | `tests/test_migrations.py` · `tests/test_beat_daily_fixed_hour.py` · `tests/test_admin_list_guard.py` · `tests/test_device_signals.py` | ✓ 27 من 27 |
| 6 | اللوحة: `tsc -b` و`test:unit` وحرّاسُ البناء الاثنان والعشرون | ✓ كلُّها — و`check:target` يرفض **بناءً بلا هدف** (بيئةٌ لا شيفرة: يُبنى بهدفه في الرفع) |
| 7 | حارسُ الإيداع `check:enum-coverage` | ✗ ثمّ ✓ — خريطتا `LAYER_LABEL` و`PERIOD_LABEL` في سطرٍ واحدٍ فقرأ الحارسُ خريطةً بعدهما؛ صارتا سطراً لكلِّ مفتاح |

| 8 | **CI ‏50443262588 على `d5bdecdad` أحمر** — فاشلٌ واحدٌ في المجموعة كلِّها: `test_locks_have_tests.py::test_every_locking_service_has_a_concurrency_test` («`online_hours` تأخذ قفلَ صفٍّ ولا يسمّيها اختبارُ تزامن»). **من عملنا** | — |
| 9 | الإصلاح: `tests/test_online_hours_concurrency.py` (اختباران) + حارسُ الأقفال | ✓ 4 من 4 — **وبحذف القفل مؤقّتاً سقط الأوّل** (`assert [1] == [0]`: كبتنٌ كُتب صفُّه أثناء الدورة أُسقط)، ثمّ أُعيد القفل |

**الخلاصة**: فاشلان، **كلاهما من عملنا** وأُصلحا (الدفعة ٢ محلّيّاً، والدفعة ٨ في CI). لا فاشلَ قديم. والمجموعةُ الكاملة يحكم بها CI.
