# الرفع ٧٥ — نتائجُ الاختبارات دفعةً دفعة (أمرُ المالك ١٩/١٢: دفعاتٌ صغيرةٌ وتُكتب كلُّ نتيجةٍ قبل التي بعدها)

بعاملَين (`SUITE_WORKERS=2`)، والفاتورةُ مُنحّاةٌ عن الشجرة (`~/taxo-parked/invoice-2026-12-19`).

| # | الدفعة | النتيجة | الوقت (UTC) |
|---|---|---|---|
| 1 | `tests/test_online_hours.py` | ✓ 5 من 5 | 04:28 |
| 2 | `tests/test_demand_stats.py` | ✗ ثمّ ✓ 3 من 3 — **الفاشلُ من عملنا**: `test_the_hourly_cycle_writes_both_summaries_once_and_the_page_reads_them`. السببُ (١) `Literal[1,7,30]` لا يقبل نصَّ الاستعلام «7» فكلُّ فترةٍ 422 — صار عدداً يُفحص في الباب؛ (٢) رسالةُ الخطأ بخاناتٍ عربيّة-هنديّة يرفضها حارسُ النصّ المنشور — صارت لاتينيّة | 04:41 |
| 3 | `tests/test_heatmap.py` · `tests/test_captain_map.py` | ✓ 5 من 5 | 04:46 |
| 4 | `tests/test_live_map_order.py` · `tests/test_captains_page.py` | ✓ 10 من 10 | 04:52 |
| 5 | `tests/test_migrations.py` · `tests/test_beat_daily_fixed_hour.py` · `tests/test_admin_list_guard.py` · `tests/test_device_signals.py` | ✓ 27 من 27 | 04:58 |
| 6 | اللوحة: `tsc -b` و`test:unit` وحرّاسُ البناء الاثنان والعشرون | ✓ كلُّها — و`check:target` يرفض **بناءً بلا هدف** (بيئةٌ لا شيفرة: يُبنى بهدفه في الرفع) | 05:04 |

**الخلاصة**: فاشلٌ واحدٌ في الجولة التي أوقفها نقصُ الذاكرة، **وهو من عملنا** (الدفعة ٢) وأُصلح. لا فاشلَ قديم. والمجموعةُ الكاملة يحكم بها CI.
