#!/usr/bin/env bash
# **بابٌ واحدٌ لكلِّ حارسٍ ساكن** — كـ`suite.sh` للمجموعة و`deploy.sh` للرفع.
#
# **العلّةُ مقيسةٌ لا مفترضة** (2026-09-01): `check:money-math` بقي **أحمرَ على
# `master` عبر إيداعين** — مفتاحُه `ملف:سطر` أزاحته تعديلاتٌ في ملفٍّ آخر،
# **والحارسُ فعل ما بُني له**، لكنّ أحداً لم يشغّله. وقيل في التقريرين
# «الحرّاسُ خضر» — **عن حارسٍ لم يُشغَّل**.
#
# **ولمَ لا يكفي CI**: الحرّاسُ الثلاثةُ **مشغَّلون في CI فعلاً** ضمن
# `npm run build` لكلِّ تطبيق. **لكنّ CI لا يعمل إلا على دفعٍ، وهذا المشروعُ
# لا يدفع** (قرارُ المالك في كلِّ جولة) — **فبوّابةٌ خلف بابٍ لا يُفتح ليست
# بوّابة**. فالمخرجُ بابٌ محلّيّ.
#
# **والسريعُ وحدَه هنا**: كلُّ حارسٍ ساكنٍ يقرأ الشجرة. **ولا `vite build` ولا
# `tsc`** — دقائقُ في كلِّ إيداع تجعل الخطّافَ يُتجاوَز بـ`--no-verify`،
# **وحارسٌ يُتجاوَز أسوأُ من حارسٍ غائبٍ لأنه يُقرأ قائماً**. والبناءُ يبقى في
# CI وفي `build-channel.mjs`.
#
#     bash scripts/guards.sh            # الكلّ
#     bash scripts/guards.sh --quiet    # الأسطرُ الحمراءُ وحدَها
set -uo pipefail
cd "$(dirname "$0")/.."

QUIET=0
[ "${1:-}" = "--quiet" ] && QUIET=1

red=0
run() { # run <اسم> <أمر...>
  local name="$1"; shift
  local out
  if out="$("$@" 2>&1)"; then
    [ "$QUIET" -eq 1 ] || printf '%s\n' "$out" | tail -1
  else
    red=$((red + 1))
    printf '\n✗ %s\n' "$name" >&2
    printf '%s\n' "$out" | tail -20 >&2
  fi
}

# ── الجذر: الحرّاسُ الذين لا يخصّون تطبيقاً بعينه ──────────────────────────
run "check:docs"            node tools/check-docs.mjs
run "check:money-math"      node tools/check-money-math.mjs
run "check:money-visible"   node tools/check-money-visible.mjs
run "check:published-readers" node tools/check-published-readers.mjs
run "check:destinations"    node tools/check-destinations.mjs
run "check:service-tiles"   node tools/check-service-tiles.mjs
run "check:fields"          node tools/check-fields.mjs
run "check:storefront-card" node tools/check-storefront-card.mjs
run "check:tailwind-collision" node tools/check-tailwind-collision.mjs
run "check:update-gate"     node tools/check-update-gate.mjs
# **ونظامُ تصميم TAXO 2.0 منسوخٌ في التطبيقين** (§61-ج) — يُقاس بايتاً كبوّابة التحديث
run "check:taxo2"          node tools/check-taxo2.mjs
run "check:t2-css"         node tools/check-t2-css.mjs
run "check:clip-dots"       node tools/check-clip-dots.mjs
run "check:layout-ids"      node tools/check-layout-ids.mjs
# **ولا نغمةَ مركّبةً في التطبيقات** (§٦٢/١٢): كلُّ صوتٍ ملفٌّ من العائلة، وكلُّ ملفٍّ في `public/`
run "check:sounds"         node tools/check-sounds.mjs
# **و«اتصال» في الغلاف بعلامةٍ تُشحن مع إذن الميكروفون لا برقمِ بناء** (§٦٦-د/٨) — والعلامةُ والبيانُ لا يفترقان
run "check:mic-gate"       node tools/check-mic-gate.mjs
run "check:ci-timeouts"     node tools/check-ci-timeouts.mjs
run "check:env-leak"        node tools/check-env-leak.mjs
run "check:exec-bit"        node tools/check-exec-bit.mjs
run "check:compose"         bash scripts/check-compose.sh
run "check:enum-coverage"   node tools/check-enum-coverage.mjs
# **الساكنُ وحدَه** — المزامَنُ والمبنيُّ يُقاسان في `ios.yml` على macOS
run "check:ios"             node tools/check-ios.mjs
# **العربيّةُ لا تتغيّر بالترجمة** (SPEC §٧٣-هـ المرحلة ٥) — جردُ نصوص التطبيقين قبل اللفّ بـ`tr()`
run "check:arabic-frozen"  node tools/check-arabic-frozen.mjs
# **ولا عددَ في القالب قبل معدوده** (أمرُ المالك ٢٠٢٦-١١-٢٥: «يتبقّى 1 أيام» على هاتف كبتن) — `countOf` من `lib/arabic-count.ts`
run "check:arabic-count"   node tools/check-arabic-count.mjs
# **ووعدُ إضافةٍ أصليّةٍ لا يطفو بلا ماسك** (بلاغُ الإصدار 496، 2026-10-11): غلافٌ أقدمُ بلا الإضافة يرفضه فيصل تقاريرَ الأعطال
run "check:native-calls"   node tools/check-native-calls.mjs
# **ولا هوكَ بعد return مبكّر** (٢٠٢٦-١١-١٨): هوكاتُ §١٠٣ تحت «if (settling) return» أسقطت رئيسيّةَ الكبتن لحظةَ كلِّ تحصيل
run "check:hooks-order"    node tools/check-hooks-order.mjs
# **وبوّابةُ الفرع تُقاس هنا لا تُتذكَّر** (٢٠٢٦-١٠-٠٤): شجرةُ إعادة التصميم
# تعيش أسابيعَ بجانب `master`، **وتعديلٌ في `deploy.sh` يُزيح البوّابةَ تحت
# أوّلِ نداءٍ للخادم لا يشكو حتى يُرفع**. مستودعاتٌ مؤقّتةٌ وشواهدُ للشبكة —
# ثوانٍ، **ولا خادمَ ولا دفع**.
run "deploy-branch-gate"    bash scripts/tests/deploy-branch-gate.test.sh
# **وماسحُ الأسرار يُقاس في الاتجاهين** (٢٠٢٦-١٠-٠٨): استثناءاتُه الضيّقةُ تمرّ أشكالُها، **وسرٌّ حقيقيٌّ بالشكل نفسِه
# يُمسك** — فتوسيعُ استثناءٍ يسقط هنا قبل أن يمرّر سرّاً في رفع (`design/APPROVALS-62.md` §١٠).
run "secret-scan"           bash scripts/tests/secret-scan.test.sh
# **والبوّابةُ الثانيةُ تُقاس في الاتجاهين** (2026-10-11): تشغيلُ الدفع نفسِه لا أيُّ تشغيلٍ للإيداع، ورأسٌ أحمرُ لا يمرّ، وأحمرُ في
# التاريخ يمرّ إن أُصلح وحدَه — **على GitHub مزيَّف، بلا شبكة**.
run "deploy-ci-gate"        bash scripts/tests/deploy-ci-gate.test.sh
# **ولا يموت المشغّلُ صامتاً** (٢٠٢٦-١١-١٧): رفعُ ١٦/١١ مات بعد «الصحّة عبر النفق» بلا سطر — إسنادٌ من `$(curl …|…)` ساقطٍ تحت
# `pipefail` يقتل قبل `die`. يُقاس السلوكُ في الاتجاهين (الشكلُ يموت صامتاً بلا الحارس، ويُسمّى به) — بلا شبكة.
run "deploy-silent-exit"    bash scripts/tests/deploy-silent-exit.test.sh
# **والنسخةُ على الخادم أوّلاً والحاسوبُ بعد الرفع** (قرارُ المالك ٢٠٢٦-١١-٢٧): انقطاعٌ يُكمَل من موضعه لا من الصفر، وsha256 مخالفٌ
# لا يُعلَّم ولا يُحذف، والاستبقاءُ لا يمسّ ما لم يصل الحاسوب، والحَكَمُ يُسقط ما كانت البوّابةُ الرابعةُ تُسقطه — بلا شبكة.
run "backup-fetch"          bash scripts/tests/backup-fetch.test.sh
# **والبوّابةُ ٦ تعدّ الخطأَ الحقيقيَّ وحدَه** (قرارُ المالك ٢٠٢٦-١٢-٠٨): مسارُ `/telemetry/errors` في سطر الوصول أوقف رفعاً والخادمُ سليم —
# فالمسارُ لا يُقرأ خطأً، **وردُّ 5xx يُعدّ جديداً**. البلاغُ القديمُ مُعادٌ إنتاجُه والأخطاءُ الحقيقيّةُ كلُّها تُعدّ — بلا خادم.
run "log-errors"            bash scripts/tests/log-errors.test.sh
# **وصفحةُ التحميل تُقرأ بلا تشغيل** (أمرُ المالك ٢٠٢٦-١٢-٢٢): حقائقُها من البيان نصّاً، و«—» لما لم يُقرأ لا رقمٌ مخترع — بلا خادم
run "download-facts"        bash scripts/tests/download-facts.test.sh
# **والأسماءُ الخاصّةُ لا تُرفع** (قرارُ المالك ٢٠٢٦-١٢-٢٢): الخطّافُ نفسُه يُقاس في الاتجاهين بقائمةٍ وهميّة
run "private-names"         bash scripts/tests/private-names.test.sh
run "permissions-plugin"    node tools/check-permissions-plugin.mjs

# ── لكلِّ تطبيقٍ حرّاسُه الساكنون ───────────────────────────────────────────
for app in customer-app driver-app admin-panel; do
  [ -d "$app" ] || continue
  # **و`check:sheet` أُضيف 2026-09-03 بعد أن عاش أحمرَ إيداعاً كاملاً**: كان
  # في `npm run build` لتطبيق الراكب وحدَه **وليس في هذا الباب** — والمشروعُ
  # لا يدفع فلا CI. فبقي `src/lib/update-gate.tsx` من البند ٨ أحمرَ ولم
  # يشغّله أحد، **وهو عينُ درس `check:money-math`** المكتوبِ في رأس هذا الملفّ.
  for g in check:scale check:enums check:digits check:slot check:sheet check:flags \
           check:config check:doors check:contract check:money check:market-literals check:money-format check:readers check:alert-paths check:otp-timeout; do
    # **ولا يُخترع حارسٌ لتطبيقٍ لا يملكه** — تُقرأ سكربتاتُه من `package.json`
    node -e "process.exit(require('./$app/package.json').scripts['$g']?0:1)" || continue
    run "$app · $g" npm --prefix "$app" run --silent "$g"
  done
  node -e "process.exit(require('./$app/package.json').scripts['check:rtl']?0:1)" \
    && run "$app · check:rtl" npm --prefix "$app" run --silent check:rtl
  node -e "process.exit(require('./$app/package.json').scripts['check:client-doors']?0:1)" \
    && run "$app · check:client-doors" npm --prefix "$app" run --silent check:client-doors
done

# ── وحرّاسُ الموقع — **كانا خارج هذا الباب** (أُضيفا ٢٠٢٦-٠٩-٠٦) ───────────
#
# **`site` ليس في حلقة التطبيقات** لأنه ليس React، **فسقط حارساه من الكنس**:
# `check:site` و`check:commission-text` يعملان في `npm run build` وحدَه.
# **وسطرُ «كلُّ الحرّاس الساكنين خضر» كان يَعِد بأكثر ممّا فحص** — وهو عينُ
# درس `check:sheet` المكتوبِ فوق، **مكرَّراً بعد ثلاثة أيام**.
#
# **وحلقةٌ ثانيةٌ لا شرطٌ في الأولى**: أسماءُ حرّاس الموقع ليست أسماءَ حرّاس
# التطبيقات، **ودمجُهما يجعل كلَّ اسمٍ يُجرَّب على كلِّ حزمة**.
if [ -d site ]; then
  for g in check:site check:commission-text; do
    node -e "process.exit(require('./site/package.json').scripts['$g']?0:1)" || continue
    run "site · $g" npm --prefix site run --silent "$g"
  done
fi

if [ "$red" -gt 0 ]; then
  printf '\n✗ %d حارساً أحمر — ولا إيداعَ فوق أحمر.\n' "$red" >&2
  exit 1
fi
printf '\n✓ كلُّ الحرّاس الساكنين خضر.\n'
exit 0
