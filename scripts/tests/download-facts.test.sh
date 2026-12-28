#!/usr/bin/env bash
# **حقائقُ صفحة التحميل مخبوزةً** (أمرُ المالك ٢٠٢٦-١٢-٢٢) — `scripts/download_facts.py` في مجلّدٍ مؤقّت، بلا خادمٍ ولا شبكة:
# ١) بيانٌ حقيقيُّ الشكل ⇒ الإصدارُ والرمزُ والتاريخُ والحجمُ والبصمةُ نصّاً، وسطرُ المعاينة.
# ٢) تطبيقٌ غائبٌ وقيمٌ غريبة ⇒ «—» لا رقمٌ مخترع، **وفوق القيمة القديمة** (لا تبقى بائتة).
# ٣) لا بيان ⇒ «—» في كلِّ خانة وسطرُ معاينةٍ فارغ. ٤) نصٌّ يحمل وسماً يُهرَّب.
set -uo pipefail
cd "$(dirname "$0")/../.."
pass=0; fail=0
ok()  { printf '  ✓ %s\n' "$1"; pass=$((pass+1)); }
bad() { printf '  ✗ %s\n' "$1"; fail=$((fail+1)); }
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
SHA_R="$(printf 'r%.0s' $(seq 1 1) | sha256sum | cut -d' ' -f1)"
SHA_D="$(printf 'd%.0s' $(seq 1 1) | sha256sum | cut -d' ' -f1)"
run() { python3 scripts/download_facts.py "$T" >/dev/null; }
val() { cat "$T/facts/$1.txt"; }

printf '\n  حقائقُ صفحة التحميل\n\n'
cat > "$T/manifest.json" <<JSON
{"commit":"abc1234","tag":"v2.0.2010","apps":[
 {"key":"rider","file":"taxo-rider.apk","version_name":"2.0.2010","version_code":2010,"built_at":"2026-12-21T01:03:55Z","size_bytes":9227468,"sha256":"$SHA_R"},
 {"key":"driver","file":"taxo-driver.apk","version_name":"2.0.2010","version_code":"2010","built_at":"2026-12-21T01:03:55Z","size_bytes":10485760,"sha256":"$SHA_D"}]}
JSON
run
[ "$(val rider.version_name)" = "2.0.2010" ] && ok "إصدارُ الراكب نصّاً" || bad "إصدارُ الراكب: $(val rider.version_name)"
[ "$(val rider.version_code)" = "2010" ] && [ "$(val driver.version_code)" = "2010" ] && ok "الرمزُ رقماً ونصّاً (بيانُ Play يكتبه نصّاً)" || bad "رمزُ الكبتن: $(val driver.version_code)"
[ "$(val rider.built_at)" = "21 ديسمبر 2026" ] && ok "التاريخُ كما تكتبه الصفحة" || bad "التاريخ: $(val rider.built_at)"
[ "$(val driver.size)" = "10.0 م.ب" ] && ok "الحجمُ بالميغابايت" || bad "الحجم: $(val driver.size)"
[ "$(val rider.sha256)" = "$SHA_R" ] && ok "البصمةُ كاملة" || bad "البصمة: $(val rider.sha256)"
# الراكبُ من المتجر وحدَه (أمرُ المالك ٢٠٢٦-١٢-٢٨) — فلا رقمَ حزمةٍ له في المعاينة
grep -qF ' — الإصدار: الكبتن 2.0.2010 (2010)، بتاريخ 21 ديسمبر 2026' "$T/facts/summary.txt" && ! grep -q 'الراكب' "$T/facts/summary.txt" && ok "سطرُ المعاينة بإصدار الكبتن وحدَه" || bad "المعاينة: $(cat "$T/facts/summary.txt")"
! grep -qxF -- '—' "$T"/facts/rider.*.txt "$T"/facts/driver.*.txt && ok "لا شَرطةَ وكلُّ شيءٍ مقروء" || bad "شَرطةٌ في بيانٍ كامل"

cat > "$T/manifest.json" <<JSON
{"apps":[{"key":"rider","file":"taxo-rider.apk","version_name":"<b>x</b>","version_code":"20<b>","built_at":"أمس","size_bytes":-1,"sha256":"zz"}]}
JSON
run
for f in version_name version_code built_at size sha256; do
  [ "$(val rider.$f)" = "—" ] || bad "قيمةٌ غريبةٌ في rider.$f مرّت: $(val rider.$f)"
done
[ "$(val rider.version_name)" = "—" ] && ok "القيمُ الغريبةُ «—» لا رقمٌ مخترع ولا وسم"
[ "$(val driver.version_name)" = "—" ] && ok "التطبيقُ الغائبُ «—» فوق قيمته القديمة" || bad "بقيت قيمةُ الكبتن البائتة: $(val driver.version_name)"
[ ! -s "$T/facts/summary.txt" ] && ok "ولا سطرَ معاينةٍ بلا تطبيقٍ مقروء" || bad "سطرُ معاينة: $(cat "$T/facts/summary.txt")"

rm -f "$T/manifest.json"; run
[ "$(val rider.version_code)" = "—" ] && [ "$(val driver.sha256)" = "—" ] && ok "بلا بيان: «—» في كلِّ خانة" || bad "بلا بيان كُتب غيرُ الشَّرطة"
ls "$T/facts/"*.part >/dev/null 2>&1 && bad "بقي ملفٌّ جزئيّ" || ok "لا ملفَّ جزئيَّ باقٍ"

printf '\n  %s ناجح · %s ساقط\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
